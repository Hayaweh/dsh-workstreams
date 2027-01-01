import {prose,unteam} from './review.js'

// What the next session reads of the reports before it. Every step of a session reads its assignment again, so length costs, and a
// report that loses its beginning loses its summary. The full texts are in a file.
const last=/(?:^|\n)[^\w\n]*(?:WORK_DONE|BLOCKED|CHANGES_NEEDED)\W*$/
/** A report in the words of its author: without the blocks for Workstreams and the closing word. */
export const said=reply=>unteam(prose(reply||'')).trimEnd().replace(last,'').trim()
// Up to n characters, to the end of a line, a sentence or at least a word.
function upTo(s,n){
  const x=s.slice(0,n),whole=Math.max(x.lastIndexOf('\n'),x.search(/[.!?:](?=\s[^.!?]*$)/)+1);if(whole>n*.6)return x.slice(0,whole).trimEnd()
  const word=x.search(/\s\S*$/);return (word>n*.6?x.slice(0,word):x).trimEnd()
}
/** The beginning of a text. */
export const opening=(s,n)=>s.length<=n?s:upTo(s,n)+' […]'
/** The beginning and the end of a text, which hold the summary and what is left. */
export function clip(s,n){
  if(s.length<=n)return s
  const head=upTo(s,Math.floor(n*.75)),rest=s.slice(-Math.floor(n*.25)),at=rest.search(/\s/),tail=rest.slice(at<0||at>200?0:at).trimStart()
  return head+'\n[… '+(s.length-head.length-tail.length)+' characters left out …]\n'+tail
}
const line=(s,n)=>opening(s.replace(/\s+/g,' ').trim(),n),most=12
const more=(all)=>all.length>most?`; and ${all.length-most} more`:''
/** runs: finished ones, oldest first. study: whether a run only looked into something, so that its report is the result. task: its
 *  assignment, which is the same in every round of fixes. file: writes
 *  the full texts and gives the path. */
export function handover(runs,{study=()=>false,task=()=>'',file}={}){
  const list=runs.slice(-12);if(!list.length)return 'none.'
  const seen=new Set();let room=24000,short=runs.length>list.length
  const parts=list.map((r,i)=>[r,i]).reverse().map(([r])=>{
    // When a role did the same assignment again later, only the newest report counts. The others say in short what happened.
    const who=[r.role,r.apart?r.where:'',task(r)].join('\n'),old=seen.has(who)&&!study(r);seen.add(who)
    const text=said(r.reply),want=study(r)?16000:old?500:r.review?3000:8000,n=Math.min(want,500+Math.max(0,room)),kept=old?opening(text,n):clip(text,n);room-=Math.max(0,kept.length-500);if(kept!==text)short=true
    const open=old?[]:r.review?.findings??[],tests=old?[]:r.review?.tests??[];if(open.some(x=>x.detail)||r.review&&old)short=true
    const notes=[r.apart&&r.where&&`on the computer ${r.where}`,r.aside&&`changed files that are not part of the work. They are in commit ${r.aside.head.slice(0,12)}: ${r.aside.files.join(', ')}`,r.regrouped&&'stopped to ask for a different team, which the owner approved',!r.regrouped&&r.overruled&&'the owner chose to continue despite this report'].filter(Boolean)
    return `<report from="${r.role}"${notes.length?` note="${notes.join('; ').replace(/"/g,"'")}"`:''}>\n${kept.replace(/<(\/?)report/gi,'<$1 report')}`+
      (tests.length?`\nChecks it ran: ${tests.slice(0,most).map(x=>line(x.name,90)+(x.result==='pass'?'':` (${x.result})`)).join('; ')}${more(tests)}`:'')+
      (open.length?`\nPoints it left on the list: ${open.slice(0,most).map(x=>line(x.title,160)+(x.where?` (${line(x.where,90)})`:'')).join('; ')}${more(open)}`:'')+'\n</report>'
  }).reverse()
  const path=short&&file?.(runs.map(r=>`===== ${r.role}${r.commit?', made commit '+r.commit.slice(0,12):r.target?', looked at commit '+r.target.slice(0,12):''} =====\n\n${r.reply}`).join('\n\n').slice(-600000))
  return (path?`oldest first, shortened. Search the full texts only for a detail you need: ${path}`:'oldest first.')+'\n'+parts.join('\n')
}
