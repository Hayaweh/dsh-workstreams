// What people may do in Discord, with buttons or by replying. Deciding (approve, accept, merge, allow, continue anyway) needs a right
// of its own. Deleting, choosing another team and merging changed hook scripts stay in Workstreams.
import {cut} from './cards.js'
import {choices,advises,pending,picked} from '../engine/choices.js'
import {ways,follow} from '../engine/follow.js'
export const decisive=w=>['approve','later','accept','merge','allow','refuse','next'].includes(w)
const many=q=>q.length>1

// How to answer without buttons.
export function questionHint(q){
  return '_Reply to this message with '+(many(q)?`${q.length} lines, one answer per question in this order.`:'your answer.')+' Use an option\'s number or your own words, or `skip`._'
}
// Returns the answers in the form DSH expects, or throws a RangeError that says what to change.
export function answers(q,text){
  const lines=many(q)?text.split('\n').map(x=>x.trim()).filter(Boolean):[text.trim()]
  if(lines.length!==q.length)throw new RangeError(`There are ${q.length} questions. Reply with ${q.length} lines, one answer per question.`)
  return q.map((x,i)=>{
    const s=lines[i],labels=(x.options||[]).map(o=>o.label)
    if(/^skip$/i.test(s)&&!x.intent)return {id:x.id,selected:[]}
    if(labels.length&&/^\d+([\s,]+\d+)*$/.test(s)){
      const n=[...new Set(s.split(/[\s,]+/).map(Number))]
      if(n.some(k=>k<1||k>labels.length))throw new RangeError(`Choose a number from 1 to ${labels.length}${many(q)?` for question ${i+1}`:''}.`)
      if(n.length>1&&!x.multiSelect)throw new RangeError(`Choose one option${many(q)?` for question ${i+1}`:''}.`)
      return {id:x.id,selected:n.map(k=>labels[k-1])}
    }
    const same=labels.find(l=>l.toLowerCase()===s.toLowerCase())
    if(!same&&x.intent?.kind==='approval')throw new RangeError('Choose one of the options.')
    return same?{id:x.id,selected:[same]}:{id:x.id,selected:[],custom:s}
  })
}
const replans=o=>o.state==='staffing'&&!!o.items[o.index]?.plan
// A plan can be approved without starting it. Work that has started already just goes on.
const waits=(o,a)=>!!a&&a.op!=='decide'&&!replans(o)
// Stopped without saying what it needs.
const silent=x=>x&&!x.question&&!x.team&&!x.misfit&&!x.changes&&!x.research
// Going on although this role is not satisfied, or not done.
const passes=o=>['paused','blocked'].includes(o.state)&&!o.live&&o.asks&&!o.asks.research&&(o.review||o.asks.next||o.asks.done)?o.asks.done?'Finish as it is':o.asks.next&&!o.asks.changes&&o.review?.fixer===o.asks.next?ways(o).next?.label??'Go on to '+o.asks.next:o.asks.changes?'Continue anyway':o.asks.next?(o.review?'Go on to ':'Skip to ')+o.asks.next:'Go on without another review':undefined
/** Whether the question is the one the work waits for, and not one that lets it go on meanwhile. */
export const holds=o=>!!o.asks&&!(o.open?.length&&o.state!=='blocked')
/** What an answer leads to, if that is known. at: the picked options. own: he wrote something himself. */
export const leads=(o,at=[])=>!holds(o)?'retry':at.some(i=>i!=null)?follow(o,at):follow(o)??(o.asks.research?'next':undefined)
const said2={fix:'fix',check:'retry',next:'next'}
/** The ways as Discord can offer them, in order. may: this person may decide. Going on past a review needs that. */
export const turns=(o,may)=>Object.entries(ways(o)).filter(([k,w])=>w.label&&(k!=='next'||may||o.asks.research))
// Without buttons: the same ways as words before the answer.
const spelled=(o,may)=>turns(o,may).map(([k,w])=>`\`answer ${Object.keys(said2).find(x=>said2[x]===k)}: …\` ${w.says}.`).join('\n')
// The letters of options, for each question one: A, or A B.
function lettered(text,list){
  const keys=text.trim().replace(/^option\s+/i,'').toUpperCase().split(/[\s,]+/);if(!list.length||keys.length!==list.length)return
  const at=keys.map((k,i)=>list[i].options.findIndex(y=>y.key===k));return at.includes(-1)?undefined:at
}
// The same step as the main button in Workstreams, with the model already chosen for it.
export function nextStep(o){
  if(o.live&&o.still&&o.state==='paused')return {op:'unpause'}
  if(!['paused','blocked'].includes(o.state)||o.live)return
  const item=o.items[o.index]
  if(o.milestone&&o.index>=0&&!item)return o.state==='paused'?{op:'continue'}:undefined
  if(o.asks?.research)return {op:'decide',then:'next'}
  if(o.asks?.done)return
  if(silent(o.asks))return {op:'decide',then:'retry'}
  if(o.review)return o.review.fixer?{op:'again'}:undefined
  if(o.state==='blocked'&&(o.preflight||o.unsaved||o.unlanded))return {op:'recheck'}
  if(o.vet?.phase==='check')return {op:'resume',selection:o.checker}
  if(o.index<0)return {op:'resume',selection:o.planner}
  if(item&&!o.unlanded)return {op:'resume',selection:item.selection}
}
export function statusText(board,needs){
  const list=board.projects.flatMap(p=>p.objectives.filter(o=>!['accepted','backlog'].includes(o.state))),shown=list.slice(0,20)
  const off=board.projects.filter(p=>p.sync?.problem&&p.autosync!==false).map(p=>`**${p.name}** · Not in sync with ${p.sync.remote} · ${cut(p.sync.problem,200)}`)
  return [...off,!list.length?off.length?'Nothing is running.':'Nothing is running and nothing needs you.':shown.map(o=>`**${o.key}** · ${needs(o)?.head||(o.live?`${o.live.role} is working`:o.state)} · ${cut(o.goal.trim().split('\n')[0],70)}`).join('\n')+(list.length>20?`\n…and ${list.length-20} more`:'')].join('\n')
}
// may: somebody here has the right to decide. a: what can be approved, see offer() in the engine.
export function hint(o,may,a){
  const step=nextStep(o),skip=may&&passes(o),also=skip?' Reply `next` to go on without that: '+skip.toLowerCase()+'.':''
  if(may&&a)return a.op==='decide'?`_Reply \`approve\` to use this team, or \`answer\` and your decision to keep the current one.${also}_`:`_Reply \`approve\` to start${waits(o,a)?', `later` to approve it and start it another time':''}${o.milestone||replans(o)?', or `feedback` and what should change':''}._`
  if(may&&o.state==='verification')return `_Reply ${o.tree?.head?'`merge` to accept it and merge it into the project, `accept` to accept it without merging':'`accept` to accept it'}${o.parent?'':', or `feedback` and what should change'}._`
  if(o.open?.length&&!o.asks)return '_Reply `answer` and your decision. Every step that starts after that gets it._'
  if(o.milestone&&o.state==='staffing')return '_Reply `feedback` and what should change to have the plan revised. Approve it in Workstreams._'
  if(o.state==='verification')return '_Reply `feedback` and what should change to get a plan for that. Accept the result in Workstreams._'
  if(replans(o))return '_Reply `feedback` and what should be different to have the plan for your changes revised. Approve it in Workstreams._'
  if(o.asks?.research)return `_Reply \`answer\` and your decision to go on${o.asks.next?' to '+o.asks.next:''}, or \`more\` and what is missing to send it back to ${o.asks.role}._`
  if(o.asks?.team)return '_Approve the team in Workstreams. To keep the current one, reply `answer` and your decision._'
  if(o.asks?.misfit)return '_Choose the team in Workstreams. To keep the current one, reply `answer` and your decision._'
  if(o.asks?.question&&!o.asks.changes&&!leads(o))return `_Reply \`answer\` and ${choices(pending(o)).length?'the letter of an option. For your own words, say':'your own words, and say'} what follows:_\n${spelled(o,may)}`+(also?`\n_${also.trim()}_`:'')
  if(o.asks&&!o.asks.changes)return '_Reply `answer` and your decision. '+o.asks.role+(o.asks.done?' then goes on with it.':' then tries again with it.')+also+'_'
  if(step)return `_Reply \`continue\` ${step.op==='again'?'to have it fixed and reviewed again':step.op==='recheck'?'to try this step again':step.op==='continue'?'to go on':step.then==='retry'?'to let '+o.asks.role+' try again':'to start a new attempt'}.${also}_`
  return ''
}
// The same steps as buttons, for a message about something that needs the owner. q: the open request of the session, if any.
// done: the answers so far, because several questions are answered one after another. whole: the message holds all there is to read.
export function buttons(o,e,q,{done=[],may=false,a,whole=true}={}){
  const b=(id,label,style=2)=>({type:2,style,label:cut(label,80),custom_id:'ws:'+id}),list=[],first=[],inform=!whole
  // Where the details are private, a button does not tell them either.
  const quiet=s=>e.covered?s.replace(/^(Next step): .*/s,'$1'):s
  if(e.input){
    if(!q||q.guarded&&!may)return []
    if(q.permission){if(!inform&&!e.blind)list.push(b('allow','Allow once',3));list.push(b('refuse','Do not allow',4))}
    else{
      const k=done.length,x=q.questions[k],options=x.options||[],own=x.intent?.kind!=='approval';if(inform&&x.intent)return []
      const menu=options.length>10||x.multiSelect&&options.length>0
      if(menu)first.push({type:1,components:[{type:3,custom_id:'ws:pick:'+k,placeholder:x.multiSelect?'Choose one or more':'Choose one',min_values:1,max_values:x.multiSelect?Math.min(25,options.length):1,options:options.slice(0,25).map((y,i)=>({label:cut(y.label,100),value:String(i+1),...(y.description?{description:cut(y.description,100)}:{})}))}]})
      else options.forEach((y,i)=>list.push(b(`pick:${k}:${i+1}`,y.label,1)))
      if(own)list.push(b('answer:'+k,options.length?'Other answer…':'Answer…',options.length?2:1))
      if(!x.intent)list.push(b(`pick:${k}:skip`,'Skip'))
    }
  }else{
    const step=nextStep(o),skip=may&&passes(o),asks=pending(o),own=choices(asks),k=done.length,options=own[k]?.options||[],plain=!options.length&&advises(asks)
    // What a session wrote as options can be picked. Answer… stays for everything else, also with files.
    // The answer is there, but not what follows it. Nothing has been sent yet.
    if(done.settled&&o.asks){for(const [k,w] of turns(o,may))list.push(b('then:'+k,quiet(w.label),2));list.push(b('undo','Answer again'));return [{type:1,components:list}]}
    for(let i=0;i<options.length;i+=5)first.push({type:1,components:options.slice(i,i+5).map((x,j)=>b(`say:${k}:${i+j+1}`,x.label,1))})
    if(plain)list.push(b('agree','Agree with the recommendation',1))
    if(may&&a&&!inform)list.push(b('approve',a.op==='decide'?'Use this team':replans(o)?'Approve the steps':'Approve and start',3))
    if(may&&!inform&&waits(o,a))list.push(b('later','Approve, start later'))
    if(may&&o.state==='verification'&&!inform){if(o.tree?.head)list.push(b('merge','Accept and merge',3));list.push(b('accept',o.tree?.head?'Accept without merging':'Accept',o.tree?.head?2:3))}
    const free=options.length?'Other answer…':'Answer…',light=options.length||plain?2:1
    if(o.open?.length&&!o.asks)list.push(b('answer',free,light))
    if(o.milestone&&o.state==='staffing'||replans(o))list.push(b('feedback','Revise plan…'))
    if(o.state==='verification'&&!o.parent)list.push(b('feedback','Request changes…'))
    if(o.asks&&!o.asks.changes&&!silent(o.asks))list.push(b('answer',o.asks.research?'Answer and go on…':o.asks.team?'Keep the team and answer…':free,o.asks.team?2:light))
    if(o.asks?.research)list.push(b('more','Send back…'))
    if(step)list.push(b('continue',step.op==='again'?'Fix and review again':step.op==='recheck'?'Try this step again':step.op==='continue'?'Continue':step.then==='retry'?'Try again':step.op==='decide'?'Go on':'New attempt',list.length?2:1))
    if(skip)list.push(b('next',quiet(skip)))
  }
  const rows=first;while(list.length)rows.push({type:1,components:list.splice(0,5)})
  return rows
}
// The form behind Answer…, Revise plan… and Request changes…. x: the question of a session it answers, if any, and k its number.
// The question stands in the form, because Discord covers the message with it. done: the options picked so far.
export function form(word,o,x,k,done=[]){
  const asks=x?[x.question,x.detail,(x.options||[]).map((y,i)=>`${i+1}. **${y.label}**${y.description?' · '+y.description:''}`).join('\n')].filter(Boolean).join('\n\n'):word==='answer'?[choices(pending(o))[done.length]&&done.length?done.map((v,i)=>`✅ ${i+1}. ${cut(v,200)}`).join('\n'):'',pending(o)].filter(Boolean).join('\n\n'):'',shown=asks?[{type:10,content:cut(asks,3800)}]:[]
  const field=(i,label,max=4000)=>({type:18,label:cut(label,45),component:{type:4,custom_id:'t'+i,style:2,required:true,max_length:max}})
  const files={type:18,label:'Files (optional)',description:'They go with what you write. Up to 10.',component:{type:19,custom_id:'files',min_values:0,max_values:10,required:false}}
  return {custom_id:'ws:'+word+(x?':'+k:''),title:cut(word==='feedback'?(o.state==='verification'?'Request changes to ':'Revise plan ')+o.key:'Answer '+o.key,45),
    components:x?[...shown,field(0,'Your answer'),files]:[...shown,field(0,word==='feedback'?(o.state==='verification'?'What should change?':'What should be different?'):word==='more'?'What is missing?':'Your answer'),files]}
}
const help='I understand `status`, `pause`, `continue`, `answer`, `more` and `feedback`. Reply to one of my messages, or add an ID such as `pause SG-5`. To answer a question, reply to it. With the right to approve, also `approve`, `later` (approve now, start another time), `accept`, `merge`, `next`, `allow` and `refuse`, always as a reply to the message about it.'
const vague=/^(approved|delete|overrule|yes|no|ok|okay|lgtm)\b/i
export const mayNot='You may reply here, but not approve. That is a separate choice under Workstreams → Settings.'

