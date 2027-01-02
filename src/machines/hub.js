import {rmSync,readdirSync,renameSync,mkdirSync,copyFileSync,statSync,writeFileSync} from 'node:fs'
import {join,basename} from 'node:path'
import {randomUUID as uid,randomBytes} from 'node:crypto'
import os from 'node:os'
import {listen,line,fits,Away} from './wire.js'
import {compare} from '../changelog.js'
import {facts,room,words} from './facts.js'
import {screens,chosen,windowsOn} from './screens.js'
import {lender} from './models.js'
import {kept,lacks as unsent,putKept,fileOf} from './keep.js'
import {needsOf,equipped,variants,hints,extras,shortOf,barred as barredBy,rulesOf,parts,pick,label,tidy,said,fixed,versionsOf,strays,shelf,used,folderOf} from './match.js'
import {able,command} from './tools.js'
import {viewer,offered} from './clips.js'
import {correction,flexible,origins,pledge,request,systemsOf,written} from './recipes.js'
import {scan} from './needs.js'
import {readFileSync} from 'node:fs'
import {git,baseOf} from '../engine/isolation.js'
import {squads,root} from '../engine/together.js'
import {atHome} from '../engine/asks.js'
import {renamed} from '../open.js'
import {ok,tip,pack,unpack,adopt,large,lacking,largeAt,keepLarge,setupOf,tidyIn,clearFile} from './copy.js'

