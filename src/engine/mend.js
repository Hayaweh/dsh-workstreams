// The fix round. Small faults that the reviews let pass are fixed before the work is finished, by the roles that did the work.
// What needs a role that this team does not have stays on the list of known gaps, for an objective of its own.
import {areas,inArea,endings} from './jobs.js'

const low=s=>String(s??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const checker=/\b(?:review|reviewer|qa|quality assurance|tester|checker|adviser|integrator)\b/
const usual=x=>!x.merge&&!x.plan&&!x.advice&&!x.sift&&!x.mend&&x.selection&&!['regrouped','dropped'].includes(x.result)
const byRole=items=>[...new Map(items.map(x=>[low(x.role),x])).values()]
const family=(p,o)=>[...p.objectives.filter(x=>x.parent===o.id),o]

/** The steps of a team that make changes, one per role, the newest of each. judging: tells whether a step only checks. */
export const makers=(p,o,judging)=>byRole(family(p,o).flatMap(x=>x.items).filter(x=>usual(x)&&!judging(x)))

/** Who can fix each gap: a Map from its key to {by:role} or {needs:role}. The review named the role, or the check of the gaps did. */
export function hands(p,o,list,judging,jobs){
  const team=makers(p,o,judging),out=new Map()
  for(const g of list){
    const said=o.sifted?.needs?.[g.key]??g.fixer,name=low(said),own=g.from.items.findLast(x=>usual(x)&&!judging(x)),area=areas(jobs).find(j=>j.files&&endings(j).test(g.where))
    const named=name&&(team.find(x=>low(x.role)===name)??team.find(x=>(' '+name+' ').includes(' '+low(x.role)+' ')))
    if(!team.length)continue
    if(name&&!named&&!checker.test(name))out.set(g.key,{needs:said})
    // Files that belong to one job, such as 3D models, are changed by nobody else, whatever the review says.
    else if(area&&!inArea(named||own||team.at(-1),area)){const its=team.find(x=>inArea(x,area));out.set(g.key,its?{by:its.role}:{needs:area.name})}
    else out.set(g.key,{by:(named||own||team.at(-1)).role})
  }
  return out
}

/** The steps of a fix round for these gaps, or none. again: brings the reviews of finished work back. */
export function mendSteps(p,o,list,judging,again,jobs){
  const who=hands(p,o,list,judging,jobs),todo=list.filter(g=>who.get(g.key)?.by),team=makers(p,o,judging).filter(x=>todo.some(g=>who.get(g.key).by===x.role))
  if(!todo.length)return []
  // The reviews of the parts that these gaps are from. What came before the first change looked into something, it did not check the work.
  const from=new Set(todo.map(g=>g.from)),checks=byRole(family(p,o).filter(x=>from.has(x)).flatMap(x=>{const at=x.items.findIndex(y=>usual(y)&&!judging(y));return at<0?[]:again(x.items.slice(at+1),1,true)}))
  if(!checks.length)return []
  const n=k=>k===1?'a known gap':k+' known gaps',mend={at:Date.now(),keys:todo.map(g=>g.key),base:o.tree.head},base=o.tree.head.slice(0,12)
  const long=todo.reduce((a,g)=>a+g.detail.length+g.title.length+g.where.length+80,0)>40000
  const lines=of=>todo.map((g,i)=>of(g)?`${i+1}. ${g.title}\n   Found by ${g.role} in ${g.from.key}${g.where?', at '+g.where:''}${g.detail?'\n   '+(long?g.detail.slice(0,300):g.detail).replace(/\s*\n\s*/g,'\n   '):''}`:'').filter(Boolean).join('\n').slice(0,46000)
  const step=({result,recheck,round,files,count,...x},task)=>({...x,instance:1,instances:1,task,mend})
  return [
    ...team.map(x=>{const mine=todo.filter(g=>who.get(g.key).by===x.role);return step(x,`Fix ${n(mine.length)} before the work is finished
The reviews passed this work and left these small faults. They are fixed now, while the team that did the work is still here. Check first whether each one is still there. Then fix it with a small change, and do not widen the scope beyond this list. Several points can be the same fault.
Leave a point alone, and say why in your report, if it needs a decision of the owner, a skill or rights that you do not have, or much more than a small change. It then stays on the list for later, and that is fine. If nothing has to be changed, say so and change nothing.

${lines(g=>mine.includes(g))}`)}),
    ...checks.map(x=>step(x,`Check the fixes of ${n(todo.length)}
The work passed its reviews at commit ${base}. After that, ${team.map(y=>y.role).join(' and ')} fixed the points below. Look only at what changed since: git diff ${base} HEAD. Everything older was checked before. Is each fix right, and did it break nothing? Ask for changes only if a fix is wrong or broke something. A point that was left alone with a good reason stays on the list for later and is no reason to ask for changes.
If you write an evidence block, add "fixed" to it: the numbers of the points below that you saw are really fixed, such as "fixed":[1,3]. Put only new findings under findings: the points below stay on the list by themselves.

${lines(()=>true)}`))
  ]
}
/** Only text for people changed, such as notes and documents, so no test can come out differently. */
export const onlyText=files=>files.length>0&&files.every(f=>/\.(md|markdown|rst|adoc)$/i.test(f)||/(^|\/)(docs?|notes?)\/.*\.txt$/i.test(f)&&!/(^|\/)(CMakeLists|requirements[\w.-]*)\.txt$/i.test(f))
/** What a review of the fixes takes off the list. */
export const mended=(item,r)=>Object.fromEntries((r.review?.fixed||[]).map(n=>item.mend.keys[n-1]).filter(Boolean).map(k=>[k,{fixed:`before the work was finished, checked by ${r.role}`}]))
