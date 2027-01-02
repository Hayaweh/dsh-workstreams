// What the lead of a project proposes. Each proposal is a card on the page Lead. Only the owner can carry it out, and then the
// engine does it with the same action, and the same checks, as the button he would press himself.
import {points,listable} from './rounds.js'
import {revocable,unstarted} from './unplan.js'
import {gaps,numbered} from './gaps.js'
import {choices,needsOf,equipped} from '../machines/match.js'
const check=(ok,msg)=>{if(!ok)throw new RangeError(msg)}
const cut=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s,name=o=>o.key+' '+cut(o.goal.trim().split('\n')[0],90)
const words=(s,n,what)=>{s=typeof s==='string'?s.trim():'';check(s&&s.length<=n,`Give ${what} with 1 to ${n} characters`);return s}
const find=(p,id)=>p.objectives.find(o=>o.id===id),parts=(p,o)=>p.objectives.filter(x=>x.parent===o.id)
const queued=o=>o?.state==='queued'&&!o.live,opens=p=>(p.cards||[]).filter(x=>x.state==='open'),and=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1)
// Nothing but its text would be lost.
const bare=o=>!o.tree&&!o.runs.length&&!o.parent
// An entry of after is the ID of an objective, or "#3" for one that proposal 3 would add.
// A card that only adds files. That is possible until the work is finished.
const only=x=>x.kind==='edit'&&x.goal===undefined,names=x=>x.files?.length?' · with '+x.files.map(f=>f.name).join(', '):''
// The files of the owner that the lead named, by path or by name. Nothing else on the computer can be attached.
function picked(p,list,old){
  check(Array.isArray(list)&&list.length<=20,'Give up to 20 "files"');const pool=[...(p.lead?.files||[]).toReversed(),...(old?.files||[])]
  return [...new Set(list.map(f=>{
    const way=String(f??'').trim().split(/[\\/]/),x=pool.find(x=>way.includes(x.id))??pool.find(x=>x.name.toLowerCase()===way.at(-1).toLowerCase())
    check(x,`The owner gave you no file "${way.at(-1)}" in this chat. `+(pool.length?'You have: '+[...new Set(pool.map(x=>x.name))].slice(0,30).join(', '):'He has to send it to you first.'));return x}))]
}
const refs=(p,x)=>(x.after||[]).filter(r=>r[0]==='#'||find(p,r)),called=(p,x)=>and(refs(p,x).map(r=>r[0]==='#'?r:find(p,r).key))

