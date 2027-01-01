// Before a review, the session that did the work looks at it once more. It knows the work already, so this costs little, and what it
// finds does not need a round. It also gets the list and the decisions again, word for word: a long conversation was summarised meanwhile.
import {kindOf} from './jobs.js'

const day=86400000,done=/(?:^|\n)[^\w\n]*WORK_DONE\W*$/,asked=/(?:^|\n)[^\w\n]*OWNER DECISION\b/g
const makes=x=>!!x&&kindOf(x)==='make'&&!x.merge&&!x.plan&&!x.mend&&!x.advice&&!x.sift
/** Whether the step that runs now checks itself before the next one: it changes something, and a review or a test follows. */
export const looksAgain=(p,o)=>{const next=o.items[o.index+1];return p.selfcheck!==false&&!o.pair&&!o.main&&makes(o.items[o.index])&&!!next&&!next.merge&&!next.plan&&['check','test'].includes(kindOf(next))}
/** What reviews of other work by this role found lately, newest first. */
export function lately(p,o,role,now=Date.now()){
  const out=[]
  for(const x of p.objectives)if(x!==o){
    let n=0
    for(const r of [...x.runs].reverse()){
      if(n>1)break
      if(!r.returned||r.void||r.at<now-21*day)continue
      const maker=x.items.slice(0,r.index).findLast(makes);if(maker?.role.toLowerCase()!==role.toLowerCase())continue
      for(const f of r.review?.findings??[])if(f.severity==='must'&&f.title&&n<2){n++;out.push({at:r.at,title:f.title.replace(/\s+/g,' ').trim().slice(0,160)})}
    }
  }
  return out.sort((a,b)=>b.at-a.at).slice(0,6).map(x=>x.title)
}
/** The message. */
export function selfCheck(p,o){
  const item=o.items[o.index],list=o.checklist?.list??[],told=(o.decisions??[]).filter(x=>!x.team&&x.text).slice(-8),found=lately(p,o,item.role),again=(item.round||1)>1
  const steps=[
    list.length?'Compare the work with what counts as done:\n'+list.map((x,i)=>`   ${i+1}. ${x}`).join('\n')+'\n   For each point that your part touches: do its check on the files as they are now, unless you did that after your last change.':'Compare the work with every requirement of the objective and your assignment, and check each one on the files as they are now.',
    'Look at your whole change, with git status and git diff, as a reviewer who wants to send it back. What does it break elsewhere: callers, other modes, existing tests, saved data? What happens at the limits: empty, zero, twice, cancelled? What is left over, and which notes, comments or help texts still describe the old state?',
    ...again?['Go through the findings of this round once more. Is the cause gone everywhere, or only in the place that was named?']:[],
    ...found.length?['Reviews of other work in this project lately asked for these changes. They are examples, so look for the same kinds of mistakes:\n'+found.map(x=>'   - '+x).join('\n')]:[]]
  return `Before a review looks at your work, check it once yourself. Your report counts already.\n${steps.map((x,i)=>`${String.fromCharCode(65+i)}. ${x}`).join('\n')}${told.length?'\nDecisions of the owner, which come before everything else:\n'+told.map(x=>'- '+x.text.replace(/\s*\n\s*/g,' ').slice(0,1200)).join('\n')+'\nIf this project keeps notes of decisions, each of these that settles something for later stands there, in his words, and no note still says the opposite or waits for his answer. Write down what is missing.':''}
Fix what you find, but add nothing that was not asked for. What your assignment says about full test runs still counts. Then reply with an addition to your report, under 200 words: what you checked with which result, what you found and fixed, and what is still open. Do not repeat the report. End with the same last line as before: WORK_DONE, or BLOCKED as your assignment describes.`
}
/** A report before the self-check: its text, and the question to the owner that stands at its end. */
export function parted(reply){
  const text=reply.replace(done,'').trimEnd(),at=[...text.matchAll(asked)].at(-1)?.index
  return at===undefined?{said:text}:{said:text.slice(0,at).trimEnd(),held:text.slice(at).trim()}
}
/** The report and its addition in one. The question keeps its place just before the last line. */
export function joined(said,reply,held){
  const end=held&&reply.search(asked)<0?/(?:^|\n)[^\w\n]*(?:WORK_DONE|BLOCKED)\W*$/.exec(reply):undefined
  return (said+'\n\n'+(end?reply.slice(0,end.index).trimEnd()+'\n\n'+held+'\n'+end[0].trim():reply)).trim()
}
