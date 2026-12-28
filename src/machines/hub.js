import {readdirSync,mkdirSync,copyFileSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID as uid,randomBytes} from 'node:crypto'
import os from 'node:os'
import {listen,line,fits,Away} from './wire.js'
import {compare} from '../changelog.js'
import {facts,words,lacks} from './facts.js'
import {lender} from './models.js'
import {readFileSync} from 'node:fs'
import {ok,tip,pack,unpack,adopt,large,lacking,largeAt,keepLarge,setupOf,tidyIn,clearFile} from './copy.js'

// The main computer's side: which computers work for it, what runs there, and what comes back. The board stays here.
// db.machines=[{id,name,limit,off,tags}]. Keys are never on the board, because the page gets all of that.
export const usualPort=47821
const minutes=10
/** Addresses of this computer that others may reach, Tailscale first. */
export function addresses(all=os.networkInterfaces()){
  const list=Object.values(all).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.')).map(x=>x.address),tail=a=>{const [x,y]=a.split('.').map(Number);return x===100&&y>=64&&y<128}
  return [...list.filter(tail),...list.filter(a=>!tail(a))].slice(0,8)
}
export function hub({ctx,dir,db,save,version,secrets,prompts=()=>new Map(),over=()=>{},sha=async()=>{throw new RangeError('This copy cannot tell its version')},papers=join(dir,'files'),network=addresses,bind,every=60000,now=Date.now}){
  const lines=new Map(),pairs=new Map(),kits=new Map(),homeward=new Map(),sending=new Map();let keys,server,trouble='',closed=false,mine,changed=()=>{}
  const list=()=>db().machines??[],find=id=>list().find(m=>m.id===id),name=id=>find(id)?.name??'the other computer'
  const project=id=>{const p=db().projects.find(x=>x.id===id);ok(p,'Unknown project');return p}
  const at=id=>{const l=lines.get(id);if(old(l))throw new Away(`Workstreams on ${name(id)} does not fit the version here.`);if(!l?.hello){if(!find(id)){const e=Error('This computer was removed');e.code='session/not-found';throw e}throw new Away('No contact with '+name(id)+'.')}return l}
  const call=(id,...a)=>{try{return at(id).line.call(...a)}catch(e){return Promise.reject(e)}}
  const steps=()=>db().projects.flatMap(p=>p.objectives.map(o=>({p,o})))
  // What a computer still has to know: its live sessions, and the objectives whose copy may be needed again.
  const wanted=id=>({sids:steps().filter(({o})=>o.live?.host===id).map(({o})=>o.live.sid),trees:steps().filter(({o})=>o.tree&&!o.tree.removed&&o.state!=='accepted').map(({o})=>o.id)})
  const old=l=>!!l?.hello&&!fits(l.hello)
  function start(){
    if(server||closed||!keys||!list().length&&!pairs.size)return
    if(!/^The key/.test(trouble))trouble='';server=listen({port:db().network?.port??usualPort,address:bind,key:n=>n.startsWith('pair:')?pairs.get(n.slice(5))?.key:Object.hasOwn(keys,n)&&find(n)?keys[n]:undefined,met,failed(e){trouble=e.code==='EADDRINUSE'?'Another program already uses this port. Choose another one.':'Other computers cannot connect: '+e.code;server?.close();server=undefined;if(list().length)setTimeout(start,5000).unref?.();changed()}})
  }
  function stop(){server?.close();server=undefined}
  function met(id,socket){
    if(id.startsWith('pair:'))return pairing(id.slice(5),socket)
    lines.get(id)?.line.close()
    const l={since:now(),info:new Map(),papers:new Map()}
    // It may use a model only while a session of the board runs there with it.
    l.loan=lender({ctx,allowed:(provider,model)=>steps().some(({o})=>o.live?.host===id&&o.live.selection.provider===provider&&o.live.selection.model===model)})
    l.line=line(socket,{flows:{async* model(x,signal){
      // An older worker asks again at once.
      if(old(l)){await new Promise(go=>setTimeout(go,5000));throw new Away('The versions do not fit.')}yield* l.loan.stream(x,signal)
    }},into:join(dir,'machine-in'),got:(path,about)=>{at(id);return arrived(id,path,about)},ended(){if(lines.get(id)===l){lines.delete(id);gone.set(id,now());changed()}},on:{
      hello(x){l.hello=x;gone.delete(id);changed();return {name:os.hostname(),...(old(l)?{refused:`Workstreams ${x.version} runs here and ${version} on the main computer. Update the older one.`}:{}),...wanted(id)}},
      about(x){l.hello=x;changed()},
      asks:x=>{at(id);return questions(id,l,x)},
      pictures:ids=>{at(id);return l.loan.lacking(ids)},
      lacking:({project:p,list})=>at(id)&&lacking(project(p).cwd,list)
    }});lines.set(id,l)
  }
  const gone=new Map()
  async function pairing(id,socket){
    const pair=pairs.get(id),l=line(socket,{on:{async pair({name}){
      ok(pair&&pairs.get(id)===pair&&!pair.used,'This code has expired');pair.used=true
      const m={id:uid(),name:unique(String(name||'Computer').slice(0,60)),limit:2,at:now()},key=randomBytes(32).toString('base64url');keys[m.id]=key;await secrets.set(JSON.stringify(keys))
      db().machines=[...list(),m];db().mainId??=uid();pairs.delete(id);save();changed();return {id:m.id,key,main:db().mainId,name:os.hostname()}
    }}})
    setTimeout(()=>l.close(),20000).unref?.()
  }
  function unique(s,own){let n=1,t=s;while(list().some(m=>m!==own&&m.name.toLowerCase()===t.toLowerCase())||t.toLowerCase()===os.hostname().toLowerCase())t=s+' '+ ++n;return t}
  async function arrived(id,path,{op,project:p,refs,x,sid,name:n,id:picture,mediaType}){
    if(op==='picture')return void await lines.get(id).loan.picture(picture,{data:readFileSync(path),mediaType,name:n})
    if(op==='bundle'){const [[ref,head]]=Object.entries(refs);ok(steps().some(({p:q,o})=>q.id===p&&o.live?.host===id&&'refs/heads/'+o.tree?.branch===ref),'Nobody waits for this');return void await unpack(project(p).cwd,path,{[ref]:head})}
    if(op==='large')return void await keepLarge(project(p).cwd,x,path)
    ok(op==='log'&&/^[\w-]{1,100}$/.test(sid)&&['session.v4.jsonl.zstd','session.jsonl.zstd'].includes(n)&&steps().some(({o})=>o.runs.some(r=>r.sid===sid&&r.host===id)),'Unexpected file')
    const to=join(dir,'machines',id,sid);mkdirSync(to,{recursive:true,mode:0o700});copyFileSync(path,join(to,n))
    // Its folder there means nothing here, so its costs are counted for the objective's own worktree.
    writeFileSync(join(to,'cwd.txt'),steps().find(({o})=>o.runs.some(r=>r.sid===sid)).o.tree.cwd)
  }
  // Questions of sessions there are shown and answered here like any other.
  function questions(id,l,x){
    const open=prompts();ok(Array.isArray(x)&&x.length<200,'Unexpected questions')
    for(const q of x)if(!open.has(q.id)&&steps().some(({o})=>o.live?.sid===q.sid&&o.live.host===id)){
      open.set(q.id,{...q,host:id,answer(v){at(id);if(!open.delete(q.id))return false;over(q.sid,q.id);reach(id,v).then(v=>call(id,'answer',{id:q.id,v},30000)).catch(()=>{});return true}})
    }
    for(const [k,q] of open)if(q.host===id&&!x.some(y=>y.id===k)){open.delete(k);over(q.sid,k)}
  }
  // Files of the owner that a text names are sent along, and the text then names them as they are called there.
  function attached(text){
    const out=[];let dirs=[];try{dirs=readdirSync(papers)}catch{ /* No files yet. */ }
    for(const id of dirs)if(text.includes(id))for(const n of readdirSync(join(papers,id))){const path=join(papers,id,n);if(text.includes(path))out.push({id,name:n,path})}
    return out.sort((a,b)=>b.path.length-a.path.length)
  }
  async function reach(id,x,r){
    if(typeof x==='string'){
      let s=x;for(const f of attached(x)){const l=at(id),key=f.path+statSync(f.path).mtimeMs;let to=l.papers.get(key);if(!to){to=await l.line.file(f.path,{op:'paper',id:f.id,name:f.name});l.papers.set(key,to)}s=s.replaceAll(f.path,to)}
      if(r?.here)for(const f of [x=>x,x=>JSON.stringify(x).slice(1,-1),x=>x.replaceAll('\\','/')])s=s.replaceAll(f(r.here),f(r.cwd))
      return s
    }
    if(Array.isArray(x))return Promise.all(x.map(y=>reach(id,y,r)))
    if(x&&typeof x==='object'){const out={};for(const [k,v] of Object.entries(x))out[k]=await reach(id,v,r);return out}
    return x
  }
  /** Gets an objective's code to another computer. Runs beside everything else, so the caller asks again. */
  function prepare(id,p,o,m){
    const l=at(id),was=kits.get(o.id)
    const same=was&&was.id===id&&was.line===l
    if(same&&!(was.state==='busy'))kits.delete(o.id)
    if(same)return was
    const kit={id,line:l,state:'busy',note:`Checking what ${name(id)} needs.`};kits.set(o.id,kit)
    ;(async()=>{
      const mineRef='refs/heads/'+o.tree.branch,refs={[mineRef]:await tip(o.tree.cwd,'HEAD')},project=await tip(p.cwd,'HEAD');if(project)refs.HEAD=project
      ok(!await tip(o.tree.cwd,'HEAD:.gitmodules','blob'),'This project has Git submodules, which cannot go to another computer yet. Turn the other computers off for it on the Machines page.')
      if(m?.tree?.branch)refs['refs/heads/'+m.tree.branch]=await tip(p.cwd,'refs/heads/'+m.tree.branch)
      const want=await l.line.call('want',{project:p.id,refs,lfs:await large(p.cwd,refs[mineRef]),setup:await setupOf(p.cwd)},120000)
      if(!want.whole){
        const file=join(dir,'machine-'+uid()+'.bundle');try{await pack(p.cwd,file,Object.keys(refs),want.have);let shown=0;await l.line.file(file,{op:'bundle',project:p.id,refs},(n,all)=>{const s=Math.floor(n/all*100);if(s!==shown){shown=s;kit.note=`Copying the project to ${name(id)}: ${s}%.`}})}finally{clearFile(file)}
      }
      for(const [i,x] of want.lacking.entries()){const path=await largeAt(p.cwd,x);if(path){kit.note=`Copying large files to ${name(id)}: ${i+1} of ${want.lacking.length}.`;await l.line.file(path,{op:'large',project:p.id,x})}}
      kit.note=`Preparing the worktree on ${name(id)}.`;Object.assign(kit,{head:refs[mineRef],cwd:(await l.line.call('place',{oid:o.id,key:o.key,project:p.id,name:p.name,refs,branch:o.tree.branch},900000)).cwd,state:'ready'})
    })().catch(e=>{kit.state='failed';kit.lost=['machine/away','machine/slow'].includes(e.code);kit.why=e instanceof RangeError?e.message:kit.lost?`The contact with ${name(id)} was lost.`:`The project could not be copied to ${name(id)}.`})
    return kit
  }
  const log=(id,sid)=>{call(id,'log',{sid},600000).catch(()=>{})}
  /** Brings finished work home into the objective's own worktree. undefined while that goes on. */
  function bring(id,p,o,r){
    const job=homeward.get(r.sid);if(job){if(job.state==='busy')return;homeward.delete(r.sid);return job}
    const l=at(id),next={state:'busy'};homeward.set(r.sid,next)
    next.done=(async()=>{
      const since=await tip(o.tree.cwd,'HEAD'),{head}=await l.line.call('collect',{sid:r.sid,oid:o.id,since,task:o.items[r.index]?.task,access:r.access},1800000)
      if(head!==since){await adopt(p,o,head);await tidyIn(p.cwd)}
    })().then(()=>{next.state='home';log(id,r.sid)},e=>{next.state='failed';next.lost=e.code==='machine/away';next.why=e instanceof RangeError?e.message:`The work could not be fetched from ${name(id)}.`})
  }
  function view(){
    return {here:{name:os.hostname(),facts:mine,tags:db().hereTags??[]},network:{port:db().network?.port??usualPort,address:db().network?.address,addresses:network(),trouble},
      list:list().map(m=>{const l=lines.get(m.id),h=l?.hello,gap=h&&compare(h.version,version);return {id:m.id,on:!!h,...(h?{facts:h.facts,paused:h.paused,full:h.full,since:l.since,version:h.version,...(old(l)?{old:h.version}:{}),...(gap<0?{behind:h.updates?'can':'alone'}:gap>0?{ahead:true}:{}),...(h.updating?{updating:h.updating}:{}),...(h.trouble?{trouble:h.trouble}:{})}:{gone:gone.get(m.id)??0,facts:seen.get(m.id)})}}),
      pair:[...pairs.values()].filter(x=>!x.used).map(({code,until})=>({code,until}))[0]}
  }
  const seen={get:id=>find(id)?.facts}
  // Remembered, so that a rule can be checked and shown while the computer is off.
  function learn(){let any=false;for(const m of list()){const h=lines.get(m.id)?.hello;if(h&&JSON.stringify(m.facts)!==JSON.stringify(h.facts)){m.facts=h.facts;any=true}}if(any)save()}
  changed=()=>{if(!closed)learn()}
  const about=s=>ctx.llm.resolveModelInfo(s.provider,s.model,AbortSignal.timeout(15000))
  let round=0;const timer=setInterval(()=>{
    if(++round%10===0)for(const {o} of steps())if(o.live?.host&&!old(lines.get(o.live.host))&&lines.get(o.live.host)?.hello)log(o.live.host,o.live.sid)
    for(const [id,x] of pairs)if(x.until<now())pairs.delete(id)
    for(const [id,l] of lines)if(l.hello&&!old(l))l.line.call('keep',wanted(id),60000).catch(()=>{})
  },every);timer.unref?.()
  const begun=(async()=>{
    // DSH may open its store for secrets later than this.
    while(!keys&&!closed)try{keys=JSON.parse(await secrets.get()||'{}')}catch{await new Promise(go=>setTimeout(go,2000).unref?.())}
    if(list().some(m=>!keys[m.id]))trouble='The key of a computer could not be read. Remove it and add it again.';start();mine=await facts(dir)})()
  return {
    begun,view,find,name,prepare,bring,log,has:id=>!!lines.get(id)?.hello&&!old(lines.get(id)),port:()=>server?.port(),
    /** Why a computer cannot take this step, or nothing. Being full is not a reason here. */
    unfit(m,{rule,scope}){
      const l=lines.get(m.id),no=lacks(rule,m);if(no.length)return 'it is not '+no.join(', ')
      if(!l?.hello)return 'it is not connected';if(old(l))return 'its version of Workstreams does not fit this one';if(l.hello.updating)return 'it is being updated';if(m.off||l.hello.paused)return 'it is paused'
      if(scope==='full access'&&!l.hello.full)return 'it does not allow full access'
    },
    hereLacks:rule=>lacks(rule,{name:os.hostname(),facts:mine,tags:db().hereTags}),
    begin:async(id,x)=>call(id,'begin',{...x,info:await about(x.selection)},30000),
    async api(id,method,args,ms=method==='events'?8000:3500){
      const l=at(id),out=await l.line.call('api',{name:method,args,ms},ms+500),sid=args.sessionId??args.address?.sessionId
      if('testing' in out||'job' in out||method==='state'||method==='wait')l.info.set(sid,{testing:out.testing,job:out.job});return out.v
    },
    ready:async(id,r)=>call(id,'ready',{sid:r.sid,cwd:r.cwd,access:r.access,selection:r.selection,info:await about(r.selection)},20000),
    // A long file must not hold up the engine: it goes on beside it, and busy() tells so.
    async prompt(id,r,{requestId,mode,text}){
      const key=r.sid+requestId;let go=sending.get(key)
      if(!go){go=reach(id,text,r).then(said=>call(id,'api',{name:'prompt',args:{sessionId:r.sid,requestId,mode,content:[{type:'text',text:said}]},ms:10000},13000)).finally(()=>sending.delete(key));sending.set(key,go);go.catch(()=>{})}
      let t;try{return await Promise.race([go,new Promise((_,no)=>{t=setTimeout(()=>no(Error('Still sending')),8000)})])}finally{clearTimeout(t)}
    },
    busy:sid=>[...sending.keys()].some(k=>k.startsWith(sid)),
    tests:sid=>{const id=steps().find(({o})=>o.live?.sid===sid)?.o.live.host;return lines.get(id)?.info.get(sid)??{}},
    stop(id,sid,quiet){call(id,'stop',{sid,quiet}).catch(()=>{})},
    archive(id,sids){call(id,'archive',{sids}).catch(()=>{})},
    async action(a){
      if(a.op==='machineAdd'){
        ok(keys,'Still starting. Try again in a moment.');const list=db().network?.address?[db().network.address]:network();ok(list.length,'This computer has no network address. Connect it to a network first.')
        pairs.clear();const id=randomBytes(9).toString('base64url'),key=randomBytes(32).toString('base64url');pairs.set(id,{key,until:now()+minutes*60000,code:''});start();ok(server,trouble||'Other computers cannot connect.')
        await new Promise(r=>setTimeout(r,100));if(trouble){pairs.clear();throw new RangeError(trouble)}
        pairs.get(id).code='ws1.'+Buffer.from(JSON.stringify({a:list,p:server.port(),i:id,k:key})).toString('base64url');return
      }
      if(a.op==='machineAddStop'){pairs.clear();if(!list().length)stop();return}
      if(a.op==='machinePort'){
        ok(Number.isInteger(a.port)&&a.port>=1024&&a.port<=65535,'Choose a port from 1024 to 65535');const address=String(a.address??'').trim();ok(!address||/^[\w.-]{1,253}$/.test(address),'Enter a name or an IP address, without a port')
        if(a.port!==(db().network?.port??usualPort))ok(!list().length,'Remove the other computers first: they know this one by its port.')
        db().network={port:a.port,...(address?{address}:{})};stop();save();return start()
      }
      if(a.op==='machineHere'){db().hereTags=words(a.tags);return save()}
      // The next session starts from what is here, without what the last one changed over there.
      if(a.op==='machineRelease'){const o=project(a.project).objectives.find(x=>x.id===a.id),r=o?.runs.at(-1);ok(r?.void&&r.host&&!o.live,'Nothing waits for another computer here');r.left=true;return save()}
      if(a.op==='machineRules'){
        const p=project(a.project);if(a.machines!==undefined){ok(Array.isArray(a.machines)&&a.machines.every(find),'Unknown computer');p.machines=[...new Set(a.machines)]}
        if(a.away!==undefined){ok(typeof a.away==='boolean','Choose on or off');if(a.away)p.away=true;else delete p.away}
        if(a.role!==undefined){ok(typeof a.role==='string'&&a.role.trim()&&a.role.length<=80,'Choose a role');const {[a.role]:_,...rest}=p.spots??{},rule=words(a.rule).join(', ');p.spots=rule?{...rest,[a.role]:rule}:rest}
        return save()
      }
      const m=find(a.id);ok(m,'This computer is no longer in the list')
      if(a.op==='machineUpdate'){
        const l=lines.get(m.id);ok(l?.hello,m.name+' is not connected');ok(l.hello.updates,m.name+' has a version that cannot be updated from here yet. Update it there once.');ok(!l.hello.updating,m.name+' is being updated already')
        const mine=await sha();l.hello={...l.hello,updating:version,trouble:undefined}
        try{await l.line.call('update',{sha:mine,version},120000)}catch(e){l.hello={...l.hello,updating:undefined};throw e instanceof RangeError?e:new RangeError(m.name+' did not answer')}
        return
      }
      if(a.op==='machineEdit'){
        if(a.name!==undefined){ok(typeof a.name==='string'&&a.name.trim()&&a.name.length<=60,'Enter a name');m.name=unique(a.name.trim(),m)}
        if(a.limit!==undefined){ok(Number.isInteger(a.limit)&&a.limit>=1&&a.limit<=20,'Choose 1–20 sessions');m.limit=a.limit}
        if(a.off!==undefined){ok(typeof a.off==='boolean','Choose on or off');if(a.off)m.off=true;else delete m.off}
        if(a.tags!==undefined)m.tags=words(a.tags);return save()
      }
      ok(a.op==='machineRemove','Unknown action');ok(!lines.get(m.id)?.hello||old(lines.get(m.id))||!wanted(m.id).sids.length,'Sessions still run on '+m.name+'. Stop them or let them finish first.')
      delete keys[m.id];await secrets.set(JSON.stringify(keys));db().machines=list().filter(x=>x!==m);for(const p of db().projects)if(p.machines)p.machines=p.machines.filter(x=>x!==m.id);lines.get(m.id)?.line.close();save();if(!list().length&&!pairs.size)stop()
    },
    close(){closed=true;clearInterval(timer);stop();for(const l of lines.values())l.line.close()}
  }
}
/** Without other computers everything runs here. For tests, and until the hub is there. */
export const alone={has:()=>false,find:()=>undefined,name:()=>'the other computer',busy:()=>false,tests:()=>({}),stop(){},archive(){},hereLacks:()=>[],unfit:()=>'it is not connected'}
