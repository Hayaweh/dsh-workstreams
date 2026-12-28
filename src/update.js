import {execFile} from 'node:child_process'
import {copyFileSync,existsSync,readFileSync,realpathSync,renameSync,rmSync} from 'node:fs'
import {put} from './store.js'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {check} from './engine/core.js'
import {changelog,between,compare} from './changelog.js'

// Updates Workstreams from its Git repository. The plugin folder is a clone that DSH links, so an update is: fetch, turn the
// plugin off, move the clone, turn it on. A copy that was added under Plugins has no Git: DSH keeps an unpacked one that it puts
// a new one in place of. Its first update makes a clone in the data folder and has DSH use that from then on. Nothing is installed before the owner asks for it, or allows it for when nobody uses Workstreams.
const exec=promisify(execFile),every=120000,seen='refs/workstreams/update',placed='refs/workstreams/installed'
const nul=process.platform==='win32'?'NUL':'/dev/null'
// Git can run programs through some kinds of address, so only these two are taken. Never one with a password in it.
const https=/^https:\/\/[\w.-]+(:\d+)?(\/[\w.~-]+)+\/?$/,ssh=/^(ssh:\/\/)?git@[\w.-]+[:/][\w./~-]+$/
export const address=text=>{
  const s=String(text??'').trim(),url=/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(s)?'https://github.com/'+s:s
  check(url.length<=300&&(https.test(url)||ssh.test(url)),'Use an address such as https://github.com/name/repository, without a password in it')
  return url
}
const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b
const short=e=>String(e?.stderr||e?.message||e).trim().split('\n').filter(x=>x.trim()).at(-1)?.replace(/\/\/[^/@\s]*@/g,'//').slice(0,300)??''

