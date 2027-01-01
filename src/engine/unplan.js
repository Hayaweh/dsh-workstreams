// Taking back a plan whose work has not started, so that it can be planned again. No I/O here.
const idle=o=>!o.live&&!o.twins&&!['accepted','merging','verification','stopping'].includes(o.state)&&!o.items[o.index]?.plan,fresh=o=>idle(o)&&!o.runs.some(r=>r.index>=0)
/** The parts of a milestone that have a plan and have not started. */
export const unstarted=(p,m)=>p.objectives.filter(x=>x.parent===m.id&&fresh(x)&&x.state!=='backlog'&&x.index>=0)
/** What can be taken back: 'all' of it, or the 'rest' of a milestone whose other parts have started. Nothing if there is no such plan. */
export function revocable(p,o){
  if(!idle(o)||o.state==='backlog'&&!o.ready)return
  if(!o.milestone||o.index<0)return fresh(o)?'all':undefined
  if(o.items[o.index])return
  // A milestone may have had steps of its own, such as merging two parts. What has not started can still be planned again.
  return fresh(o)&&p.objectives.every(x=>x.parent!==o.id||fresh(x)&&!x.tree)?'all':unstarted(p,o).length?'rest':undefined
}
