// Known gaps: what reviews found and let pass. They belong to the milestone, or to an objective that stands alone.
// The owner picks the ones to fix when he accepts the work, and they become one objective in the backlog.
const rank={must:0,should:1,idea:2},same=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

/** The findings of an objective's reviews that were still open at the end: [{key,from,role,severity,title,where,detail}]. */
function left(x){
  const ends=x.runs.filter(r=>r.review&&(r.passed||r.overruled)),recheck=r=>!!x.items[r.index]?.recheck
  // A new round looks at a newer version and replaces what the same role said before. A check after a merge only adds to it.
  const newest=new Map();for(const r of ends)if(!recheck(r))newest.set(r.role,r.target)
  return ends.filter(r=>recheck(r)||newest.get(r.role)===r.target).flatMap(r=>r.review.findings.map((f,i)=>({key:[x.id,r.sid,i].join('|'),from:x,role:r.role,...f})).filter(f=>f.severity!=='must'||r.overruled))
}
/** All known gaps of a milestone or a separate objective, the most important first. in: the objective made for it. */
export function gaps(p,o){
  if(o.parent)return []
  const made=new Map(p.objectives.filter(x=>x.fixes?.of===o.id).flatMap(x=>x.fixes.keys.map(k=>[k,x.id]))),seen=new Map()
  for(const g of [o,...p.objectives.filter(x=>x.parent===o.id)].flatMap(left).sort((a,b)=>rank[a.severity]-rank[b.severity])){
    const name=same(g.title),old=seen.get(name)
    // Two reviewers often name the same thing. One line is enough, also when the other one was picked earlier.
    if(old){if(!old.in&&made.has(g.key))old.in=made.get(g.key);continue}
    seen.set(name,{...g,...(made.has(g.key)?{in:made.get(g.key)}:{})})
  }
  return [...seen.values()]
}
/** What is picked unless the owner says otherwise: faults, not ideas. */
export const worth=list=>list.filter(g=>!g.in&&g.severity!=='idea').map(g=>g.key)
/** The goal of the objective that fixes them. */
export function mending(o,list){
  const long=list.reduce((n,g)=>n+g.detail.length+g.title.length+g.where.length+80,0)>40000,name=o.goal.split('\n')[0].slice(0,100)
  return `Fix ${list.length===1?'a known gap':list.length+' known gaps'} from ${o.key}: ${name}

The reviews of ${o.key} found these points and let them pass. The owner wants them fixed now. Check first whether each one is still there: later work may have changed it. What is already right needs no work, but say so. Do not widen the scope beyond this list.

${list.map((g,i)=>`${i+1}. ${g.title}\n   Found by ${g.role} in ${g.from.key}${g.where?', at '+g.where:''}${g.detail?'\n   '+(long?g.detail.slice(0,300):g.detail).replace(/\s*\n\s*/g,'\n   '):''}`).join('\n').slice(0,46000)}`
}