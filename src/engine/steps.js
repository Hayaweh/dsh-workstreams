// What the owner has to do himself before he can answer a question, such as a test on his headset. The page and Discord show it
// with the question, so that nobody has to look for it in the report.
import {prose,unteam} from './review.js'

const most=5000,line=/^[^\w\n]*OWNER DECISION\b/m,own=/^[^\w\n]*OWNER STEPS\b[^\w\n]*$/m,item=/^\s{0,3}(?:\*\*)?\d+[.)]/gm
const cut=s=>s.length>most?s.slice(0,most).replace(/\n[^\n]*$/,'')+'\n…':s
const heading=/^#{1,6}\s+(.+?)\s*#*$/
// Words with which a question leans on something that is not in it.
const steps=/\b(?:do|follow|run|try|go through|carry out|perform|complete|finish)\b[^.?!\n]{0,60}\b(?:steps?|test|instructions|checklist)\b|\b(?:steps?|test|instructions|checklist)\b[^.?!\n]{0,40}\babove\b/i
const elsewhere=/\babove\b|\b(?:in|see|read) (?:the|my) report\b/i

/** {title,text,found} of what to do first, or undefined. found: taken from the report, because the session did not mark it. */
export function firstSteps(reply,question=''){
  if(!reply)return
  const all=prose(unteam(reply)),before=all.slice(0,all.search(line)>=0?all.search(line):all.length),mark=before.match(own)
  if(mark){const text=before.slice(mark.index+mark[0].length).trim();return text?{title:'',text:cut(text)}:undefined}
  if(!steps.test(question)||(question.match(item)?.length??0)>1)return
  // The last part of the report with a numbered list.
  const parts=[{title:'',lines:[]}];let code=false
  for(const l of before.split('\n')){if(/^\s*```/.test(l))code=!code;const h=!code&&l.match(heading);if(h)parts.push({title:h[1].replace(/[*`]/g,''),lines:[]});else parts.at(-1).lines.push(l)}
  const part=parts.map(x=>({title:x.title,text:x.lines.join('\n').trim()})).findLast(x=>(x.text.match(item)?.length??0)>1)
  return part&&{title:part.title,text:cut(part.text),found:true}
}
/** Whether a question speaks of something in the report, so that the report has to be open next to it. */
export const leans=question=>elsewhere.test(question??'')

const kept=new WeakMap()
/** The same for a question that an objective waits with (`o.asks` or one of `o.open`): the steps of every session that asks in it. */
export function stepsOf(o,x){
  if(!x?.question)return []
  const last=o.runs?.find(r=>r.sid===x.sid);if(!last)return []
  const runs=x===o.asks&&last.over?.length?[...last.over.map(y=>({y,r:o.runs.find(r=>r.sid===y.sid)})),...(line.test(last.reply??'')?[{y:x,r:last}]:[])]:[{y:x,r:last}]
  return runs.flatMap(({y,r})=>{
    if(!r?.reply)return []
    let was=kept.get(r);if(was?.reply!==r.reply||was.question!==y.question)kept.set(r,was={reply:r.reply,question:y.question,steps:firstSteps(r.reply,y.question)})
    return was.steps?[{...was.steps,...(runs.length>1||r!==last?{role:r.role}:{})}]:[]
  })
}
/** As text for Discord, where links to files on this computer lead nowhere. */
export const stepsText=(o,x,n=2200)=>stepsOf(o,x).map(s=>{
  const text=s.text.replace(/\[([^\]\n]+)\]\((?!https?:)(?:<[^>\n]*>|[^)\n]*)\)/g,'$1')
  return `**Do this first${s.title?': '+s.title:''}**\n${text.length>n?text.slice(0,n).replace(/\n[^\n]*$/,'')+'\n… The rest is in Workstreams.':text}`
}).join('\n\n')
