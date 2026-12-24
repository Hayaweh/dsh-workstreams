// What people may do by replying in Discord. Approving plans, accepting, merging, overruling and deleting are left out on purpose.
const cut=(s,n)=>{s=String(s??'').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s}
const many=q=>q.length>1

export function questionText(q){
  return cut(q.map((x,i)=>`${many(q)?`**${i+1}.** `:''}${cut(x.question,900)}${(x.options||[]).map((o,j)=>`\n\`${j+1}\` ${cut(o.label,150)}${o.description?' · '+cut(o.description,200):''}`).join('')}`).join('\n\n'),3300)+
    '\n\n_Reply to this message with '+(many(q)?`${q.length} lines, one answer per question in this order.`:'your answer.')+' Use an option\'s number or your own words, or `skip`._'
}
// Returns the answers in the form DSH expects, or throws a RangeError that says what to change.
export function answers(q,text){
  const lines=many(q)?text.split('\n').map(x=>x.trim()).filter(Boolean):[text.trim()]
  if(lines.length!==q.length)throw new RangeError(`There are ${q.length} questions. Reply with ${q.length} lines, one answer per question.`)
  return q.map((x,i)=>{
    const s=lines[i],labels=(x.options||[]).map(o=>o.label)
    if(/^skip$/i.test(s))return {id:x.id,selected:[]}
    if(labels.length&&/^\d+([\s,]+\d+)*$/.test(s)){
      const n=[...new Set(s.split(/[\s,]+/).map(Number))]
      if(n.some(k=>k<1||k>labels.length))throw new RangeError(`Choose a number from 1 to ${labels.length}${many(q)?` for question ${i+1}`:''}.`)
      if(n.length>1&&!x.multiSelect)throw new RangeError(`Choose one option${many(q)?` for question ${i+1}`:''}.`)
      return {id:x.id,selected:n.map(k=>labels[k-1])}
    }
    const same=labels.find(l=>l.toLowerCase()===s.toLowerCase())
    return same?{id:x.id,selected:[same]}:{id:x.id,selected:[],custom:s}
  })
}
const replans=o=>o.state==='staffing'&&!!o.items[o.index]?.plan
// The same step as the main button in Workstreams, with the model already chosen for it.
export function nextStep(o){
  if(!['paused','blocked'].includes(o.state)||o.live)return
  const item=o.items[o.index]
  if(o.milestone&&o.index>=0&&!item)return o.state==='paused'?{op:'continue'}:undefined
  if(o.asks?.research)return {op:'decide',then:'next'}
  if(o.review)return o.review.fixer?{op:'again'}:undefined
  if(o.state==='blocked'&&(o.preflight||o.unsaved||o.unlanded))return {op:'recheck'}
  if(o.index<0)return {op:'resume',selection:o.planner}
  if(item&&!o.unlanded)return {op:'resume',selection:item.selection}
}
export function statusText(board,needs){
  const list=board.projects.flatMap(p=>p.objectives.filter(o=>!['accepted','backlog'].includes(o.state))),shown=list.slice(0,20)
  const off=board.projects.filter(p=>p.sync?.problem&&p.autosync!==false).map(p=>`**${p.name}** · Not in sync with ${p.sync.remote} · ${cut(p.sync.problem,200)}`)
  return [...off,!list.length?off.length?'Nothing is running.':'Nothing is running and nothing needs you.':shown.map(o=>`**${o.key}** · ${needs(o)?.head||(o.live?`${o.live.role} is working`:o.state)} · ${cut(o.goal.trim().split('\n')[0],70)}`).join('\n')+(list.length>20?`\n…and ${list.length-20} more`:'')].join('\n')
}
export function hint(o){
  const step=nextStep(o)
  if(o.open?.length&&!o.asks)return '_Reply `answer` and your decision. Every step that starts after that gets it._'
  if(o.milestone&&o.state==='staffing')return '_Reply `feedback` and what should change to have the plan revised. Approve it in Workstreams._'
  if(o.state==='verification')return '_Reply `feedback` and what should change to get a plan for that. Accept the result in Workstreams._'
  if(replans(o))return '_Reply `feedback` and what should be different to have the plan for your changes revised. Approve it in Workstreams._'
  if(o.asks?.research)return `_Reply \`answer\` and your decision to go on${o.asks.next?' to '+o.asks.next:''}, or \`more\` and what is missing to send it back to ${o.asks.role}._`
  if(o.asks?.team)return '_Approve the team in Workstreams. To keep the current one, reply `answer` and your decision._'
  if(o.asks?.misfit)return '_Choose the team in Workstreams. To keep the current one, reply `answer` and your decision._'
  if(o.asks&&!o.asks.changes)return '_Reply `answer` and your decision. '+o.asks.role+' then tries again with it._'
  if(step)return `_Reply \`continue\` ${step.op==='again'?'to have it fixed and reviewed again':step.op==='recheck'?'to try this step again':step.op==='continue'?'to go on':'to start a new attempt'}._`
  return ''
}
// The same steps as buttons, for a message about something that needs the owner. q: the open question, if any.
export function buttons(o,e,q){
  const b=(id,label,style=2)=>({type:2,style,label:cut(label,80),custom_id:'ws:'+id}),list=[]
  if(e.input){
    // A form holds five fields. Permission requests stay in DSH.
    if(!q||q.length>5)return []
    const options=q.length===1&&!q[0].multiSelect?(q[0].options||[]).slice(0,20):[]
    options.forEach((x,i)=>list.push(b('pick:'+(i+1),x.label,1)))
    list.push(b('answer',options.length?'Other answer…':'Answer…',options.length?2:1));if(q.length===1)list.push(b('pick:skip','Skip'))
  }else{
    const step=nextStep(o)
    if(o.open?.length&&!o.asks)list.push(b('answer','Answer…',1))
    if(o.milestone&&o.state==='staffing'||replans(o))list.push(b('feedback','Revise plan…'))
    if(o.state==='verification')list.push(b('feedback','Request changes…'))
    if(o.asks&&!o.asks.changes)list.push(b('answer',o.asks.research?'Answer and go on…':'Answer…',1))
    if(o.asks?.research)list.push(b('more','Send back…'))
    if(step)list.push(b('continue',step.op==='again'?'Fix and review again':step.op==='recheck'?'Try this step again':step.op==='continue'?'Continue':step.op==='decide'?'Go on':'New attempt',list.length?2:1))
  }
  const rows=[];while(list.length)rows.push({type:1,components:list.splice(0,5)})
  return rows
}
// The form behind Answer…, Revise plan… and Request changes….
export function form(word,o,q){
  const field=(i,label,max=4000)=>({type:1,components:[{type:4,custom_id:'t'+i,label:cut(label,45),style:2,required:true,max_length:max}]})
  return {custom_id:'ws:'+word,title:cut(word==='feedback'?(o.state==='verification'?'Request changes to ':'Revise plan ')+o.key:'Answer '+o.key,45),
    components:q?q.map((x,i)=>field(i,x.question,1000)):[field(0,word==='feedback'?(o.state==='verification'?'What should change?':'What should be different?'):word==='more'?'What is missing?':'Your decision')]}
}
const help='I understand `status`, `pause`, `continue`, `answer`, `more` and `feedback`. Reply to one of my messages, or add an ID such as `pause SG-5`. To answer a question, reply to it.'
const refuse=/^(approve|approved|accept|merge|delete|overrule|yes|ok|okay|lgtm)\b/i

