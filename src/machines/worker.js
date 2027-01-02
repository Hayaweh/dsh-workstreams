import {kept,putKept,fileOf} from './keep.js'
import {put} from '../store.js'
import {existsSync,mkdirSync,readFileSync,copyFileSync,readdirSync,rmSync,statSync,realpathSync,writeFileSync} from 'node:fs'
import {join,basename,resolve,relative,isAbsolute} from 'node:path'
import {randomUUID as uid} from 'node:crypto'
import os from 'node:os'
import {workspace,save as commitWork,preflight,unchanged,controllable,folder,git} from '../engine/isolation.js'
import {dial,line,speaks,hears,Away} from './wire.js'
import {facts,room} from './facts.js'
import {surroundings} from './match.js'
import {borrowed,via,named} from './models.js'
import {player} from './clips.js'
import {ok,tip,known,has,pack,unpack,large,lacking,largeAt,keepLarge,repository,bringTo,setAside,snapshot,tidyIn,clearFile} from './copy.js'

// This computer working for another one: it calls the main computer, runs the sessions it is given in their own copy of the
// project, and sends back what they made. It decides nothing about the work. The main computer never connects to it.
const names=['state','wait','events','projections','cancel','prompt'],shaped=/^[a-f0-9-]{36}$/
export const readCode=s=>{
  try{const x=JSON.parse(Buffer.from(String(s).trim().replace(/^ws1\./,''),'base64url').toString('utf8'));if(Array.isArray(x.a)&&x.a.length&&x.a.length<=12&&x.a.every(y=>/^[\w.:-]{1,253}$/.test(y))&&Number.isInteger(x.p)&&/^[\w-]{8,64}$/.test(x.i)&&/^[\w-]{43}$/.test(x.k))return x}catch{}
  throw new RangeError('This is not a code from Workstreams. Copy all of it from the main computer.')
}
export function worker(ctx,{dir,home,version,secrets,prompts=()=>new Map(),tests={of(){},job(){},stop(){},quiet(){}},sessions=join(os.homedir(),'.dsh','sessions'),step=2000,look=1000,talk={speaks,hears},update,kit,started=()=>{},log=()=>{}}){
  const file=join(dir,'worker.json'),into=join(dir,'worker-files'),api=ctx.sessionController
  let cfg={},closed=false,link,state='off',error='',since=0,turn=0,own,asked=''
  try{cfg=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')log('The worker settings could not be read')}
  cfg.jobs??={};cfg.trees??={};cfg.models??={}
  const save=()=>{if(closed)return;put(file,JSON.stringify(cfg))}
  const root=()=>join(home(),'w-'+cfg.main.id.slice(0,4)),repo=project=>{ok(shaped.test(project),'Unknown project');return join(root(),'.repos',project.slice(0,8))}
  const job=sid=>{const j=Object.hasOwn(cfg.jobs,sid)&&cfg.jobs[sid];if(!j){const e=Error('Unknown session');e.code='session/not-found';throw e}return j}
  const tree=oid=>{const t=Object.hasOwn(cfg.trees,oid)&&cfg.trees[oid];ok(t,'This computer has no copy of that objective');return t}
  const open=async sid=>{await api.resolveAgent(sid);return ctx.agents.get(sid)}
  async function idle(sid){const s=await api.state({sessionId:sid},AbortSignal.timeout(5000)).catch(()=>undefined);return !s||!s.running&&!s.pendingInput?.length}
  const used=async oid=>{for(const [sid,j] of Object.entries(cfg.jobs))if(j.oid===oid&&!await idle(sid))return true;return false}
  // The models of the main computer, see models.js.
  let waiting=[],given,provided=''
  const contact=async signal=>{while(!(state==='on'&&link.open())){if(closed||!cfg.id)throw Error('This computer no longer works for the main one');await new Promise((go,no)=>{waiting.push(go);signal?.addEventListener('abort',()=>no(signal.reason),{once:true})})}return link}
  const loan=borrowed({known:()=>cfg.models,live:()=>Object.values(cfg.jobs).filter(j=>!j.over&&j.model).map(j=>j.model),link:contact,picture:ref=>ctx.get('attachments').imageHostPath(ref),file:ref=>ctx.llm.fileRequestText(ref)})
  function offer(){const routes=loan.routes(),text=routes.join();if(text===provided)return;if(!routes.length)given?.();else if(given)given.replace(routes);else given=ctx.llm.registerAdapter(routes,loan.adapter);if(!routes.length)given=undefined;provided=text}
  // A recording goes to the main computer, which opens it for the model.
  const clips=player(ctx,{offer:()=>cfg.clips,mine:sid=>Object.hasOwn(cfg.jobs,sid)&&!cfg.jobs[sid].over,log,async send({sid,name,args,data},signal){
    const l=await contact(signal),at=join(dir,'worker-'+uid()+'.clip');signal?.throwIfAborted();writeFileSync(at,data,{mode:0o600})
    try{return await new Promise((go,no)=>{signal?.addEventListener('abort',()=>no(signal.reason),{once:true});l.file(at,{op:'clip',sid,name,args}).then(go,no)})}finally{clearFile(at)}
  }})
  const take=(sid,{provider,model},info)=>{cfg.models[provider+'/'+model]=info;cfg.jobs[sid].model={provider,model};save();offer()}
  let renewing='',flaw=''
  const about=async()=>({name:os.hostname(),version,...talk,marks:true,files:true,keeps:true,clips:true,updates:!!update,suites:cfg.suites??tests.most?.()??1,exact:true,recipes:true,facts:{...own??=await facts(home()),toolsAt:join(home(),'tools'),...(kit?.list()?{tools:kit.list()}:{}),...(kit?.folders?{folders:kit.folders()}:{})},...(kit?{tools:true,jobs:kit.jobs(),...(kit.looked?.()?{looked:kit.looked()}:{})}:{}),paused:!!cfg.paused,full:!!cfg.full,...(renewing?{updating:renewing}:{}),...(flaw||update?.failed()?{trouble:flaw||update.failed()}:{})})
  const tell=async()=>{if(state==='on'||state==='old')await about().then(me=>link.call('about',me)).catch(()=>{})}
  // The main computer asks for its own version here. Sessions end first, but not those that wait because the versions do not fit.
  async function renew(sha){
    try{
      for(let calm=0;calm<2;){
        await sleep(look*5);if(closed)return
        let free=true;if(state!=='old')for(const [sid,j] of Object.entries(cfg.jobs))if(!j.over&&!await idle(sid))free=false
        calm=free?calm+1:0
      }
      await update.install(sha)
    }catch(e){flaw=e instanceof RangeError?e.message:'The update could not be installed there.'}finally{renewing='';tell()}
  }
  // Removes the copy of an objective that the main computer has finished. Work that never got there is kept as a commit.
  async function clear(oid){
    const t=cfg.trees[oid],at=repo(t.project);if(await used(oid))return
    if(existsSync(t.tree.cwd)){
      await setAside(t.tree.cwd,t.key)
      rmSync(t.tree.cwd,{recursive:true,force:true,maxRetries:5,retryDelay:200})
    }
    await git(at,'worktree','prune');const last=await tip(at,'refs/heads/'+t.tree.branch)
    if(last){if(last!==t.back&&last!==t.got)await git(at,'update-ref',`refs/workstreams/kept/${t.key}-${Date.now()}`,last);await git(at,'update-ref','-d','refs/heads/'+t.tree.branch)}
    delete cfg.trees[oid];save()
  }
  // What the main computer still wants. A session it gave up meanwhile stops here too.
  async function keep({sids,trees,suites,clips:tool}){
    if(JSON.stringify(tool)!==JSON.stringify(cfg.clips)){if(tool)cfg.clips=tool;else delete cfg.clips;save();clips.look()}
    if(Number.isInteger(suites)&&suites>=1&&suites<=8&&suites!==cfg.suites){cfg.suites=suites;save();tell()}
    for(const [sid,j] of Object.entries(cfg.jobs))if(!sids.includes(sid)&&!j.over&&Date.now()-j.at>120000){
      tests.quiet(sid);if(!await idle(sid))await api.cancel({sessionId:sid}).catch(()=>{});else{j.over=Date.now();save()}
    }
    for(const oid of Object.keys(cfg.trees))if(!trees.includes(oid))await clear(oid).catch(()=>{})
    for(const [sid,j] of Object.entries(cfg.jobs))if(j.over&&Date.now()-j.over>30*86400000&&!cfg.trees[j.oid]){delete cfg.jobs[sid];save()}
  }
  const known1={
    about,keep,
    async tools({needs,recipes,forget,look,remove}){ok(kit,'It cannot install tools');if(recipes)kit.learn(recipes);if(remove){await kit.remove(String(remove));await tell()}if(look){await kit.refresh();await tell()}if(forget)kit.forget(forget);if(needs)kit.install(needs);return true},
    async update({sha,version:to}){
      ok(update,'It cannot update itself');ok(!renewing,'It is being updated already');ok(/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(sha),'Unexpected version');renewing=String(to).slice(0,40);flaw=''
      try{await update.pick(sha)}catch(e){renewing='';throw e}
      tell();renew(sha);return true
    },
    async want({project,refs,lfs,setup}){
      await folder(root());const at=await repository(repo(project),setup??{});let whole=true
      for(const s of Object.values(refs))if(!await has(at,s))whole=false
      return {whole,have:whole?[]:await known(at),lacking:await lacking(at,lfs)}
    },
    async place({oid,key,project,name,refs,branch}){
      ok(shaped.test(oid)&&/^[A-Z][A-Z0-9]{1,5}-[1-9]\d{0,5}$/.test(key)&&branch==='workstreams/'+key,'Unexpected objective');ok(!await used(oid),'A session still works on this here')
      const at=repo(project),head=refs['refs/heads/'+branch];let t=cfg.trees[oid]
      for(const [ref,s] of Object.entries(refs)){
        if(ref==='refs/heads/'+branch)continue
        if(ref==='HEAD'){await git(at,'update-ref','refs/workstreams/project',s);continue}
        ok(/^refs\/heads\/workstreams\/[\w-]+$/.test(ref),'Unexpected branch name')
        const other=Object.values(cfg.trees).find(x=>x.project===project&&'refs/heads/'+x.tree.branch===ref&&existsSync(x.tree.cwd))
        if(other)await bringTo(other.tree.cwd,s,other.key);else await git(at,'update-ref',ref,s)
      }
      if(t&&!existsSync(t.tree.cwd)){await clear(oid);t=undefined}
      if(t)await bringTo(t.tree.cwd,head,key)
      else{
        const start='in/'+key,o={id:oid,key,runs:[]};await git(at,'update-ref','refs/heads/'+start,head)
        if(await tip(at,'refs/heads/'+branch)){await git(at,'update-ref',`refs/workstreams/kept/${key}-${Date.now()}`,'refs/heads/'+branch);await git(at,'update-ref','-d','refs/heads/'+branch)}
        await workspace({cwd:at},o,()=>{},root(),{tree:{branch:start}});await git(at,'update-ref','-d','refs/heads/'+start)
        ok(await controllable(o.tree.cwd)!==false,'DSH needs full control of the folder '+root()+' on '+os.hostname()+'. Give your Windows account "Full control" there.')
        t=cfg.trees[oid]={project,key,name:String(name).slice(0,120),tree:o.tree}
      }
      t.got=head;save();await tidyIn(at);return {cwd:t.tree.cwd}
    },
    async begin({oid,scope,selection,info,title,role,suite,needs,agreed}){
      const t=tree(oid);ok(!cfg.paused,os.hostname()+' is paused');ok(!renewing,os.hostname()+' is being updated');ok(scope!=='full access'||cfg.full,os.hostname()+' does not allow full access');ok(!await used(oid),'A session still works on this here')
      const at=await ctx.workspaceRegistry.create(repo(t.project),t.name),{sessionId:sid}=await api.create({workspaceId:at.id})
      cfg.jobs[sid]={oid,role:String(role).slice(0,80),cwd:t.tree.cwd,suite:!!suite,...(scope==='full access'?{free:true}:{}),needs:(Array.isArray(needs)?needs:[]).filter(x=>typeof x==='string').slice(0,60),...(agreed&&typeof agreed==='object'?{agreed}:{}),at:Date.now()};take(sid,selection,info)
      const agent=await open(sid);if(!agent)throw Error('DSH did not open the session')
      clips.equip(agent);started(sid)
      await ctx.workingDirectory.set(agent,t.tree.cwd);try{ctx.get('sessionTitle')?.rename(agent.session,String(title).slice(0,200))}catch{ /* DSH then picks a title. */ }
      await agent.model.select(via(selection));return {sid,cwd:t.tree.cwd,...await preflight(ctx,sid,scope,t.tree.cwd)}
    },
    async api({name,args,ms}){
      ok(names.includes(name),'Unknown request');const sid=args?.sessionId??args?.address?.sessionId;job(sid)
      const v=await api[name](args,AbortSignal.timeout(Math.min(Number(ms)||5000,60000)));return {v:named(v),...(name==='state'||name==='wait'?{testing:tests.of(sid),job:tests.job(sid)}:{})}
    },
    async ready({sid,cwd,access,selection,info}){job(sid);take(sid,selection,info);const agent=await open(sid);if(!agent)return false;clips.equip(agent);unchanged(ctx,{sid,cwd,access});await ctx.agents.get(sid).model.select(via(selection));return true},
    async collect({sid,oid,since,task,access}){
      const t=tree(oid),j=job(sid),at=repo(t.project),o={id:oid,key:t.key,tree:t.tree,runs:[],items:[{task:String(task??'')}]}
      await commitWork({cwd:at},o,{index:0,sid,role:j.role,access});const head=await tip(t.tree.cwd,'HEAD');save()
      if(head!==since){
        await send(t,head,[since],{});t.back=head;save()
      }
      return {head}
    },
    // A file that a report names, for the owner to look at. Only from the work here or a folder for temporary files, also behind links.
    async file({oid,path,ticket}){
      const t=tree(oid),real=x=>{try{return realpathSync.native(x)}catch{}};ok(typeof path==='string'&&path&&!path.includes('\0'),'This is not a path')
      const at=real(resolve(t.tree.cwd,path));if(!at)return {}
      ok([t.tree.cwd,root(),os.tmpdir()].map(real).some(d=>d&&(x=>!x.startsWith('..')&&!isAbsolute(x))(relative(d,at))),'Only files of the work on that computer can be opened from here')
      const x=statSync(at);if(!x.isFile())return {folder:true};ok(x.size<=1073741824,'This file is larger than 1 GB. Open it on that computer.')
      await link.file(at,{op:'shown',ticket,name:basename(at)});return {}
    },
    // What the steps kept here, and those of it that the main computer lacks.
    kept:async({oid})=>kept(tree(oid).tree.cwd),
    async keptSend({oid,ticket,names}){const {cwd}=tree(oid).tree;for(const n of names){const f=await fileOf(cwd,n);if(f)await link.file(f,{op:'kept',ticket,name:n})}return true},
    // What a session has so far, for the case that this computer never comes back. have: commits of the main computer, first the one the step began with.
    async mark({sid,oid,have}){
      const t=tree(oid),at=repo(t.project);job(sid);const x=await snapshot(t.tree.cwd,join(dir,'worker-'+uid()+'.index')),was=t.mark
      if(x.head===have[0])return {}
      if(was&&was.tree===x.tree&&was.parent===x.parent&&await has(at,was.head))x.head=was.head
      if(have.includes(x.head))return {head:x.head}
      const ref='refs/heads/kept/'+t.key;await git(at,'update-ref',ref,x.head)
      try{await send(t,x.head,have,{op:'mark',sid,ref})}finally{await git(at,'update-ref','-d',ref)}
      t.mark=x;save();return {head:x.head}
    },
    // Its log holds what it cost and how long its tests took.
    async log({sid}){
      job(sid);for(const p of readdirSync(sessions))for(const n of ['session.v4.jsonl.zstd','session.jsonl.zstd']){const at=join(sessions,p,sid,n);if(existsSync(at)){const copy=join(dir,'worker-'+uid()+'.log');copyFileSync(at,copy);try{await link.file(copy,{op:'log',sid,name:n})}finally{clearFile(copy)}return true}}
      return false
    },
    stop({sid,quiet}){job(sid);(quiet?tests.quiet:tests.stop)(sid)},
    answer({id,v}){const x=prompts().get(id);ok(x&&Object.hasOwn(cfg.jobs,x.sid),'This was already answered, or the session no longer waits for it');return x.answer(v)},
    async archive({sids}){for(const sid of sids)if(Object.hasOwn(cfg.jobs,sid))await ctx.workspaceRegistry.archiveSession(sid).catch(()=>{})}
  }
  const on=Object.fromEntries(Object.entries(known1).map(([k,f])=>[k,k==='about'||k==='update'?f:x=>{fit();return f(x)}]))
  function fit(){if(state==='old')throw new Away('The versions do not fit.')}
  // Sends commits of an objective to the main computer, with the large files they need.
  async function send(t,head,have,to){
    const at=repo(t.project),list=await link.call('lacking',{project:t.project,list:await large(t.tree.cwd,head,have[0])});for(const x of list){const path=await largeAt(at,x);if(path)await link.file(path,{op:'large',project:t.project,x})}
    const out=join(dir,'worker-'+uid()+'.bundle'),ref=to.ref??'refs/heads/'+t.tree.branch;try{const refs=await pack(at,out,{[ref]:head},have);await link.file(out,{op:'bundle',project:t.project,...to,refs})}finally{clearFile(out)}
  }
  async function got(path,{op,project,refs,x,id,name,oid,at:when}){
    fit()
    if(op==='bundle')return void await unpack(repo(project),path,refs)
    if(op==='large')return void await keepLarge(repo(project),x,path)
    if(op==='kept')return void await putKept(tree(oid).tree.cwd,name,path,when)
    ok(op==='paper'&&/^[\w-]{1,64}$/.test(id)&&typeof name==='string'&&name===basename(name)&&!/[\\/:]/.test(name)&&!/^\.+$/.test(name),'Unexpected file')
    const at=join(into,id);mkdirSync(at,{recursive:true,mode:0o700});copyFileSync(path,join(at,name));return join(at,name)
  }
  const cards=()=>[...prompts().values()].filter(x=>Object.hasOwn(cfg.jobs,x.sid)&&!x.kept).map(({answer,...x})=>x)
  function show(){const list=cards(),text=JSON.stringify(list);if(state!=='on'||text===asked)return;asked=text;link.call('asks',list).catch(()=>{asked=''})}
  const sleep=ms=>new Promise(go=>{const t=setTimeout(go,ms);t.unref?.()})
  async function run(){
    const mine=++turn;let fails=0;while(!closed&&cfg.id&&mine===turn){
      state='trying'
      try{
        const key=await secrets.get();if(!key){error='The key of this computer is gone. Connect it again with a new code.';state='off';return}
        const socket=await dial({addresses:[...new Set([cfg.last,...cfg.addresses].filter(Boolean))],port:cfg.port,name:cfg.id,key});if(closed||mine!==turn)return socket.destroy()
        cfg.last=socket.remoteAddress?.replace(/^::ffff:/,'')??cfg.last
        await new Promise((done,no)=>{
          link=line(socket,{on,got,into:join(dir,'worker-in'),ended(){state='trying';since=Date.now();done()}})
          about().then(me=>link.call('hello',me,30000)).then(async said=>{error=said.refused??'';since=Date.now();fails=0;asked='';if(said.refused){state='old';return}state='on';for(const go of waiting.splice(0))go();if(cfg.main.name!==said.name){cfg.main.name=said.name;save()}await keep(said);show()}).catch(e=>{link.close();no(e)})
        })
      }catch(e){
        if(!since)since=Date.now()
        error=/BAD_RECORD_MAC|DECRYPT|ALERT|HANDSHAKE|ECONNRESET/i.test(e.code+e.message)?'The main computer refused this one. It may have been removed there.':/ECONNREFUSED/.test(e.code)?'Workstreams does not answer on the main computer. It may be off there, or this computer was removed from its list.':'The main computer cannot be reached.'
      }
      if(!closed&&mine===turn)await sleep(Math.min(30000,step*2**Math.min(5,fails++)))
    }
  }
  const watch=setInterval(show,look),fresh=setInterval(()=>{own=undefined;if(cfg.id)kit?.refresh();tell()},600000)
  const gauge=setInterval(()=>{if(cfg.id&&own)room(home()).then(x=>{if(own&&x.disk!==own.disk){own={...own,...x};tell()}})},60000);watch.unref?.();fresh.unref?.();gauge.unref?.()
  offer();if(cfg.id)run()
  return {
    tell,
    /** What the commands of a session get. */
    env:sid=>{const j=Object.hasOwn(cfg.jobs,sid)&&cfg.jobs[sid];return j&&kit?{...surroundings(j.needs??[],kit.list()??[],false,j.agreed),WORKSTREAMS_TOOLS:join(home(),'tools')}:undefined},
    find:s=>{const j=Object.hasOwn(cfg.jobs,s.id)&&cfg.jobs[s.id];return j?{tree:j.cwd,worker:true}:undefined},
    live:sid=>{const j=Object.hasOwn(cfg.jobs,sid)&&cfg.jobs[sid];return j&&!j.over?j:undefined},
    /** How many full test runs the main computer allows here at once. Nothing if it never said so. */
    suites:()=>cfg.id?cfg.suites:undefined,
    view:()=>cfg.id?{main:cfg.main.name,state,since,error,paused:!!cfg.paused,full:!!cfg.full,...(cfg.suites?{suites:cfg.suites}:{}),running:Object.values(cfg.jobs).filter(j=>!j.over).length}:undefined,
    async join(code){
      ok(!cfg.id,'This computer already works for '+cfg.main?.name+'. Disconnect it first.');const c=readCode(code);let socket
      try{socket=await dial({addresses:c.a,port:c.p,name:'pair:'+c.i,key:c.k})}catch{throw new RangeError('The main computer cannot be reached, or the code has expired. Check that both are on the same network, for example Tailscale, and that its firewall lets DeepSeek Harness in.')}
      const l=line(socket,{});try{const x=await l.call('pair',{name:os.hostname(),version});await secrets.set(x.key);const used=socket.remoteAddress?.replace(/^::ffff:/,'');Object.assign(cfg,{id:x.id,main:{id:x.main,name:x.name},addresses:c.a,port:c.p,last:used,jobs:{},trees:{},models:{}});save()}finally{l.close()}
      since=0;error='';run()
    },
    async leave(){
      for(const [sid,j] of Object.entries(cfg.jobs))if(!j.over){tests.quiet(sid);await api.cancel({sessionId:sid}).catch(()=>{})}
      turn++;link?.close();await secrets.unset().catch(()=>{});cfg={jobs:{},trees:{},models:{}};save();offer();for(const go of waiting.splice(0))go();state='off';error='';since=0
    },
    set(x){
      for(const k of ['paused','full'])if(x[k]!==undefined){ok(typeof x[k]==='boolean','Choose on or off');if(x[k])cfg[k]=true;else delete cfg[k]}
      save();tell()
    },
    close(){closed=true;for(const go of waiting.splice(0))go();clearInterval(watch);clearInterval(fresh);clearInterval(gauge);clips.close();link?.close()}
  }
}
