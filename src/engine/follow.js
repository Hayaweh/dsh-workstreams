import {asking} from './choices.js'
// What each answer to a question leads to. The page and Discord use the same words and the same rules, so that the owner never has to know
// which button fits the option he picked: the session that wrote the option said so (`o.asks.then`, see core.js).

/** What a step is for, short enough for a button. */
function job(x){
  const s=String(x?.task??'').split('\n')[0].replace(/[*_`#]/g,'').replace(/\s+/g,' ').trim().replace(/[.:;](?:\s.*)?$/,'');if(!s)return ''
  const t=s.length>44?s.slice(0,43).replace(/\s+\S*$/,'')+'…':s
  return /^[A-Z][a-z]/.test(t)?t[0].toLowerCase()+t.slice(1):t
}
/** The ways to go on with an answer: {fix,retry,next}, each with what is sent to the engine (then), the words for the button that sends a
 *  picked option (send), for a button of its own (label), and what happens (says). Only what is possible now. */
export function ways(o){
  const x=o.asks;if(!x||x.team||x.misfit)return {}
  const {role,next}=x,fixer=o.review?.fixer,does=next?job(o.items?.[o.index+1]):'',step=next?`Next step: ${does||next}`:x.done?'Finish as it is':'Finish the review',on=next?next+' goes on'+(does?' with the next step: '+does:''):'The work is finished as it is'
  if(x.research)return {retry:{then:'retry',send:'look into it again',label:'Send back to '+role,says:role+' looks into it again'},fix:{then:'retry',send:'look into it again',says:role+' looks into it again'},
    next:{then:'next',send:next?'go on':'finish',label:next?'Go on to '+next:'Finish with this report',says:next?next+' goes on with the report and your answer':'The work ends with this report'}}
  if(o.review)return {...(fixer?{fix:{then:'fix',send:'fix and check again',label:'Fix this',says:`${fixer} fixes it, then ${role} checks again`}}:{}),
    retry:{then:'retry',send:'check again',label:'Check again',says:role+' checks again with your answer, and nothing is fixed first'},next:{then:'next',send:next?'go on':'finish',label:step,says:`${on}. ${role} does not check again`}}
  const go={then:'retry',send:'go on',label:'Answer & continue',says:role+' goes on with your answer'+(x.done?', then the work is finished':'')}
  // A role that makes things fixes them itself.
  return {retry:go,fix:{...go,label:undefined},...(next||x.done?{next:{then:'next',send:next?'skip the rest':'finish',label:next?'Skip to '+next:'Finish as it is',says:next?`${role} stops here. ${on}`:'Nothing more is done'}}:{})}
}
/** What the session wrote for each option, per question, as what is sent to the engine. Nothing when it does not fit the question. */
export function led(o,list=asking(o.asks?.question).list){
  const then=o.asks?.then;if(!then||then.length!==list.length||list.some((q,i)=>then[i]?.length!==q.options.length))return
  const w=ways(o);return then.map(q=>q.map(k=>w[k]?.then??null))
}
/** A role that makes things can do only one thing with an answer: go on. After a review there is no such usual way. */
export const usual=o=>!o.asks||o.review||o.asks.research||o.asks.team||o.asks.misfit?undefined:'retry'
/** Several answers that lead to different steps: a fix comes first, then another look, then going on. One that says nothing leaves it open. */
export const first=list=>list.includes('fix')?'fix':!list.length||list.some(k=>!k)?undefined:list.includes('retry')?'retry':'next'
/** What the picked options lead to, or nothing when that is not known. at: the number of the option per question, null for none. */
export function follow(o,at=[]){
  const then=led(o);return (then&&at.length?first(then.map((q,i)=>q[at[i]]??null)):undefined)??usual(o)
}
/** For Discord, which shows the options as the session wrote them: what each leads to, one per line. */
export function outcomes(o){
  const list=asking(o.asks?.question).list,then=led(o,list),w=ways(o);if(!then?.flat().some(Boolean))return ''
  return '**What each one leads to**\n'+list.flatMap((q,i)=>q.options.flatMap((y,j)=>then[i][j]?[`- ${list.length>1?i+1+'. ':''}${y.key||y.value.slice(0,40)}: ${w[then[i][j]].says}.`]:[])).join('\n')
}