/** The gaps of a card that are still on the list of their finished work. */
export function closable(p,x){
  const open=new Map([...new Set(x.gaps.map(g=>g.id))].map(id=>{const o=find(p,id);return [id,new Set(o&&['verification','accepted'].includes(o.state)?gaps(p,o).filter(g=>!g.in).map(g=>g.key):[])]}))
  return x.gaps.filter(g=>open.get(g.id).has(g.gap))
}
/** Who reads a message to an objective now: the session it was written for, or else the one that works there. Nobody: it is kept for the next step. */
export function reader(o,sid){
  const on=[o,...o.twins??[],...o.side?[o.side]:[]].filter(x=>x.live&&x.state!=='stopping').map(x=>x.live)
  return on.find(r=>r.sid===sid)??on[0]
}
// The step that a message was written for is over, and somebody else would get it.
const moved=(x,r)=>!!x.sid&&r?.sid!==x.sid&&r?.role!==x.role
/** Why a proposal cannot be carried out as the board is now, or nothing. */
export function hindered(p,x){
  const o=x.id&&find(p,x.id);if(x.id&&!o)return 'This objective was deleted.'
  if(x.kind==='done')return x.lists.some(y=>{const o=find(p,y.id);return o&&listable(o)})?undefined:'This work is finished or deleted.'
  if(x.kind==='gaps')return closable(p,x).length?undefined:'These gaps are off the list already.'
  if(x.kind==='tools')return o?.state==='accepted'?o.key+' is finished. Propose it for the project.':choices(x.tools,needsOf(o?equipped(p,o):p)).length||x.tools.some(y=>y.latest||y.pin)?undefined:'These tools are used already.'
  if(x.kind==='message')return reader(o,x.sid)?undefined:o.live?'The session of '+o.key+' is being stopped. Try again in a moment.':['accepted','merging'].includes(o.state)?o.key+' is finished, so nobody would read it.'
    :o.state==='verification'?'All steps of '+o.key+' are done, so nobody would read it. Ask for changes there instead.':o.state==='backlog'&&!o.ready?'No session works on '+o.key+' yet. Its text can still be changed instead.':undefined
  if(x.kind==='order')return !queued(o)?o.key+' is not in the queue.':x.top||queued(find(p,x.before??x.behind))?undefined:'The objective it should be next to is not in the queue.'
  if(x.kind==='next')return o.state!=='backlog'?o.key+' has started already.':p.auto?.start&&(p.auto.plans||o.ready)?undefined:'This project does not start '+o.key+' by itself, so nothing can come next. The owner starts it with a plan.'
  if(x.kind==='after'&&o.state!=='backlog')return o.key+' has started already, so what it waits for is fixed.'
  if(only(x))return o.state==='accepted'?o.key+' is finished, so its files are fixed.':undefined
  if(x.kind==='edit')return o.state!=='backlog'||o.ready?'A plan of '+o.key+' was requested already, so its text is fixed. If no work has started, propose the kind unplan first.':o.goal!==x.was?'Its text was changed since. The lead has to start from the new one.':undefined
  if(x.kind==='unplan')return revocable(p,o)?undefined:o.state==='backlog'?o.key+' has no plan to take back.':o.live?o.key+' has a running session. Pause or stop it first.':'The work of '+o.key+' has started already.'
  if(x.kind==='pause')return ['queued','running'].includes(o.state)?undefined:o.key+' is not running or queued.'
  if(x.kind==='resume')return o.state==='paused'?undefined:o.key+' is not paused.'
  if(x.kind==='drop')return o.state==='accepted'?o.key+' is finished already.':[o,...parts(p,o)].some(y=>y.live)?o.key+' has a running session. Pause or stop it first.':undefined
  if(x.kind==='direction')return x.text===p.direction?.text?'The direction says this already.':undefined
  const first=refs(p,x).find(r=>r[0]==='#');if(first)return first+' has to be added first.'
}
/** A new proposal of the lead. Returns what the lead is told. */
export function suggest(p,a,now=Date.now(),keep=list=>list){
  const old=a.replaces===undefined?undefined:opens(p).find(x=>x.n===a.replaces);check(a.replaces===undefined||old,'Proposal #'+a.replaces+' is not open')
  if(a.kind==='withdraw'){check(old,'Give the number of the proposal in "replaces"');settle(p,old,'withdrawn',{},now);return `Proposal #${old.n} is withdrawn.`}
  const at=(key,what='key')=>{key=String(key||'').trim().toUpperCase();const o=p.objectives.find(x=>x.key===key);check(o,key?'This project has no '+key:`Give the objective in "${what}"`);return o}
  const later=list=>[...new Set((list||[]).map(r=>{
    r=String(r).trim();if(/^#\d+$/.test(r)){check(opens(p).some(x=>x.kind==='add'&&'#'+x.n===r&&x!==old),r+' is not an open proposal that adds something');return r}
    const o=at(r);check(!o.parent,o.key+' is part of a milestone. Name the milestone instead.');return o.id}))]
  const x={n:(p.carded||0)+1,kind:a.kind,why:words(a.why,800,'"why", the reason for the owner,'),at:now,state:'open'}
  if(a.kind==='add')Object.assign(x,{goal:words(a.goal,20000,'"goal"'),...(a.milestone===true?{milestone:true}:{}),after:later(a.after)})
  else if(a.kind==='done'){
    check(Array.isArray(a.lists)&&a.lists.length&&a.lists.length<=20,'Give "lists" with 1 to 20 objectives')
    x.lists=a.lists.map(y=>{const o=at(y?.key,'lists');check(listable(o),o.key+(o.milestone?' is a milestone: name its objectives, or leave it to its planner.':o.state==='accepted'?' is finished.':' has no plan yet. Its planner writes the list.'));const done=points(y.done);check(done.length,'Give the points for '+o.key+' in "done"');return {id:o.id,done}})
    check(new Set(x.lists.map(y=>y.id)).size===x.lists.length,'Name each objective once')
  }
  else if(a.kind==='gaps'){
    check(Array.isArray(a.close)&&a.close.length&&a.close.length<=100,'Give "close" with 1 to 100 entries');const seen=new Map();x.gaps=[]
    for(const y of a.close){
      let o=at(y?.key,'close');if(o.parent)o=find(p,o.parent);check(['verification','accepted'].includes(o.state),o.key+' is not finished, so it has no list of known gaps yet')
      const why=words(y.why,400,'"why" for the gaps of '+o.key),list=numbered(p,o);check(Array.isArray(y.gaps)&&y.gaps.length,'Give the numbers of the gaps of '+o.key+' in "gaps"')
      for(const n of y.gaps){const g=list.find(g=>g.n===n);check(g,o.key+' has no gap '+n+' on its list. Read the numbers with the operation gaps.');if(!seen.has(g.key)){seen.set(g.key,1);x.gaps.push({id:o.id,gap:g.key,why})}}
    }
    check(x.gaps.length<=300,'Close at most 300 gaps with one card')
  }
  else if(a.kind==='tools'){
    const o=a.key?at(a.key):undefined;if(o)x.id=o.id;check(Array.isArray(a.tools)&&a.tools.length&&a.tools.length<=12,'Give "tools" with 1 to 12 entries');x.tools=choices(a.tools,a.tools.some(y=>typeof y?.latest==='boolean')?[]:needsOf(o?equipped(p,o):p),undefined,true);check(x.tools.length,'These tools are used already, or "need" is missing')
  }
  else if(a.kind==='direction')x.text=words(a.text,12000,'"text", the whole new direction,')
  else{
    check(['message','order','next','after','edit','unplan','pause','resume','drop'].includes(a.kind),'Unknown kind')
    const o=at(a.key);x.id=o.id
    if(a.kind==='message')Object.assign(x,{text:words(a.text,6000,'"text", the message,'),sid:reader(o)?.sid,role:reader(o)?.role})
    if(a.kind==='edit'){
      const text=a.goal===undefined?o.goal:words(a.goal,20000,'"goal", the whole new text,'),kind=typeof a.milestone==='boolean'&&a.milestone!==!!o.milestone
      if(text!==o.goal.trim()&&text!==o.goal||kind)Object.assign(x,{goal:text,was:o.goal,...(kind?{milestone:a.milestone}:{})})
    }
    if(a.kind==='after'){x.after=later(a.after);check(!x.after.includes(o.id),o.key+' cannot wait for itself')}
    if(a.kind==='order'){check([a.top===true,a.before,a.behind].filter(Boolean).length===1,'Give one of "top", "before" and "behind"');if(a.top===true)x.top=true;else if(a.before)x.before=at(a.before).id;else x.behind=at(a.behind).id;check(o.id!==(x.before??x.behind),'Name another objective than '+o.key)}
  }
  const files=a.files!==undefined?picked(p,a.files,old):old?.kind===x.kind&&old.id===x.id?old.files:undefined
  if(files?.length){check(['add','edit','message'].includes(x.kind),'Files go with the kinds add, edit and message');x.files=files}
  check(!only(x)||x.files,'Nothing would change')
  // A card can wait for another card, so that alone does not stop it.
  const no=hindered(p,x.after?{...x,after:x.after.filter(r=>r[0]!=='#')}:x);check(!no,no)
  const same=x.kind!=='add'&&x.kind!=='message'&&opens(p).find(y=>y!==old&&y.kind===x.kind&&(x.gaps?y.gaps.some(z=>x.gaps.some(w=>w.gap===z.gap)):x.lists?y.lists.some(z=>x.lists.some(w=>w.id===z.id)):y.id===x.id&&(x.kind!=='tools'||y.tools.some(t=>x.tools.some(w=>w.need===t.need)))));check(!same,same&&`Proposal #${same.n} is about the same. Replace it with "replaces".`)
  check(opens(p).length-(old?1:0)<12,'12 proposals wait already. The owner should decide on those first, or you withdraw some.')
  if(x.files)x.files=keep(x.files)
  // The owner sees what he asked for, and what became different.
  if(old){const k=['add','edit'].includes(x.kind)?'goal':'text';if(old.wish)x.asked=old.wish.text;if(old.kind===x.kind&&x.kind!=='direction'&&old[k]&&old[k]!==x[k])x.prior=old[k];settle(p,old,'withdrawn',{to:'#'+x.n},now)}
  p.carded=x.n;p.cards=[...(p.cards||[]),x]
  return `Proposal #${x.n} is on the page Lead of Workstreams: ${head(p,x)}. Nothing changes before the owner presses Do it there.${old?` It replaces #${old.n}.`:''}`
}
/** The owner wants a card different. What the lead is told. */
export const wished=(p,x,text)=>`About your proposal #${x.n} (${head(p,x)}): the owner wants it different.\n\n${text}\n\nMake the new version with workstreams_propose and "replaces": ${x.n}, complete and with your reason. If you have a question, or good reasons to leave it as it is, say so here in a few sentences instead. He sees your answer on the card.`
/** Whether the lead still works on what the owner asked for. */
export const pending=x=>x.state==='open'&&!!x.wish&&!x.wish.back
/** The owner decided, or the lead took it back. to: what other proposals that wait for this one refer to from now on. */
export function settle(p,x,state,{to,...more}={},now=Date.now()){
  Object.assign(x,{state,done:now,...more});const own='#'+x.n
  for(const y of opens(p))if(y.after?.includes(own))y.after=y.after.flatMap(r=>r!==own?[r]:to?[to]:[])
  const closed=p.cards.filter(y=>y.state!=='open').sort((a,b)=>b.done-a.done);p.cards=p.cards.filter(y=>y.state==='open'||closed.indexOf(y)<20)
}
/** The action that carries it out. a: what the owner changed. */
export function carry(p,x,a){
  const files=x.files?{files:x.kind==='edit'?[...(find(p,x.id).files||[]),...x.files]:x.files}:{}
  if(x.kind==='add')return {op:'backlog',...files,goal:a.goal??x.goal,milestone:a.milestone??!!x.milestone,after:refs(p,x)}
  if(x.kind==='tools')return {op:'tools',list:x.tools,...(x.id?{id:x.id}:{})}
  if(x.kind==='direction')return {op:'direction',text:words(a.text??x.text,12000,'the direction')}
  if(x.kind==='message'){
    // What the page showed counts: nobody gets a message that the owner meant for somebody else.
    const r=reader(find(p,x.id),x.sid);check(a.to===undefined||a.to===(r?.role??''),'Nothing was sent: '+(r?r.role+' works on it now':'nobody works on it right now')+'. Look at the card again, then press the button once more.')
    return {op:'message',...files,id:x.id,...(r?{sid:r.sid}:{later:true}),text:a.text??x.text}
  }
  if(x.kind==='order')return {op:'queue',id:x.id,...(x.top?{top:true}:x.before?{before:x.before}:{after:x.behind})}
  if(only(x))return {op:'files',id:x.id,...files}
  if(x.kind==='edit')return {op:'goal',...files,id:x.id,goal:a.goal??x.goal,...(x.milestone!==undefined?{milestone:x.milestone}:{})}
  if(x.kind==='after')return {op:'after',id:x.id,after:refs(p,x)}
  if(x.kind==='drop'){check(bare(find(p,x.id)),'Open it and delete it there, so that you see what would be lost');return {op:'delete',id:x.id,keep:true}}
  return {op:{next:'first',unplan:'unplan',pause:'pause',resume:'resume'}[x.kind],id:x.id}
}
const several=(p,x)=>[...new Set(x.gaps.map(g=>g.id))].map(id=>find(p,id))
/** In a few words, what is done. */
export function head(p,x){
  const o=x.id&&find(p,x.id),k=o?name(o):'a deleted objective',by=id=>find(p,id)?.key??'a deleted objective'
  return {tools:()=>`Use ${and(x.tools.map(t=>t.label+(t.also?' beside the version there is':'')+(t.latest?', always the newest,':t.pin?', pinned,':'')))} for ${x.id?k:'the whole project'}`,add:()=>`Add ${x.milestone?'a milestone':'an objective'}: ${cut((x.goal||'').split('\n')[0],90)}`,direction:()=>'Change the direction',done:()=>x.lists.length===1?`Say what counts as done for ${find(p,x.lists[0].id)?name(find(p,x.lists[0].id)):'a deleted objective'}`:`Say what counts as done for ${x.lists.length} objectives`,gaps:()=>{const l=several(p,x),n=x.gaps.length;return `Close ${n===1?'a known gap':n+' known gaps'} of ${l.length===1?l[0]?name(l[0]):'a deleted objective':l.length<4?and(l.map(o=>o?.key??'a deleted objective')):l.length+' objectives'}`},message:()=>{const r=o&&x.state==='open'&&!hindered(p,x)?reader(o,x.sid):{role:x.role};return r?.role?`Send a message to ${r.role} of ${k}`:`Leave a message for the next step of ${k}`},order:()=>`Move ${k} ${x.top?'to the top of the queue':(x.before?'before ':'behind ')+by(x.before??x.behind)+' in the queue'}`,
    after:()=>called(p,x)?`Let ${k} wait for ${called(p,x)}`:`Let ${k} wait for nothing`,edit:()=>{if(only(x))return `Attach ${x.files.length===1?'a file':x.files.length+' files'} to ${k}`;const kind=x.milestone===undefined?'':x.milestone?'a milestone':'one objective';return x.goal===x.was?`Make ${k} ${kind}`:`Change what ${k} should do`+(kind&&', and make it '+kind)},next:()=>'Do next: '+k,unplan:()=>o&&revocable(p,o)==='rest'?`Plan the objectives of ${k} again that have not started`:'Take back the plan of '+k,pause:()=>'Pause '+k,resume:()=>'Go on with '+k,drop:()=>'Give up '+k}[x.kind]()
}
// What happens then, as far as the first line does not say it.
function effect(p,x){
  const o=x.id&&find(p,x.id);if(x.id&&!o)return ''
  return {tools:()=>'It is installed on the computers that work on it, from its makers. Other versions stay beside it. '+(x.id?'The rest of the project keeps its version until this work is accepted.':'Work that runs now keeps what it started with.'),add:()=>(p.auto?.start&&p.auto.plans?'It goes to the backlog, and starts by itself when it is its turn':'It goes to the backlog. Nothing starts before you plan it')+(called(p,x)?`. It waits for ${called(p,x)}.`:'.'),direction:()=>'Planners, plan reviewers and roles that are told to follow it get the new text from their next session on. Green lines are new, red ones go.',done:()=>'From the next step on, the team works by these points and its reviews judge by them. Goals and assignments stay as they are, and a session that works now keeps its text.',gaps:()=>'They come off the lists of known gaps, and nothing is made for them. Untick what should stay. Each one can be put back in its objective.',message:()=>{const r=reader(o,x.sid),was=moved(x,r)?`It was written for ${x.role}, whose step is over. Read whether it still fits. `:'';return was+(r?(was?r.role+' works on it now and':'The session')+' gets it with its next step, as a message from you. Later steps know it too.':'Nobody works on it right now, so it is kept with your decisions, and every later step gets it. The plan stays as it is.')},
    order:()=>x.top?'It gets the next free session, before the work of other projects too.':'',after:()=>called(p,x)?'It cannot start before that is accepted.':'It can start at any time.',next:()=>'It starts before the rest of the backlog.',edit:()=>only(x)?'Its text and its other files stay.'+(o.state==='backlog'&&!o.ready?'':o.milestone?' Only its planner opens them, when you ask for changes.':' Every step that starts from now on can open them.'):x.goal===x.was?'Its text stays as it is.':'Its ID, its files and what it waits for stay. Green lines are new, red ones go.',
    unplan:()=>revocable(p,o)==='rest'?`This is about ${and(unstarted(p,o).map(y=>y.key))}. Each gets a new plan when it is its turn. What they should do and their order stay.`:(o.milestone&&parts(p,o).length?`Its ${parts(p,o).length} objectives are removed, none has started. `:'')+'It goes back to the backlog with its text and files. There you can change it and request a new plan.',
    pause:()=>o.live?'Its session finishes this step first.':o.milestone&&o.index>=0?'Nothing new starts. Sessions that are working finish their step first.':'It keeps everything that was done.',resume:()=>o.still?'What was stopped goes on where it was.':o.live?'Its session just goes on after this step.':'It goes back to the queue, on the model it had.',
    drop:()=>bare(o)?'It has not started, so only its text is deleted.':'Open it to see what would be lost, and delete it there.'}[x.kind]()
}
/** For the page: every open proposal, and what became of the last ones. */
export function shown(p,now=Date.now()){
  const closed=(p.cards||[]).filter(x=>['done','refused'].includes(x.state)&&x.done>now-864e5).sort((a,b)=>b.done-a.done).slice(0,5)
  return [...opens(p).map(x=>{const {sid,role,after,before,behind,top,wish:w,lists,gaps:shut,...y}=x,no=hindered(p,x),o=x.id&&find(p,x.id);return {...y,...(lists?{lists:lists.map(z=>{const o=find(p,z.id);return {...z,key:o?.key??'',name:o?o.goal.trim().split('\n')[0].slice(0,120):'Deleted',...(o?.checklist?{was:o.checklist.list}:{}),...(o&&listable(o)?{}:{gone:true})}})}:{}),...(shut?{gaps:several(p,x).filter(Boolean).map(o=>{const all=new Map(gaps(p,o,true).map(g=>[g.key,g])),on=new Set(closable(p,x).map(g=>g.gap));return {id:o.id,key:o.key,name:o.goal.trim().split('\n')[0].slice(0,120),list:shut.filter(g=>g.id===o.id).map(g=>{const f=all.get(g.gap);return {gap:g.gap,why:g.why,title:f?.title??'A gap that is not there any more',severity:f?.severity,where:f?.where,...(on.has(g.gap)?{}:{gone:true})}})}})}:{}),head:head(p,x),what:effect(p,x),...(w?{wish:{text:w.text,at:w.at,...(w.back?{back:w.back,reply:w.reply,failed:w.failed}:{})}}:{}),...(no?{no}:x.kind==='message'?(r=>({to:r?.role??'',...(moved(x,r)?{press:r?`Send to ${r.role} instead`:'Keep it for the next step'}:{})}))(reader(o,x.sid)):{}),...(o?{key:o.key}:{}),...(x.kind==='drop'&&o&&!bare(o)?{open:true}:{})}}),
    ...closed.map(({n,state,done,id,result})=>({n,state,done,...(id&&find(p,id)?{id,key:find(p,id).key}:{}),result:result||'Turned down'}))]
}
/** For the lead: what waits, and what the owner said about the last ones. */
export function told(p){
  const line=x=>`- #${x.n} ${x.result||head(p,x)}${names(x)}`,wait=opens(p),rest=(p.cards||[]).filter(x=>x.state!=='open'&&x.state!=='withdrawn').sort((a,b)=>b.done-a.done).slice(0,10)
  return [wait.length?'Wait for the owner:':'No proposal waits for the owner.',...wait.map(x=>{const no=hindered(p,x);return line(x)+(no?' · cannot be done now: '+no:'')+(pending(x)?' · he wants it different: '+x.wish.text:'')}),...(rest.length?['','Decided, newest first:',...rest.map(x=>line(x)+(x.state==='refused'?' · turned down':' · done')+(x.edited?', the owner changed the text first':'')+(x.note?'. He wrote: '+x.note:''))]:[]),
    ...(p.lead?.files?.length?['','Files the owner gave you, newest first. You can attach them by name or path: '+p.lead.files.toReversed().slice(0,40).map(f=>f.name).join(', ')]:[])].join('\n')
}
