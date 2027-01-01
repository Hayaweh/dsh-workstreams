import {AsyncResource} from 'node:async_hooks'
import {randomUUID} from 'node:crypto'
// Only a few full test runs at a time on this PC, normally one. Timing tests fail when suites compete for the processor.
// Kept outside the plugin instance, so that reloading the plugin does not hand the slot to a second session.
const key=Symbol.for('workstreams.slot')
const quiet=300000
// max: how long the slot is kept. count: how many runs may go at once. Both a number or a function.
// run: the slot belongs to one command, from its start until its process has ended.
// take and done: for runs that are not one command. It goes back by itself when others wait and nothing runs.
// jobs: how commands are started and watched, see jobsOf().
export function slot({wait=240000,max=3600000,count=1,now=Date.now,store=globalThis,jobs}={}){
  const s=store[key]??={line:[]},open=new Set(),most=()=>typeof max==='function'?max():max,many=()=>typeof count==='function'?count():count;let closed=false
  // What an older version left behind, and sessions that had their turn before.
  s.holders??=s.holder?[s.holder]:[];delete s.holder;s.had??=new Set();s.over??=new Map()
  for(const h of s.holders)h.seen??=now()
  const mins=at=>Math.max(1,Math.round((now()-at)/60000)),mine=(sid,run)=>s.holders.find(h=>h.sid===sid&&!!h.run===!!run)
  const free=h=>{s.holders=s.holders.filter(x=>x!==h)}
  async function launch(h){
    try{return h.job=await (h.within??(f=>f()))(()=>jobs.start(h.sid,h.run))}catch(e){free(h);next();throw e}
  }
  function next(){
    s.holders=s.holders.filter(h=>h.run||now()-h.seen<=most())
    // A place in line is kept for a while between two calls. Only a session that waits right now, or left its command here, can be served.
    s.line=s.line.filter(x=>x.go||x.run||now()-x.seen<600000)
    for(let room;(room=many()-s.holders.length)>0;){
      // Whoever had a turn before also lets the places in front pass that are not waiting this very moment.
      const x=s.line.find((y,i)=>(y.go||y.run&&jobs&&!closed)&&(i<room||!s.had.has(y.sid)));if(!x)return
      s.line=s.line.filter(y=>y!==x);s.had.add(x.sid)
      const h={sid:x.sid,name:x.name,at:now(),seen:now()};s.holders.push(h)
      if(!x.run){x.go('yours');continue}
      h.run=x.run;h.within=x.within;const job=launch(h);if(x.begun)x.begun(job);else job.catch(e=>jobs.tell(x.sid,`Your full test run (${x.run.description}) could not start: ${e.message}`))
    }
  }
  const beside=()=>many()>1?` Up to ${many()} full runs may go at once here. If a performance-sensitive test fails, run it again alone before you blame the change.`:''
  const has=()=>s.holders.map(h=>`${h.name} has had it for ${mins(h.at)} min`).join(', ')
  async function run(sid,name,spec){
    if(!jobs)throw Error('Commands cannot be started here')
    const old=s.line.find(y=>y.sid===sid&&y.run);if(old){old.run=spec;return `You already had a run in line. This command takes its place: ${place(old)}`}
    // A place that was taken by hand is used for this run.
    const held=mine(sid),at=held?0:s.line.findIndex(y=>y.sid===sid);if(held)free(held)
    // A timer of this plugin may start it later. DSH takes that for a part of the last reload, and then the session that hears of the end
    // could not reload a plugin. So it starts as if the call itself had done it.
    let begun;const x={sid,name,run:spec,seen:now(),within:AsyncResource.bind(f=>f()),begun:p=>{begun=p}}
    if(at<0)s.line.push(x);else s.line.splice(at,held?0:1,x)
    // Its own slot goes on without a new place in line.
    if(held)s.had.delete(sid)
    next();delete x.begun
    if(begun)return `Started as background job ${await begun}. The test slot is yours until it ends, and then goes back by itself. You are told when it has finished: end your turn, or do work that does not change the files under test.${beside()}`
    return `In line: ${place(x)}`
  }
  const place=x=>{const n=s.line.indexOf(x);return `${s.holders.length?has():'the next turn is about to start'}${n>0?`, and ${n} more in front of you`:''}. Your command starts by itself when it is your turn, on the files as they are then. You are told when it has finished: end your turn, or do work that does not change the files under test. Do not ask again. To leave the line, call done.`}
  async function take(sid,name,signal){
    next()
    if(mine(sid,true))return 'Your test run has the test slot until it ends. For another command, call run.'
    if(s.line.some(y=>y.sid===sid&&y.run))return 'Your command is in line already and starts by itself.'
    const held=mine(sid)
    if(held&&!s.line.length){held.seen=now();return `You have the test slot for ${Math.round(most()/60000)} more minutes. Call done when the run has finished.`}
    if(held)return `${s.line.length} waiting for the test slot, so your time is not extended: ${Math.max(1,Math.ceil((held.seen+most()-now())/60000))} min left for the run that is going. If that run has finished, call done now. For another run, call take after that: it puts you at the back of the line.`
    let x=s.line.find(y=>y.sid===sid);if(!x)s.line.push(x={sid,name})
    x.go?.('again')
    const answer=await new Promise(resolve=>{
      const go=v=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);open.delete(go);if(x.go===go)delete x.go;x.seen=now();resolve(v)}
      const stop=()=>{s.line=s.line.filter(y=>y!==x);go('stopped')},timer=setTimeout(()=>{next();if(open.has(go))go('again')},wait)
      x.go=go;open.add(go);if(signal?.aborted)return stop()
      signal?.addEventListener('abort',stop,{once:true});next()
    })
    if(answer==='yours')return `The test slot is yours for ${Math.round(most()/60000)} minutes, for one full run. Start it now, wait for it in this turn, then call done. When others wait, it goes back by itself once no command of yours has run for five minutes. For another run, take the slot again.${beside()}`
    const at=s.line.indexOf(x)
    return `Not free yet: ${s.holders.length?has():'it goes first to a session that asked before you'}${at>0?`, and ${at} more in front of you`:''}. You keep your place. Do other useful work or call take again; it waits up to ${Math.round(wait/60000)||1} min.`
  }
  function done(sid){
    const left=s.line.some(x=>x.sid===sid&&x.run),going=mine(sid,true)
    s.line=s.line.filter(x=>x.sid!==sid||x.go)
    const had=mine(sid);if(had)free(had)
    next();return had?'Thanks. The next session can start.':left?'Your command is out of the line.':going?`Your test run is still going. The slot goes back by itself when it ends. To stop it, use job_kill${going.job?' '+going.job:''}.`:'You did not have the test slot.'
  }
  // Called every few seconds: gives back what is not used any more.
  function look(){
    if(!jobs)return
    for(const h of [...s.holders])if(h.run){
      if(!h.job){if(now()-h.at>120000)free(h)}
      else if(!jobs.alive(h.sid,h.job)){free(h);s.over.set(h.sid,now())}
      else if(s.line.length&&!h.killed&&now()-h.at>most()){h.killed=true;jobs.kill(h.sid,h.job,`A full test run may take ${Math.round(most()/60000)} minutes here, and others wait.`)}
    }else if(jobs.busy(h.sid))h.used=now()
    else if(s.line.some(x=>x.sid!==h.sid)&&now()-Math.max(h.at,h.used??0)>quiet)free(h)
    next()
  }
  // waiting, running, or over: the run has just ended and DSH is about to wake the session.
  function testing(sid){
    if(mine(sid,true))return 'running'
    if(s.line.some(x=>x.sid===sid&&x.run))return 'waiting'
    if(now()-s.over.get(sid)<60000)return 'over'
    s.over.delete(sid)
  }
  // A turn has ended. A command that waits or runs goes on, unless somebody stopped the session.
  function ended(sid,stopped){
    s.over.delete(sid);if(stopped)s.line=s.line.filter(x=>x.sid!==sid||!x.run)
    s.line=s.line.filter(x=>x.sid!==sid||x.go||x.run);const had=mine(sid);if(had)free(had);next()
  }
  // The session is finished or was stopped by the owner.
  function drop(sid){
    ended(sid,true);const h=mine(sid,true);if(h?.job&&jobs?.alive(sid,h.job))jobs.kill(sid,h.job,'The session was stopped.')
  }
  return {run,take,done,look,testing,drop,ended,close(){closed=true;for(const go of [...open])go('again')}}
}
// Commands run through DSH's own shell tool, in the session's name: same sandbox, same folder, same rules.
export function jobsOf(ctx){
  const jobs=()=>ctx.get('jobs'),tool=process.platform==='win32'?'pwsh':'bash',active=x=>['running','stopping'].includes(x.status)
  const alive=(sid,id)=>{try{return active(jobs().get(id,sid))}catch{return false}}
  return {
    // The background command that a session started last, if one still runs.
    of(sid){try{const x=jobs().list(sid).filter(x=>x.owner===sid&&active(x)).sort((a,b)=>b.startedAt-a.startedAt)[0];return x&&{label:x.label,at:x.startedAt}}catch{}},
    alive,busy:sid=>{try{return jobs().list(sid).some(x=>x.owner===sid&&active(x))}catch{return true}},
    kill(sid,id,why){try{jobs().kill(id,sid,why)}catch{ /* It has just ended. */ }},
    all(sid,why){try{for(const x of jobs().list(sid))if(x.owner===sid&&active(x))jobs().kill(x.id,sid,why)}catch{ /* None, or they have just ended. */ }},
    async start(sid,{command,description,workdir}){
      if(!ctx.agents.get(sid))await ctx.sessionController.resolveAgent(sid)
      const agent=ctx.agents.get(sid);if(!agent)throw Error('the session is not open')
      const args={command,description,run_in_background:true,...(workdir?{workdir}:{})},id='test-slot-'+randomUUID()
      const out=await ctx.tools.execute({calls:[{type:'tool-call',id,name:tool,arguments:JSON.stringify(args)}],signal:new AbortController().signal,agent})
      const said=texts(out),job=said.match(/started background job ([\w-]+)/)?.[1]
      if(!job)throw Error(said.slice(0,600)||'DSH did not start it')
      return job
    },
    async tell(sid,text){try{await ctx.sessionController.prompt({sessionId:sid,requestId:randomUUID(),mode:'queue',content:[{type:'text',text}]},AbortSignal.timeout(10000))}catch{ /* Without a session there is nobody to tell. */ }}
  }
}
function texts(x,deep=0){
  if(!x||typeof x!=='object'||deep>8)return ''
  if(Array.isArray(x))return x.map(y=>texts(y,deep+1)).filter(Boolean).join('\n')
  if(x.type==='text'&&typeof x.text==='string')return x.text
  return ['results','outcomes','result','message','content'].map(k=>texts(x[k],deep+1)).filter(Boolean).join('\n')
}
// may: whether this session should run full suites. Others are turned away once, because it is seldom needed.
export function slotTool(slots,name,may=()=>true){
  return {
    name:'test_slot',
    description:'Full test runs take turns on this PC: overlapping suites fail each other\'s timing tests. In Workstreams, only QA runs full suites. For every full suite, gate or smoke run, call run with the command. It starts as a background job when it is your turn, in your sandbox, and the slot goes back by itself when it ends. You are told when it has finished, so end your turn instead of polling. Join several commands of one run into one. Only for a run that cannot be one command: take, then done right after it. done also takes a waiting command out of the line. Targeted tests need no slot.',
    parameters:{type:'object',additionalProperties:false,required:['op'],properties:{
      op:{type:'string',enum:['run','take','done']},
      command:{type:'string',description:'run: the shell command for the whole test run. Write long output to a log and print the verdict and errors.'},
      description:{type:'string',description:'run: what it does, in 5-10 words.'},
      workdir:{type:'string',description:'run: working directory. Defaults to the session\'s.'},
      why:{type:'string',description:'run, take: only after you were told that this is not your job: why your assignment is impossible without it.'}}},
    output:{schema:{type:'string'},render:(_a,v)=>[{type:'text',text:v}]},
    async execute({op,command,description,workdir,why},exec){
      const session=exec?.agent?.session;if(!session)throw Error('Only a session can take the test slot')
      if(op!=='done'&&!why?.trim()&&!may(session))return 'Not started. In your team, full test runs are not your job: they are done once, when the work is finished. Run only the tests that cover what you changed, directly and without this tool, and finish. This also counts if your assignment or the project asks for a full run. Only if your assignment is to repair or change that suite itself: call this again with why.'
      if(op==='run'){
        if(!command?.trim())throw Error('run needs the command')
        return slots.run(session.id,name(session),{command,description:description?.trim().slice(0,120)||'Full test run',...(workdir?{workdir}:{})})
      }
      return op==='done'?slots.done(session.id):slots.take(session.id,name(session),exec.signal)
    }
  }
}