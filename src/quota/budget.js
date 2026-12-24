import {execFile} from 'node:child_process'
import {readFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {day,under,sharing} from './usage-scan.mjs'
import {tested} from './test-time.mjs'

const names={anthropic:'Anthropic',openai:'OpenAI','codex-runtime':'OpenAI','kimi-coding':'Moonshot (Kimi)',moonshotai:'Moonshot (Kimi)',kimi:'Moonshot (Kimi)',unsloth:'Local models','lm-studio':'Local models',ollama:'Local models'}
// Prompt sizes are stored in steps: up to 100k, up to 272k, above.
const floor=[0,100000,272000]
export function cost(price,step,n){
  const tier=price.tiers.filter(t=>t[0]<=floor[step]).sort((a,b)=>b[0]-a[0])[0],r=tier?tier.slice(1):price.rate
  return (n[0]*r[0]+n[1]*r[1]+n[2]*r[2]+n[3]*r[3])/1e6
}
/** Spend per project and provider: today, this week (from Monday), this month, all time. Also per project for each of the last 30 days. */
export function summarize(db,projects,now=Date.now(),shared=[]){
  const d=new Date(now),monday=new Date(d.getFullYear(),d.getMonth(),d.getDate()-(d.getDay()+6)%7)
  const from=[day(now),day(monday),day(new Date(d.getFullYear(),d.getMonth(),1)),'']
  const zero=()=>[0,0,0,0],add=(a,at,x)=>from.forEach((f,i)=>{if(at>=f)a[i]+=x})
  const total=zero(),own=new Map(projects.map(p=>[p.id,zero()])),guessed=new Map(projects.map(p=>[p.id,zero()])),folders=new Map(),providers=new Map(),unpriced=new Map(),days=new Map();let since=''
  for(let i=29;i>=0;i--)days.set(day(new Date(d.getFullYear(),d.getMonth(),d.getDate()-i)),{own:{},other:0})
  const roots=projects.flatMap(p=>{const home=resolve(p.cwd).toLowerCase();return [home,...(db.roots?.[home]??[])].map(top=>[top,p.id])}).sort((a,b)=>b[0].length-a[0].length)
  const owner=new Map(),find=cwd=>{if(!owner.has(cwd)){const at=cwd?resolve(cwd).toLowerCase():'';owner.set(cwd,roots.find(([top])=>under(at,top))?.[1])}return owner.get(cwd)}
  // Counts only when at least 80% of the project files a session used belong to one project.
  function guess(s){
    const votes=new Map();let all=0
    for(const [path,n] of Object.entries(s.paths??{})){const id=find(path);if(id){votes.set(id,(votes.get(id)||0)+n);all+=n}}
    const top=[...votes].sort((a,b)=>b[1]-a[1])[0]
    return top&&top[1]>=all*.8?top[0]:undefined
  }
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
export function budget(dir,file,projects,shared=[]){
  let child,scannedAt=0,failed=false,closed=false,cache,stamp
  const script=fileURLToPath(new URL('./usage-scan.mjs',import.meta.url))
  function scan(){
    if(child||closed||Date.now()-scannedAt<9000)return
    // Deleted objectives still count: their money was spent on this project.
    const list=projects().map(p=>{const trees=[...p.objectives.flatMap(o=>o.tree?[o.tree]:[]),...(p.gone||[])];return {cwd:p.cwd,trees:trees.map(x=>x.cwd),shared:trees.flatMap(x=>x.home?[x.home]:[])}})
    try{
      child=execFile(process.execPath,[script,dir,file,JSON.stringify(list),JSON.stringify(shared)],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,timeout:600000},e=>{child=null;scannedAt=Date.now();failed=!!e})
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
  return {read,scan,testing,close(){closed=true;child?.kill()}}
}