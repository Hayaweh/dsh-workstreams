// Reads DSH session logs and keeps daily token totals. Runs as its own low-priority process: decoding is heavy.
// Usage: usage-scan.mjs <sessions dir> <usage.json> <projects as JSON [{cwd,trees,shared}]> <shared folder names as JSON>
import {put} from '../store.js'
import {readFileSync,readdirSync,statSync,openSync,readSync,closeSync,existsSync} from 'node:fs'
import {join,dirname,resolve,sep} from 'node:path'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {zstdDecompressSync} from 'node:zlib'
import os from 'node:os'
import {note} from './test-time.mjs'
import {heard,answered,keep} from './habits.mjs'

const magic=Buffer.from([0x28,0xb5,0x2f,0xfd])
export const day=at=>{const d=new Date(at),n=x=>String(x).padStart(2,'0');return `${d.getFullYear()}-${n(d.getMonth()+1)}-${n(d.getDate())}`}
// Requests with a long prompt can cost more. The known price steps are 100k and 272k prompt tokens.
// Costs of a report from 9:00 to 9:00 need more than daily totals, so the last weeks are also kept in quarters of an hour.
export const quarter=900000,recent=35*86400000
export const size=n=>n>272000?2:n>100000?1:0
const list=dir=>{try{return readdirSync(dir)}catch{return []}}

