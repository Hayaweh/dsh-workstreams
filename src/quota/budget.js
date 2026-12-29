import {execFile} from 'node:child_process'
import {readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {kindOf as work} from '../engine/jobs.js'
import {day,under,sharing,quarter} from './usage-scan.mjs'
import {tested} from './test-time.mjs'
import {account} from './quota.js'

const names={anthropic:'Anthropic',openai:'OpenAI','codex-runtime':'OpenAI','kimi-coding':'Moonshot (Kimi)',moonshotai:'Moonshot (Kimi)',kimi:'Moonshot (Kimi)',unsloth:'Local models','lm-studio':'Local models',ollama:'Local models'}
// Prompt sizes are stored in steps: up to 100k, up to 272k, above.
const floor=[0,100000,272000]
export function cost(price,step,n){
  const tier=price.tiers.filter(t=>t[0]<=floor[step]).sort((a,b)=>b[0]-a[0])[0],r=tier?tier.slice(1):price.rate
  return (n[0]*r[0]+n[1]*r[1]+n[2]*r[2]+n[3]*r[3])/1e6
}
// What a session was for, as on the Timeline.
export const kindOf=(o,r)=>r.vets?'review':r.index<0||o.items[r.index]?.plan&&r.role===o.items[r.index].role?'plan':work(o.items[r.index]??{role:r.role,scope:r.access?.sandbox==='read-only'?'read only':''})!=='make'?'review':'edit'
// Which project a folder belongs to, and which one a session in a shared folder most likely worked on.
function owners(db,projects){
  const roots=projects.flatMap(p=>{const home=resolve(p.cwd).toLowerCase();return [home,...(db.roots?.[home]??[])].map(top=>[top,p.id])}).sort((a,b)=>b[0].length-a[0].length)
  const owner=new Map(),find=cwd=>{if(!owner.has(cwd)){const at=cwd?resolve(cwd).toLowerCase():'';owner.set(cwd,roots.find(([top])=>under(at,top))?.[1])}return owner.get(cwd)}
  // Counts only when at least 80% of the project files a session used belong to one project.
  function guess(s){
    const votes=new Map();let all=0
    for(const [path,n] of Object.entries(s.paths??{})){const id=find(path);if(id){votes.set(id,(votes.get(id)||0)+n);all+=n}}
    const top=[...votes].sort((a,b)=>b[1]-a[1])[0]
    return top&&top[1]>=all*.8?top[0]:undefined
  }
  return {find,guess}
}
/** Spend between two moments, to a quarter of an hour, and in the same time before if that is known. objectives: all that the given ones used until now. */
export function period(db,projects,from,to,objectives=[],shared=[]){
  const {find,guess}=owners(db,projects),a=Math.floor(from/quarter),b=Math.floor(to/quarter),out={total:0,own:{},other:0,models:{},kinds:{},unpriced:0,objectives:{},week:0,month:0};let before=0
  const week=day(to-6*86400000),last=day(to),purpose=new Map(projects.flatMap(p=>p.objectives.flatMap(o=>o.runs.map(r=>[r.sid,kindOf(o,r)]))))
  const mine=new Map(),trees=[];for(const {o,all} of objectives)for(const x of all){if(x.tree)trees.push([resolve(x.tree.cwd).toLowerCase(),o.id]);for(const r of x.runs)mine.set(r.sid,(mine.get(r.sid)||new Set()).add(o.id))}
  const seen=new Map(),used=cwd=>{if(!seen.has(cwd)){const at=cwd?resolve(cwd).toLowerCase():'';seen.set(cwd,trees.filter(([top])=>under(at,top)).map(x=>x[1]))}return seen.get(cwd)}
  for(const [key,s] of Object.entries(db.files)){
    const sid=key.slice(key.indexOf('/')+1),sessions=mine.get(sid)??[],kind=purpose.get(sid)??'other'
    for(const [k,n] of Object.entries(s.rows)){
      const [at,model,step,...rest]=k.split('|'),price=db.prices?.[model];if(!price)continue
      const x=cost(price,Number(step),n);if(at<=last){if(at>=week)out.week+=x;if(at.slice(0,7)===last.slice(0,7))out.month+=x}
      for(const id of new Set([...sessions,...used(rest.join('|'))]))out.objectives[id]=(out.objectives[id]||0)+x
    }
    for(const [k,n] of Object.entries(s.fine??{})){
      const [at,model,step,...rest]=k.split('|'),q=Number(at),cwd=rest.join('|'),price=db.prices?.[model];if(q>=b||q<a-(b-a))continue
      if(!price){if(q>=a)out.unpriced+=n[4];continue}
      const x=cost(price,Number(step),n);if(q<a){before+=x;continue}
      const id=find(cwd)??(s.paths&&sharing(shared)(cwd)?guess(s):undefined),name=model.slice(model.indexOf('/')+1)
      out.total+=x;out.models[name]=(out.models[name]||0)+x;out.kinds[kind]=(out.kinds[kind]||0)+x;if(id)out.own[id]=(out.own[id]||0)+x;else out.other+=x
    }
  }
  return {...out,...((db.fine||0)<=2*from-to?{before}:{})}
}
/** Spend per project and provider: today, this week (from Monday), this month, all time. Also per project for each of the last 30 days. */
export function summarize(db,projects,now=Date.now(),shared=[]){
  const d=new Date(now),monday=new Date(d.getFullYear(),d.getMonth(),d.getDate()-(d.getDay()+6)%7)
  const from=[day(now),day(monday),day(new Date(d.getFullYear(),d.getMonth(),1)),'']
  const zero=()=>[0,0,0,0],add=(a,at,x)=>from.forEach((f,i)=>{if(at>=f)a[i]+=x})
  const total=zero(),own=new Map(projects.map(p=>[p.id,zero()])),guessed=new Map(projects.map(p=>[p.id,zero()])),folders=new Map(),providers=new Map(),unpriced=new Map(),days=new Map();let since=''
  for(let i=29;i>=0;i--)days.set(day(new Date(d.getFullYear(),d.getMonth(),d.getDate()-i)),{own:{},other:0})
  const {find,guess}=owners(db,projects)
  for(const s of Object.values(db.files))for(const [key,n] of Object.entries(s.rows)){
    const [at,model,step,...rest]=key.split('|'),cwd=rest.join('|'),price=db.prices?.[model]
    if(!since||at<since)since=at
    if(!price){unpriced.set(model,(unpriced.get(model)||0)+n[4]);continue}
    const x=cost(price,Number(step),n),known=find(cwd),id=known??(s.paths&&sharing(shared)(cwd)?guess(s):undefined),provider=names[model.split('/')[0]]??model.split('/')[0]
    add(total,at,x)
    const then=days.get(at);if(then)if(id)then.own[id]=(then.own[id]||0)+x;else then.other+=x
    if(id){add(own.get(id),at,x);if(!known)add(guessed.get(id),at,x)}
    else{if(!folders.has(cwd))folders.set(cwd,zero());add(folders.get(cwd),at,x)}
    if(!providers.has(provider))providers.set(provider,{name:provider,cost:zero(),models:new Map()})
    const p=providers.get(provider),m=model.slice(model.indexOf('/')+1);add(p.cost,at,x)
    if(!p.models.has(m))p.models.set(m,{name:m,cost:zero(),source:price.source});add(p.models.get(m).cost,at,x)
  }
  const most=(a,b)=>b.cost[3]-a.cost[3],other=[...folders].map(([name,cost])=>({name:name||'Unknown folder',cost})).sort(most)
  return {since,total,projects:projects.map(p=>({id:p.id,name:p.name,cost:own.get(p.id),guessed:guessed.get(p.id)[3]})).sort(most),
    other:{cost:other.reduce((a,x)=>a.map((v,i)=>v+x.cost[i]),zero()),folders:other.slice(0,12)},
    providers:[...providers.values()].map(p=>({...p,models:[...p.models.values()].sort(most)})).sort(most),
    days:[...days].map(([day,x])=>({day,...x})),unpriced:[...unpriced].map(([name,calls])=>({name,calls})),skipped:db.skipped||0}
}
/** For pacing: sums per subscription, project ('' for the rest) and quarter of an hour, and what each session cost so far. */
export function sums(db,projects,shared=[]){
  const {find,guess}=owners(db,projects),out={sums:new Map(),totals:new Map(),sessions:new Map()},add=(m,q,x)=>m.set(q,(m.get(q)||0)+x),of=(m,k)=>{if(!m.has(k))m.set(k,new Map());return m.get(k)}
  for(const [key,s] of Object.entries(db.files)){
    const sid=key.slice(key.indexOf('/')+1)
    for(const [k,n] of Object.entries(s.rows)){const [,model,step]=k.split('|'),price=db.prices?.[model];if(price)add(out.sessions,sid,cost(price,Number(step),n))}
    for(const [k,n] of Object.entries(s.fine??{})){
      const [at,model,step,...rest]=k.split('|'),cwd=rest.join('|'),price=db.prices?.[model];if(!price)continue
      const x=cost(price,Number(step),n),id=account(model.split('/')[0]),q=Number(at);add(of(out.totals,id),q,x);add(of(of(out.sums,id),find(cwd)??(s.paths&&sharing(shared)(cwd)?guess(s):undefined)??''),q,x)
    }
  }
  return out
}
export function budget(dir,file,projects,shared=[]){
  let summed,child,scannedAt=0,through=0,failed=false,closed=false,cache,stamp
  const script=fileURLToPath(new URL('./usage-scan.mjs',import.meta.url))
  function scan(){
    if(child||closed||Date.now()-scannedAt<9000)return
    // Deleted objectives still count: their money was spent on this project.
    const began=Date.now(),list=projects().map(p=>{const trees=[...p.objectives.flatMap(o=>o.tree?[o.tree]:[]),...(p.gone||[])];return {cwd:p.cwd,trees:trees.map(x=>x.cwd),shared:trees.flatMap(x=>x.home?[x.home]:[])}})
    try{
      child=execFile(process.execPath,[script,dir,file,JSON.stringify(list),JSON.stringify(shared)],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,timeout:600000},e=>{child=null;scannedAt=Date.now();failed=!!e;if(!e)through=began})
    }catch{child=null;scannedAt=Date.now();failed=true}
  }
  function read(){
    scan()
    const state={scanning:!!child,failed}
    try{
      const at=statSync(file).mtimeMs
      if(at!==stamp){cache=JSON.parse(readFileSync(file,'utf8'));stamp=at}
      return {...state,...summarize(cache,projects(),Date.now(),shared)}
    }catch{return state}
  }
  // Anything else that is worked out from the index. Nothing until there is one.
  function look(f){
    scan()
    const state={scanning:!!child,failed}
    try{const at=statSync(file).mtimeMs;if(at!==stamp){cache=JSON.parse(readFileSync(file,'utf8'));stamp=at}}catch{return state}
    try{return {...state,...f(cache)}}catch{return {...state,failed:true}}
  }
  // Spend of a period for the daily report. Nothing until the logs were read after its end, unless late.
  function spent(from,to,objectives,late){
    if(through<to){scan();if(!late)return}
    try{
      const at=statSync(file).mtimeMs;if(at!==stamp){cache=JSON.parse(readFileSync(file,'utf8'));stamp=at}
      return cache.version>3?period(cache,projects(),from,to,objectives,shared):undefined
    }catch{return}
  }
  // through: how far the logs were read. Nothing before they were read once since the start.
  function ledger(){
    if(Date.now()-through>120000)scan()
    if(!through)return
    try{
      const at=statSync(file).mtimeMs;if(at!==stamp){cache=JSON.parse(readFileSync(file,'utf8'));stamp=at}
      if(!(cache.version>3))return
      const key=stamp+projects().map(p=>p.id+p.cwd).join();if(summed?.key!==key)summed={key,...sums(cache,projects(),shared)}
      return {...summed,through}
    }catch{return}
  }
  // When the sessions of the board ran tests and waited to test. ready: false until older logs have been read once for this.
  function testing(){
    scan()
    const state={scanning:!!child,ready:false,sessions:{}}
    try{
      const at=statSync(file).mtimeMs;if(at!==stamp){cache=JSON.parse(readFileSync(file,'utf8'));stamp=at}
      if(cache.version<3)return state
      const mine=new Set(projects().flatMap(p=>p.objectives.flatMap(o=>o.runs.map(r=>r.sid))))
      for(const [key,s] of Object.entries(cache.files)){const sid=key.slice(key.indexOf('/')+1);if(!mine.has(sid))continue;const list=tested(s);if(list.length)state.sessions[sid]=list}
      return {...state,ready:true}
    }catch{return state}
  }
  return {read,look,scan,spent,testing,ledger,close(){closed=true;child?.kill()}}
}