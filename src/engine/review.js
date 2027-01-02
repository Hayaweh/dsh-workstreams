import {loose} from './loose.js'

// Evidence from reviewers in one fixed form: which commit, which tests, which findings. A report without it still counts.
const fence='```'
export const format=`Put your evidence just before that last line, as one block in exactly this form (valid JSON, empty lists are fine):
${fence}review
{"commit":"what git rev-parse --short=12 HEAD prints in your worktree","tests":[{"name":"what you ran","result":"pass, fail or skipped","detail":"numbers, or why it was skipped"}],"findings":[{"severity":"must, should or idea","reason":"bug, requirement, plan or proof","title":"one line","why":"what goes wrong because of it, or which rule or point it breaks","where":"file:line, and every other place with the same fault","fixer":"role","detail":"what is wrong and how you know: the test, command or number that shows it"}]}
${fence}
Use must only for what has to change before this can pass: it breaks a point that counts as done, the objective or the project rules, it breaks something that worked, or it is unsafe. One finding is one cause, with all its places under where, so that the whole kind gets fixed and not one example. List every check you really ran, and each finding once: the block holds the details, so keep the text around it short.
Under reason put what led to the finding, the one that fits best: bug if it was built and works wrongly, requirement if something that was asked for was left out or done differently, plan if the assignment was unclear, wrong or contradicted itself, proof if a test or a document is missing or wrong while the work itself is right.
Under fixer put who can fix it: a role of this team that makes changes, or, if it needs a skill that none of them has, such as new 3D models or sounds, the role that is missing. Put Owner if only he can do or decide it.
The owner gets the should and idea findings as a list of work for later, so write each one so that it can be understood on its own. Include what he or an earlier step knowingly left for later. In a new round, list again what is still open: what is missing from your last block counts as done. This does not make anything less strict: what the objective or the project rules require is a must and has to be fixed now.`

const block=/(?:^|\n)[ \t]*```+[ \t]*(review|json)[^\n]*\n([\s\S]*?)\n[ \t]*```+[ \t]*(?=\n|$)/gi
const cut=(v,n)=>{const s=typeof v==='string'||typeof v==='number'?String(v).trim():'';return s.length>n?s.slice(0,n-1)+'…':s}
// Why a finding came up. Other words than the four are taken by what they say; anything else is left out.
const reasons=[['proof',/proof|\btests?\b|\bdocs?\b|document|evidence/i],['plan',/plan|unclear|assignment|ambig|contradict/i],['requirement',/require|missed|missing|left out|incomplete/i],['bug',/bug|defect|fault|broke|regress|wrong|error/i]]
const reason=s=>{const x=reasons.find(([,r])=>r.test(s))?.[0];return x?{reason:x}:{}}
const list=v=>(Array.isArray(v)?v:[]).filter(x=>x&&typeof x==='object').slice(0,60)
function parse(kind,text){
  let v;try{v=JSON.parse(text)}catch{return}
  if(!v||typeof v!=='object'||Array.isArray(v)||!Array.isArray(v.findings)&&!Array.isArray(v.tests)||kind!=='review'&&!('commit' in v))return
  const result=s=>/^(pass|ok|success)/i.test(s)?'pass':/^(fail|error)/i.test(s)?'fail':'skipped'
  const severity=s=>/^(must|block|critical|high)/i.test(s)?'must':/^(should|major|medium)/i.test(s)?'should':'idea'
  return {
    ...(Array.isArray(v.open)?{open:v.open.map(Number).filter(Number.isInteger)}:{}),
    ...(Array.isArray(v.fixed)?{fixed:v.fixed.map(Number).filter(n=>Number.isInteger(n)&&n>0).slice(0,500)}:{}),
    commit:/^[0-9a-f]{7,64}$/i.test(String(v.commit).trim())?String(v.commit).trim().toLowerCase():'',
    tests:list(v.tests).map(x=>({name:cut(x.name,200)||'Unnamed check',result:result(cut(x.result,40)),detail:cut(x.detail,600)})),
    findings:list(v.findings).map(x=>({severity:severity(cut(x.severity,40)),...reason(cut(x.reason,60)),title:cut(x.title,300)||cut(x.detail,300)||'Untitled',where:cut(x.where,600),...(cut(x.why,600)?{why:cut(x.why,600)}:{}),...(Number.isInteger(Number(x.earlier))&&Number(x.earlier)>0?{earlier:Number(x.earlier)}:{}),...(/^(same|unchanged)/i.test(cut(x.progress,40))?{progress:'same'}:/^(better|partly|improved)/i.test(cut(x.progress,40))?{progress:'better'}:{}),...(cut(x.fixer,60)?{fixer:cut(x.fixer,60)}:{}),detail:cut(x.detail,1500)}))
  }
}
const blocks=reply=>[...reply.matchAll(block)].map(m=>({at:m.index,end:m.index+m[0].length,value:parse(m[1].toLowerCase(),m[2])})).filter(x=>x.value)
/** The last valid evidence block of a report, or undefined. */
export const evidence=reply=>blocks(reply).at(-1)?.value
/** The report without its evidence block. */
export function prose(reply){const x=blocks(reply).at(-1);return x?reply.slice(0,x.at)+reply.slice(x.end):reply}
// The team an agent asks for, see INTERFACES.md.
const wish=/(?:^|\n)[ \t]*```+[ \t]*(team|json|ya?ml)\b[^\n]*\n([\s\S]*?)\n[ \t]*```+[ \t]*(?=\n|$)/gi
// Its sessions may also be a bare list, or have the name of the block.
function wished(kind,body){
  let v;try{v=loose(body)}catch{return kind==='team'?{issue:'its team block could not be read'}:undefined}
  const steps=Array.isArray(v)?v:[v?.steps,v?.team,v?.roles,v?.sessions].find(Array.isArray)
  if(kind!=='team'&&(Array.isArray(v)||!steps?.length||!steps.every(x=>typeof x?.role==='string')))return
  return {why:Array.isArray(v)?undefined:v?.why,steps:steps?.map(x=>typeof x==='string'?{role:x}:x)}
}
/** The last team a report asks for: {why,steps}, {issue} if that cannot be read, or undefined if it asks for none. */
export function suggestion(reply){
  const all=[...reply.matchAll(wish)].map(m=>[m[1].toLowerCase(),m[2]]),named=all.filter(x=>x[0]==='team')
  if(!named.length&&/(^|\n)[ \t]*```+[ \t]*team\b/i.test(reply))return {issue:'its team block has no end'}
  return (named.length?named:all).map(x=>wished(...x)).filter(Boolean).at(-1)
}
export const unteam=reply=>reply.replace(wish,(all,kind,body)=>wished(kind.toLowerCase(),body)?'':all)
/** Whether the evidence says that something has to change. */
export const demands=r=>!!r?.review?.findings.some(x=>x.severity==='must')
