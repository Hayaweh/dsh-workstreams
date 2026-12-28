// What the chat of a lead shows on its card: the last things that were said, and what it is doing now. Made from the events that
// DSH keeps of the chat.
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s,words=c=>(c||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n').trim()
/** Stands before the list of files that came with a message, one per line with its size. */
export const enclosed='Files from the owner with this message, on this computer. Open them with your tools and leave them where they are:'
/** A message of the owner without that list: {text, files}. */
export function spoken(said){
  const i=said.lastIndexOf(enclosed);if(i<0)return {text:cut(said,8000)}
  const files=said.slice(i+enclosed.length).split('\n').flatMap(l=>{const m=/^- (.+) \(([^()]+)\)$/.exec(l.trim());return m?[{name:m[1].split(/[\\/]/).at(-1),size:m[2]}]:[]})
  return {text:cut(said.slice(0,i).trim(),8000),files}
}
/** What waits until the lead reads it, from the queue DSH keeps. */
export const queued=list=>(list||[]).filter(x=>x.placement!=='context').map(x=>({id:String(x.id),...spoken(words(x.content))}))
/** One tool call in a few words. */
export function calling(name,args){
  let a;try{a=typeof args==='string'?JSON.parse(args):args}catch{ /* Cut off. */ }
  const said=k=>typeof a?.[k]==='string'&&a[k].trim(),page=()=>{try{const u=new URL(a.url);return u.hostname+(u.pathname.length>1?u.pathname:'')}catch{ /* No address. */ }}
  const what=name==='ask_user_question'?String(a?.questions?.[0]?.question??''):name==='workstreams'?[said('op'),said('key')||said('text')].filter(Boolean).join(' '):name==='workstreams_propose'?[said('kind'),said('key')].filter(Boolean).join(' '):said('description')||page()||(said('file_path')||said('path')||'').split(/[\\/]/).at(-1)||said('pattern')||said('q')||said('query')||[].concat(a?.queries||[]).filter(x=>typeof x==='string').join(', ')||said('command')
  return {name:cut(String(name),60),...(what?{what:cut(what.replace(/\s+/g,' '),140)}:{})}
}
/** running: DSH says that a turn goes on. most: how many lines. */
export function talk(events,running,most=14){
  const lines=[],open=new Map();let ended,squeeze=false,at=0
  for(const e of [...events].sort((a,b)=>a.seq-b.seq)){
    // Old results are shortened later on. That is not something it does now.
    if(e.surfaceOp?.op==='replace'||e.type==='compaction/prune')continue
    const d=e.data||{};if(e.time)at=e.time
    if(e.type==='turn/start'){open.clear();ended=undefined}
    else if(e.type==='turn/end'){open.clear();squeeze=false;ended=d.reason?.kind}
    else if(/^compaction\/(start|end)/.test(e.type))squeeze=e.type==='compaction/start'
    else if(e.type==='user/message'){const text=d.source?.kind==='user'&&words(d.content);if(text)lines.push({id:e.seq,who:'you',...spoken(text),at:e.time})}
    else if(e.type==='assistant/message'){const text=words(d.message?.content);if(text)lines.push({id:e.seq,who:'lead',text:cut(text,20000),at:e.time})}
    else if(e.type==='tool/call'){
      const x=calling(d.name,d.arguments);open.set(d.callId,x);if(lines.at(-1)?.who!=='tools')lines.push({id:e.seq,who:'tools',calls:[],n:0,at:e.time})
      const l=lines.at(-1);l.n++;l.calls=[...l.calls,x].slice(-8)
    }
    else if(e.type==='tool/result')open.delete(d.message?.toolCallId)
  }
  const list=[...open.values()]
  return {running:!!running,at,lines:lines.slice(-most),...(lines.length>most?{older:true}:{}),...(running?{now:squeeze?'room':list.length?'tools':'thinks',calls:list.slice(-3),more:Math.max(0,list.length-3)}:ended&&ended!=='completed'?{cut:ended==='aborted'?'stopped':'error'}:{})}
}