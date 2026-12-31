import {createHash,randomUUID} from 'node:crypto'

const alive=o=>!!o.live||!!o.twins?.some(t=>t.live)||!!o.side?.live
// A board grows to many MB, nearly all of it reports of finished work. The page has those already, so it gets the objectives that
// changed since its last answer, and only the IDs of the others. client.js puts them together again (joinBoard).
export function changes(){
  const id=randomUUID().slice(0,8),seen=new Map();let n=0,rev,top,topAt=0
  const print=x=>createHash('sha1').update(x).digest('base64')
  /** The answer as JSON. have: the tag of the last answer that the page put together. calm: say so when nothing changed. */
  return (board,have,calm)=>{
    // Everything the engine changes is saved, which raises rev. Only what a session does right now can change without that.
    const live=board.rev===rev,made=new Map(),ids=new Set();rev=board.rev
    for(const p of board.projects)for(const o of p.objectives){
      ids.add(o.id);const old=seen.get(o.id);if(live&&old&&!alive(o)&&!old.live)continue
      const text=JSON.stringify(o),mark=print(text);if(mark!==old?.mark)seen.set(o.id,{mark,at:++n,live:alive(o)});else old.live=alive(o)
      made.set(o.id,text)
    }
    for(const x of seen.keys())if(!ids.has(x))seen.delete(x)
    const head=JSON.stringify({...board,projects:board.projects.map(p=>({...p,objectives:p.objectives.map(o=>o.id)}))}),mark=print(head);if(mark!==top){top=mark;topAt=++n}
    const [from,at]=(have||'').split('.'),since=from===id&&Number(at)<=n?Number(at):0
    if(calm&&since===n)return '{"same":true}'
    const list=[];for(const p of board.projects)for(const o of p.objectives)if(seen.get(o.id).at>since)list.push(JSON.stringify(o.id)+':'+(made.get(o.id)??JSON.stringify(o)))
    return head.slice(0,-1)+`,"tag":"${id}.${n}","changed":{"since":${since},"objectives":{${list.join()}}}}`
  }
}
