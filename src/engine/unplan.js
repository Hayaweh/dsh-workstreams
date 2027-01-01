// Taking back a plan whose work has not started, so that it can be planned again. No I/O here.
const fresh=o=>!o.live&&!o.twins&&!o.runs.some(r=>r.index>=0)&&!['accepted','merging','verification','stopping'].includes(o.state)&&!o.items[o.index]?.plan
/** The parts of a milestone that have a plan and have not started. */
export const unstarted=(p,m)=>p.objectives.filter(x=>x.parent===m.id&&fresh(x)&&x.state!=='backlog'&&x.index>=0)
/** What can be taken back: 'all' of it, or the 'rest' of a milestone whose other parts have started. Nothing if there is no such plan. */
export function revocable(p,o){
  if(!fresh(o)||o.state==='backlog'&&!o.ready)return
  if(!o.milestone||o.index<0)return 'all'
  if(o.items[o.index])return
  return p.objectives.every(x=>x.parent!==o.id||fresh(x)&&!x.tree)?'all':unstarted(p,o).length?'rest':undefined
}
