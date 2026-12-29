// Planning: choosing teams from the library and splitting a milestone into objectives. No I/O here.
import {check,text,roster,team,crew,sized,fileIds,isPlace} from './core.js'
import {jobList,areaRules,newJob,duty,dress,areas,inArea} from './jobs.js'
import {points,asksPoints,mostPoints,longestPoint} from './rounds.js'

/** Teams a project can use. A project team replaces a global one with the same name. Roles without a team come last, as one nameless entry. */
export function library(presets,project,single=[]){
  const own=presets.filter(x=>x.project===project)
  return [...own,...presets.filter(x=>!x.project&&!own.some(y=>y.name===x.name)),...(single?.length?[{name:'',loose:true,roles:single}]:[])]
}
const brief=roles=>roles.map(({role,job,mandate,scope})=>({role,...(job?{job}:{}),mandate,scope})),alone=teams=>teams.filter(t=>t.loose).flatMap(t=>t.roles)
const known=teams=>JSON.stringify(teams.filter(t=>!t.loose).map(t=>({name:t.name,...(t.about?{useFor:t.about}:{}),roles:brief(t.roles)})))
const bind=spots=>spots?`
Computers that can do the work: ${spots}. Leave it open where a step runs: Workstreams picks a free computer that has the tools of the project, and finished work moves between them as Git commits. Only if a step can be done on one computer alone, for example because it is about that computer, its hardware or what is installed there, bind it: add "places", with one entry per role in the order of the tasks, the name of the computer or "" for any, such as "places":["","${spots.split(/ \(the main computer\)|: /)[0]}"]. A bound step waits until that computer is there and free, so bind only what has to be. This is done in "places" alone: do not ask the owner to set up rules for computers.`:''
const rules=(teams,models,jobs)=>`Teams in the library: ${teams.some(t=>!t.loose)?known(teams):'none yet'}${alone(teams).length?'\nRoles in the library without a team, for new teams: '+JSON.stringify(brief(alone(teams))):''}${jobList(jobs)}
Use a library team when its roles can do the job, even if you would have designed it a little differently. Only if none fits, define a new team that later work can reuse: a short general name, what it is for, and general responsibilities without details of this job. Build it from roles that are in the library where they can do the job, in any combination: use their exact title, and they keep their responsibilities, rights and model. Add a role that is not in the library only if no role there can do the job. Give such a new role a "job" from the list, and suggest a new job only if none in the list fits. For a new role, suggest its responsibilities and a model, with the reason; the owner decides before anything starts. The roles of a team run one after another. Include independent review for changes. Set scope to "workspace edits" only for roles that must change files; roles that check, test or research are "read only". Only the role that tests, usually QA, runs full test suites, once, on the finished work. Give the other roles the few tests that prove their own part, and never ask them for a full suite, all lanes or a gate, also not as an acceptance criterion. A library role with "full access" can change anything on the owner's PC. He chose that, so use it like any other role, but plan its work inside the worktree wherever that is possible, and never give those rights to another role. Never plan that the owner types a command: the roles install, build and package themselves, and he allows with one click what the sandbox stops. This holds even if the project's notes give him such a command, unless they say why it has to be him. He is only needed for administrator rights, for what needs his hands, eyes, ears, hardware or accounts, and for decisions.
Apart from that suggestion, models are the owner's choice, not yours. If the owner names a model for any of this work, in the goal or in feedback, list it in "models" for each role it is meant for, in library teams and new ones. A wish, suggestion or recommendation by the owner is a decision: do not weigh it, skip it or replace it. Available: ${models.length?models.join('; '):'unknown'}. If the owner names one that is not in this list, write the owner's name for it. Leave "models" empty when the owner names none.${areaRules(jobs)}`
const fresh='{"name":"team name","useFor":"when to use this team","roles":[{"role":"role title","mandate":"reusable responsibilities",'+newJob+',"scope":"read only","model":"only for a role that is not in the library: suggested model ID","why":"why this role and model, under 30 words"}]}'

const named='"models":[{"team":"team name","role":"role title","model":"model ID","effort":"only if the owner names one"}]'

