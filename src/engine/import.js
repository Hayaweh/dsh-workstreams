import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {check} from './core.js'

// Puts a prepared list into the backlog: import.json beside the board, written by the owner's own DSH session.
// Workstreams' sessions cannot write there. Entries keep their order; with automatic starts they begin by themselves,
// oldest first, unless an entry has hold:true.
// [{project:'GR',ref:'a',goal,milestone,branch,hold,after:['a','GR-9']}]; after: refs of earlier entries or keys on the board.
// An entry with edit:'WEB-9' instead of ref corrects that one: its goal, what it waits for, or both. Only while nobody planned it.
export async function take(app,dir){
  const file=join(dir,'import.json');if(!existsSync(file))return
  // Moved away first: a failure halfway must not add the same list again.
  const kept=join(dir,`import.${Date.now()}.json`);renameSync(file,kept)
  const made=[],say=x=>writeFileSync(join(dir,'import-result.json'),JSON.stringify({file:kept,made,...x},null,1))
  try{
    const list=JSON.parse(readFileSync(kept,'utf8').replace(/^\uFEFF/,'')),seen=new Set()
    check(Array.isArray(list)&&list.length&&list.length<=60,'Expected a list of 1–60 entries')
    const project=key=>{const p=app.db.projects.find(p=>p.key===key);check(p,`There is no project ${key}`);return p}
    for(const x of list){
      const p=project(x.project),name=`${x.edit??x.ref} (${x.project})`
      if(x.edit){const o=p.objectives.find(o=>o.key===x.edit);check(o&&o.state==='backlog'&&!o.ready&&!o.parent,`${name} is not in the backlog, or was planned already`);check(x.goal!==undefined||x.after,`${name}: nothing to change`);for(const a of x.after||[])check(p.objectives.some(o=>o.key===a&&!o.parent),`${name} waits for ${a}, which is not on the board`);if(x.goal===undefined)continue}
      else       check(typeof x.ref==='string'&&x.ref&&!seen.has(x.ref),`${name}: the ref is missing or used twice`)
      if(x.edit)check(typeof x.goal==='string'&&x.goal.trim()&&x.goal.length<=4000,`${name}: the goal needs 1–4000 characters`);if(x.edit)continue
      check(typeof x.goal==='string'&&x.goal.trim()&&x.goal.length<=4000,`${name}: the goal needs 1–4000 characters`)
      check(!p.objectives.some(o=>o.goal===x.goal.trim()),`${name} is on the board already`)
      for(const a of x.after||[])check(seen.has(a)&&list.find(y=>y.ref===a).project===x.project||p.objectives.some(o=>o.key===a&&!o.parent),`${name} waits for ${a}, which is not above it or on the board`)
      seen.add(x.ref)
    }
    const ids=new Map()
    for(const x of list){
      const p=project(x.project),after=(x.after||[]).map(a=>ids.get(a)||p.objectives.find(o=>o.key===a).id)
      if(x.edit){const o=p.objectives.find(o=>o.key===x.edit),to=()=>({project:p.id,id:o.id,orev:o.rev||0});if(x.goal!==undefined)await app.action({op:'goal',...to(),goal:x.goal});if(x.after)await app.action({op:'after',...to(),after});made.push({edit:x.edit,key:o.key});continue}
      await app.action({op:'backlog',project:p.id,prev:p.rev||0,goal:x.goal,after,branch:x.branch,milestone:x.milestone===true})
      const o=p.objectives[0];ids.set(x.ref,o.id);
      // The order of the list decides what starts first, also within the same millisecond.
      o.history[0].at=Date.now()+made.length;made.push({ref:x.ref,key:o.key})
      if(x.hold===true)await app.action({op:'hold',on:true,project:p.id,id:o.id,orev:o.rev||0})
    }
    say({ok:true})
  }catch(e){say({ok:false,error:e.message})}
}