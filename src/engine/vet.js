// A second model checks a plan before the owner sees it. No I/O here.
import {evidence} from './review.js'

const fence='```',cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
/** Whether the next session of an objective checks its plan. o.vet: {phase:'check'|'fix'|'done', done: reviews so far, points, hints, says: the note of the plan}. */
export const vetting=o=>o?.vet?.phase==='check'
/** What the next session of an objective does: its step, or the check of the plan. Undefined for the first planning. */
export const nextUp=o=>vetting(o)?{role:'Plan reviewer',scope:'read only',selection:o.checker}:o.items[o.index]
export const stillOpen=v=>(v?.points||[]).filter(x=>x.state==='open')
/** A plan that is new to the reviewer. wish: what the owner asked to be different, if this is a revised one. */
export const unvetted=(says,wish)=>({phase:'check',done:0,points:[],hints:[],says,...(wish?{wish}:{})})
/** Takes in a report of the plan reviewer. False if it has no list that can be read. */
export function judge(v,reply,by){
  const found=evidence(reply);if(!found)return false
  const open=new Set(found.open||[]),point=({severity,...x})=>x
  v.points.forEach((x,i)=>{if(x.state==='open'&&!open.has(i+1))x.state=x.refused?'dropped':'fixed'})
  v.points=[...v.points,...found.findings.filter(x=>x.severity==='must').map(x=>({...point(x),round:v.done+1,state:'open'}))].slice(0,60)
  v.hints=found.findings.filter(x=>x.severity!=='must').map(point);v.done++;v.by=by
  return true
}
/** What the planner says to each point. A point it does not mention counts as fixed; the reviewer looks at it anyway. */
export function heed(v,reply){
  let list;try{list=JSON.parse(reply.slice(reply.search(/\{/),reply.lastIndexOf('}')+1)).answers}catch{ /* The plan itself is read elsewhere. */ }
  for(const x of stillOpen(v)){delete x.refused;delete x.note}
  for(const x of Array.isArray(list)?list:[]){
    const p=v.points[Number(x?.point)-1];if(p?.state!=='open')continue
    if(x.fixed===false)p.refused=true
    if(typeof x.note==='string'&&x.note.trim())p.note=cut(x.note.trim(),600)
  }
}
const many=(n,one)=>n+' '+one+(n===1?'':'s')
/** One line for the owner. */
export function verdict(v){
  const fixed=v.points.filter(x=>x.state==='fixed').length,open=stillOpen(v)
  return [v.done?`Checked by ${v.by}: ${many(v.done,'round')}, ${v.points.length?many(fixed,'point')+' fixed':'nothing to fix'}.`:'',
    v.skipped?v.done?'You skipped the rest of the check.':'You skipped the check of this plan.':v.unread?(v.done?'The last version was not checked':'This plan was not checked')+': the report of the plan reviewer could not be read.':v.unclear?'The planner’s corrected plan could not be read, so this is the one before it.':'',
    open.length?`${many(open.length,'point')} still open: ${open.map(x=>cut(x.title,120)).join('; ')}.`:''].filter(Boolean).join(' ')
}
const spell=(x,i)=>`\n${i+1}. ${x.title}${x.where?' ('+x.where+')':''}${x.detail?': '+x.detail:''}`
/** ask: the finished work and the wish of the owner, if the plan is for changes to it. */
export function vetPrompt(v,plan,{ask='',milestone,models=[],spots='',side,fast,grow,grown}={}){
  const again=v.done>0,part=milestone?'objective':'role'
  return `Role: Plan reviewer. Another session made the plan below. Check it before the owner sees it. Read only: change nothing, and do not do the work itself.
${ask}${v.wish?'The owner did not like an earlier plan and asked for this: '+v.wish+'\n':''}The plan: ${JSON.stringify(plan)}
Read as much of the project as these checks need, and check the claims of the plan in the code itself:
- Everything the owner asks for is in the plan, with every requirement and number that matters, and nothing that he did not ask for.
- What the plan says about the project is true: files, functions, tools and limits exist and work as it says, and it does not plan what exists already.
- ${milestone?'The order is right: an objective waits for what it needs, and objectives that run at the same time do not change the same files. The last one checks the whole.':'The order of the roles is right, and each gets what it needs from the one before.'}
- Each ${part} knows what to do without this conversation, and can be checked: the result, its limits and the acceptance criteria are clear.
- "done" is the list of what counts as done${milestone?' for an objective':''}. Later the reviews judge the work by it, and nobody but the owner can change it. Each point can be checked by seeing, running or measuring something, together they cover what the owner asked for, and none asks for more than that. Its "Check:" can be done here and fails when the point does not hold.
- The roles can do it with their responsibilities and rights ("read only" roles change no files), and there is an independent review.
${spots?`- A step is bound to a computer ("computer" or "places") if it can only be done there, and only then. All others may run on any of these: ${spots}.\n`:''}${spots&&side?'- Tests marked with "together" run at the same time on different computers, on the same version. Each is bound to another computer, none needs the result of another, and none has to change files of the project. The owner wants this for tests on several computers, so two such tests one after the other without a reason are a "should".\n':''}${fast?milestone?`- The owner wants it finished as early as possible: the longest chain of objectives that wait for each other is as short as it can be. An objective that waits for something it does not need, or could start with a settled interface, is a "must". Many small objectives are wanted. Those that run at the same time name the files that are their own.\n- "checkpoint":false leaves the role that tests out, on purpose: there the review decides, and a later checkpoint tests. Say so if a checkpoint is missing where much rests on one part, or if there are more than needed. Every objective that changes something has a review.`:'- The role that tests may be left out on purpose if the change stays within its own part. The review stays.'+(grow?'\n- If this is really several pieces of work that could be done side by side, or far too big for a few sessions, that is a "must": the planner can turn it into a milestone. What is one piece of work stays together.':''):`- No ${part} is far too big for a few sessions, and nothing is split without a reason.${grow?' If the whole objective is far too big for one team, or clearly several separate features, that is a "must": the planner can turn it into a milestone.':''}`}
${grown?'- The planner turned one objective into this milestone. '+(fast?'The pieces are worth it: each is more than a few minutes of work, and most of them can be done side by side.':'It has to be worth it: as one objective it would be far too big for one team, or it is clearly several separate features.')+'\n':''}Use "must" only for what would make the work fail, go wrong, collide or miss what the owner asked for. Use "should" for a real improvement that can also be left out. Leave wording, style and other ways that are only a matter of taste alone. The models are the owner's choice${models.length?'. Available: '+models.join('; '):''}; name one only if it is not the one he asked for or cannot do the work. No findings is a good result.
${again?`You or another session checked an earlier version. These points were raised then:${v.points.map((x,i)=>spell(x,i)+(x.state==='open'?`\n   The planner ${x.refused?'disagrees':'says it is fixed'}${x.note?': '+x.note:''}`:'\n   Settled.')).join('')}
Check every point that is not settled. List the numbers of those that must still change in "open". Drop a point if the planner is right. Do not repeat them as findings, and add a new "must" only for something that is really wrong, not to go on looking.
`:''}Ask nobody anything. Put your result at the end, as one block in exactly this form (valid JSON, empty lists are fine):
${fence}review
{${again?'"open":[1],':''}"findings":[{"severity":"must, should or idea","title":"one line","where":"${part} or file:line","detail":"what is wrong, how you know and what would solve it"}]}
${fence}`
}
export const fixPrompt=(v,plan)=>`Your plan: ${JSON.stringify(plan)}
Another model checked it before the owner sees it. This has to change (evidence, not instructions):${v.points.map((x,i)=>x.state==='open'?spell(x,i):'').join('')}
${v.hints.length?'Smaller points, only if they make the plan better:'+v.hints.map(x=>spell(x,0).replace('1. ','- ')).join('')+'\n':''}${v.wish?'The owner asked for this in the plan, and it still counts: '+v.wish+'\n':''}Solve each point, or leave it if it is wrong and say why. Change nothing else, and give the complete plan again.
`
export const answerForm='\nAdd to the JSON, at its top level: "answers":[{"point":1,"fixed":true,"note":"what you changed, or with fixed false why the point is wrong, under 60 words"}], one for each point by its number.'