export const teamPrompt=(teams,models=[],spots='',jobs)=>`Plan only. No edits. Use the brief and targeted checks, not a full scan. Choose the team for this objective and write one assignment per role.${areas(jobs).length?' If it needs both work that belongs to one job alone and other work, define a new team that has roles for both.':''}
${rules(teams,models,jobs)}${bind(spots)}
${asksPoints('the whole objective')}
Reply ONLY with JSON: {"team":"library team name","done":["a result that can be checked"],"tasks":["specific assignment and acceptance criteria, one per role in the team's order"],${named}}. For a new team (1–12 roles): {"newTeam":${fresh},"done":["..."],"tasks":["..."],"models":[]}.`

export const milestonePrompt=(teams,models=[],spots='',jobs)=>`Plan only. No edits. Use the brief and targeted checks, not a full scan. Split this milestone into 1–10 objectives for separate teams.
Each objective gets its own worktree. Objectives that do not wait for each other run at the same time. Once an objective passes review, it is merged, and the ones waiting for it start from the merged result.
- Let an objective wait only if it needs another one's result or would change the same files. Everything else should run in parallel.
- Keep work together when one team can finish it in a few sessions. Do not split only to have more parts.
- Each objective must be checkable by itself. State the result, its limits and the acceptance criteria.
- If work for an objective already exists on a Git branch that this worktree does not contain, name it in "branch". That objective then continues the branch instead of starting again. Use it once per branch.
${areas(jobs).map(j=>`- Work that belongs to the job "${j.name}" alone is a separate objective for a team with that job. What needs its result waits for it.\n`).join('')}- If there is more than one objective, the last one waits for the rest and checks the whole milestone together.
${rules(teams,models,jobs)}${bind(spots)}${spots?' Here "places" belongs into each objective that needs it.':''}
${asksPoints('one objective, so each objective has its own')}
Reply ONLY with JSON: {"objectives":[{"id":"A","goal":"short title on the first line\\nresult and acceptance criteria (about 1200 characters; more if a requirement would get lost)","done":["a result that can be checked"],"after":["ids it waits for"],"branch":"existing branch to continue, or empty","team":"team name","tasks":["assignment for each role in the team's order (about 500 characters; more if a requirement would get lost)"]}],"newTeams":[${fresh}],${named}}. Leave newTeams empty when the library covers everything.`

