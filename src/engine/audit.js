// The page Audit: what was set, what happened, and whether the two agree. Each check is plain code. A finding needs proof: what was not seen, or what has
// a reason that Workstreams wrote down, is told as such and is no finding. It watches and changes nothing in the work.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {existsSync,statSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
import {isAbsolute,relative} from 'node:path'
import {plain} from './isolation.js'
import {along} from './gates.js'
import {kindOf} from './jobs.js'

const day=86400000,exec=promisify(execFile),span=7*day
const many=(n,one,more=one+'s')=>n+' '+(n===1?one:more),often=n=>n===1?'once':n===2?'twice':n+' times',whole=(n,what)=>n===1?'Its '+what+' is':(n===2?'Both ':'All '+n+' ')+what+'s are',named=x=>{const [,model,effort]=x.split('|');return model+(effort?' '+effort:'')},idOf=s=>[s.provider?.replace(/^workstreams-/,''),s.model,s.reasoningEffort??''].join('|')
const rights={'workspace edits':'workspace-write','read only':'read-only','full access':'danger-full-access'},words={'workspace-write':'changes in its worktree','read-only':'reading only','danger-full-access':'full access to the PC'},rank=['read-only','workspace-write','danger-full-access']
/** Folders that tools make for themselves and that no project wants in its history. */
const waste=/(^|\/)(\.scratch|\.codegraph|graphify-out|node_modules|__pycache__)(\/|$)/
/** A file from here on belongs into Git LFS, or nowhere. */
export const big=20*1024*1024
export const checks=[
  {id:'models',name:'Models',help:'Each session ran on the model and with the effort that was set for its step, or a fallback took over.'},
  {id:'rights',name:'Rights',help:'No session had more rights than its role allows. Roles you gave full access, and single commands you allowed, do not count.'},
  {id:'reviews',name:'Reviews and self-checks',help:'The plan check, the checks while building and the self-check happened where they are switched on.'},
  {id:'tools',name:'Tools',help:'Sessions used the versions that all computers agreed on, and put new tools into the folder for tools.'},
  {id:'work',name:'Nothing lost',help:'All committed work is still in its branch, and in the project after merging. What reviewers wrote was taken over.'},
  {id:'clean',name:'Clean branches',help:'No logs, throwaway files or files over 20 MB without Git LFS became part of the work.'},
]
const settled=(p,o)=>o.state!=='accepted'?0:o.acceptedAt||o.merged?.at||o.history.at(-1)?.at||0
/** What is looked at: everything that is open, and what was accepted in the last days. */
export const recent=(p,o,now=Date.now())=>o.runs.length>0&&(o.state!=='accepted'||now-settled(p,o)<span)
const ended=r=>!!r.endedAt&&!r.void