// The main computer's side: which computers work for it, what runs there, and what comes back. The board stays here.
// db.machines=[{id,name,limit,off,tags,only}]. Without `only` a computer may work on every project. p.needs={sure,maybe,found,add,no,head} says what
// a project needs and p.rules=[{id,role,kind,on,words}] holds the owner's exceptions, see match.js. Keys are never on the board, because the page gets all of that.
export const usualPort=47821
const minutes=10
/** Addresses of this computer that others may reach, Tailscale first. */
export function addresses(all=os.networkInterfaces()){
  const list=Object.values(all).flat().filter(x=>x&&x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.')).map(x=>x.address),tail=a=>{const [x,y]=a.split('.').map(Number);return x===100&&y>=64&&y<128}
  return [...list.filter(tail),...list.filter(a=>!tail(a))].slice(0,8)
}
export function hub({ctx,dir,db,save,version,secrets,prompts=()=>new Map(),over=()=>{},sha=async()=>{throw new RangeError('This copy cannot tell its version')},papers=join(dir,'files'),network=addresses,bind,every=60000,now=Date.now,kit={list:()=>undefined,jobs:()=>[],refresh:async()=>{},install(){},forget(){},resolve:async()=>undefined}}){
  const lines=new Map(),pairs=new Map(),kits=new Map(),homeward=new Map(),sending=new Map();let keys,server,trouble='',closed=false,mine,changed=()=>{}
  const list=()=>db().machines??[],find=id=>list().find(m=>m.id===id),name=id=>id===''?self().name:find(id)?.name??'the other computer'
  const project=id=>{const p=db().projects.find(x=>x.id===id);ok(p,'Unknown project');return p}
  const at=id=>{const l=lines.get(id);if(old(l))throw new Away(`Workstreams on ${name(id)} does not fit the version here.`);if(!l?.hello){if(!find(id)){const e=Error('This computer was removed');e.code='session/not-found';throw e}throw new Away('No contact with '+name(id)+'.')}return l}
  const call=(id,...a)=>{try{return at(id).line.call(...a)}catch(e){return Promise.reject(e)}}
  const steps=()=>db().projects.flatMap(p=>squads(p).map(o=>({p,o})))
  const place=()=>db().home||dir,self=()=>({id:'',name:os.hostname(),facts:{...mine,tools:kit.list(),toolsAt:join(place(),'tools'),...(kit.folders?{folders:kit.folders()}:{})},tags:db().hereTags}),everyone=()=>[self(),...list().map(m=>({...m,facts:lines.get(m.id)?.hello?.facts??m.facts}))],may=(m,p)=>!m.only||m.only.includes(p.id)
  const barred=(p,role,id,m)=>barredBy(p,role,id,m,db().rules)
  const because=(p,role,m)=>{const no=barred(p,role,m.id,m);if(no!=='only')return no&&'you decided against it';const asked=rulesOf(p,role,db().rules).filter(r=>r.kind==='only'&&r.words).map(r=>r.words);return asked.length?'it is not '+asked.join(' or '):'you chose other computers for it'}
  // The reasons against a computer that can pass by themselves.
  function away(m,p){
    if(unread(p))return 'what the project needs is being read'
    const l=lines.get(m.id);if(!l?.hello)return 'it is not connected';if(old(l))return 'its version of Workstreams does not fit this one';if(l.hello.updating)return 'it is being updated';if(m.off||l.hello.paused)return 'it is paused'
  }
  const lost=(need,m)=>({need,label:label(need),...(able(need,m.facts?.system)?{able:true}:{}),...(command(need,m.facts?.system)?{command:command(need,m.facts?.system)}:{})})
  // All versions of .NET go into one folder, so a missing one brings the others along.
  const wanting=(p,m)=>{const short=shortOf(p,m,db().kit),own=(m.facts?.tools??[]).filter(t=>t.own);return [...new Set(short.flatMap(n=>parts(n).tool==='dotnet'?fixed(needsOf(p),db().kit,m.facts?.system).filter(x=>parts(x).tool==='dotnet'&&(x===n||pick([x],own).missing.length)):[n]))].filter(n=>able(n,m.facts?.system))}
  // Whether a project may run on a computer at all, whatever tools are there.
  const welcome=(p,m)=>(!m.id||may(m,p)&&!p.needs?.modules)&&!barred(p,'',m.id,m)
  // One version of each tool for all computers. What is in a folder for tools already decides, then what is installed, then the newest one.
  async function settle(need){
    for(const v of [...versionsOf(need,everyone().flatMap(m=>m.facts?.tools??[])).slice(0,4),undefined]){const got=await kit.resolve(need,v);if(got)return got}
  }
  // The packages have to exist for the agreed Python, and go together. #for: the versions of Python that was asked for. #without: what nobody makes for them,
  // kept with its version, because another Python may have it again.
  const pythons=k=>[...new Set(Object.entries(k).filter(([n])=>n[0]!=='#'&&parts(n).tool==='python').map(([,v])=>v))].sort()
  async function suited(k){
    const on=pythons(k),want={...k['#without'],...k['#packages']};if(!kit.fit||!on.length)return k
    const {'#without':_,'#packages':__,...rest}=k,got=Object.keys(want).length?await kit.fit(want,on):{packs:{},without:{}}
    return {...rest,...(Object.keys(got.packs).length?{'#packages':got.packs}:{}),...(Object.keys(got.without).length?{'#without':got.without}:{}),'#for':on.join()}
  }
  // A failed installation of versions that nobody wants any more is no news.
  function agreed(k){
    db().kit=k;save();const now1=new Set(['windows','macos','linux'].flatMap(s=>fixed(wishes(),k,s)))
    for(const m of everyone())for(const j of (m.id?lines.get(m.id)?.hello?.jobs:kit.jobs())??[])if(j.state==='failed'&&parts(j.need).tool==='python'&&!now1.has(j.need)){if(m.id)call(m.id,'tools',{forget:j.need}).catch(()=>{});else kit.forget(j.need)}
  }
  // --- Recipes: how a tool that Workstreams does not know is installed. cook: {<tool>: {on: the one in use, next: {recipe,state,why,at}}}.
  // next.state: ask (the owner looks where it comes from and at its script), trying, failed. The board only gets what the page shows.
  const book=join(dir,'recipes.json');let cook={};try{cook=JSON.parse(readFileSync(book,'utf8'))}catch{/* None yet. */}
  const learnt=()=>kit.learn?.(Object.values(cook).map(x=>x.on).filter(Boolean)),keepBook=()=>{writeFileSync(book+'.new',JSON.stringify(cook));renameSync(book+'.new',book);learnt();save()};learnt()
  const ofNeed=need=>{const {tool}=parts(need);return cook[tool]?.on?tool:undefined}
  /** What a session wrote. Returns what it has to correct, if anything. job: {id,items:[{need}]}. */
  function wrote(job,text){
    const w=written(text,job.items);if(!w)return ['The list with the recipes is missing']
    for(const {need,recipe} of w.recipes){
      const was=cook[recipe.tool]??={},item=job.items.find(x=>x.need===need);item.tool=recipe.tool;if(was.next?.state==='trying'||was.on&&was.job===job.id)continue
      // A correction that comes from the same place and runs the same script needs no new word of the owner.
      const sure=pledge(recipe),free=was.pledge===sure;was.next={recipe,need,job:job.id,state:free?'trying':'ask',at:now()};if(free)attempt(recipe.tool)
    }
    for(const x of w.none??[]){const item=job.items.find(y=>y.need===x.need);item.cannot=x.why}
    keepBook();return w.wrong
  }
  async function attempt(tool){
    const x=cook[tool]?.next;if(!x)return;x.state='trying';delete x.why;trials.set(tool,x.run={state:'loading'});const {run:job,...rest}=x;cook[tool].next=rest;keepBook()
    try{const {sums}=await kit.trial(rest.recipe,job);trials.delete(tool);if(closed||cook[tool]?.next!==rest)return;if(sums)rest.recipe.sums={...rest.recipe.sums,[rest.recipe.version]:sums};await proven(tool)}
    catch(e){trials.delete(tool);if(closed||cook[tool]?.next!==rest)return;Object.assign(rest,{state:'failed',why:e instanceof RangeError?e.message:String(e.message??e).slice(0,800),...(e.owner?{owner:true}:{})});keepBook()}
  }
  const trials=new Map()
  // It works: from now on the recipe counts, the projects that asked for the tool need it, and every computer gets it.
  async function proven(tool){
    const {next}=cook[tool],recipe=next.recipe;cook[tool]={on:{...recipe,at:now()},pledge:pledge(recipe),job:next.job};learnt()
    const k={...db().kit};let named=false
    for(const p of db().projects)for(const x of [...(p.needs?.found??[]),...(p.needs?.sure??[]).map(need=>({need})),...(p.needs?.add??[]).map(need=>({need}))]){
      if(parts(x.need).tool!==tool||p.needs.no?.includes(x.need))continue;named=true;const need=tidy(x.need);if(!needsOf(p).some(n=>parts(n).tool===tool))p.needs.add=[...(p.needs.add??[]),need]
      // A tag of before is a tool with a version now.
      else if(p.needs.add?.includes(x.need)&&x.need!==need)p.needs.add=p.needs.add.map(y=>y===x.need?need:y)
    }
    if(!named)k['#placed']={...k['#placed'],[tool]:[...new Set([...(k['#placed']?.[tool]??[]),...everyone().filter(m=>(m.facts?.tools??[]).some(t=>parts(t.name).tool===tool)).map(m=>m.id)])]}
    db().kit=k
    for(const need of wishes().filter(n=>parts(n).tool===tool))k[need]=versionsOf(need,[{name:tool,version:recipe.version}])[0]??await kit.resolve(need).catch(()=>undefined)??recipe.version
    agreed(k);keepBook();await spread(true)
  }
  // The checksums of a version are found once, here, and then hold for every computer.
  async function weighed(tool,version){const r=cook[tool]?.on;if(!r||r.sums?.[version]||!kit.weigh)return;r.sums={...r.sums,[version]:await kit.weigh(r,version)};keepBook()}
  // The newest version of everything that is not pinned, looked up now and then. What the page of the makers says counts, as far as the projects allow it.
  const astray=new Map();let lookedAt=0
  async function newest(only){
    const k=db().kit,list=Object.keys(k?.['#latest']??{}).filter(n=>wishes().includes(n)&&able(n)&&(!only||n===only));let next=k,moved=false
    for(const need of list)try{const v=await kit.resolve(need);if(!v)throw new RangeError('no version was found');astray.delete(need);if(v===next[need])continue;await weighed(parts(need).tool,v);next={...next,[need]:v};moved=true}catch(e){astray.set(need,e instanceof RangeError?e.message:'the page of its makers could not be reached')}
    if(closed||!moved||db().kit!==k)return;if(list.some(n=>parts(n).tool==='python'))next=await suited(next).catch(()=>k);if(db().kit!==k||next===k)return;agreed(next);await spread(true)
  }
  /** For the session that writes recipes: what it is asked. items: [{need,label,why,here}]. */
  const brief=items=>request(items.map(x=>({...x,...(cook[x.tool]?.on?{old:cook[x.tool].next?.why??astray.get(x.need)??'the owner asked for a new one'}:{})})),[...new Set(everyone().map(m=>m.facts?.system&&m.facts.system+' '+(m.facts.arch??'')).filter(Boolean))],self().facts.toolsAt)
  /** How far the recipes of one session are: {open, failed: [text]}. */
  function progress(job){
    const list=Object.entries(cook).filter(([,x])=>x.next?.job===job.id);return {open:list.some(([,x])=>x.next.state!=='failed'),failed:list.filter(([,x])=>x.next.state==='failed'&&!x.next.owner).map(([,x])=>x.next.need+': '+x.next.why)}
  }
  function recipes(){
    return Object.entries(cook).map(([tool,{on,next}])=>({tool,name:(on??next?.recipe)?.name??tool,...(on?{version:on.version,names:on.names,systems:systemsOf(on),from:origins(on),...(on.latest&&systemsOf(on).every(s=>flexible(on,s))?{latest:true}:{}),...(systemsOf(on).some(s=>on[s].admin)?{admin:true}:{})}:{}),
      ...(next?{next:{need:next.need,state:next.state,version:next.recipe.version,about:next.recipe.about,from:origins(next.recipe),...(next.why?{why:next.why}:{}),...(next.owner?{owner:true}:{}),...(trials.get(tool)?{run:trials.get(tool)}:{}),
        parts:next.state==='ask'||next.state==='failed'?systemsOf(next.recipe).map(s=>({system:s,files:next.recipe[s].files.map(f=>f.url.replaceAll('{version}',next.recipe.version)),...(next.recipe[s].script?{script:next.recipe[s].script}:{}),...(next.recipe[s].admin?{admin:true}:{}),...(next.recipe[s].outside?{outside:next.recipe[s].outside}:{})})):undefined}}:{})}))
  }
  // Installs the agreed versions wherever they are missing. Without all only what was not tried yet: a computer that was off, or a tool a project needs only now.
  const sent=new Set(),withBook=needs=>{const list=[...new Set(needs.map(ofNeed).filter(Boolean))].map(t=>cook[t].on);return list.length?{recipes:list}:{}}
  function takeOn(p,list){
    const n=p.needs??={};for(const {need,also} of list){
      const {tool}=parts(need),same=y=>tool&&tool!=='dotnet'&&parts(y).tool===tool,had=also?needsOf(p).filter(y=>same(y)&&y!==need):[];n.no=(n.no??[]).filter(x=>x!==need)
      n.add=[...(n.add??[]).filter(y=>y!==need&&!same(y)),...had,need]
    }
  }
  async function demand(list){
      const k0=db().kit??{},now2={...k0['#latest'],...Object.fromEntries(list.filter(x=>x.latest&&able(x.need)).map(x=>[x.need,true]))};for(const x of list)if(x.pin)delete now2[x.need];const {'#latest':_,...rest0}=k0;let next={...rest0,...(Object.keys(now2).length?{'#latest':now2}:{})}
      for(const {need} of list)if(able(need)&&!next[need]){const v=await (now2[need]?kit.resolve(need):settle(need)).catch(()=>undefined);if(v)next[need]=v}
      if(closed)return;if(list.some(x=>parts(x.need).tool==='python'))next=await suited(next).catch(()=>next);if(JSON.stringify(next)!==JSON.stringify(k0))agreed(next);await spread(true)
  }
  async function spread(all){
    if(!db().kit)return 0;let n=0
    // Agreed before this was checked. Without contact it is tried again at the next look.
    const k=db().kit;if(kit.fit&&pythons(k).length&&k['#for']!==pythons(k).join())try{const next=await suited(k);if(db().kit===k)agreed(next)}catch{ /* Later. */ }
    for(const m of everyone()){
      const l=m.id&&lines.get(m.id);if(!m.facts?.tools||m.id&&!(l?.hello?.tools&&l.hello.exact&&!old(l)))continue
      const set=fixed(Object.entries(placed()).filter(([t,on])=>on.includes(m.id)&&db().kit[t]).map(([t])=>t),db().kit,m.facts.system),extra=pick(set,m.facts.tools.filter(t=>t.own)).missing.filter(n=>able(n,m.facts.system))
      const needs=[...new Set([...db().projects.filter(p=>welcome(p,m)).flatMap(variants).flatMap(p=>wanting(p,m)),...extra].filter(x=>parts(x).exact&&(all||!sent.has(m.id+x))&&(!m.id||!ofNeed(x)||l.hello.recipes)))];if(!needs.length)continue
      for(const x of needs)if(ofNeed(x))await weighed(parts(x).tool,parts(x).version).catch(()=>{})
      for(const x of needs)sent.add(m.id+x);n+=needs.length;if(m.id)await call(m.id,'tools',{...withBook(needs),needs}).catch(()=>{for(const x of needs)sent.delete(m.id+x)});else kit.install(needs)
    }
    return n
  }
  // When a tool was last used, by day: a project that needs it had a session there, or a command of a session names its folder. Before it was watched, nothing is known.
  const day=86400000,since=()=>db().use??={from:now(),on:{}},mark1=(id,name,at)=>{const x=since().on[id]??={};if(!(x[name]>at-day)){x[name]=at;return true}return false}
  function touch(p,id){const f=(id?lines.get(id)?.hello?.facts??find(id)?.facts:self().facts)??{};for(const {tool} of used(needsOf(p),f.tools??[],db().kit)){const name=folderOf(tool,f);if(name)mark1(id??'',name,now())}}
  function idle(){
    const u=db().use;if(!u)return []
    return everyone().flatMap(m=>{const f=m.facts??{};if(!f.folders?.length)return []
      // What a project needs now stays, also when it rests: it would only be installed again.
      const loose=Object.entries(placed()).filter(([,on])=>on.includes(m.id)).map(([t])=>t),keep=new Set([...db().projects.filter(p=>welcome(p,m)).flatMap(variants).flatMap(needsOf),...loose].flatMap(n=>used([n],f.tools??[],db().kit).map(x=>folderOf(x.tool,f))))
      return f.folders.filter(x=>!keep.has(x.name)&&now()-Math.max(u.from,x.since||0,u.on[m.id]?.[x.name]||0)>30*day).map(x=>({id:m.id,name:x.name,size:x.size,...(u.on[m.id]?.[x.name]?{last:u.on[m.id][x.name]}:{from:Math.max(u.from,x.since||0)})}))})
  }
  // A tool with a recipe that no project names stays on the computers that have it, or where the owner put it.
  const placed=()=>db().kit?.['#placed']??{},wishes=()=>{const all=db().projects.flatMap(p=>[...variants(p).flatMap(needsOf),...p.objectives.flatMap(o=>o.state==='accepted'?[]:o.wanted??[]).map(x=>x.need).filter(n=>!able(n))]);return [...new Set([...all,...Object.keys(placed()).filter(t=>!all.some(n=>parts(n).tool===t))])]}
  function shelfView(){
    const tool1=need=>{const {tool}=parts(need);return [...new Set(db().projects.filter(p=>needsOf(p).includes(need)).flatMap(needsOf).filter(n=>parts(n).tool===tool))]}
    const all=everyone(),rows=wishes().filter(n=>parts(n).tool).map(need=>{
      const base=db().projects.filter(p=>needsOf(p).includes(need)),own=db().projects.flatMap(p=>base.includes(p)?[]:p.objectives.filter(o=>o.state!=='accepted'&&[...o.tools??[],...o.wanted??[]].some(x=>x.need===need)).map(o=>({p,o}))),of=[...base,...new Set(own.map(x=>x.p))],want=able(need)?db().kit?.[need]:undefined,{tool}=parts(need),loose=!of.length&&(placed()[tool]??[])
      return {need,label:label(need),...(tool1(need).length>1?{several:true}:{}),...(want?{want}:{}),...(able(need)?{able:true}:{}),tool,...(cook[tool]?.on?{made:true}:{}),...(db().kit?.['#latest']?.[need]?{latest:true,...(astray.get(need)?{astray:astray.get(need)}:{})}:{}),...(able(need)&&(!cook[tool]?.on||cook[tool].on.latest)?{follows:true}:{}),...(loose?{loose:true,more:all.filter(m=>!loose.includes(m.id)&&m.facts?.tools&&able(need,m.facts.system)).map(m=>m.id)}:{}),projects:of.map(p=>p.id),...(own.length?{only:own.map(x=>x.o.key??x.o.goal.slice(0,40))}:{}),on:all.filter(m=>loose?loose.includes(m.id):of.some(p=>welcome(p,m))).map(m=>{
        const tools=m.facts?.tools;if(!tools)return {id:m.id,unknown:true};if(able(need)&&!able(need,m.facts.system))return {id:m.id,hand:true,version:versionsOf(need,tools)[0]??'',...(versionsOf(need,tools).length?{same:true}:{})}
        const [exact]=want?pick(fixed([need],db().kit,m.facts.system),tools).found:[];if(exact)return {id:m.id,version:want,own:true,same:true}
        const {found}=pick([need],tools),t=found[0]?.tool;return t?{id:m.id,version:versionsOf(need,tools)[0]??t.version??'',...(t.own?{own:true}:{}),...(able(need)?{}:{same:true})}:{id:m.id}
      })}
    })
    const others=new Map();for(const m of all)for(const t of m.facts?.tools??[])if(t.other&&!cook[t.name]?.on){const k=t.name+' '+t.version;if(!others.has(k))others.set(k,{name:t.name,version:t.version,about:t.about,on:[]});others.get(k).on.push(m.id)}
    return {...(db().kit?.['#without']?{without:Object.keys(db().kit['#without']),python:pythons(db().kit).at(-1)}:{}),at:self().facts.toolsAt,rows:rows.sort((a,b)=>!!b.able-!!a.able||a.label.localeCompare(b.label)),others:[...others.values()],recipes:recipes(),idle:idle()}
  }
  // Until 0.4 every project named its computers, and roles had rules of their own.
  function carry(){
    if(db().matched)return;for(const m of list())m.only??=db().projects.filter(p=>p.machines?.includes(m.id)).map(p=>p.id)
    for(const p of db().projects){
      const rules=[...(p.away&&p.machines?.length?[{id:uid(),kind:'never',on:[''],at:now()}]:[]),...Object.entries(p.spots??{}).map(([role,words])=>({id:uid(),role,kind:'only',words,on:[],at:now()}))]
      if(rules.length)p.rules=[...(p.rules??[]),...rules];delete p.machines;delete p.away;delete p.spots
    }
    db().matched=true;save()
  }
  // Reads the files again when the project has new commits.
  // One that was never read is read at once, and gets no other computer before that.
  const read=new Set(),unread=p=>{if(p.needs||read.has(p.id))return false;study();return true}
  let reading;const study=()=>reading??=(async()=>{for(const p of db().projects)try{
    const head=await tip(p.cwd,'HEAD');if(closed||!head||p.needs?.head===head&&p.needs.packs)continue;const was=JSON.stringify(p.needs),x=await scan(p.cwd);if(closed)return
    p.needs={...p.needs,...x,modules:x.modules,head};if(JSON.stringify(p.needs)!==was)save()
  }catch{ /* Its folder may be gone for now. */ }finally{read.add(p.id)}})().finally(()=>{reading=undefined})
  // What a computer still has to know: its live sessions, the objectives whose copy may be needed again, and how many full test runs may go at once.
  const wanted=id=>({sids:steps().filter(({o})=>o.live?.host===id).map(({o})=>o.live.sid),trees:steps().filter(({o})=>o.tree&&!o.tree.removed&&o.state!=='accepted'&&!o.main).map(({o})=>o.id),...(find(id)?.suites?{suites:find(id).suites}:{}),...(viewer(ctx)?{clips:offered(viewer(ctx))}:{})})
  const old=l=>!!l?.hello&&!fits(l.hello)
  function start(){
    if(server||closed||!keys||!list().length&&!pairs.size)return
    if(!/^The key/.test(trouble))trouble='';server=listen({port:db().network?.port??usualPort,address:bind,key:n=>n.startsWith('pair:')?pairs.get(n.slice(5))?.key:Object.hasOwn(keys,n)&&find(n)?keys[n]:undefined,met,failed(e){trouble=e.code==='EADDRINUSE'?'Another program already uses this port. Choose another one.':'Other computers cannot connect: '+e.code;server?.close();server=undefined;if(list().length)setTimeout(start,5000).unref?.();changed()}})
  }
  function stop(){server?.close();server=undefined}
  function met(id,socket){
    if(id.startsWith('pair:'))return pairing(id.slice(5),socket)
    lines.get(id)?.line.close()
    const l={id,since:now(),info:new Map(),papers:new Map()}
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
      const m={id:uid(),name:unique(String(name||'Computer').slice(0,60)),limit:2,...(pair.only?{only:pair.only}:{}),at:now()},key=randomBytes(32).toString('base64url');keys[m.id]=key;await secrets.set(JSON.stringify(keys))
      db().machines=[...list(),m];db().mainId??=uid();pairs.delete(id);save();changed();return {id:m.id,key,main:db().mainId,name:os.hostname()}
    }}})
    setTimeout(()=>l.close(),20000).unref?.()
  }
  function unique(s,own){let n=1,t=s;while(list().some(m=>m!==own&&m.name.toLowerCase()===t.toLowerCase())||t.toLowerCase()===os.hostname().toLowerCase())t=s+' '+ ++n;return t}
  async function arrived(id,path,{op,project:p,refs,x,sid,name:n,id:picture,mediaType,ticket,args}){
    if(op==='picture')return void await lines.get(id).loan.picture(picture,{data:readFileSync(path),mediaType,name:n})
    // A recording for the model of a session there. The plugin of its provider opens it, and remembers the sound for that session.
    if(op==='clip'){
      const r=steps().find(({o})=>o.live?.sid===sid&&o.live.host===id)?.o.live,t=viewer(ctx);ok(r,'No session of the board asks for this');ok(t,'Nothing on the main computer opens recordings')
      return t.away.open(args??{},{data:readFileSync(path),name:String(n),sessionId:sid,provider:r.selection.provider,model:r.selection.model})
    }
    if(op==='bundle'){const [[ref,head]]=Object.entries(refs);// Also after the step has ended: then its work is fetched once more.
      ok(steps().some(({p:q,o})=>{const r=o.live??o.runs.at(-1);return q.id===p&&r?.host===id&&!r.home&&!r.left&&'refs/heads/'+o.tree?.branch===ref}),'Nobody waits for this');return void await unpack(project(p).cwd,path,{[ref]:head})}
    if(op==='large')return void await keepLarge(project(p).cwd,x,path)
    if(op==='kept'){const w=asked.get(ticket);ok(w?.names.has(n),'Nobody waits for this');return void await putKept(w.cwd,w.prefix+n,path,w.names.get(n))}
    if(op==='shown'){ok(showing.has(ticket)&&typeof n==='string'&&n===basename(n)&&!/[\\/:]/.test(n)&&!/^\.+$/.test(n),'Nobody waits for this');const to=join(showing.get(ticket),n);mkdirSync(showing.get(ticket),{recursive:true,mode:0o700});copyFileSync(path,to);return void showing.set(ticket+'/',to)}
    if(op==='mark'){
      const [[ref,head]]=Object.entries(refs),o=project(p).objectives.find(o=>o.runs.at(-1)?.sid===sid&&o.runs.at(-1).host===id&&ref==='refs/heads/kept/'+o.key),cwd=project(p).cwd;ok(o,'Nobody waits for this')
      await unpack(cwd,path,{[ref]:head});return void await git(cwd,'update-ref',keptAt(o),head)
    }
    ok(op==='log'&&/^[\w-]{1,100}$/.test(sid)&&['session.v4.jsonl.zstd','session.jsonl.zstd'].includes(n)&&steps().some(({o})=>o.runs.some(r=>r.sid===sid&&r.host===id)),'Unexpected file')
    const to=join(dir,'machines',id,sid);mkdirSync(to,{recursive:true,mode:0o700});copyFileSync(path,join(to,n))
    // Its folder there means nothing here, so its costs are counted for the objective's own worktree.
    writeFileSync(join(to,'cwd.txt'),steps().find(({o})=>o.runs.some(r=>r.sid===sid)).o.tree.cwd)
  }
  // Questions of sessions there are shown and answered here like any other. They outlive this copy of the plugin, but an answer
  // goes through the lines of the copy that made the card. So a new copy replaces what an older one left.
  const dealt=new WeakSet()
  function questions(id,l,x){
    const open=prompts();ok(Array.isArray(x)&&x.length<200,'Unexpected questions')
    for(const q of x)if((!open.has(q.id)||open.get(q.id).host===id&&!dealt.has(open.get(q.id)))&&steps().some(({o})=>o.live?.sid===q.sid&&o.live.host===id)){
      const card={...q,host:id,answer(v){at(id);if(!open.delete(q.id))return false;over(q.sid,q.id);reach(id,v).then(v=>call(id,'answer',{id:q.id,v},30000)).catch(e=>{
        // The answer did not get there, so the question is still open. A RangeError says that it was answered already.
        if(!(e instanceof RangeError)&&steps().some(({o})=>o.live?.sid===q.sid)&&!open.has(q.id))open.set(q.id,card)});return true}};dealt.add(card);open.set(q.id,card)
      // Answered before anybody sees it. If that does not get there, it comes back as a question for the owner.
      if(atHome(steps().find(({o})=>o.live?.sid===q.sid).o.live,q.permission))card.answer('allowed-once')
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
      if(r?.here)s=renamed(s,r.here,r.cwd)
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
      const mineRef='refs/heads/'+o.tree.branch,refs={[mineRef]:await tip(o.tree.cwd,'HEAD')},project=await tip(p.cwd,baseOf(p,m??o));if(project)refs.HEAD=project
      ok(!await tip(o.tree.cwd,'HEAD:.gitmodules','blob'),'This project has Git submodules, which cannot go to another computer yet. Turn the other computers off for it on the Machines page.')
      if(m?.tree?.branch)refs['refs/heads/'+m.tree.branch]=await tip(p.cwd,'refs/heads/'+m.tree.branch)
      const want=await l.line.call('want',{project:p.id,refs,lfs:await large(p.cwd,refs[mineRef]),setup:await setupOf(p.cwd)},120000)
      if(!want.whole){
        const file=join(dir,'machine-'+uid()+'.bundle');try{const sent=await pack(p.cwd,file,refs,want.have);let shown=0;await l.line.file(file,{op:'bundle',project:p.id,refs:sent},(n,all)=>{const s=Math.floor(n/all*100);if(s!==shown){shown=s;kit.note=`Copying the project to ${name(id)}: ${s}%.`}})}finally{clearFile(file)}
      }
      for(const [i,x] of want.lacking.entries()){const path=await largeAt(p.cwd,x);if(path){kit.note=`Copying large files to ${name(id)}: ${i+1} of ${want.lacking.length}.`;await l.line.file(path,{op:'large',project:p.id,x})}}
      kit.note=`Preparing the worktree on ${name(id)}.`;Object.assign(kit,{head:refs[mineRef],cwd:(await l.line.call('place',{oid:root(o).id,key:o.key,project:p.id,name:p.name,refs,branch:o.tree.branch},900000)).cwd})
      await along(l,p,o,kit).catch(()=>{ /* A step can do without them. */ });kit.state='ready'
    })().catch(e=>{kit.state='failed';kit.lost=['machine/away','machine/slow'].includes(e.code);kit.why=e instanceof RangeError?e.message:kit.lost?`The contact with ${name(id)} was lost.`:`The project could not be copied to ${name(id)}.`})
    return kit
  }
  // What the steps before kept in .scratch/keep. Asked for by name, so that nothing else can arrive.
  const asked=new Map()
  async function along(l,p,o,kit){
    if(!l.hello?.keeps)return;const mine1=await kept(o.tree.cwd);if(!mine1.length)return
    const list=unsent(mine1,await l.line.call('kept',{oid:root(o).id},60000));for(const [i,x] of list.entries()){const f=await fileOf(o.tree.cwd,x.name);kit.note=`Copying kept files to ${name(l.id)}: ${i+1} of ${list.length}.`;if(f)await l.line.file(f,{op:'kept',oid:root(o).id,name:x.name,at:x.at})}
  }
  // Files of a test that ran beside others go into a folder with the name of its computer, because both may have called theirs the same.
  async function home(l,o,r){
    if(!l.hello?.keeps)return;const oid=root(o).id,prefix=r.apart?'from '+name(l.id).replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').replace(/[. ]+$/,'')+'/':''
    const list=unsent(await l.line.call('kept',{oid},60000),await kept(o.tree.cwd),prefix),ticket=uid();r.carried=true;if(!list.length)return
    asked.set(ticket,{cwd:o.tree.cwd,prefix,names:new Map(list.map(x=>[x.name,x.at]))});try{await l.line.call('keptSend',{oid,ticket,names:list.map(x=>x.name)},1800000)}catch(e){delete r.carried;throw e}finally{asked.delete(ticket)}
  }
  // Unfinished work comes here as a commit of its own from time to time. Nothing uses it as long as that computer belongs to this one.
  const keptAt=o=>'refs/workstreams/kept/'+o.key,forgetKept=(p,o)=>git(p.cwd,'update-ref','-d',keptAt(o)).catch(()=>{}),marking=new Map()
  function mark(p,o,r=o.runs.at(-1)){
    const l=r?.host&&lines.get(r.host);if(!l?.hello?.marks||old(l)||!o.key||!o.tree||r.home||r.left||r.apart||r.index<0||r.access?.sandbox==='read-only'||r!==o.runs.at(-1)||r.kept?.at>=r.endedAt)return Promise.resolve()
    let job=marking.get(r.sid);if(job)return r.endedAt?job.then(()=>mark(p,o,r)):job
    job=(async()=>{
      const at=now(),since=await tip(o.tree.cwd,'HEAD'),{head}=await l.line.call('mark',{sid:r.sid,oid:o.id,have:[since,...(r.kept?[r.kept.head]:[])]},1800000)
      if(r.home||r.left||head===r.kept?.head&&!r.endedAt)return
      if(head)r.kept={head,at};else delete r.kept;save()
    })().catch(()=>{}).finally(()=>marking.delete(r.sid));marking.set(r.sid,job);return job
  }
  // The last state is wanted, but a slow connection must not hold the owner up.
  // One file from another computer, for the owner to look at. The copies are thrown away after a day.
  const showing=new Map(),copies=join(dir,'machine-shown')
  async function fetch(id,{oid,path}){
    const l=at(id);if(!l.hello.files)throw new RangeError(`This file is on ${name(id)}. Update Workstreams there, and it can be opened from here.`)
    try{for(const x of readdirSync(copies))if(now()-statSync(join(copies,x)).mtimeMs>86400000)rmSync(join(copies,x),{recursive:true,force:true})}catch{ /* None yet, or one is still open. */ }
    const ticket=uid();showing.set(ticket,join(copies,ticket))
    try{const {folder}=await l.line.call('file',{oid,path,ticket},600000);return {folder,path:showing.get(ticket+'/')}}finally{showing.delete(ticket);showing.delete(ticket+'/')}
  }
  const soon=list=>Promise.race([Promise.all(list),new Promise(go=>setTimeout(go,20000).unref?.())])
  const log=(id,sid)=>{call(id,'log',{sid},600000).catch(()=>{})}
  /** Brings finished work home into the objective's own worktree. undefined while that goes on. */
  function bring(id,p,o,r){
    const job=homeward.get(r.sid);if(job){if(job.state==='busy')return;homeward.delete(r.sid);return job}
    const l=at(id),next={state:'busy'};homeward.set(r.sid,next)
    next.done=(async()=>{
      const since=await tip(o.tree.cwd,'HEAD'),{head}=await l.line.call('collect',{sid:r.sid,oid:root(o).id,since,task:o.items[r.index]?.task,access:r.access},1800000)
      // What a test changed there is no part of the work.
      if(head!==since&&r.apart){await git(p.cwd,'update-ref','refs/workstreams/aside/'+r.sid,head);r.aside={head,files:(await git(p.cwd,'diff','--name-only','--no-renames','-z',since,head)).split('\0').filter(Boolean).slice(0,20)}}else if(head!==since)await adopt(p,o,head)
      if(head!==since)await tidyIn(p.cwd)
      if(r.kept){delete r.kept;await forgetKept(p,o)}
      await home(l,o,r).catch(()=>{ /* The work itself is here. */ })
    })().then(()=>{next.state='home';log(id,r.sid)},e=>{next.state='failed';next.lost=e.code==='machine/away';next.why=e instanceof RangeError?e.message:`The work could not be fetched from ${name(id)}.`})
  }
  function view(){
    db().projects.some(unread)
    const all=[self(),...list().map(m=>({...m,facts:lines.get(m.id)?.hello?.facts??m.facts}))],fit={},needs={},waits=[]
    if(list().length||kit.list())for(const p of db().projects){
      needs[p.id]={list:needsOf(p).map(n=>({need:n,label:label(n)})),hints:hints(p).map(x=>({...x,label:label(x.need)})),more:extras(p).map(x=>{const on=everyone().filter(m=>(m.facts?.tools??[]).some(t=>t.other&&(x.need+' ').startsWith(String(t.name).toLowerCase()+' '))).map(m=>m.id);return {need:x.need,label:x.name,why:x.why,...(on.length?{on}:{})}})}
      fit[p.id]=Object.fromEntries(all.map(m=>{const no=m.id&&!may(m,p)?'project':m.id&&p.needs?.modules?'modules':barred(p,'',m.id,m),short=shortOf(p,m,db().kit);return [m.id,{...(no?{no}:{}),...(short.length?{missing:short.map(n=>lost(n,m))}:{}),...(m.id&&!m.facts?.tools?{unknown:true}:{})}]}))
      // Work that waits while a computer is idle only because it lacks a tool.
      const stuck=p.rest?[]:p.objectives.filter(o=>!o.live&&/^Waiting for a (free session|computer)/.test(o.note??'')&&!o.items[o.index]?.merge);if(!stuck.length)continue
      const idle=list().filter(m=>{const h=lines.get(m.id)?.hello;return h&&!old(lines.get(m.id))&&!m.off&&!h.paused&&!h.updating&&steps().filter(({o})=>o.live?.host===m.id&&!o.dry&&!o.live.rested).length<m.limit&&!fit[p.id][m.id].no&&fit[p.id][m.id].missing&&stuck.some(o=>{const on=o.items[o.index]?.on;return on===undefined?!barred(p,o.items[o.index]?.role??'Orchestrator',m.id,m):on===m.id})})
      if(idle.length)waits.push({project:p.id,keys:stuck.map(o=>o.key).filter(Boolean),count:stuck.length,machines:idle.map(m=>m.id),missing:[...new Set(idle.flatMap(m=>fit[p.id][m.id].missing.map(x=>x.label)))]})
    }
    return {fit,needs,waits,kit:shelfView(),here:{name:os.hostname(),facts:self().facts,tags:db().hereTags??[],jobs:kit.jobs(),looked:kit.looked?.()},network:{port:db().network?.port??usualPort,address:db().network?.address,addresses:network(),trouble},
      list:list().map(m=>{const l=lines.get(m.id),h=l?.hello,gap=h&&compare(h.version,version);return {id:m.id,on:!!h,...(h?{facts:h.facts,paused:h.paused,full:h.full,since:l.since,version:h.version,...(old(l)?{old:h.version}:{}),...(gap<0?{behind:h.updates?'can':'alone'}:gap>0?{ahead:true}:{}),...(h.updating?{updating:h.updating}:{}),...(h.tools?{tools:true}:{}),...(h.suites?{suites:h.suites}:{}),...(h.looked?{looked:h.looked}:{}),jobs:h.jobs??[],...(h.trouble?{trouble:h.trouble}:{})}:{gone:gone.get(m.id)??0,facts:seen.get(m.id)})}}),
      pair:[...pairs.values()].filter(x=>!x.used).map(({code,until,only})=>({code,until,...(only?{only}:{})}))[0]}
  }
  const seen={get:id=>find(id)?.facts}
  // The monitors of this computer. Not all the time: asking takes a second. Without an answer, what was known stays.
  let looked=0;async function view1(age=0){if(!mine||now()-looked<age)return;looked=now();const list=await screens();if(list.length&&mine)mine={...mine,screens:list}}
  // Remembered, so that a rule can be checked and shown while the computer is off.
  // Not the free space: it changes all the time, and each save writes the whole board.
  const lasting=f=>JSON.stringify({...f,disk:0})
  function learn(){let any=false;for(const m of list()){const h=lines.get(m.id)?.hello;if(h&&lasting(m.facts)!==lasting(h.facts)){m.facts=h.facts;any=true}}if(any)save()}
  changed=()=>{if(!closed)learn()}
  const about=s=>ctx.llm.resolveModelInfo(s.provider,s.model,AbortSignal.timeout(15000))
  // A session may have put a tool into the folder. The other computers look for that by themselves too.
  const tooled=setInterval(()=>{kit.refresh().catch?.(()=>{})},every*10);tooled.unref?.()
  // A trial that was cut off begins again.
  const first=setTimeout(()=>{for(const [tool,x] of Object.entries(cook))if(x.next?.state==='trying'&&!trials.has(tool))attempt(tool)},5000);first.unref?.()
  let round=0;const timer=setInterval(()=>{
    if(now()-lookedAt>21600000&&Object.keys(db().kit?.['#latest']??{}).length){lookedAt=now();newest().catch(()=>{})}
    room(place()).then(x=>{if(mine)mine={...mine,...x}})
    spread().catch(()=>{});if(round%5===4){study();for(const {p,o} of steps())if(o.live?.host||o.runs.at(-1)?.void)mark(p,o)}if(++round%10===0)for(const {o} of steps())if(o.live?.host&&!old(lines.get(o.live.host))&&lines.get(o.live.host)?.hello)log(o.live.host,o.live.sid)
    for(const [id,x] of pairs)if(x.until<now())pairs.delete(id)
    for(const [id,l] of lines)if(l.hello&&!old(l))l.line.call('keep',wanted(id),60000).catch(()=>{})
  },every);timer.unref?.()
  const begun=(async()=>{
    // DSH may open its store for secrets later than this.
    while(!keys&&!closed)try{keys=JSON.parse(await secrets.get()||'{}')}catch{await new Promise(go=>setTimeout(go,2000).unref?.())}
    if(list().some(m=>!keys[m.id]))trouble='The key of a computer could not be read. Remove it and add it again.';carry();start();await Promise.all([facts(place()).then(x=>{mine=x;looked=now()}),kit.refresh(),study()])})()
  return {
    begun,mark,fetch,
    /** Takes over what was saved of a step whose computer is gone or was given up. */
    async claim(p,o,r){await adopt(p,o,r.kept.head);await forgetKept(p,o)},
    /** Whether files that a step keeps can go there. */
    keeps:id=>!id||!!lines.get(id)?.hello?.keeps,
    /** Whether sound reaches a session there, if its model can hear. */
    sounds:id=>!id||!!lines.get(id)?.hello?.clips&&!!viewer(ctx),
    view,find,name,prepare,bring,log,has:id=>!!lines.get(id)?.hello&&!old(lines.get(id)),port:()=>server?.port(),
    /** Why a computer cannot take this step, or nothing. Being full is not a reason here. */
    unfit(m,{p,role,scope,on}){
      // A step that was bound to one computer goes there and nowhere else. That is more exact than the exceptions for all steps of a role.
      if(on!==undefined&&on!==m.id)return 'this step is meant for '+name(on)
      const l=lines.get(m.id),x={...m,facts:l?.hello?.facts??m.facts},no=on===undefined&&because(p,role,x);if(no)return no;if(p.needs?.modules)return 'its Git submodules cannot go there yet'
      if(unread(p))return away(m,p)
      const short=shortOf(p,x,db().kit);if(short.length)return short.map(label).join(' and ')+(short.length>1?' are':' is')+' missing there'
      return away(m,p)??(scope==='full access'&&!l.hello.full?'it does not allow full access':undefined)
    },
    away,
    /** Whether a computer may work on a project at all. */
    open:(m,p)=>may(m,p),
    /** Why this computer does not take a step. A missing tool is no reason here: it may only be hidden from us. */
    here:(p,role,on)=>on===undefined?because(p,role,self()):on?'this step is meant for '+name(on):undefined,
    /** The computers a planner can choose from for a step, in words. Empty when everything runs here anyway. */
    spots(p){
      const others=list().filter(m=>may(m,p));if(!others.length)return ''
      return [self(),...others].map(m=>{const f=(m.id?lines.get(m.id)?.hello?.facts??m.facts:m.facts)??{};return `${m.name}${m.id?'':' (the main computer)'}: `+[f.system,f.cpu,f.memory&&f.memory+' GB memory',...(f.gpus??[]).map(g=>g.name),...(m.tags??[]).map(t=>'tag '+t)].filter(Boolean).join(', ')}).join('; ')
    },
    /** The computer that an agent names for a step: {on}, {no} with the reason why it cannot be that one, or nothing. The owner's exceptions count. */
    spot(p,role,said){
      const s=(typeof said==='string'?said:'').replace(/ \(the main computer\)$/i,'').trim(),low=s.toLowerCase();if(!low)return {}
      const m=/^(this pc|this computer|(the )?main computer)$/.test(low)?self():[self(),...list()].find(x=>x.name.toLowerCase()===low);if(!m)return {no:`there is no computer called ${s.slice(0,60)}`}
      if(m.id&&!may(m,p))return {no:`${m.name} does not work on this project`}
      const no=because(p,role,{...m,facts:m.id?lines.get(m.id)?.hello?.facts??m.facts:m.facts});return no?{no:`not on ${m.name}, because ${no}`}:{on:m.id}
    },
    /** Where its windows may open. Looks again first when it matters. */
    look:async id=>{if(!id&&db().screen)await view1(60000)},
    window:id=>id?windowsOn(lines.get(id)?.hello?.facts?.screens??find(id)?.facts?.screens,find(id)?.screen):windowsOn(mine?.screens,db().screen),
    /** What a session is told about the tools it has. */
    tools(p,id,how={}){const f=(id?lines.get(id)?.hello?.facts??find(id)?.facts:self().facts)??{};return said(needsOf(p),f.tools??[],db().kit)+shelf(f,{...how,others:how.plans?everyone().filter(m=>m.id&&may(m,p)&&m.facts?.toolsAt).map(m=>({name:m.name,facts:m.facts})):[]})},
    /** Work that begins needs these versions: [{need,latest}]. They are agreed on and installed like all others. What cannot be looked up now is tried again with the next button. */
    demand,
    /** A project needs these from now on, instead of what it had of the same tool. */
    adopt:takeOn,
    touch,wrote,progress,brief,correction,
    /** Whether a tool can get a recipe, and what is known about it: {need,label,why,here,tool}. */
    lacking(need,p){const low=String(need).toLowerCase(),x=parts(low),f=(p?.needs?.found??[]).find(y=>y.need===low),here=everyone().flatMap(m=>(m.facts?.tools??[]).filter(t=>!t.made&&(x.tool?t.name===x.tool:t.other&&(low+' ').startsWith(t.name+' '))).map(t=>t.at+(m.id?' on '+m.name:''))).slice(0,3);return {need:low,label:f?.name??label(low),...(f?.why?{why:f.why}:{}),...(here.length?{here}:{}),...(x.tool?{tool:x.tool}:{})}},
    /** Commands of a session on that computer named these folders. */
    named(id,names,at){const f=(id?lines.get(id)?.hello?.facts??find(id)?.facts:self().facts)??{};let any=false;for(const x of f.folders??[])if(names.some(n=>n.toLowerCase()===x.name.toLowerCase())&&mark1(id??'',x.name,at))any=true;return any},
    /** For the audit: where tools belong there, and which ones of the project are not the agreed version. */
    shelf(p,id){const f=(id?lines.get(id)?.hello?.facts??find(id)?.facts:self().facts)??{},off=strays(needsOf(p),f.tools??[],db().kit);return f.toolsAt?{at:f.toolsAt,...(off.length?{off}:{})}:undefined},
    begin:async(id,x)=>call(id,'begin',{...x,needs:(({p,o})=>needsOf(equipped(p,o)))(steps().find(({o})=>o.id===x.oid)),agreed:db().kit,info:await about(x.selection)},30000),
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
        pairs.clear();const id=randomBytes(9).toString('base64url'),key=randomBytes(32).toString('base64url');const only=a.projects?a.projects.map(x=>project(x).id):undefined;pairs.set(id,{key,until:now()+minutes*60000,code:'',...(only?{only}:{})});start();ok(server,trouble||'Other computers cannot connect.')
        await new Promise(r=>setTimeout(r,100));if(trouble){pairs.clear();throw new RangeError(trouble)}
        pairs.get(id).code='ws1.'+Buffer.from(JSON.stringify({a:list,p:server.port(),i:id,k:key})).toString('base64url');return
      }
      if(a.op==='machineAddFor'){const x=[...pairs.values()].find(x=>!x.used);ok(x,'This code has expired');if(a.projects===null)delete x.only;else{ok(Array.isArray(a.projects),'Choose projects');x.only=a.projects.map(x=>project(x).id)}return}
      if(a.op==='machineAddStop'){pairs.clear();if(!list().length)stop();return}
      if(a.op==='machinePort'){
        ok(Number.isInteger(a.port)&&a.port>=1024&&a.port<=65535,'Choose a port from 1024 to 65535');const address=String(a.address??'').trim();ok(!address||/^[\w.-]{1,253}$/.test(address),'Enter a name or an IP address, without a port')
        if(a.port!==(db().network?.port??usualPort))ok(!list().length,'Remove the other computers first: they know this one by its port.')
        db().network={port:a.port,...(address?{address}:{})};stop();save();return start()
      }
      if(a.op==='machineScreens')return view1()
      if(a.op==='machineHere'){db().hereTags=words(a.tags);return save()}
      // The next session starts from what is here, without what the last one changed over there.
      if(a.op==='machineRelease'){const o=project(a.project).objectives.find(x=>x.id===a.id),r=o?.runs.at(-1);ok(r?.void&&r.host&&!o.live,'Nothing waits for another computer here');await soon([mark(project(a.project),o,r)]);ok(o.runs.at(-1)===r&&!o.live,'This moved on meanwhile');r.left=true;return save()}
      if(a.op==='machineRule'){
        // Of a project, or without one of a role in all projects.
        const p=a.project?project(a.project):db(),rules=p.rules??[];if(a.drop!==undefined){p.rules=rules.filter(r=>r.id!==a.drop);return save()}
        if(a.lift!==undefined){p.rules=rules.map(r=>r.kind==='never'&&!r.role&&!r.words?{...r,on:r.on.filter(x=>x!==a.lift)}:r).filter(r=>r.words||r.kind==='any'||r.on.length);return save()}
        const any=a.kind==='any',role=String(a.role??'').trim();ok(['never','only'].includes(a.kind)||any&&a.project&&role,'Choose never or only');ok(role.length<=80&&(a.project||role),'Choose a role');const on=any?[]:[...new Set(a.on??[])],text=any?'':words(a.words).join(', ')
        ok(on.every(x=>x===''||find(x)),'Unknown computer');ok(any||!!on.length!==!!text,'Choose a computer, or say what it has to have');ok(rules.length<60,'There are too many exceptions already')
        const of=r=>(r.role??'').toLowerCase()===role.toLowerCase(),same=r=>of(r)&&r.kind===a.kind,put={id:uid(),...(role?{role}:{}),kind:a.kind,on,...(text?{words:text}:{}),at:now()}
        // A second computer joins the sentence that is there, and the opposite word about the same computer goes. "Any computer" stands alone.
        const kept=rules.filter(r=>!of(r)||!any&&r.kind!=='any').map(r=>of(r)&&r.kind!==a.kind&&!r.words?{...r,on:r.on.filter(x=>!on.includes(x))}:r).filter(r=>r.words||r.kind==='any'||r.on.length),old=!text&&!any&&kept.find(r=>same(r)&&!r.words)
        p.rules=old?kept.map(r=>r===old?{...r,on:[...new Set([...r.on,...on])],at:now()}:r):kept.some(r=>same(r)&&r.words===text&&text)?kept:[...kept,put]
        // What projects say in the same words comes from here now. What they say differently stays, and goes before.
        if(!a.project){const say=l=>l.filter(of).map(r=>[r.kind,r.words??'',[...r.on].sort().join()].join()).sort().join('|'),here=say(p.rules);for(const q of db().projects)if(q.rules?.some(of)&&say(q.rules)===here)q.rules=q.rules.filter(r=>!of(r))}
        return save()
      }
      if(a.op==='machineNeeds'){
        const p=project(a.project),n=p.needs??={},put=(k,x)=>{n[k]=[...new Set([...(n[k]??[]),x])]},off=(k,x)=>{n[k]=(n[k]??[]).filter(y=>y!==x)}
        for(const x of a.add??[]){ok(typeof x==='string'&&x.trim()&&x.length<=60,'Name one tool');const need=tidy(x),{tool}=parts(need);ok((n.add??[]).length<40,'There are too many already');off('no',need);if(tool&&tool!=='dotnet')n.add=(n.add??[]).filter(y=>parts(y).tool!==tool);if(!(n.sure??[]).includes(need)||tool&&needsOf(p).every(y=>y!==need))put('add',need)}
        for(const x of a.no??[]){ok(typeof x==='string'&&x.length<=60,'Name one tool');off('add',x);if([...(n.sure??[]),...hints(p).map(y=>y.need),...extras(p).map(y=>y.need)].includes(x))put('no',x)}
        return save()
      }
      // A recipe that a session wrote: the owner lets it run, or puts it away.
      if(a.op==='machineRecipe'){
        const x=cook[a.tool];ok(x?.next,'This recipe is not there any more')
        if(a.yes){ok(['ask','failed'].includes(x.next.state),'It is being tried already');x.pledge=pledge(x.next.recipe);attempt(a.tool);return}
        ok(x.next.state!=='trying','It is being tried. Wait until that is done');if(x.on){delete x.next;x.pledge=pledge(x.on)}else delete cook[a.tool];keepBook();return
      }
      // One more version of a tool beside the one that is there, for the projects that use that, or one of several not any longer.
      if(a.op==='machineVersion'){
        const all=db().projects.filter(p=>needsOf(p).includes(a.need)),x=parts(a.need);ok(all.length&&x.tool,'No project needs this tool')
        if(a.off){for(const p of all){ok(needsOf(p).filter(n=>parts(n).tool===x.tool).length>1,'It is the only version there');p.needs.add=(p.needs.add??[]).filter(y=>y!==a.need);if((p.needs.sure??[]).includes(a.need))p.needs.no=[...new Set([...p.needs.no??[],a.need])]}return save()}
        const v=String(a.version??'').trim().replace(/^v/i,'');ok(/^\d+(\.\d+){0,3}$/.test(v),'Write a version, such as 3.14 or 5.3.1');const need=tidy(x.tool+' '+v+(x.net?' .net':''));ok(need!==a.need&&!all.every(p=>needsOf(p).includes(need)),label(need)+' is on the list already')
        ok(able(need),'Workstreams cannot install this tool yet');const got=await kit.resolve(need).catch(()=>undefined);ok(got,'Its makers have no '+label(need));for(const p of all)takeOn(p,[{need,also:true}])
        await demand([{need}]);return
      }
      // A tool that no project names, on one more computer, or not any longer.
      if(a.op==='machinePlace'){
        const on=placed()[a.tool];ok(on&&(!a.id||find(a.id)),'This tool is not on the list any more');db().kit={...db().kit,'#placed':{...placed(),[a.tool]:a.off?on.filter(x=>x!==(a.id??'')):[...new Set([...on,a.id??''])]}};save();if(!a.off)await spread(true);return
      }
      // The same version of a tool on every computer: a version the owner typed, or all of them at once, installed wherever it is missing.
      if(a.op==='machineKit'){
        const unreached=()=>{throw new RangeError('The list of Python packages could not be reached, so nothing was changed. Try again later')}
        if(a.need!==undefined){
          ok(wishes().includes(a.need)&&able(a.need),'No project needs this tool')
          if(a.latest!==undefined){const {[a.need]:_,...rest}=db().kit?.['#latest']??{},{'#latest':__,...k}=db().kit??{},now2=a.latest?{...rest,[a.need]:true}:rest;db().kit={...k,...(Object.keys(now2).length?{'#latest':now2}:{})};save();if(a.latest){await newest(a.need);ok(!astray.has(a.need),'It follows the newest version from now on, but the look just now failed: '+astray.get(a.need))}return}
          const v=String(a.version??'').trim().replace(/^v/i,'');ok(/^\d+(\.\d+){0,3}$/.test(v),'Write a version, such as 5.3.1')
          const x=parts(a.need);ok(versionsOf(a.need,[{name:x.tool,version:v,all:[v],net:x.net}]).length,label(a.need)+' is what the projects need. Change it there first')
          const got=await kit.resolve(a.need,v);ok(got,'Its makers have no '+label(a.need)+' in version '+v);if(ofNeed(a.need))await weighed(ofNeed(a.need),got)
          // Typed by hand means pinned.
          const {[a.need]:_,...still}=db().kit?.['#latest']??{},{'#latest':__,...k0}=db().kit??{},next={...k0,...(Object.keys(still).length?{'#latest':still}:{}),[a.need]:got};agreed(parts(a.need).tool==='python'?await suited(next).catch(unreached):next);await spread(true);return
        }
        const open=wishes().filter(n=>able(n)&&!db().kit?.[n]),got=await Promise.all(open.map(n=>settle(n).catch(()=>undefined)))
        const packs={...db().kit?.['#packages']},have=everyone().flatMap(m=>m.facts?.tools??[]).filter(t=>t.name==='python'&&t.packs)
        // What the scripts of the projects import, in the version that is in use here. One that is on no computer is not missed.
        for(const k of new Set(db().projects.filter(p=>needsOf(p).some(n=>parts(n).tool==='python')).flatMap(p=>p.needs?.packs??[])))if(!packs[k]&&!db().kit?.['#without']?.[k]){const v=(have.find(t=>t.first&&t.packs[k])??have.find(t=>t.packs[k]))?.packs[k];if(v)packs[k]=v}
        agreed(await suited({...db().kit,...Object.fromEntries(open.flatMap((n,i)=>got[i]?[[n,got[i]]]:[])),...(Object.keys(packs).length?{'#packages':packs}:{})}).catch(unreached))
        ok(await spread(true)||!got.some(x=>!x),'The pages of the makers could not be reached. Try again later');return
      }
      // A tool that nobody used for a month: the owner keeps it for another one, or frees the space.
      if(a.op==='machineIdle'){
        const x=idle().find(x=>x.id===(a.id??'')&&x.name===a.name);ok(x,'This tool is not on the list any more');if(a.keep){since().on[x.id]??={};since().on[x.id][x.name]=now();return save()}
        if(x.id)await call(x.id,'tools',{remove:x.name},600000);else await kit.remove(x.name);delete since().on[x.id]?.[x.name];return save()
      }
      if(a.op==='machineTools'){
        const p=a.project?project(a.project):undefined,m=a.id?find(a.id):self();ok(m,'This computer is no longer in the list');const l=a.id&&lines.get(a.id),x=a.id?{...m,facts:l?.hello?.facts??m.facts}:m
        ok(!a.id||l?.hello,m.name+' is not connected');ok(!a.id||l.hello.tools,m.name+' has a version that cannot install tools yet. Update it first.')
        if(a.forget){if(a.id)await call(a.id,'tools',{forget:a.forget});else kit.forget(a.forget);return}
        if(a.look){if(a.id)await call(a.id,'tools',{look:true},60000);else await kit.refresh();return}
        const needs=[...new Set((p?[p]:db().projects.filter(p=>(!a.id||may(m,p)&&!p.needs?.modules)&&!barred(p,'',a.id??'',x))).flatMap(p=>p.needs?variants(p):[p]).flatMap(p=>wanting(p,x)))];ok(needs.length,'Nothing is missing there that Workstreams can install');for(const n of needs)if(ofNeed(n)&&parts(n).version)await weighed(parts(n).tool,parts(n).version).catch(()=>{});if(a.id){ok(l.hello.recipes||!needs.some(ofNeed),m.name+' has a version that does not know recipes yet. Update it first.');await call(a.id,'tools',{...withBook(needs),needs})}else kit.install(needs);return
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
        // Said at once, or with the next contact.
        if(a.suites!==undefined){ok(Number.isInteger(a.suites)&&a.suites>=1&&a.suites<=8,'Choose 1–8 full test runs');m.suites=a.suites;const l=lines.get(m.id);if(l?.hello&&!old(l))l.line.call('keep',wanted(m.id),60000).catch(()=>{})}
        if(a.off!==undefined){ok(typeof a.off==='boolean','Choose on or off');if(a.off)m.off=true;else delete m.off}
        if(a.projects!==undefined){if(a.projects===null)delete m.only;else{ok(Array.isArray(a.projects),'Choose projects');m.only=[...new Set(a.projects.map(x=>project(x).id))]}}
        if(a.screen!==undefined){const s=chosen(a.screen);if(s)m.screen=s;else delete m.screen}
        if(a.tags!==undefined)m.tags=words(a.tags);return save()
      }
      ok(a.op==='machineRemove','Unknown action');ok(!lines.get(m.id)?.hello||old(lines.get(m.id))||!wanted(m.id).sids.length,'Sessions still run on '+m.name+'. Stop them or let them finish first.')
      await soon(steps().filter(({o})=>o.runs.at(-1)?.host===m.id&&o.runs.at(-1).void).map(({p,o})=>mark(p,o)));if(!find(m.id))return
      delete keys[m.id];await secrets.set(JSON.stringify(keys));db().machines=list().filter(x=>x!==m);for(const p of [db(),...db().projects])if(p.rules)p.rules=p.rules.map(r=>r.words?r:{...r,on:r.on.filter(x=>x!==m.id)}).filter(r=>r.words||r.kind==='any'||r.on.length);lines.get(m.id)?.line.close();save();if(!list().length&&!pairs.size)stop()
    },
    close(){closed=true;clearInterval(timer);clearInterval(tooled);clearTimeout(first);stop();for(const l of lines.values())l.line.close()}
  }
}
/** Without other computers everything runs here. For tests, and until the hub is there. */
export const alone={keeps:()=>false,sounds:id=>!id,has:()=>false,find:()=>undefined,name:()=>'the other computer',busy:()=>false,tests:()=>({}),stop(){},archive(){},mark:async()=>{},claim:async()=>{},open:()=>false,here:()=>undefined,tools:()=>'',look:async()=>{},window:()=>'',unfit:()=>'it is not connected',spots:()=>'',spot:()=>({}),shelf:()=>undefined,touch(){},named:()=>false}