/** Adds complete, not yet read log frames to one session's totals. */
export function read(buf,s){
  let i=0,start=0,text=''
  while(i<buf.length){
    let j=i,part
    while(!part){
      j=buf.indexOf(magic,j+4);if(j<0)j=buf.length
      try{part=zstdDecompressSync(buf.subarray(i,j))}catch{if(j===buf.length)return start}
    }
    i=j;text+=part.toString('utf8')
    if(!text.endsWith('\n'))continue // a line may continue in the next frame
    for(const line of text.split('\n'))if(line)entry(line,s)
    text='';start=i
  }
  return start
}
// Folder names, set in config.json, where another tool runs sessions for several projects. The files such a session
// uses show which project it worked on.
export const sharing=names=>cwd=>names.length>0&&cwd.toLowerCase().split(/[\\/]/).some(x=>names.includes(x))
let shared=()=>false
const moved=/"(?:workspace-root|working-directory)\/change"/ // DSH renamed this event
function entry(line,s){
  if(s.created!==undefined){note(line,s);heard(line,s)}
  if(line.includes('"type":"tool/call"')&&shared(s.cwd)){
    s.paths??={}
    for(const m of line.matchAll(/\b([a-z]):[\\/]+([^\\/"'\s:*?<>|]+)[\\/]+([^\\/"'\s:*?<>|]+)(?:[\\/]+([^\\/"'\s:*?<>|]+))?/gi)){
      const key=(m[1]+':\\'+m.slice(2).filter(Boolean).join('\\')).toLowerCase()
      if(s.paths[key]||Object.keys(s.paths).length<200)s.paths[key]=(s.paths[key]||0)+1
    }
  }
  if(s.created===undefined||moved.test(line)||line.includes('"usage"')){
    let e;try{e=JSON.parse(line)}catch{return}
    if(s.created===undefined){s.created=e.createdAt??0;s.cwd=s.home??e.cwd??'';return}
    if(/^(workspace-root|working-directory)\/change$/.test(e.type)&&e.data?.cwd){s.cwd=s.home??e.data.cwd;return}
    const u=e.data?.usage;if(!u)return
    const from=e.data.message?.source
    if(from?.provider)s.model=from.provider.replace(/^workstreams-/,'')+'/'+from.model
    // A forked session repeats its parent's messages with their original times.
    if(e.time<s.created||!s.model)return
    const n=[u.inputTokens,u.outputTokens,u.cacheReadTokens,u.cacheWriteTokens].map(x=>x>0?x:0)
    if(!n.some(Boolean))return
    answered(e,n,s)
    // A summary costs, but is no step of the work. Otherwise fewer summaries would make each step look dearer.
    const step=e.type==='compaction/summary'?0:1,row=s.rows[[day(e.time),s.model,size(n[0]+n[2]+n[3]),s.cwd].join('|')]??=[0,0,0,0,0]
    n.forEach((x,k)=>{row[k]+=x});row[4]+=step
    if(e.time<Date.now()-recent)return
    const fine=(s.fine??={})[[Math.floor(e.time/quarter),s.model,size(n[0]+n[2]+n[3]),s.cwd].join('|')]??=[0,0,0,0,0]
    n.forEach((x,k)=>{fine[k]+=x});fine[4]+=step
  }
}
// home: the folder a session is counted for when it ran on another computer, see machines/hub.js.
function sessions(dir,db,far){
  let changed=0
  for(const group of list(dir))for(const id of list(join(dir,group))){
    const names=list(join(dir,group,id)),name=['session.v4.jsonl.zstd','session.jsonl.zstd'].find(x=>names.includes(x))
    if(!name)continue
    const file=join(dir,group,id,name),key=group+'/'+id
    try{
      const {size:bytes}=statSync(file);let s=db.files[key]
      if(s?.name===name&&s.bytes===bytes)continue
      const home=far?{home:readFileSync(join(dir,group,id,'cwd.txt'),'utf8')}:{}
      // Read on by a version that did not know habits: some of them are missing.
      if(!s||s.redo||s.name!==name||bytes<s.offset||s.habits&&s.habits.at!==s.offset)s={name,offset:0,rows:{},...home}
      const load=()=>{const b=Buffer.alloc(bytes-s.offset),fd=openSync(file,'r');try{return b.subarray(0,readSync(fd,b,0,b.length,s.offset))}finally{closeSync(fd)}}
      let buf=load()
      if(s.offset&&buf.length>3&&!buf.subarray(0,4).equals(magic)){s={name,offset:0,rows:{},...home};buf=load()} // rewritten log
      s.offset+=read(buf,s);if(s.habits)s.habits.at=s.offset;s.bytes=bytes;db.files[key]=s;changed++
    }catch{db.skipped=(db.skipped||0)+1}
  }
  return changed // deleted sessions keep their totals
}
const local=new Set(['unsloth','lm-studio','ollama'])
const vendors={'codex-runtime':'openai',kimi:'kimi-coding'}
async function prices(db,web){
  const used=new Set(Object.values(db.files).flatMap(s=>Object.keys(s.rows).map(k=>k.split('|')[1])))
  let find=()=>[]
  try{
    const res=process.resourcesPath||join(dirname(process.execPath),'resources')
    find=(await import(pathToFileURL(join(res,'app.asar/dsh/node_modules/@earendil-works/pi-ai/dist/providers/all.js')).href)).getBuiltinModels
  }catch{ /* Fall back to the public list. */ }
  const row=c=>[c.input,c.output,c.cacheRead,c.cacheWrite]
  db.prices??={}
  const missing=[]
  for(const key of used){
    const cut=key.indexOf('/'),provider=key.slice(0,cut),model=key.slice(cut+1).replace(/-(fast|500k)$/,''),vendor=vendors[provider]??provider
    if(local.has(provider)){db.prices[key]={rate:[0,0,0,0],tiers:[],source:'local'};continue}
    let hit;try{hit=find(vendor).find(x=>x.id===model)?.cost}catch{ /* Unknown vendor. */ }
    if(hit&&(hit.input||hit.output))db.prices[key]={rate:row(hit),tiers:(hit.tiers??[]).map(t=>[t.inputTokensAbove,...row(t)]),source:'DSH price list'}
    else missing.push([key,vendor,model])
  }
  // Only vendors that OpenRouter lists at their own prices. For open models it shows the cheapest host.
  const open=missing.filter(x=>['anthropic','openai'].includes(x[1]))
  if(!web||!open.length||(open.every(x=>db.prices[x[0]])&&Date.now()-(db.pricedAt||0)<86400000))return
  try{
    const {data}=await (await fetch('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(20000)})).json()
    const million=x=>Number(x??0)*1e6,line=p=>[million(p.prompt),million(p.completion),million(p.input_cache_read??p.prompt),million(p.input_cache_write??p.prompt)]
    for(const [key,vendor,model] of open){
      const p=data.find(x=>x.id===vendor+'/'+model.replace(/-(\d+)-(\d+)(?=$|-)/,'-$1.$2'))?.pricing
      if(p&&line(p).every(Number.isFinite))db.prices[key]={rate:line(p),tiers:(p.overrides??[]).filter(t=>t.min_prompt_tokens).map(t=>[t.min_prompt_tokens,...line({...p,...t})]),source:'OpenRouter'}
    }
    db.pricedAt=Date.now()
  }catch{ /* Keep the previous prices. */ }
}
const fold=p=>resolve(p).toLowerCase()
export const under=(p,top)=>p===top||p.startsWith(top.endsWith(sep)?top:top+sep)
// Remembers which folders belong to a project, because its worktrees are deleted over time.
export function claim(db,projects,worktrees){
  db.roots??={}
  const homes=projects.map(p=>fold(p.cwd)),shared=new Set(projects.flatMap(p=>p.shared??[]).map(fold)) // used by every project
  const found=projects.map(p=>[...worktrees(p.cwd),...p.trees].map(fold).filter(x=>x!==fold(p.cwd)))
  projects.forEach((p,i)=>{
    const known=new Set(db.roots[homes[i]]??[]),parents=new Map()
    for(const x of found[i]){known.add(x);parents.set(dirname(x),(parents.get(dirname(x))||0)+1)}
    // A folder with several worktrees of only this project belongs to it, including deleted ones.
    for(const [top,n] of parents)if(n>2&&!shared.has(top)&&dirname(top)!==top&&!homes.some(h=>under(h,top))&&!found.some((f,j)=>j!==i&&f.some(x=>under(x,top))))known.add(top)
    db.roots[homes[i]]=[...known].filter(x=>![...known].some(y=>y!==x&&under(x,y))).sort()
  })
}
function worktrees(cwd){
  try{return execFileSync('git',['--no-optional-locks','-C',cwd,'worktree','list','--porcelain','-z'],{windowsHide:true,timeout:15000,stdio:['ignore','pipe','ignore'],maxBuffer:1<<24}).toString().split('\0').filter(x=>x.startsWith('worktree ')).map(x=>x.slice(9))}catch{return []}
}
export async function scan(dir,file,projects,{web=true,shared:names=[]}={}){
  shared=sharing(names)
  let db;try{db=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;db={version:4,files:{},fine:0}}
  // Version 1 missed renamed folder moves, version 2 had no test times. Read every log that still exists again.
  if(db.version<3){for(const s of Object.values(db.files))Object.assign(s,{redo:true,bytes:-1});db.version=4;db.fine=0}
  // Version 3 had only days. For a first report the last few days are read again.
  if(db.version<4){const from=day(Date.now()-3*86400000);for(const s of Object.values(db.files))if(Object.keys(s.rows).some(k=>k.slice(0,10)>=from))Object.assign(s,{redo:true,bytes:-1});db.version=4;db.fine=Date.now()-2*86400000}
  const old=Math.floor((Date.now()-recent)/quarter);for(const s of Object.values(db.files))if(s.fine)for(const k of Object.keys(s.fine))if(Number(k.slice(0,k.indexOf('|')))<old)delete s.fine[k]
  // Which tools and skills sessions had in front of them, each list once, and steps without summaries. For that, what was done in the
  // projects of the board in the last weeks is read again.
  if(db.habits!==2){db.habits=2;db.lists??={};const from=day(Date.now()-recent),mine=Object.entries(db.roots??{}).flat(2);for(const s of Object.values(db.files))if(s.cwd&&mine.some(x=>under(fold(s.cwd),x))&&Object.keys(s.rows).some(k=>k.slice(0,10)>=from))Object.assign(s,{redo:true,bytes:-1})}
  keep(db.lists??={})
  db.skipped=0
  const before=JSON.stringify([db.roots,db.prices]),changed=sessions(dir,db)+sessions(join(dirname(file),'machines'),db,true)
  claim(db,projects,worktrees);await prices(db,web)
  if(changed||!existsSync(file)||before!==JSON.stringify([db.roots,db.prices])){
    put(file,JSON.stringify(db))
  }
  return changed
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{ /* Optional. */ }
  const [,,dir,file,projects,names='[]']=process.argv
  process.stdout.write(String(await scan(dir,file,JSON.parse(projects),{shared:JSON.parse(names)})))
}