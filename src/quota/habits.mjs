// How a session used its context: what lay in front of its work, how often it was summarised, and how long it paused. Read from
// its log by usage-scan.mjs, for the ideas on the page Costs. Everything is a sum, so one session stays below a kilobyte or two.
// s.habits: steps, start (tokens of the first request), sent (characters in front of it: system, tools, skills, all), grown,
// sums [how often, tokens before, tokens after, then the calls: input, output, read, written, and what was written again after],
// waits [how often, tokens sent again] for commands that ran past the cache, then the same for every other pause, used and loaded: which tools and skills, how often,
// window and cap: what the model can hold and answer. at: how far the log was read. tools and skills: which list it had, a key in lists of the index. last, open, long and held are for reading on.
import {createHash} from 'node:crypto'
const wanted=/^\{"type":"(system\/message|user\/message|request\/header|request\/context|tool\/call|tool\/result|turn\/start|approval\/asked)"/
// A pause this long is worth a look, and only a loss of so many tokens is one.
const pause=300000,lost=3000
let lists={}
export const keep=x=>{lists=x}
const fresh=()=>({steps:0,start:0,sent:[0,0,0,0],grown:0,sums:[0,0,0,0,0,0,0,0],waits:[0,0,0,0],used:{},loaded:{}})
const size=x=>typeof x==='string'?x.length:JSON.stringify(x??'').length,words=list=>(Array.isArray(list)?list:[]).reduce((n,x)=>n+(x.text?.length??0),0)
const named=list=>{const key=createHash('sha1').update(JSON.stringify(list)).digest('hex').slice(0,12);lists[key]??=list;return key}
const count=(o,k)=>{if(o[k]||Object.keys(o).length<300)o[k]=(o[k]||0)+1}
/** A line of the log that is no answer of a model. */
export function heard(line,s){
  const type=wanted.exec(line)?.[1];if(!type)return
  const h=s.habits??=fresh(),first=!h.steps
  if(type==='tool/result'){if(h.open){const id=/"callId":"([^"]+)"/.exec(line)?.[1],at=h.open[id];if(at){delete h.open[id];const to=Number(/"time":(\d+)/.exec(line)?.[1]??at);h.long=Math.max(h.long??0,to-at)}}return}
  if(type==='turn/start'||type==='approval/asked'){h.held=1;return}
  if(type==='user/message'&&!first&&!line.includes('"skill-catalog"'))return
  let e;try{e=JSON.parse(line)}catch{return}
  const d=e.data??{};if(e.time<s.created)return
  if(type==='tool/call'){
    if(!d.name)return
    count(h.used,d.name);(h.open??={})[d.callId]=e.time
    if(/^skill$/i.test(d.name))try{count(h.loaded,String(JSON.parse(d.arguments).name))}catch{ /* Cut off. */ }
  }else if(type==='request/context')h.window=d.contextWindow
  else if(type==='request/header'){
    const tools=d.header?.tools;h.cap=d.header?.config?.maxTokens??h.cap;if(!tools)return
    const list=Object.fromEntries(tools.map(t=>[t.name,size(t)]));h.tools=named(list);if(first)h.sent[1]=size(tools)
  }else if(type==='system/message'){if(first)h.sent[0]=words(d.message?.content)}
  else{
    const from=d.source??d.message?.source,text=words(d.content??d.message?.content)
    if(from?.kind==='skill-catalog'&&Array.isArray(from.entries)){h.skills=named(Object.fromEntries(from.entries.map(x=>[x.name,size(x.name)+size(x.description)+5])));if(first)h.sent[2]=text}
    if(first)h.sent[3]+=text
  }
}
/** An answer of a model or a summary, n: input, output, cache read, cache write. */
export function answered(e,n,s){
  const h=s.habits??=fresh(),context=n[0]+n[2]+n[3]
  if(e.type==='compaction/summary'){if(!h.last)return;h.sums[0]++;h.sums[1]+=h.last[1];n.forEach((x,k)=>{h.sums[3+k]+=x});h.summed=1;return}
  if(e.type!=='assistant/message'||!context)return
  h.steps++
  if(!h.last)h.start=context
  else if(h.summed){h.sums[2]+=context;h.sums[7]+=n[3]}
  else{
    const more=context-h.last[1],gone=h.last[1]-n[2];if(more>0&&more<200000)h.grown+=more
    if(e.time-h.last[0]>pause&&gone>lost){const k=!h.held&&h.long>pause*.66?0:2;h.waits[k]++;h.waits[k+1]+=gone}
  }
  h.last=[e.time,context];delete h.summed;delete h.long;delete h.held;delete h.open
}