function parse(reply){
  const plain=reply.replace(/^```(?:json)?\s*|\s*```$/gi,'')
  try{return JSON.parse(plain)}catch{return JSON.parse(plain.slice(plain.search(/[[{]/),Math.max(plain.lastIndexOf('}'),plain.lastIndexOf(']'))+1))}
}
/** Lists of what counts as done that would lose something here: they have a limit. */
export function overlong(reply){
  const v=parse(reply)
  for(const [name,list] of Array.isArray(v?.objectives)?v.objectives.map(x=>[`"done" of objective ${x.id}`,x.done]):[['"done"',v?.done]]){
    if(!Array.isArray(list))continue
    if(list.length>mostPoints)return `${name} has ${list.length} points, and ${mostPoints} are the most`
    const i=list.findIndex(x=>typeof x==='string'&&x.trim().length>longestPoint);if(i>=0)return `point ${i+1} in ${name} has more than ${longestPoint} characters`
  }
}
// The job a role has already.
const its=x=>({...(x.job?{job:x.job}:{}),...(x.kind?{kind:x.kind}:{})})
const same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase()
const assign=(roles,tasks)=>roles.map((r,i)=>({...r,task:typeof tasks?.[i]==='string'&&tasks[i].trim()?tasks[i].trim().slice(0,50000):`Do the ${r.role} part of this objective.`}))
// The owner's version of a role, from any team in the library.
const theirs=(teams,name)=>{const list=teams.flatMap(t=>t.roles).filter(r=>same(r.role,name));return list.find(r=>r.selection)??list[0]}
const strange=(roles,teams)=>[...new Set(roles.filter(r=>!theirs(teams,r.role)).map(r=>r.role))]
// A new team. Roles from the library come as the owner made them; others are marked as new, with the model the planner suggests.
// Where one job has work of its own, such as 3D art, a new role for it starts with the model the owner chose for that job.
function design(x,taken,teams,pick,jobs){
  const chosen1=mine=>{const j=areas(jobs).find(j=>inArea(mine,j));return j&&teams.flatMap(t=>t.roles).find(r=>inArea(r,j)&&r.selection)?.selection}
  let name=text(x?.name,56),n=1;const base=name;while(taken.some(y=>same(y,name)))name=base+' '+ ++n
  taken.push(name)
  const scope=s=>['read only','workspace edits'].includes(s)?s:'inherit'
  return {name,about:typeof x.useFor==='string'?x.useFor.trim().slice(0,300):'',fresh:true,roles:roster(x.roles?.map(r=>{
    const mine=theirs(teams,r.role);if(mine)return {role:mine.role,mandate:mine.mandate,...its(mine),scope:mine.scope,tools:mine.tools,...(mine.selection?{selection:mine.selection}:{}),...(mine.fallbacks?{fallbacks:mine.fallbacks}:{})}
    const work=duty(r,jobs),s=chosen1(work)??(typeof r.model==='string'&&r.model.trim()?pick(r.model,undefined,{...r,...work}):undefined)
    return {role:r.role,mandate:r.mandate,...work,scope:scope(r.scope),...(s?{selection:s}:{})}
  })).map((r,i)=>theirs(teams,r.role)?r:{...r,novel:true,...(typeof x.roles[i].why==='string'&&x.roles[i].why.trim()?{why:x.roles[i].why.trim().slice(0,300)}:{})})}
}
// Puts the models the owner named into the roles of a plan. pick finds one that can be used here.
// asked: what was done. unmet: what the owner has to decide, because the model or the role is not there.
function honour(list,teams,pick){
  const asked=[],unmet=[]
  for(const w of (Array.isArray(list)?list:[]).slice(0,60)){
    if(typeof w?.model!=='string'||!w.model.trim())continue
    const model=w.model.trim().slice(0,80),at=teams.filter(t=>!w.team||t.is(w.team)),roles=(at.length?at:teams).flatMap(t=>t.roles).filter(r=>same(r.role,w.role))
    if(!roles.length)unmet.push(model+' for '+String(w.role??'an unknown role').slice(0,80))
    for(const r of roles){const s=pick(model,w.effort,r);if(s)r.selection=s;else delete r.selection;(s?asked:unmet).push((s?.model??model)+' for '+r.role)}
  }
  return {asked:[...new Set(asked)],unmet:[...new Set(unmet)]}
}
// The planner names files as F1, F2 or by name. Unknown ones are left out.
const chosen=(names,goods)=>{
  const files=[...new Set((Array.isArray(names)?names:[]).map(n=>goods.find((y,i)=>same('F'+(i+1),n)||same(y.name,n))?.id).filter(Boolean))]
  return files.length?{files}:{}
}
const placed=on=>on===undefined?{}:{on}
/** The planner's team for one objective. A plain list of roles is accepted too. */
export function staffing(reply,teams,pick=()=>undefined,goods=[],spot=()=>undefined,jobs){
  const v=parse(reply)
  if(Array.isArray(v)){const items=team(v).map(x=>{const mine=theirs(teams,x.role);return {...x,...(mine?its(mine):duty(v.find(y=>same(y.role,x.role))??x,jobs))}});return {items,novel:strange(items,teams)}}
  const t=v.newTeam?design(v.newTeam,teams.map(x=>x.name),teams,pick,jobs):teams.find(x=>!x.loose&&same(x.name,v.team))
  check(t,'Unknown team')
  // One list per role. A single list is meant for all of them.
  const flat=Array.isArray(v.files)&&v.files.some(x=>typeof x==='string'),items=assign(t.roles,v.tasks).map((x,i)=>({...x,...chosen(flat?v.files:v.files?.[i],goods),...placed(spot(x.role,v.places?.[i]))}))
  return {items,done:points(v.done),novel:strange(items,teams),...honour(v.models,[{is:()=>true,roles:items}],pick),from:{name:t.name,about:t.about||'',...(t.fresh?{fresh:true}:{})}}
}
/** Tells a session how to ask for a role that its team does not have. */
export const regroupPrompt=(o,teams,models=[],sends,spots='',jobs)=>`If the rest of this objective needs a role that is missing here, such as one for pictures, sounds or models that nobody here can make, or a step needs another model, for example because yours cannot hear or see what has to be judged, do not only describe the gap: suggest the team from here on. End with BLOCKED and put this block just before that last line, after any OWNER DECISION:
\`\`\`team
{"why":"what is missing and why, in plain words, under 60 words","steps":[{"role":"role title","team":"library team it comes from","task":"assignment and acceptance criteria, under 1500 characters"}]}
\`\`\`
It must be valid JSON in exactly this form, not YAML and not a bare list. Write a line break inside a text as \\n and a backslash as \\\\. List every session still to come, in order, with independent review after changes. Leave yourself out if your own part is finished. Now planned from here on: ${o.items.slice(o.index).map(x=>x.role+(x.selection?` (${x.selection.model})`:'')).join(', ')}. For these, leave out "team", and leave out "task" if it stays the same. Library: ${teams.map(t=>`${t.loose?'without a team':t.name} (${t.roles.map(r=>r.role).join(', ')})`).join('; ')||'empty'}. Only for a role found in neither, add "mandate" (general responsibilities), "scope" ("read only" or "workspace edits") and ${jobs?.length?`"job", one of: ${jobs.map(j=>j.name).join(', ')}. If none of these fits, name another one and add "jobKind" ("makes" for changing the work, "checks", "tests" or "researches") and "jobFor" (when to use it)`:'"jobKind" ("makes", "checks", "tests" or "researches")'}. Only for a step that needs another model, add "model", and "effort" if it matters. List yourself first if your own step has to be done again on it.${models.length?` Models here: ${[...new Set(models)].join(', ')}. One without quota is fine, the step then waits for it.`:''}${spots?` Only for a step that has to run on one certain computer, add "on" with its name, also when you yourself are on the wrong one: ${spots}.`:''} The owner decides, so nothing changes before that. Leave out OWNER DECISION if this team or model is all there is to decide. Do not use this for work that belongs to another objective${sends?', or to have the earlier role fix what you found: for that, end with CHANGES_NEEDED, and every review runs again by itself':''}.`
/** The suggested team with everything the owner needs to approve it, {issue} if it cannot be used, or undefined if it changes nothing. usual: finds a model for a role without one. pick: finds the model an agent names. */
export function regroup(v,o,teams,usual=()=>undefined,pick=()=>undefined,place=()=>({}),jobs){
  if(!v||v.issue)return v
  if(!Array.isArray(v.steps)||!v.steps.length)return {issue:'it lists no sessions'}
  const left=o.items.slice(o.index).filter(x=>!x.merge),pool=[...left],str=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
  const nameless=v.steps.findIndex(x=>!str(x?.role,80));if(nameless>=0)return {issue:`session ${nameless+1} has no role`}
  const done=sized(o.items.slice(0,o.index+1))
  if(done+v.steps.length>12)return {issue:`it needs ${v.steps.length} more sessions, and an objective can have 12 in total`}
  const steps=v.steps.map(x=>{
    const is=y=>same(y.role,x.role),i=pool.findIndex(is),own=i>=0?pool.splice(i,1)[0]:undefined,task=str(x.task,50000)
    // A role that is already part of this objective keeps its rights and model, whatever the agent wrote.
    const from=own??o.items.find(y=>!y.merge&&is(y))??teams.find(t=>same(t.name,x.team))?.roles.find(is)??teams.flatMap(t=>t.roles).find(is)
    // For a role that nobody knows, its assignment also has to say what it is for.
    const role={role:from?.role??str(x.role,80),mandate:from?.mandate??(str(x.mandate,1000)||task.slice(0,1000)),scope:from?from.scope||'inherit':x.scope==='workspace edits'?x.scope:'read only',tools:from?.tools||'',count:1}
    Object.assign(role,from?its(dress(from,jobs)):duty({...x,scope:role.scope},jobs))
    const was=from?.selection??usual(role),name=str(x.model,80),named=name?pick(name,x.effort,role):undefined,s=named??was,other=named&&['provider','model','reasoningEffort'].some(k=>(named[k]||'')!==(was?.[k]||''))
    const to=place(role.role,x.on),on=to.on??own?.on
    return {...role,selection:s?{...s}:null,...(from?.fallbacks&&!other?{fallbacks:from.fallbacks}:{}),...(other&&was?{swap:was.model}:{}),...(name&&!named?{unmet:name}:{}),task:task||own?.task||`Do the ${role.role} part of this objective.`,...(own?.files?{files:own.files}:{}),...placed(on),...(to.no?{adrift:to.no}:{}),was:!own?'new':task&&task!==own.task?'changed':on!==own.on?'moved':'kept',...(from?{}:{novel:true})}
  })
  const vague=steps.find(x=>!x.mandate);if(vague)return {issue:`it does not say what ${vague.role} is for`}
  const plain=list=>list.map(x=>x.role).join('\n'),now=plain(steps)
  if(steps.every(x=>x.was==='kept'&&!x.swap&&!x.unmet&&!x.adrift)&&[left,left.slice(1)].some(x=>plain(x)===now))return
  const dropped=pool.filter(x=>x!==o.items[o.index]).map(x=>x.role)
  return {why:str(v.why,600),...(!dropped.length&&steps.every(x=>x.was==='kept')?{models:true}:{}),steps,novel:steps.filter(x=>x.novel).map(x=>x.role),dropped}
}
/** Sorts objectives so that each comes after the ones it waits for. */
export function order(list){
  const ids=new Set(list.map(x=>x.id));check(ids.size===list.length,'Two objectives have the same ID')
  check(list.every(x=>x.after.every(a=>ids.has(a)&&a!==x.id)),'An objective waits for one that is not in this plan')
  const out=[];let rest=list
  while(rest.length){
    const now=rest.filter(x=>x.after.every(a=>out.some(y=>y.id===a)))
    check(now.length,'Some objectives wait for each other in a circle: '+rest.map(x=>x.id).join(', '))
    out.push(...now);rest=rest.filter(x=>!now.includes(x))
  }
  return out
}
const shape=(x,i)=>({id:text(String(x.id??i+1),40),goal:text(x.goal),...(points(x.done).length?{done:points(x.done)}:{}),after:[...new Set((Array.isArray(x.after)?x.after:[]).map(String))],...(typeof x.branch==='string'&&x.branch.trim()?{branch:text(x.branch,250)}:{}),...(fileIds(x.files).length?{files:fileIds(x.files)}:{}),...(Array.isArray(x.places)&&x.places.some(isPlace)?{places:x.places.slice(0,12).map(y=>isPlace(y)?y:null)}:{})})
const few=list=>{check(Array.isArray(list)&&list.length&&list.length<=10,'Use 1–10 objectives');return list}
/** The planner's proposal, for the owner to edit. */
export function proposal(reply,teams,pick=()=>undefined,goods=[],spot=()=>undefined,jobs){
  const v=parse(reply),taken=teams.map(x=>x.name)
  const made=(Array.isArray(v.newTeams)?v.newTeams:[]).map(x=>[x?.name,design(x,taken,teams,pick,jobs)])
  const find=name=>made.find(([n])=>same(n,name))?.[1]??teams.find(x=>!x.loose&&same(x.name,name))
  const used=new Set(),objectives=order(few(v.objectives).map((x,i)=>{
    const t=find(x.team);if(t)used.add(t)
    return {...shape({...x,files:chosen(x.files,goods).files,places:t?.roles.map((r,j)=>spot(r.role,x.places?.[j]))},i),team:t?.name??'',tasks:t?assign(t.roles,x.tasks).map(r=>r.task):[]}
  }))
  const mine=[...used].map(t=>({name:t.name,about:t.about||'',fresh:!!t.fresh,roles:t.roles.map(r=>({...r}))}))
  return {objectives,teams:mine,novel:strange(mine.flatMap(t=>t.roles),teams),...honour(v.models,mine.map(t=>({is:n=>same(n,t.name)||find(n)?.name===t.name,roles:t.roles})),pick)}
}
/** Checks the plan the owner approved. Every role needs a model; quota is checked when it starts. */
export function approved(a){
  check(Array.isArray(a.teams),'Choose a team for every objective')
  const teams=a.teams.map(t=>{
    const name=text(t.name,60),roles=roster(t.roles)
    check(roles.every(r=>r.selection),'Choose a model for every role in '+name)
    return {name,about:t.about?text(t.about,300):'',fresh:t.fresh===true,roles}
  })
  check(new Set(teams.map(t=>t.name.toLowerCase())).size===teams.length,'Two teams have the same name')
  const objectives=order(few(a.objectives).map((x,i)=>{
    const t=teams.find(y=>y.name===x.team);check(t,'Choose a team for every objective')
    return {...shape(x,i),team:t.name,items:crew(assign(t.roles,x.tasks).map((r,j)=>isPlace(x.places?.[j])?{...r,on:x.places[j]}:r))}
  }))
  return {objectives,teams:teams.filter(t=>objectives.some(x=>x.team===t.name))}
}