// post: the bot message this replies to, if known. run: does one thing at a time with the board.
export async function reply({text,post,board,asked,needs,run,action}){
  if(post?.input){
    const q=post.q&&asked.get(post.q)
    if(!post.q)return 'This is a permission request. Decide it in the session in DSH.'
    if(!q)return 'This question is no longer open.'
    const list=answers(q.questions,text)
    if(!q.answer({answers:list}))return 'This question is no longer open.'
    return `Sent to ${q.role}: `+list.map(x=>x.selected.length?x.selected.map(s=>cut(s,150)).join(', '):x.custom?'your text':'skipped').join(' · ')
  }
  const m=text.match(/^(status|pause|continue|retry|feedback|answer|more)(?=$|[\s:])[\s:]*([\s\S]*)$/i)
  if(!m)return refuse.test(text)?'Plans are approved and work is accepted in Workstreams, not here. '+help:help
  const word=m[1].toLowerCase();let rest=m[2].trim(),key
  if(!post){const id=rest.match(/^([a-z][a-z0-9]{1,5}-\d+)(?=$|[\s:])[\s:]*([\s\S]*)$/i);if(id){key=id[1].toUpperCase();rest=id[2].trim()}}
  if(word==='status'&&!rest&&!key)return statusText(board(),needs)
  if(word==='status')return 'Send just `status`.'
  if(!post&&!key)return `Which one? Reply to a message about it, or write for example \`${word} SG-5\`.`
  if(!['feedback','answer','more'].includes(word)&&rest)return `\`${word}\` takes no extra text, so nothing was done. Send it on its own.`
  return run(async()=>{
    const [p,o]=board().projects.flatMap(p=>p.objectives.map(o=>[p,o])).find(([,o])=>post?o.id===post.o:o.key===key)||[]
    if(!o)return post?'This has been deleted.':`I don't know ${key}.`
    if(post&&word!=='pause'&&needs(o)?.key!==post.key)return `This has changed since that message. ${o.key} is now: ${o.state}. Nothing was done.`
    const go=a=>action({...a,project:p.id,id:o.id,orev:o.rev||0})
    if(word==='pause'){
      if(!['queued','running'].includes(o.state))return `${o.key} is not running. It is: ${o.state}.`
      await go({op:'pause'});return `${o.key} is paused. ${o.live||o.milestone?'A session that is already running may still finish.':'Nothing new starts.'}`
    }
    if(word==='feedback'){
      if(!rest)return 'Write what should change after `feedback`.'
      if(rest.length>4000)return 'Keep the feedback under 4,000 characters.'
      if(o.state==='verification'&&!o.parent){await go({op:'revise',text:rest});return `${o.key} gets a plan for these changes. What is done stays. I'll post when the plan is ready.`}
      if(o.state!=='staffing'||!o.milestone&&!replans(o))return `${o.key} has no milestone plan or finished result waiting. The team of a single objective is changed in Workstreams.`
      await go({op:'replan',selection:o.planner,feedback:rest});return `${o.key} gets a revised plan with your feedback. I'll post when it is ready.`
    }
    if(word==='more'&&!o.asks?.research)return `${o.key} has no research to send back. It is: ${o.state}.`
    if(['answer','more'].includes(word)){
      if(!rest)return word==='more'?'Write what is missing after `more`.':'Write your decision after `answer`.'
      if(rest.length>4000)return 'Keep the answer under 4,000 characters.'
      if(o.open?.length&&!o.asks&&word==='answer'){const x=o.open[0];await go({op:'reply',sid:x.sid,text:rest});return `Sent. Every step of ${o.key} that starts from now on gets your answer to ${x.role}.`}
      if(!o.asks||o.asks.changes)return `${o.key} is not waiting for an answer. It is: ${o.state}.`
      const {role,next,research}=o.asks
      if(research&&word==='answer'){await go({op:'decide',then:'next',text:rest});return next?`Sent. ${next} goes on with the report and your answer.`:'Sent. The research is finished.'}
      await go({op:'decide',then:'retry',text:rest});return `Sent. ${role} tries again with your answer.`
    }
    const step=nextStep(o)
    if(!step)return `${o.key} can't be continued from here. Open it in Workstreams.`
    await go(step);return `${o.key} continues.`
  })
}