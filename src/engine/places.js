import {squads} from './together.js'

// Which sessions take one of the places. The scheduler starts new work by this, and the lead counts with it.
/** Paused at once by the owner: this objective, its milestone or its project. */
export const stilled=(p,o)=>!!(p.rest?.now||o.still||o.parent&&p.objectives.find(x=>x.id===o.parent)?.still)
/** Its session keeps its place in the work and goes on where it was, but takes no place meanwhile. */
export const laid=(p,o)=>!!o.live?.rested&&stilled(p,o)
/** One that waits for quota (o.dry) keeps its session too, but gives its place to other work. */
export const takes=(p,o)=>!!o.live&&!o.dry&&!laid(p,o)
/** For people: what every session does now. When all work is paused, the sessions keep their places, but none works. */
export function sessions(db){
  const all=db.projects.flatMap(p=>squads(p).filter(o=>o.live).map(o=>({p,o}))),paused=({p,o})=>laid(p,o)||!!db.rest&&!!o.live.rested
  return {working:all.filter(x=>!paused(x)&&takes(x.p,x.o)),paused:all.filter(paused),dry:all.filter(x=>!paused(x)&&x.o.dry)}
}