// manager: DSH's own plugin manager. It is asked for when needed, and must not belong to this plugin's own context, which ends halfway.
export function updater({file,manager,board='',root=fileURLToPath(new URL('..',import.meta.url)),protocols='https:ssh',valid=address,used=()=>true,log=()=>{},clock=Date.now}){
  root=resolve(root)
  const pack=()=>JSON.parse(readFileSync(join(root,'package.json'),'utf8')),{name,version,repository}=pack()
  const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k))),GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_ALLOW_PROTOCOL:protocols,GIT_SSH_COMMAND:'ssh -oBatchMode=yes'}
  // at: the clone. Next to the board when this copy itself is none.
  let at=root;const copy=join(dirname(file),'app')
  const gitIn=async(dir,...args)=>(await exec('git',[...(dir?['-C',dir]:[]),'-c','core.hooksPath='+nul,'-c','core.fsmonitor=false',...args],{env,windowsHide:true,timeout:dir?60000:300000,maxBuffer:16*1024*1024})).stdout.trim()
  const git=(...args)=>gitIn(at,...args),asked=(...args)=>git(...args).then(()=>true,()=>false)
  const load=()=>{try{const v=JSON.parse(readFileSync(file,'utf8'));return v&&typeof v==='object'?v:{}}catch{return {}}}
  const save=patch=>{const v={...load(),...patch};for(const k in v)if(v[k]===undefined)delete v[k];put(file,JSON.stringify(v))}
  // What changed since the version the owner last read about. Someone who installs Workstreams for the first time has nothing to catch up on.
  let notes=[];try{notes=changelog(readFileSync(join(root,'CHANGELOG.md'),'utf8')).filter(x=>compare(x.version,version)<=0)}catch{ /* A fork without one. */ }
  {const {known,last}=load();if(!known&&!last&&!used())save({known:version})}
  const unread=({known,last})=>last?.state==='installing'?[]:between(notes,known??last?.from??notes.find(x=>compare(x.version,version)<0)?.version??'0',version)
  let next=null,problem='',looked=0,busy=false,closed=false,heads=[],head='',place={},running=null,touched=clock(),held=0

  async function clone(){
    const top=await gitIn(root,'rev-parse','--show-toplevel').catch(e=>{check(e.code!=='ENOENT','Git was not found on this computer. Install it, then restart DSH.');return ''})
    if(top&&same(realpathSync(resolve(top)),realpathSync(root))){at=root;return}
    const url=origin(''),fresh=!existsSync(join(copy,'.git'))
    if(fresh){
      const tmp=copy+'.new';rmSync(tmp,{recursive:true,force:true});await gitIn('','clone','-q','--no-checkout','--',url,tmp).catch(e=>{throw new RangeError('The repository could not be copied: '+short(e))})
      rmSync(copy,{recursive:true,force:true});renameSync(tmp,copy)
    }
    // The clone stands where the copy in use was made from. That can change when the owner adds Workstreams again.
    const inside=s=>gitIn(copy,'cat-file','-e',s+'^{commit}').then(()=>true,()=>false);let sha=made()
    if(sha?!await inside(sha):!fresh)await gitIn(copy,'fetch','-q','--no-tags','--',url,'+refs/heads/*:refs/remotes/origin/*').catch(()=>{})
    if(!sha||!await inside(sha))sha=await holding(version)
    check(sha,`The repository does not hold Workstreams ${version}, so it is not known what is new. Remove Workstreams under Plugins and add it again. Your board stays.`)
    if(fresh||await gitIn(copy,'rev-parse','HEAD')!==sha)await gitIn(copy,'checkout','-q','-f','--detach',sha)
    at=copy
  }
  // The commit that DSH unpacked. pnpm notes it in the lock file of the profile.
  function made(){
    const parts=root.split(/[\\/]node_modules[\\/]\.pnpm[\\/]/);if(parts.length<2)return
    try{return readFileSync(join(parts[0],'pnpm-lock.yaml'),'utf8').split('\n').map(l=>l.trim()).find(l=>l.replace(/^'/,'').startsWith(name+'@'))?.match(/[/#]([0-9a-f]{40}(?:[0-9a-f]{24})?)\b/)?.[1]}catch{ /* Another package manager. */ }
  }
  // Otherwise the newest commit with this version.
  async function holding(v){
    for(const sha of (await gitIn(copy,'log','--remotes','--format=%H','-n','200','--','package.json')).split('\n').filter(Boolean))try{if(JSON.parse(await gitIn(copy,'show',sha+':package.json')).version===v)return sha}catch{ /* Not a package there. */ }
  }
  const origin=found=>{let url=load().url;if(!url)for(const x of [found.replace(/^(https:\/\/)[^/@]*@/,'$1'),(repository?.url??'').replace(/^git\+/,'')])if(!url)try{url=valid(x)}catch{ /* The next one, then. */ }check(url,'Enter the address of the repository');return url}
  // Commits in the plugin folder that no repository is known to have.
  const local=async()=>Number(await git('rev-list','--count','HEAD','--not','--remotes','--glob=refs/workstreams/*'))
  // The address and branch from the settings, else where the clone came from.
  async function source(){
    const own=load(),url=origin(await git('remote','get-url','origin').catch(()=>''))
    const lines=(await git('ls-remote','--symref','--',url,'HEAD','refs/heads/*').catch(e=>{throw new RangeError('The repository did not answer: '+short(e))})).split('\n')
    const list=new Map(lines.map(l=>l.match(/^([0-9a-f]{40,64})\trefs\/heads\/(.+)$/)).filter(Boolean).map(m=>[m[2],m[1]])),main=lines.map(l=>l.match(/^ref: refs\/heads\/(.+)\tHEAD$/)?.[1]).find(Boolean)
    const here=await git('symbolic-ref','--short','-q','HEAD').catch(()=>''),branch=own.branch||[here,main,...list.keys()].find(x=>list.has(x))
    heads=[...list.keys()];place={url,branch}
    check(branch&&list.has(branch),own.branch?`There is no branch ${own.branch} at this address any more. Choose another one.`:'This repository has no branches')
    return {url,branch,sha:list.get(branch)}
  }
  async function look(){
    await clone();const to=await source();head=await git('rev-parse','HEAD')
    if(to.sha===head){next=null;return}
    if(next?.sha===to.sha&&next.from===head)return
    await git('fetch','--no-tags','--no-recurse-submodules','--',to.url,`+refs/heads/${to.branch}:${seen}`).catch(e=>{throw new RangeError('The new version could not be fetched: '+short(e))})
    const sha=await git('rev-parse',seen),back=await asked('merge-base','--is-ancestor',sha,head)
    // This copy is ahead. Work of its own stays; otherwise the branch was changed or taken back, and that is followed.
    if(sha===head||back&&await local()){next=null;return}
    next={...await about(sha,to.branch),...(back?{back:true}:{})}
  }
  async function about(sha,branch){
    let theirs;try{theirs=JSON.parse(await git('show',sha+':package.json'))}catch{ /* No package there. */ }
    check(theirs?.name===name,'This branch does not hold Workstreams, so nothing can be installed from it.')
    const titles=(await git('log','--format=%s','-n','30',`${head}..${sha}`)).split('\n').filter(Boolean)
    return {sha,from:head,version:String(theirs.version).slice(0,40),branch,count:Number(await git('rev-list','--count',`${head}..${sha}`)),titles:titles.map(x=>x.slice(0,200))}
  }
  /** One version of the branch that is followed here, for a computer that asks for the version it has itself. Newer ones only. */
  async function pick(want){
    check(!load().off,'Looking for updates is turned off there.');await running;await peek();check(!problem,problem);check(want!==head,'It already has this version.')
    check(await asked('merge-base','--is-ancestor',want,seen),'The version of this computer is not at the address where the other one gets its updates. Publish it first.')
    check(await asked('merge-base','--is-ancestor',head,want),'It has another version that is not older. Update it on its own page.');return about(want,next?.branch)
  }
  // One look at a time. A failed one keeps what was found before, and says why.
  function peek(){return running??=look().then(()=>{problem=''},e=>{problem=e instanceof RangeError?e.message:'Could not look for updates: '+short(e)}).finally(()=>{looked=Date.now();running=null})}

  // ms: how long ago the page that asks was used. Every open page reports it, so the one in use counts for all.
  function touch(ms=0){if(Number.isFinite(ms)&&ms>=0)touched=Math.max(touched,clock()-ms)}
  // Whether to update without asking. A version that did not work, or that is older, waits for the owner.
  function idle(ms){
    if(ms!==undefined)touch(ms)
    const {auto,off,last}=load()
    return !!(auto?.on&&!off&&!busy&&!closed&&!problem&&next&&!next.back&&next.sha!==last?.sha&&clock()>=held&&clock()-touched>=(auto.minutes??5)*60000)
  }
  // Everything that can say no comes before anything changes.
  async function prepare(auto,want){
    check(!busy,'An update is already being installed');check(!auto||idle(),'Workstreams is in use');busy=true
    try{
      let to;if(want)to=await pick(want);else{await running;await peek();check(!problem,problem);check(next,'Workstreams is up to date');to=next}
      const pm=manager();check(pm,'This DSH version offers no way to reload a plugin. Pull the repository, then turn Workstreams off and on under Plugins.')
      const changed=(await git('status','--porcelain','--untracked-files=no')).split('\n').filter(Boolean).map(x=>x.replace(/^\s*\S+\s+/,''))
      check(!changed.length,`Files in the Workstreams folder were changed by hand: ${changed.slice(0,5).join(', ')}${changed.length>5?` and ${changed.length-5} more`:''}. Commit or undo that first, so that nothing is lost.`)
      const own=await local()
      check(!own||await asked('merge-base','--is-ancestor','HEAD',to.sha),`The Workstreams folder has ${own} commit${own>1?'s':''} of its own that are not in the new version. Merge them by hand.`)
      if(at!==root){
        const mine=(await pm.listBundles({names:[name]})).find(x=>x.name===name);check(mine?.removable,'DSH does not let Workstreams replace itself here. Remove it under Plugins and add it again. Your board stays.')
        return ()=>install(pm,null,to).catch(e=>log('Workstreams update stopped: '+short(e)))
      }
      const row=(await pm.listPlugins()).find(x=>x.moduleName===name)
      check(row&&!row.readOnlyReason,'DSH does not let Workstreams reload itself here. Pull the repository, then turn it off and on under Plugins.')
      return ()=>install(pm,row.entryId,to).catch(e=>log('Workstreams update stopped: '+short(e)))
    }catch(e){busy=false;if(auto)held=clock()+1800000;throw e}
  }
  // Runs on after this plugin was turned off, so it uses nothing of its context. The new copy reads the result from the file.
  async function install(pm,id,to){
    const old=await git('rev-parse','HEAD'),branch=await git('symbolic-ref','--short','-q','HEAD').catch(()=>'')
    const last={from:version,to:to.version,sha:to.sha,titles:to.titles,count:to.count,at:Date.now(),state:'installing'}
    const say=(state,why)=>{log(`Workstreams update to ${to.version}: ${state}${why?', '+why:''}`);save({last:{...last,state,...(why?{problem:why}:{})}})}
    // Without an id, the unpacked copy goes and the clone takes its place.
    const turn=async on=>{try{const r=await (id?pm.setPluginEnabled(id,on):on?pm.installBundle(at,{enabled:true}):pm.removeBundle(name));return r.application==='applied'?{ok:true}:{again:r.application==='restart-required',why:r.restartReason??r.error?.diagnostic??r.error?.code??r.application}}catch(e){return {why:short(e)}}}
    try{
      save({last})
      const off=await turn(false)
      if(!off.ok&&!off.again){if(!id)await pm.setBundleEnabled(name,true).catch(()=>{});return say('failed',String(off.why))}
      let why=''
      try{
        // The new version may write the board in a way the old one cannot read.
        if(board&&existsSync(board))copyFileSync(board,board.replace(/\.json$/,'.before-update.json'))
        if(await asked('merge-base','--is-ancestor',old,to.sha))await git('merge','--ff-only','-q',to.sha)
        // Another branch, or a history that was rewritten. The own branch stays as it is.
        else await git('checkout','-q','--detach',to.sha)
        await git('update-ref',placed,to.sha)
      }catch(e){why=short(e)||'Git could not write the new files'}
      if(!why){const on=await turn(true);if(on.ok){if(load().last?.state!=='done')say('done');return}if(on.again)return say('restart',String(on.why));why=String(on.why)}
      // Back to what worked.
      await turn(false);try{if(branch)await git('checkout','-q',branch);else await git('checkout','-q','--detach',old);await git('reset','-q','--hard',old)}catch(e){why+='. '+short(e)}
      say('failed',why);const on=await turn(true);if(!on.ok)say('failed',`${why}. Turn Workstreams on again under Plugins.`)
    }finally{busy=false}
  }

  // An update that this copy was started by.
  async function arrived(){
    const {last}=load();if(last?.state!=='installing')return
    const sha=await git('rev-parse','HEAD').catch(()=>'')
    if(load().last?.state==='installing')save({last:{...last,...(sha===last.sha?{state:'done'}:{state:'failed',problem:'It was interrupted'})}})
  }
  async function tick(){if(!closed&&!busy&&!load().off)await peek()}
  const first=setTimeout(()=>{arrived().catch(()=>{}).then(tick)},3000),timer=setInterval(tick,every);first.unref?.();timer.unref?.()
  return {
    // What every page needs.
    get state(){const own=load(),{last,off}=own,changes=unread(own);return {version,busy,...(changes.length?{changes}:{}),...(next&&!off?{next}:{}),...(last&&last.state!=='seen'?{last}:{})}},
    async action(a){
      if(a.op==='updates'){if(!looked&&!load().off)await peek()}
      else if(a.op==='updateCheck')await peek()
      else if(a.op==='updateSource'){
        const own=load(),url=a.url===undefined?own.url:a.url.trim()?valid(a.url):undefined
        if(a.branch&&!heads.includes(a.branch))await peek()
        check(a.branch===undefined||typeof a.branch==='string'&&(!a.branch||heads.includes(a.branch)),'Choose a branch from the list')
        save({url,branch:a.url!==undefined?undefined:a.branch===undefined?own.branch:a.branch||undefined,off:a.on===undefined?own.off:a.on?undefined:true})
        next=null;await running;if(!load().off)await peek()
      }else if(a.op==='updateAuto'){
        const {auto}=load(),{on=!!auto?.on,minutes=auto?.minutes??5}=a
        check(typeof on==='boolean'&&Number.isInteger(minutes)&&minutes>=1&&minutes<=1440,'Choose 1–1440 minutes');touch();held=0;save({auto:{on,minutes}})
      }else if(a.op==='updateSeen'){const {last}=load();if(last?.state!=='installing')save({known:version,...(last?{last:{...last,state:'seen'}}:{})})}
      const own=load();return {version,notes,head,...place,heads,at:looked,problem:own.off?'':problem,off:!!own.off,own:!!own.url,auto:{on:!!own.auto?.on,minutes:own.auto?.minutes??5},...(next&&!own.off?{next}:{})}
    },
    prepare,pick,idle,touch,peek,arrived,
    /** The commit in use here. */
    async sha(){await clone();return git('rev-parse','HEAD')},
    close(){closed=true;clearTimeout(first);clearInterval(timer)}
  }
}