import {randomUUID} from 'node:crypto'

const alive=o=>!!o.live||!!o.twins?.some(t=>t.live)||!!o.side?.live
/** The board as JSON, letter for letter what JSON.stringify gives, but put together from one text per objective. The page needs the
 *  same texts a moment later, so they are kept. */
export function writer(){
  const texts=new WeakMap(),list=(x,f)=>'['+x.map(f).join()+']'
  const whole=(x,key,f)=>'{'+Object.keys(x).flatMap(k=>{const v=k===key?f(x[k]):JSON.stringify(x[k]);return v===undefined?[]:[JSON.stringify(k)+':'+v]}).join()+'}'
  // The same string again when nothing changed, so that it is in memory once and quick to compare.
  const one=o=>{const now=JSON.stringify(o),old=texts.get(o);if(old===now)return old;texts.set(o,now);return now}
  return {
    all:db=>whole(db,'projects',x=>list(x,p=>whole(p,'objectives',y=>list(y,one)))),
    /** An objective as it was saved last, or nothing before the first time. */
    of:o=>texts.get(o)
  }
}
// A board grows to many MB, nearly all of it reports of finished work. The page has those already, so it gets the objectives that
// changed since its last answer, and only the IDs of the others. client.js puts them together again (joinBoard).
// saved(o): the text of an objective from the last save, see writer().
export function changes(saved=()=>undefined){
  const id=randomUUID().slice(0,8),seen=new Map();let n=0,rev,top
  /** The answer as JSON. have: the tag of the last answer that the page put together. calm: say so when nothing changed. */
  return (board,have,calm)=>{
    // Everything the engine changes is saved, which raises rev. Only what a session does right now can change without that.
    const same=board.rev===rev,ids=new Set();rev=board.rev
    for(const p of board.projects)for(const o of p.objectives){
      ids.add(o.id);const old=seen.get(o.id),live=alive(o);if(same&&old&&!live&&!old.live)continue
      const text=!same&&!live&&saved(o)||JSON.stringify(o);if(old?.text===text)old.live=live;else seen.set(o.id,{text,at:++n,live})
    }
    for(const x of seen.keys())if(!ids.has(x))seen.delete(x)
    const head=JSON.stringify({...board,projects:board.projects.map(p=>({...p,objectives:p.objectives.map(o=>o.id)}))});if(head!==top){top=head;++n}
    const [from,at]=(have||'').split('.'),since=from===id&&Number(at)<=n?Number(at):0
    if(calm&&since===n)return '{"same":true}'
    const list=[];for(const p of board.projects)for(const o of p.objectives){const x=seen.get(o.id);if(x.at>since)list.push(JSON.stringify(o.id)+':'+x.text)}
    return head.slice(0,-1)+`,"tag":"${id}.${n}","changed":{"since":${since},"objectives":{${list.join()}}}}`
  }
}