// post: the bot message this replies to, if known. run: does one thing at a time with the board.
// may: this person has the right to decide. text: what was written, or the answers when they were given with buttons.
// then: what follows an answer, when a button or an option said so.
export async function reply({text,then,post,board,asked,needs,run,action,may=false,offer=()=>undefined,files=[],bring=async()=>[],give=(q,list)=>q.answer({answers:list})}){
  // files: what came along in Discord. Loaded only once it is clear that they are wanted.
  const extra=files.length>0,none='Files go with an answer, `feedback` or `more`, so nothing was done.'
  if(post?.input){
    const q=post.q&&asked.get(post.q)
    if(!post.q)return 'I cannot answer this one from here. Open it in Workstreams.'
    if(!q)return 'This was already answered, or the session no longer waits for it.'
    if(q.guarded&&!may)return mayNot
    if(q.permission){
      if(extra)return 'A permission request takes no files. '+'Reply `allow` or `refuse`.'
      const word=text.trim().toLowerCase();if(!['allow','refuse'].includes(word))return 'Reply `allow` to allow this once, or `refuse`.'
      if(word==='allow'&&!post.whole)return 'The request is not shown here in full. Decide it in Workstreams.'
      if(!q.answer(word==='allow'?'allowed-once':'rejected'))return 'This was already answered.'
      return word==='allow'?`Allowed once. ${q.role} goes on.`:`Not allowed. ${q.role} was told.`
    }
    if(q.guarded&&!post.whole)return 'The question is not shown here in full. Answer it in Workstreams.'
    const list=Array.isArray(text)?text:answers(q.questions,text.trim()||!extra||many(q.questions)?text:'See the attached files.')
    if(extra){
      const to=list.at(-1);if(q.questions.at(-1).intent?.kind==='approval')return 'This question takes no files.'
      to.files=await bring(files)
    }
    if(!give(q,list))return 'This was already answered.'
    return `Sent to ${q.role}: `+list.map(x=>x.selected.length?x.selected.map(s=>cut(s,150)).join(', '):x.custom?'your text':'skipped').join(' · ')+(list.some(x=>x.files)?' · with files':'')
  }
  const m=text.match(/^(status|pause|continue|retry|feedback|answer|more|approve|later|accept|merge|next|allow|refuse)(?=$|[\s:])[\s:]*([\s\S]*)$/i)
  if(!m)return vague.test(text)?'I need the exact word, so nothing was done. '+help:help
  const word=m[1].toLowerCase();let rest=m[2].trim(),key
  if(!post){const id=rest.match(/^([a-z][a-z0-9]{1,5}-\d+)(?=$|[\s:])[\s:]*([\s\S]*)$/i);if(id){key=id[1].toUpperCase();rest=id[2].trim()}}
  if(word==='status'&&!rest&&!key)return statusText(board(),needs)
  if(word==='status')return 'Send just `status`.'
  if(decisive(word)){
    if(!may)return mayNot
    if(!post)return `Send \`${word}\` as a reply to the message about it, so that it is clear what you decide.`
  }
  if(!post&&!key)return `Which one? Reply to a message about it, or write for example \`${word} SG-5\`.`
  if(!['feedback','answer','more'].includes(word)&&rest)return `\`${word}\` takes no extra text, so nothing was done. Send it on its own.`
  if(extra&&!['feedback','answer','more'].includes(word))return none
  const got=extra?await bring(files):[],with1=got.length?{files:got}:{}
  return run(async()=>{
    const [p,o]=board().projects.flatMap(p=>p.objectives.map(o=>[p,o])).find(([,o])=>post?o.id===post.o:o.key===key)||[]
    if(!o)return post?'This has been deleted.':`I don't know ${key}.`
    if(post&&word!=='pause'&&needs(o)?.key!==post.key)return `This has changed since that message. ${o.key} is now: ${o.state}. Nothing was done.`
    const go=a=>action({...a,project:p.id,id:o.id,orev:o.rev||0})
    if(decisive(word)){
      const a=offer(o),cannot=`${o.key} is not waiting for that. It is: ${o.state}.`
      if(['allow','refuse'].includes(word))return cannot
      if(word!=='next'&&!post.whole)return 'What you would decide on is not shown here in full. Decide it in Workstreams.'
      if(word==='approve'){if(!a)return cannot;await go(a);return a.op==='decide'?`${o.key} goes on with the suggested team.`:`The plan of ${o.key} is approved. Work starts as soon as there is a free session.`}
      if(word==='later'){if(!waits(o,a))return cannot;await go({...a,later:true});return `The plan of ${o.key} is approved. ${p.auto?.start?'It starts when it is its turn.':'It waits in the backlog until you start it in Workstreams.'}`}
      if(word==='next'){if(!passes(o))return cannot;const said=passes(o);await go({op:'decide',then:'next'});return `${o.key}: ${said.toLowerCase()}. Done.`}
      if(o.state!=='verification')return cannot
      if(word==='merge'&&!o.tree?.head)return 'There are no changes to merge. Reply `accept` instead.'
      await go({op:'accept',...(word==='merge'?{merge:true}:{})});return word==='merge'?`${o.key} is accepted and merged.`:`${o.key} is accepted.`
    }
    if(word==='pause'){
      if(!['queued','running'].includes(o.state))return `${o.key} is not running. It is: ${o.state}.`
      await go({op:'pause'});return `${o.key} is paused. ${o.live||o.milestone?'A session that is already running may still finish.':'Nothing new starts.'}`
    }
    if(word==='feedback'){
      if(!rest)return 'Write what should change after `feedback`.'
      if(rest.length>4000)return 'Keep the feedback under 4,000 characters.'
      if(o.state==='verification'&&!o.parent){await go({op:'revise',text:rest,...with1});return `${o.key} gets a plan for these changes. What is done stays. I'll post when the plan is ready.`}
      if(o.state!=='staffing'||!o.milestone&&!replans(o))return `${o.key} has no milestone plan or finished result waiting. The team of a single objective is changed in Workstreams.`
      await go({op:'replan',selection:o.planner,feedback:rest,...with1});return `${o.key} gets a revised plan with your feedback. I'll post when it is ready.`
    }
    if(word==='more'&&!o.asks?.research)return `${o.key} has no research to send back. It is: ${o.state}.`
    if(['answer','more'].includes(word)){
      if(!rest)return word==='more'?'Write what is missing after `more`.':'Write your decision after `answer`.'
      if(rest.length>4000)return 'Keep the answer under 4,000 characters.'
      if(o.open?.length&&!(o.state==='blocked'&&o.asks)&&word==='answer'){const x=o.open[0];await go({op:'reply',sid:x.sid,text:rest,...with1});return `Sent. Every step of ${o.key} that starts from now on gets your answer to ${x.role}.`}
      if(!o.asks||o.asks.changes)return `${o.key} is not waiting for an answer. It is: ${o.state}.`
      const {role,next,research}=o.asks
      const w=ways(o)
      if(word==='answer'&&!then){
        const list=choices(pending(o)),at=lettered(rest,list);if(at){rest=picked(list,at.map((n,i)=>list[i].options[n].value));then=leads(o,at)}else then=leads(o)
        const m=!then&&rest.match(/^(fix|check|next)\s*:\s*([\s\S]+)$/i),k=m&&said2[m[1].toLowerCase()];if(k&&w[k]){then=k;rest=m[2].trim()}
        if(!then)return 'Nothing was sent yet, because it is not clear what should follow. Send your answer again in one of these ways:\n'+spelled(o,may)
      }
      if(word==='answer'&&then==='next'&&!research&&!may)return mayNot
      if(research&&then==='next'&&word==='answer'){await go({op:'decide',then:'next',text:rest,...with1});return next?`Sent. ${next} goes on with the report and your answer.`:'Sent. The research is finished.'}
      if(word==='more'){await go({op:'decide',then:'retry',text:rest,...with1});return `Sent. ${role} tries again with your answer.`}
      // Said before the board moves on.
      const sent=o.review||then!=='retry'?`Sent. ${w[then].says}.`:`Sent. ${role} ${o.asks.done?'goes on':'tries again'} with your answer.`
      await go({op:'decide',then,text:rest,...with1});return sent
    }
    const step=nextStep(o)
    if(!step)return `${o.key} can't be continued from here. Open it in Workstreams.`
    await go(step);return `${o.key} continues.`
  })
}