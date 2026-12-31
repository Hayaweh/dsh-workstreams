// Tests that run at the same time on different computers. They are steps after one another in the plan, item.beside marks each one that
// starts together with the step before it, and p.together allows it in a project. While they run, the objective itself does the first.
// Every other one is a twin in o.twins: an objective for the engine, with its own session, state and place in the queue, so that starting,
// pausing, questions, quota and restarts work as for any other. What it does not have itself it reads from its objective (o.main).
// Nothing of them is committed, and nobody goes on before all have reported. No I/O here.
import {randomUUID as uid} from 'node:crypto'
import {kindOf} from './jobs.js'

const shared=new Set(['key','goal','brief','parent','tree','items','checklist','files','given','sorted','findings','decisions','milestone','branch','after','light','planner','queuedAt','still','unlimited'])
/** An objective, its twins, and the reviewer beside it (o.side, see gates.js). */
export const squad=o=>o?.twins||o?.side?[o,...o.twins??[],...o.side?[o.side]:[]]:[o]
export const squads=p=>p.objectives.flatMap(squad)
/** The objective on the board that a twin belongs to. */
export const root=o=>o.main??o
const tests=x=>!!x&&kindOf(x)==='test'&&!x.plan&&!x.merge&&!x.advice&&!x.sift
/** Whether a step may start together with the one before it. */
export const paired=(items,i)=>i>0&&tests(items[i])&&tests(items[i-1])
/** The steps that start together with the one at this place, itself included. */
export function mates(items,at){
  if(!tests(items[at]))return []
  let a=at,z=at;while(items[a].beside&&paired(items,a))a--;while(items[z+1]?.beside&&paired(items,z+1))z++
  return Array.from({length:z-a+1},(_,i)=>a+i)
}
/** Marks tests that follow each other, as the planner's "together" means it. */
export const joined=(items,on)=>on?items.map((x,i)=>paired(items,i)?{...x,beside:true}:x):items

export function twin(o,index,saved){
  const base=new Set(o.runs.filter(r=>r.index<o.index)),t=Object.create(new Proxy(o,{get:(x,k)=>shared.has(k)?x[k]:undefined,has:(x,k)=>shared.has(k)&&k in x}))
  Object.assign(t,saved??{id:uid(),twin:o.id,index,live:null,state:'queued',note:'',history:[{at:Date.now(),state:'queued',note:''}]});t.runs=[...base,...(saved?.runs??[])]
  // Saved without what belongs to its objective. Both are the same objects in memory.
  Object.defineProperty(t,'main',{value:o});Object.defineProperty(t,'toJSON',{value(){return {...this,runs:this.runs.filter(r=>!base.has(r))}}})
  return t
}
/** For whoever only reads: the sessions of the twins count as sessions of their objective, and the one that has a question is its running one.
 *  lives: all that run, if there are several. each: the same ones, with what each of them does or waits for.
 *  client.js has the same function. */
export function facing(o){
  const more=[...o.twins??[],...o.side?[o.side]:[]];if(!more.length)return o
  const all=[o,...more],on=o.state==='blocked'?o:all.find(x=>x.live&&x.input)??all.find(x=>x.live&&!x.dry)??all.find(x=>x.live)??o,runs=more.flatMap(t=>t.runs.filter(r=>r.index===t.index)),out={...o,runs:[...o.runs.filter(r=>r.index<o.index),...runs,...o.runs.filter(r=>r.index>=o.index)]}
  const says=['live','input','dry','testing','job','away'],busy=all.filter(x=>x.live);if(busy.length>1){out.lives=busy.map(x=>x.live);out.each=busy.map(x=>Object.fromEntries(says.filter(k=>x[k]).map(k=>[k,x[k]])))}
  for(const k of says)if(on[k])out[k]=on[k];else delete out[k]
  return out
}
/** After loading, the twins are plain objects again. */
export const hydrate=o=>{if(o.twins)o.twins=o.twins.map(t=>twin(o,t.index,t));if(o.side)o.side=twin(o,o.side.index,o.side)}
/** The finished session of a test that waits for the others. */
export const half=o=>{const r=o.runs.at(-1);return !o.live&&r?.half&&r.index===o.index&&!r.void?r:undefined}
/** Puts the sessions of all tests back into their objective. rank: 0 passed, 1 has a question or could not finish, 2 asks for changes.
 *  Those that passed come first and the ones that decide what happens next last. Returns them in that order. */
export function fold(o,rank){
  const at=o.index,team=squad(o).map(x=>({item:o.items[x.index],runs:x.runs.filter(r=>r.index===x.index),r:half(x)})).map(x=>({...x,rank:rank(x.r)})).sort((a,b)=>a.rank-b.rank)
  // With questions only, the first one is asked, and the others test again after the answer.
  const list=o.runs.filter(r=>r.index!==at),tries=[],last=[]
  team.forEach((x,i)=>{delete x.item.beside;if(i)x.item.beside=true;for(const r of x.runs){r.index=at+i;(r===x.r?last:tries).push(r)}delete x.r.half})
  o.items.splice(at,team.length,...team.map(x=>x.item));o.runs=[...list,...tries,...last]
  for(const t of o.twins??[])if(Object.hasOwn(t,'decisions'))(o.decisions??=[]).push(...t.decisions)
  delete o.twins;return team
}
/** Leaves one of them out that has not finished. The rest stays as it is. Returns the twin that takes the place of the first one, if that was left out. */
export function without(o,index){
  const list=squad(o),gone=list.find(x=>x.index===index),rest=list.filter(x=>x!==gone),runs=gone.runs.filter(r=>r.index===index),first=o.index;let next,own=o.runs.filter(r=>r.index===first)
  if(gone===o){
    next=rest.shift();own=next.runs.filter(r=>r.index===next.index);for(const r of own)r.index=first
    for(const k of ['live','input','dry','testing','job','away','preflight'])if(next[k])o[k]=next[k];else delete o[k]
    o.live??=null
  }
  o.items.splice(index,1);delete o.items[first].beside
  o.runs=[...o.runs.filter(r=>r.index!==first),...runs.map(r=>putBy(r,first)),...own]
  const left=rest.filter(x=>x!==o).map(t=>{const runs=t.runs.filter(r=>r.index===t.index),to=t.index>index?t.index-1:t.index;for(const r of runs)r.index=to;return twin(o,to,{...t,index:to,runs})})
  if(left.length)o.twins=left;else delete o.twins
  return next
}
/** The owner chose other steps instead. What ran stays in the history and counts for nothing. */
export function disband(o){
  const h=half(o),runs=[...(o.twins??[]).flatMap(t=>t.runs.filter(r=>r.index===t.index)),...(h?[h]:[])];if(!runs.length&&!o.twins)return
  o.runs=[...o.runs.filter(r=>!runs.includes(r)),...runs.map(r=>putBy(r,o.index))];delete o.twins
}
/** A session whose result no longer counts and that nobody has to look after. */
export function putBy(r,index){delete r.half;Object.assign(r,{void:true,dropped:true,claimed:false,left:true,index});r.endedAt??=Date.now();return r}
/** What a session is told about the others. */
export const alongside=names=>`At the same time, this version is also tested by ${names.join(' and ')}. Do not wait for that and do not count on it: you cannot see it, and whoever comes next reads all reports together. So write down the figures you measured, with what they were measured on. Do not change files of the project and do not write your results into them: nothing you change becomes part of the work. `