const plainly=s=>String(s??'').trim().toLowerCase()
/** The roles that the owner gives full access, as their names. */
export const trusted=db=>new Set([...(db.presets??[]).flatMap(t=>t.roles),...(db.roles??[])].filter(r=>r.scope==='full access').map(r=>plainly(r.role)))
/** Everything the board and the logs say about one objective: facts for the page, and findings. git: what gitFacts() found, if it did. open: the roles with full access now. */
export function look(p,o,git,open=new Set()){
  const facts=[],found=[],done=new Set(['models','rights','reviews','tools']),add=(check,key,expected,happened,more={})=>found.push({id:[check,o.id,key].join(':'),check,expected,happened,...more}),say=(check,state,text)=>facts.push({check,state,text})
  const runs=o.runs.filter(ended),saw=runs.filter(r=>r.saw),steps=runs.filter(r=>r.index>=0)
  // Models. The log is what DSH sent to the provider.
  const other=saw.filter(r=>r.saw.models.some(x=>x!==idOf(r.selection))),swaps=runs.filter(r=>r.instead)
  for(const r of other)add('models',r.sid,`${r.role} on ${named(idOf(r.selection))}`,`It was changed to ${r.saw.models.filter(x=>x!==idOf(r.selection)).map(named).join(' and ')} while the session ran.`,{at:r.endedAt,sid:r.sid})
  if(runs.length)say('models',other.length?'bad':'ok',other.length?`${many(other.length,'session')} did not keep the model that was set`:`Models as set${saw.length?`, confirmed in ${saw.length===runs.length?(saw.length===1?'its log':saw.length===2?'both logs':`all ${saw.length} logs`):`${saw.length} of ${runs.length} logs`}`:''}`)
  for(const r of swaps)say('models','note',`${r.role} ran on ${named(idOf(r.selection))}, its fallback, because ${named(idOf(r.instead))} could not start`)
  // Rights. Fewer than set are no danger and show up in the work itself.
  // A plan keeps the rights its roles had then. Full access that the owner gave the role since is his decision, and no finding.
  const over=runs.filter(r=>{const x=o.items[r.index],most=r.index<0||r.vets?'read-only':r.set?rights[r.set.scope]:x?.role===r.role?rights[x.scope]:undefined;r=[r.access?.sandbox,...r.saw?.access??[]];return most&&r.some(y=>rank.indexOf(y)>rank.indexOf(most))}),meant=over.filter(r=>r.index>=0&&!r.vets&&(open.has(plainly(r.role))||o.items.some(x=>x.scope==='full access'&&plainly(x.role)===plainly(r.role)))),free=over.filter(r=>!meant.includes(r))
  for(const r of free){const had=rank.findLast(y=>[r.access?.sandbox,...r.saw?.access??[]].includes(y));add('rights',r.sid,`${r.role} with ${words[r.index<0||r.vets?'read-only':rights[r.set?.scope??o.items[r.index].scope]]}`,`Its session had ${words[had]}.`,{at:r.endedAt,sid:r.sid})}
  if(runs.length)say('rights',free.length?'bad':'ok',free.length?`${many(free.length,'session')} had more rights than set`:'Rights as set')
  if(meant.length)say('rights','note',`${[...new Set(meant.map(r=>r.role))].join(' and ')} had more rights than in the plan, as you set for the role`)
  // The plan check.
  const vets=o.runs.filter(r=>r.vets&&ended(r)),plans=o.runs.filter(r=>r.index<0&&!r.vets&&ended(r)),planned=o.index>=0&&o.items.length>0||!!o.milestone&&o.index>=0
  if(o.checker&&planned&&plans.length){
    if(vets.length)say('reviews','ok',`Plan checked by ${named(idOf(vets.at(-1).selection))}${vets.length>1?', '+often(vets.length):''}`)
    else{say('reviews','bad','The plan was not checked');add('reviews','plan',`The plan is checked by ${named(idOf(o.checker))} before you get it`,'No plan reviewer ran.',{at:plans.at(-1).endedAt})}
  }
  // Checked while it is built.
  const g=o.gates,cuts=g?.cuts?.length??0,list=g?.list??[],build=runs.filter(r=>r.gates&&!r.returned)
  if(!o.milestone&&!o.main&&planned){
    if(g?.off)say('reviews','note','Checked while building until it was given up: '+g.off)
    else if(list.length)say('reviews','ok',`Checked while building ${often(list.length)}${list.some(x=>x.state==='findings')?list.length===1?', with something to fix':`, ${often(list.filter(x=>x.state==='findings').length)} with something to fix`:''}`)
    else if(cuts&&build.some(r=>r.passed)&&!along(p,o)){say('reviews','bad','Was not checked while building');add('reviews','gates',`${many(cuts,'part')} checked while the work goes on`,`${build.findLast(r=>r.passed).role} finished without reporting a part, so the whole work was checked at the end only.`,{at:build.at(-1).endedAt})}
    else if(cuts)say('reviews','wait',p.pairs?`${many(cuts,'part')} will be checked while building`:'Planned with checks while building, but the project has them switched off')
    else say('reviews','note',p.pairs?'Not checked while building: its plan has no parts for that':'Not checked while building: switched off for this project')
  }
  // The self-check. Only sessions that were started with it in mind count.
  const own=steps.filter(r=>r.set?.self&&r.passed),had=steps.filter(r=>r.nudges?.some(x=>x.why==='self')),skipped=own.filter(r=>!had.includes(r)),early=skipped.filter(r=>r.regrouped||r.overruled),missed=skipped.filter(r=>!early.includes(r))
  for(const r of missed)add('reviews','self '+r.sid,`${r.role} checks its own work before the review`,'Its step ended without that.',{at:r.endedAt,sid:r.sid})
  if(missed.length)say('reviews','bad',`${many(missed.length,'step')} ended without the self-check`);else if(had.length)say('reviews','ok',`${many(had.length,'self-check')} before a review`)
  // It is asked for when the work is done. A step stops before that when another team goes on from there, or when the owner goes on without the rest of it.
  for(const r of early)say('reviews','note',`${r.role} did not check its own work, because ${r.regrouped?'the team was changed':'you went on with the next role'} before that`)
  // Tools. The last session on each computer counts: what was installed meanwhile is as it should be.
  // Who tests makes folders for its results, so only roles that make something are asked where they put it.
  const kit=steps.filter(r=>r.set?.shelf),latest=[...new Map(kit.map(r=>[r.host||'',r])).values()],off=latest.flatMap(r=>(r.set.shelf.off??[]).map(x=>({r,x}))),put=kit.filter(r=>!r.host&&r.set.scope==='full access'&&kindOf(o.items[r.index]?.role===r.role?o.items[r.index]:{role:r.role,scope:r.set.scope})==='make').flatMap(r=>outside(r,p).map(at=>({r,at})))
  for(const {r,x} of off)add('tools','version '+x.want+' '+(r.host||'here'),`${x.want} from the folder for tools, as on every computer`,`${r.role} had ${x.has||'none there'}${r.host?' on another computer':' on this PC'}. Machines → Install the same everywhere solves it.`,{at:r.endedAt,sid:r.sid})
  for(const {r,at} of put)add('tools','place '+at.toLowerCase(),`New tools go into ${r.set.shelf.at}`,`${r.role} put something into ${at}.`,{at:r.endedAt,sid:r.sid})
  if(kit.length)say('tools',off.length||put.length?'bad':'ok',off.length||put.length?[off.length&&`${many(off.length,'tool')} not in the agreed version`,put.length&&`${many(put.length,'folder')} outside the one for tools`].filter(Boolean).join(', '):'Tools as agreed')
  // What a reviewer wrote beside the work.
  for(const r of steps){const m=/^\[Files that this review wrote could not be taken over into the work\.?(?: They are in (\S+\.patch))?/.exec(r.reply||'');if(m)add('work','files '+r.sid,`What ${r.role} wrote becomes part of the work`,m[1]?`It could not be taken over. It is kept as a patch in the worktree: ${m[1]}`:'It could not be taken over, and its copy was removed afterwards. Ask the next step whether something is missing.',{at:r.endedAt,sid:r.sid,lost:m[1]?'kept':'maybe'})}
  if(git){
    done.add('work').add('clean')
    for(const x of git.gone)add('work',x.key,x.expected,x.happened,{lost:x.lost??'maybe'})
    const bad=found.some(x=>x.check==='work');say('work',bad?'bad':'ok',bad?'Something may be missing from the work':git.commits?`${whole(git.commits,'commit')} in ${git.where}`:'Nothing to commit yet')
    if(git.waste.length)add('clean','waste','No logs or throwaway files in the work',`${many(git.waste.length,'such file')} ${git.waste.length===1?'is':'are'} in the branch.`,{files:git.waste.slice(0,20),lost:'no'})
    if(git.big.length)add('clean','big','Big files are kept with Git LFS',`${many(git.big.length,'file')} over 20 MB ${git.big.length===1?'is':'are'} in the branch itself. They make the repository bigger for good.`,{files:git.big.slice(0,20).map(x=>`${x.file} (${Math.round(x.size/1e6)} MB)`),lost:'no'})
    const n=git.waste.length+git.big.length;say('clean',n?'bad':'ok',n?`${many(n,'file')} that should not be in the branch`:'Branch is clean')
  }else if(o.tree)say('work','wait','Branch not looked at yet')
  return {facts,found,done}
}
/** Folders that a session with full access made on this computer, outside of everything that is its own: as named in its report, and as old as its work. */
function outside(r,p){
  const inside=(at,dir)=>{const x=relative(dir,at);return !x||!x.startsWith('..')&&!isAbsolute(x)},own=[p.cwd,r.cwd,r.set.shelf.at.replace(/[\\/][^\\/]+$/,''),homedir(),tmpdir()].filter(Boolean),out=new Set()
  for(const m of ((r.said||'')+'\n'+(r.reply||'')).matchAll(/(?<![\w\\/])[a-z]:[\\/](?:Program Files(?: \(x86\))?|[^\s\\/:*?"<>|`,;()[\]']+)(?:[\\/][^\s\\/:*?"<>|`,;()[\]']+){0,2}/gi)){
    const at=m[0].replace(/\//g,'\\').replace(/\.+$/,''),parts=at.split('\\');if(own.some(d=>inside(at,d)))continue
    const made=parts.slice(1).map((_,i)=>parts.slice(0,i+2).join('\\')).find(x=>{try{const s=statSync(x);return s.isDirectory()&&s.birthtimeMs>r.at-60000&&s.birthtimeMs<r.endedAt+60000}catch{return false}});if(made)out.add(made)
  }
  return [...out].slice(0,5)
}
const ask=async(cwd,ok,...args)=>plain(['-C',cwd,...args],'Git could not be asked',60000,ok),has=async(cwd,a,b)=>(await ask(cwd,[0,1,128],'merge-base','--is-ancestor',a,b)).code===0
const there=async(cwd,ref)=>(await ask(cwd,[0,1,128],'rev-parse','--verify','--quiet','--end-of-options',ref+'^{commit}')).out
/** What Git says about the branch of an objective. Reads only. Nothing when there is no work yet, or its project folder is away. */
export async function gitFacts(p,o){
  const {base,head,branch}=o.tree??{};if(!base||!existsSync(p.cwd))return
  const out={commits:0,where:'its branch',gone:[],waste:[],big:[]},made=[...new Set(o.runs.flatMap(r=>[...r.marks??[],r.commit]).filter(Boolean))];if(!head)return made.length?undefined:out
  const tip=await there(p.cwd,'refs/heads/'+branch),up=o.parent&&p.objectives.find(x=>x.id===o.parent),into=o.merged?.into??(up?.merged?.into)
  out.commits=made.length
  if(!await there(p.cwd,head))out.gone.push({key:'head',expected:`The newest commit ${head.slice(0,10)} is in the repository`,happened:'Git does not know it any more.'})
  else{
    // A branch that was deleted after merging is no loss: the project has the work.
    if(tip)for(const c of new Set([...made,head]))if(!await has(p.cwd,c,tip))out.gone.push({key:'commit '+c.slice(0,10),expected:`Commit ${c.slice(0,10)} is in ${branch}`,happened:await there(p.cwd,c)?'It is not in the branch any more. Git still has it, so it can be brought back.':'Git does not know it any more.',lost:'kept'})
    if(o.state==='accepted'&&into){
      const main=await there(p.cwd,'refs/heads/'+into);if(main){if(await has(p.cwd,head,main))out.where=into;else out.gone.push({key:'merge',expected:`The accepted work is in ${into}`,happened:`${into} does not contain it.`+(tip?' Its branch still has it.':''),lost:tip?'kept':'maybe'})}
    }else if(!tip&&o.state!=='accepted')out.gone.push({key:'branch',expected:`The branch ${branch} is there`,happened:'It was deleted. Its commits are still in the repository.',lost:'kept'})
    const names=(await ask(p.cwd,[0],'diff','--name-only','--no-renames','--diff-filter=AM','-z',base,head)).out.split('\0').filter(Boolean),fresh=new Set((await ask(p.cwd,[0],'diff','--name-only','--no-renames','--diff-filter=A','-z',base,head)).out.split('\0').filter(x=>waste.test(x)))
    out.waste=[...fresh];const mine=new Set(names)
    if(mine.size)for(const line of (await ask(p.cwd,[0],'ls-tree','-r','-l','-z',head)).out.split('\0')){const m=/^\d+ blob \S+\s+(\d+)\t([\s\S]+)$/.exec(line);if(m&&m[1]>big&&mine.has(m[2])&&!waste.test(m[2]))out.big.push({file:m[2],size:+m[1]})}
  }
  return out
}
/** Brings the kept findings up to date with what a look found. Returns whether anything changed. */
export function merge(kept,{p,o},{found,done},now=Date.now()){
  let changed=false
  for(const x of found){const old=kept.find(y=>y.id===x.id);if(!old){kept.push({...x,project:p.id,objective:o.id,at:x.at??now,found:now});changed=true;continue}
    // It came back after it was solved, or there is more of it than he saw.
    if(old.gone||old.happened!==x.happened){if(old.gone||!/^\d/.test(x.happened)||parseInt(x.happened)>parseInt(old.happened))delete old.seen;delete old.gone;Object.assign(old,{happened:x.happened,files:x.files,lost:x.lost});changed=true}}
  for(const y of kept)if(y.objective===o.id&&!y.gone&&done.has(y.check)&&!found.some(x=>x.id===y.id)){y.gone=now;changed=true}
  return changed
}
/** Starts the looks. db: the board. save: keeps it. folders: where session logs are. */
export function auditor({db,save,folders,version,named:told=()=>false,log=()=>{},scan}){
  const facts=new Map(),ran={at:0,looked:0};let busy=false,closed=false,child
  scan??=async sids=>{const run=exec(process.execPath,[fileURLToPath(new URL('./audit-scan.mjs',import.meta.url)),JSON.stringify(folders()),JSON.stringify(sids)],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,timeout:300000,maxBuffer:8*1024*1024});child=run.child;try{return JSON.parse((await run).stdout)}finally{child=undefined}}
  const all=()=>db().projects.flatMap(p=>p.objectives.filter(o=>recent(p,o)).map(o=>({p,o}))),keyOf=(p,o)=>[o.tree?.head,o.state,o.merged?.at,p.objectives.find(x=>x.id===o.parent)?.merged?.at].join()
  const tried=new Map(),box=()=>db().audit??={found:[]}
  async function tick(){
    if(busy||closed||db().stopped)return;busy=true
    try{
      let changed=false;const list=all()
      // A session that went on after it was read is read again.
      const open=list.flatMap(({o})=>o.runs.filter(r=>ended(r)&&(r.saw?.at??0)<r.endedAt&&(tried.get(r.sid)??0)<Date.now()-3600000)).sort((a,b)=>b.endedAt-a.endedAt).slice(0,30)
      if(open.length){const at=Date.now(),got=await scan(open.map(r=>r.sid));if(closed)return;for(const r of open){tried.set(r.sid,at);const x=got[r.sid];if(x?.tools?.length&&told(r.host||'',x.tools,r.endedAt))changed=true;if(x?.models.length){r.saw={at:Math.max(at,r.endedAt),models:x.models,access:x.access};changed=true}}}
      let n=0;for(const {p,o} of list){
        const key=keyOf(p,o);if(facts.get(o.id)?.key===key||n>=10)continue
        n++;try{facts.set(o.id,{key,git:await gitFacts(p,o)})}catch(e){facts.set(o.id,{key,failed:true});log('The audit could not look at '+o.key+': '+(e?.message??e))}
        if(closed)return
      }
      const kept=box().found,wide=trusted(db())
      for(const {p,o} of list)if(merge(kept,{p,o},look(p,o,facts.get(o.id)?.git,wide)))changed=true
      const known=new Set(db().projects.flatMap(p=>p.objectives.map(o=>o.id))),old=Date.now()-30*day,left=kept.filter(x=>known.has(x.objective)&&!(x.gone<old)&&!(x.seen<old)).slice(-300)
      if(left.length!==kept.length){db().audit.found=left;changed=true}
      Object.assign(ran,{at:Date.now(),looked:list.length});if(changed)save()
    }finally{busy=false}
  }
  return {tick,
    /** For the page: what every objective did, newest first. */
    view(){
      const open=trusted(db())
      const list=all().filter(({o})=>o.runs.some(r=>r.endedAt)).map(({p,o})=>({project:p.id,objective:o.id,at:Math.max(...o.runs.map(r=>r.endedAt??r.at)),facts:look(p,o,facts.get(o.id)?.git,open).facts})).sort((a,b)=>b.at-a.at)
      return {ran,version,rows:list,checks:checks.map(c=>({...c,open:(db().audit?.found??[]).filter(x=>x.check===c.id&&!x.gone&&!x.seen).length}))}
    },
    /** He has looked at it. ids: which ones. */
    seen(ids,on=true){const list=box().found;for(const x of list)if(ids.includes(x.id)){if(on)x.seen=Date.now();else delete x.seen}save()},
    close(){closed=true;child?.kill()}}
}