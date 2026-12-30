import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {slot} from '../src/engine/slot.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
// Unattended work: 1 starts approved plans, 2 also approves plans, 3 also accepts results.
const upTo=n=>({start:n>0,plans:n>1,teams:false,results:n>2})

// Restarts and unattended work, against real Git worktrees and a mock DSH that keeps logs like the real one.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-unattended-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const windows=[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+90*3600000).toISOString()}],claude={provider:'anthropic',model:'opus'}
const sessions=new Map(),started=[];let app,drop=0,refuse=0,n=0,failCreate=0
const missing=()=>Object.assign(Error('not found'),{code:'session/not-found'}),S=id=>{const s=sessions.get(id);if(!s)throw missing();return s}
const log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[{provider:'anthropic',measuredMinutesAgo:1,windows}]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>sessions.get(id)?.loaded?{session:{id,header:{cwd}},model:{select(){}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode})}},
  sessionController:{
    create:async()=>{if(failCreate-->0)throw Error('not ready');const sessionId='s'+n++,s={cwd,loaded:true,mode:'workspace-write',log:[],ids:new Set()};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async id=>{const s=sessions.get(id);if(!s)return {error:missing()};s.loaded=true;return {}},
    cancel:async({sessionId})=>stop(sessionId,{kind:'aborted',reason:{kind:'user'}}),
    state:async({sessionId})=>{const s=S(sessionId);return {cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:s.queue||[]}},
    prompt:async a=>{
      const s=S(a.sessionId);if(drop){drop--;throw Error('timeout')}
      if(s.ids.has(a.requestId))return
      s.ids.add(a.requestId);started.push([a.sessionId,a.content[0].text]);log(s,'user/message',{source:{kind:'user',rpcId:a.requestId}});log(s,'turn/start');s.running=true;s.queue=[]
      if(refuse){refuse--;throw Error('answer lost')}
    },
    events:async({address:{sessionId},maxMessages})=>{
      const {log:l}=S(sessionId);let cut=l.length,left=maxMessages;while(cut>0&&left)if(l[--cut].type==='assistant/message')left--
      if(left)cut=0;return {cursor:l.length-1,hasMore:cut>0,records:l.slice(cut).map(event=>({event}))}
    },
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:s.loaded?s.queue||[]:null},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).slice(-8).map(event=>({event}))}}}
  }}
const say=(id,text,tool)=>log(S(id),'assistant/message',{message:{source:claude,content:[{type:'text',text},...(tool?[{type:'tool-call',id:'c'}]:[])]}})
function stop(id,reason={kind:'completed'}){const s=S(id);if(s.running)log(s,'turn/end',{reason});s.running=false}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(name,text)=>{put(cwd,name,text);git(cwd,'add','-A');git(cwd,'commit','-qm',name)}
  save('car.txt','body\n');app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=6)=>{for(let i=0;i<k;i++)await app.tick()},minutes=async m=>{ahead+=m*60000;await ticks()}
  const sid=o=>get(o).live.sid,answer=async(o,text)=>{const id=sid(o);say(id,text);stop(id);await ticks()}
  // The PC goes down: sessions stop wherever they were, and the plugin starts again. kind: what DSH wrote about it.
  const crash=(kind,opts)=>{for(const s of sessions.values()){if(s.running&&kind)log(s,'turn/end',{reason:kind});s.running=s.loaded=false}app.close();app=engine(ctx,file,trees,opts)}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20})
  const roles=[{role:'Engineer',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',selection:claude}]
  await app.action({op:'savePreset',name:'Feature team',about:'Normal',roles})
  const planned=goals=>JSON.stringify({objectives:goals.map(([goal,...after],i)=>({id:String(i),goal,after,team:'Feature team',tasks:['do','check']}))})
  const start=async(name,goals)=>{await act('plan',null,{goal:name,selection:claude,milestone:true});const id=by(name).id;await ticks();await answer(id,planned(goals));await act('approveMilestone',id,get(id).proposal);await ticks();return [id,...goals.map(g=>by(g[0]).id)]}

  // A crash in the middle of a command, in three stages of work at once
  const [m,a,b,c]=await start('Alpha',[['Alpha paint'],['Alpha doors'],['Alpha check','0','1']])
  assert.match(started.at(-1)[1],/Do not run a full test suite.*Run only the tests that cover what you change/);const was=sid(a),before=started.length
  say(was,'Working',true);put(get(a).tree.cwd,'paint.txt','half\n');say(sid(b),'All built\nWORK_DONE');stop(sid(b));crash()
  assert.equal(get(m).state,'running');await ticks()
  assert.equal(sid(a),was,'the same session goes on');assert.equal(started.length,before+2);const more=started.find(x=>x[0]===was&&/cut off/.test(x[1]))
  assert.match(more[1],/look first, and do not repeat/);assert.doesNotMatch(more[1],/Role: Engineer/,'the assignment is not replayed');assert.equal(read(get(a).tree.cwd,'paint.txt'),'half\n')
  assert.equal(get(b).live.role,'Reviewer','a report that was ready before the crash is used');assert.match(get(a).note,/goes on where it was cut off/)
  await ticks();assert.equal(started.length,before+2,'told once');put(get(a).tree.cwd,'paint.txt','whole\n');await answer(a,'Built\nWORK_DONE');assert.equal(get(a).live.role,'Reviewer');assert.equal(git(get(a).tree.cwd,'show','HEAD:paint.txt'),'whole')
  // Finished exactly when DSH went down: the last turn never ended, but the report is complete
  say(sid(a),'Good\nWORK_DONE');crash();await ticks();assert.equal(get(a).state,'accepted');assert.equal(get(b).live.role,'Reviewer')
  // A normal DSH exit writes that the turn was aborted
  const rb=sid(b);crash({kind:'aborted',reason:{kind:'disposed'}});await ticks();assert.equal(sid(b),rb);assert.equal(get(b).live.cuts.length,2);await answer(b,'Good\nWORK_DONE');assert.equal(get(b).state,'accepted');assert.ok(get(c).live)
  console.log('PASS restart in mid-command, between turns and after the last word')

  // The prompt: lost on the way, accepted but the answer lost, and lost together with DSH
  await answer(c,'Built\nWORK_DONE');assert.equal(get(c).live.role,'Reviewer');drop=1;await answer(c,'Again\nCHANGES_NEEDED');const p1=sid(c),count=()=>started.filter(x=>x[0]===sid(c)).length
  await ticks();assert.equal(sid(c),p1);assert.equal(count(),1,'sent again');await ticks();assert.equal(count(),1)
  refuse=1;await answer(c,'Built\nWORK_DONE');await ticks();assert.equal(count(),1,'never twice');assert.equal(get(c).state,'running')
  const asked=get(c).live.ask;assert.ok(asked);S(sid(c)).ids.clear();S(sid(c)).log.length=2+1;crash();await ticks();assert.equal(count(),2);assert.equal(started.at(-1)[1],started.at(-2)[1],'the assignment itself, not a note to go on')
  const l=S(sid(c)).log;l.length=l.findLastIndex(e=>e.type==='user/message')+1;crash();await ticks();assert.equal(count(),3);assert.match(started.at(-1)[1],/^You were cut off/,'saved by DSH but never started')
  await minutes(2);assert.equal(get(c).live.ask,undefined,'not kept once it has started')
  // A session DSH lost
  const g=sid(c);sessions.delete(g);await ticks();assert.notEqual(sid(c),g);assert.equal(get(c).runs.find(r=>r.sid===g).void,true);assert.match(started.at(-1)[1],/earlier session was cut off/);await answer(c,'Good\nWORK_DONE');assert.equal(get(m).state,'verification')
  await act('accept',m,{merge:true});assert.equal(read(cwd,'paint.txt'),'whole\n')
  console.log('PASS prompt receipts and lost sessions')

  // Provider errors: wait, go on, and stop after three
  const [m2,d,e]=await start('Beta',[['Beta one'],['Beta two','0']]);const error={kind:'error',error:{message:'overloaded'}},fail=async()=>{say(sid(d),'Step',true);stop(sid(d),error);await ticks()}
  let k=started.length;await fail();assert.match(get(d).note,/error from the provider: “overloaded”/);assert.equal(started.length,k);await minutes(2);assert.equal(started.length,k+1);assert.match(started.at(-1)[1],/provider returned an error: "overloaded"\. If something you did led to it/)
  windows[0].leftPct=4;await fail();await minutes(1);await minutes(6);assert.equal(started.length,k+1);assert.match(get(d).note,/quota again/);windows[0].leftPct=90;await minutes(1);assert.equal(started.length,k+2)
  for(const [i,m] of [[3,6],[4,21]]){await fail();await minutes(1);await minutes(m);assert.equal(started.length,k+i)}await fail();await minutes(1);assert.equal(get(d).state,'blocked');assert.match(get(d).note,/three times.*“overloaded”/)
  // The provider refuses the conversation itself: one more try, then a new session, and only when that is refused too the owner
  {
    const refuse=async()=>{say(sid(d),'Step',true);stop(sid(d),{kind:'error',error:{code:'INVALID_REQUEST',message:'400 {"error":{"message":"messages.3.content.1: Picture too large"}}'}});await ticks()},before=get(d).runs.length
    await act('resume',d,{selection:claude});await ticks();const one=sid(d);await refuse();assert.match(get(d).note,/“Picture too large” It goes on/);await minutes(2);assert.equal(sid(d),one);k=started.length
    await refuse();await minutes(1);assert.notEqual(sid(d),one);assert.equal(get(d).runs.length,before+2);assert.equal(get(d).state,'running');assert.ok(started.length>k);assert.match(started.find(x=>x[0]===sid(d))[1],/refused its requests: "Picture too large"\. Avoid/)
    assert.ok(get(d).history.some(x=>/refuses the session of .*A new session goes on/.test(x.note)));await refuse();await minutes(2);await refuse();await minutes(1);assert.equal(get(d).state,'blocked');assert.match(get(d).note,/also not in a new session.*“Picture too large”/);assert.equal(get(d).runs.length,before+2)
  }
  // The conversation is too full: no more tries in it. The next session gets the error and the notes, up to three times
  {
    const full=async note=>{say(sid(d),note,true);stop(sid(d),{kind:'error',error:{code:'UNKNOWN',message:'Media input exceeds 32 MiB. Start a shorter conversation.'}});await ticks()},before=get(d).runs.length
    await act('resume',d,{selection:claude});await ticks();const one=sid(d);await full('Clip 1 is a stream');await minutes(1);assert.notEqual(sid(d),one);const text=started.find(x=>x[0]===sid(d))[1];assert.match(text,/held too much: "Media input exceeds 32 MiB/);assert.match(text,/while it worked[^\n]*\n(Step\n\n)*Clip 1 is a stream/)
    assert.ok(get(d).history.some(x=>/became too full: .* A new session goes on with its notes/.test(x.note)));await full('Clip 2 is wind');await minutes(1);assert.match(started.find(x=>x[0]===sid(d))[1],/Clip 1 is a stream[\s\S]*Clip 2 is wind/)
    for(let i=0;i<3&&get(d).state!=='blocked';i++){await full('More');await minutes(1)}assert.equal(get(d).state,'blocked');assert.match(get(d).note,/also not in new sessions. Its conversation became too full/);assert.ok(get(d).runs.length<=before+4)
  }
  // A message that arrives while DSH opens the session stays in its queue, and DSH starts nothing. The session is woken after a while.
  {
    await act('resume',d,{selection:claude});await ticks();const one=sid(d),s=S(one),jam=()=>{say(one,'Step',true);stop(one,{kind:'interrupted'});s.log.at(-1).time=Date.now();s.queue=[{placement:'queued'}]};jam();k=started.length
    await ticks();await minutes(2);assert.equal(started.length,k,'a short wait is normal');await minutes(2);assert.equal(started.length,k+1);assert.equal(sid(d),one);assert.match(started.at(-1)[1],/cut off/)
    const w=get(d).runs.at(-1).waits.at(-1);assert.equal(w.why,'still');assert.ok(w.end-w.at>=4*60000);await ticks();assert.equal(started.length,k+1,'told once')
    // During a pause of all work it counts as paused at once, and Resume wakes it without another wait
    jam();await minutes(2);await app.action({op:'rest',on:true,now:true});await ticks();assert.ok(get(d).runs.at(-1).rested);await minutes(30);assert.equal(started.length,k+1)
    await app.action({op:'rest',on:false});await minutes(1);assert.equal(started.length,k+2);assert.match(started.at(-1)[1],/the owner paused your work/);const all=get(d).runs.at(-1).waits.slice(-2).sort((a,b)=>a.at-b.at);assert.deepEqual(all.map(x=>x.why),['still','rest']);assert.ok(all[0].end<=all[1].at)
    assert.equal(app.db.rests.length,1);assert.ok(app.db.rests[0].to-app.db.rests[0].from>=30*60000);say(one,'x',true);stop(one,{kind:'aborted',reason:{kind:'user'}});await ticks();assert.equal(get(d).state,'blocked')
  }
  // DSH stopping again and again is counted apart
  {
    await act('resume',d,{selection:claude});await ticks();const one=sid(d);for(let i=0;i<6;i++){crash();await ticks();assert.equal(sid(d),one);assert.equal(get(d).state,'running')}
    crash();await ticks();assert.equal(get(d).state,'blocked');assert.match(get(d).note,/six times.*DeepSeek Harness stopped/)
  }
  // The owner stopped the session, or changed what it may do
  await act('resume',d,{selection:claude});await ticks();assert.match(started.at(-1)[1],/cut off during this assignment/);say(sid(d),'Hm',true);stop(sid(d),{kind:'aborted',reason:{kind:'user'}});await ticks();assert.equal(get(d).state,'blocked')
  await act('resume',d,{selection:claude});await ticks();S(sid(d)).mode='danger-full-access';k=started.length;crash();await ticks();assert.equal(get(d).state,'blocked');assert.match(get(d).note,/permissions/);assert.equal(started.length,k)
  // Pausing wins: nothing goes on until the owner says so
  await act('resume',d,{selection:claude});await ticks();await act('pause',m2);k=started.length;crash();await ticks();assert.equal(started.length,k);assert.ok(get(d).live);await act('continue',m2);await ticks();assert.equal(started.length,k+1)
  await act('pause',d);crash();await ticks();assert.equal(get(d).state,'paused');assert.ok(!get(d).live);await act('resume',d,{selection:claude});await ticks()
  // Lost with changes in the worktree: unclear, so it stops
  put(get(d).tree.cwd,'one.txt','1\n');sessions.delete(sid(d));await ticks();assert.equal(get(d).state,'blocked');assert.match(get(d).note,/no longer exists/);assert.ok(existsSync(join(get(d).tree.cwd,'one.txt')))
  await act('resume',d,{selection:claude});await ticks();await answer(d,'Built\nWORK_DONE');await answer(d,'Good\nWORK_DONE');assert.equal(get(d).state,'accepted')
  console.log('PASS provider errors, owner stops, changed permissions and unclear work')

  // Out of quota: the session waits without taking a place, and goes on when there is quota and a place
  {
    const others=P().objectives.filter(o=>o.live).length;await app.action({op:'settings',limit:others+1})
    const [m3,g1,g2]=await start('Gamma',[['Gamma one'],['Gamma two']]),one=sid(g1),out=async(id,error)=>{say(sid(id),'Step',true);stop(sid(id),{kind:'error',error});ahead+=31000;await ticks()}
    assert.ok(!get(g2).live,'one place left');k=started.length
    await out(g1,{message:'Too much',code:'QUOTA'});assert.equal(get(g1).state,'running');assert.ok(get(g1).dry&&!get(g1).dry.low);assert.match(get(g1).note,/usage limit/);assert.ok(get(g2).live,'other work takes the place');assert.equal(started.length,k+1)
    await minutes(2);assert.equal(get(g1).dry.ready,true);assert.match(get(g1).note,/goes on when a place is free/);assert.equal(started.length,k+1)
    crash();await ticks();assert.equal(get(g1).dry.ready,true,'kept over a restart');k=started.length
    // The place that comes free goes to the session that waited, not to a new one
    await answer(g2,'Built\nWORK_DONE');assert.equal(started.length,k+1);assert.equal(started.at(-1)[0],one,'the same session');assert.match(started.at(-1)[1],/quota of your model had run out/);assert.ok(!get(g1).dry);assert.equal(get(g2).state,'queued')
    const first=get(g1).live.cuts.at(-1);assert.equal(first.why,'quota');assert.ok(get(g1).live.waits.at(-1).end)
    // Refused again and again: later tries, one wait, never blocked
    await app.action({op:'settings',limit:20});await ticks()
    for(const m of [6,21,31,31]){k=started.length;await out(g1,{message:'You have hit your usage limit.',code:'UNKNOWN'});assert.equal(get(g1).dry.at,first.since);await minutes(m-3);assert.equal(started.length,k);await minutes(4);assert.equal(started.length,k+1);assert.equal(started.at(-1)[0],one)}
    // The reading says it is empty: wait for the reset, however long that takes
    windows[0].leftPct=3;await minutes(40);k=started.length;await out(g1,{message:'429 rate_limit_error',code:'RATE_LIMIT'});assert.equal(get(g1).dry.low,true);assert.equal(get(g1).dry.back,windows[0].resetsAt);assert.notEqual(get(g1).dry.at,first.since);assert.match(get(g1).note,/ran out of quota/)
    await minutes(600);assert.equal(started.length,k);assert.equal(get(g1).state,'running');windows[0].leftPct=90;await minutes(1);assert.equal(started.length,k+1);assert.equal(sid(g1),one)
    // Stopped while it waits
    windows[0].leftPct=3;await out(g1,{message:'x',code:'QUOTA'});assert.ok(get(g1).dry);k=sid(g1);await act('cancel',g1);assert.ok(get(g1).runs.find(r=>r.sid===k).void);assert.equal(get(g1).state,'blocked');assert.ok(!get(g1).dry&&!get(g1).live);windows[0].leftPct=90
    await act('resume',g1,{selection:claude});await ticks();put(get(g1).tree.cwd,'gamma.txt','1\n');for(const id of [g1,g2])while(get(id).live)await answer(id,'Good\nWORK_DONE')
    assert.equal(get(m3).state,'verification');await act('accept',m3,{merge:true})
  }
  console.log('PASS waiting for quota without taking a place')

  // Cut off while a merge was being prepared: the leftover merge is dropped and started again
  const t=get(e).tree.cwd;put(t,'car.txt','beta\n');await answer(e,'Built\nWORK_DONE');await answer(e,'Good\nWORK_DONE');assert.equal(get(m2).state,'verification')
  save('car.txt','main\n');const w=get(m2).tree.cwd;try{git(w,'merge','--no-commit','--no-ff','main')}catch{}
  assert.ok(existsSync(join(get(m2).tree.admin,'MERGE_HEAD')));crash();await minutes(2);assert.equal(get(m2).live?.role,'Integrator',get(m2).note)
  // DSH goes down while the conflict is being resolved: the session goes on inside the same merge
  say(sid(m2),'Looking',true);const im=sid(m2);crash();await ticks();assert.equal(sid(m2),im);assert.ok(existsSync(join(get(m2).tree.admin,'MERGE_HEAD')))
  put(w,'car.txt','main beta\n');await answer(m2,'Merged\nWORK_DONE');await answer(m2,'Good\nWORK_DONE');assert.equal(get(m2).state,'verification');await act('accept',m2,{merge:true});assert.equal(read(cwd,'car.txt'),'main beta\n')
  // Not ready right after a start: waits, then tries again without the owner
  await act('plan',null,{goal:'Gamma',selection:claude});k=started.length;crash(undefined,{settle:60000});await ticks();assert.equal(started.length,k,'quiet right after a start')
  failCreate=1;await minutes(1.1);assert.equal(started.length,k);assert.match(get(by('Gamma').id).note,/Trying again/);await minutes(1.1);assert.equal(started.length,k+1)
  // A reserved empty session does not survive a restart
  await act('cancel',by('Gamma').id);await ticks();assert.equal(by('Gamma').state,'blocked')
  console.log('PASS interrupted merges and a slow start')

  // The backlog: off until allowed, then in order, with plans and results as far as allowed
  const draft=async(goal,data={})=>{ahead+=1000;await act('backlog',null,{goal,milestone:true,...data});return by(goal).id}
  const one=await draft('One'),two=await draft('Two',{after:one}),three=await draft('Three'),four=await draft('Four');await act('hold',four,{on:true})
  await minutes(1);assert.equal(get(one).state,'backlog');await assert.rejects(app.action({op:'auto',project:P().id,prev:P().rev,...upTo(1),plans:1,at:1}),/what happens/)
  await act('auto',null,{...upTo(1),at:1});await minutes(1);assert.equal(get(one).state,'backlog','no plan is approved yet')
  // The prerequisite can still change while nothing has started
  await act('after',two,{after:null});assert.equal(get(two).after,null);await act('after',two,{after:three});await act('after',three,{after:one})
  await assert.rejects(act('after',one,{after:two}),/waits for/);await assert.rejects(act('after',one,{after:one}),/waits for/);await assert.rejects(act('after',one,{after:'nope'}),/in this project/);assert.equal(get(one).after,null)
  await act('after',three,{after:null})
  // Several at once: circles are found through any of them, and one deleted objective leaves the others
  await act('after',two,{after:[three,one,one]});assert.deepEqual(get(two).after,[three,one]);await act('after',three,{after:[four,one]})
  await assert.rejects(act('after',four,{after:[one,two]}),/waits for/);await assert.rejects(act('after',four,{after:[one,'nope']}),/in this project/);await assert.rejects(act('startDraft',two,{selection:claude}),/prerequisite first: .+, /)
  const extra=await draft('Extra',{after:[one,four]});await act('after',two,{after:[extra,one]});await act('preview',extra);await act('delete',extra,{keep:false});assert.deepEqual(get(two).after,[one])
  await act('after',three,{after:[]});assert.equal(get(three).after,null)
  // Planned now, started later: by the owner, or by itself when it is its turn
  const later=async(id,goals)=>{await act('startDraft',id,{selection:claude});await ticks();await answer(id,planned(goals));assert.equal(get(id).state,'staffing');await act('approveMilestone',id,{...get(id).proposal,later:true})}
  await later(four,[['Four a']]);assert.equal(get(four).state,'backlog');assert.equal(by('Four a'),undefined);await minutes(1);assert.equal(get(four).state,'backlog','held');await assert.rejects(act('startDraft',four,{selection:claude}),/no longer/)
  await act('change',four);assert.equal(get(four).state,'staffing');get(four).proposal.objectives[0].goal='Four b';await act('auto',null,{...upTo(0),at:1});await act('approveMilestone',four,{...get(four).proposal,later:true});await act('hold',four);save('newer.txt','n\n')
  crash();await minutes(1);assert.equal(get(four).state,'backlog','switched off: waits for the owner');await act('auto',null,{...upTo(1),at:1});await minutes(1)
  assert.equal(get(four).state,'running');assert.match(get(four).history.at(-1).note,/Approved plan started automatically: 1/);assert.equal(get(four).ready,undefined);await minutes(1);const fb=by('Four b');assert.equal(fb.live.role,'Engineer');assert.equal(read(fb.tree.cwd,'newer.txt'),'n\n','starts from the newest project version')
  await later(three,[['Three a']]);await minutes(1);assert.equal(get(three).state,'backlog','one at a time');const old=four
  // A single objective, started by hand; its team is kept
  await act('backlog',null,{goal:'Solo'});const solo=by('Solo').id;await act('startDraft',solo,{selection:claude});await ticks();await answer(solo,JSON.stringify({team:'Feature team',tasks:['do','check']}))
  await act('approve',solo,{items:get(solo).items,later:true});assert.equal(get(solo).state,'backlog');await act('start',solo);await ticks();assert.equal(get(solo).live.role,'Engineer');await assert.rejects(act('start',solo),/still active/);await assert.rejects(act('after',solo,{after:one}),/still active|started already/)
  await answer(solo,'Built\nWORK_DONE');await answer(solo,'Good\nWORK_DONE');await act('accept',solo,{merge:false})
  put(fb.tree.cwd,'four.txt','4\n');await answer(fb.id,'Built\nWORK_DONE');await answer(fb.id,'Good\nWORK_DONE');assert.equal(get(old).state,'verification');await act('accept',old,{merge:true});await minutes(1);assert.equal(get(three).state,'running','the next approved plan follows')
  await later(one,[['One a']])
  await act('auto',null,{...upTo(2),at:2});await minutes(1);assert.equal(get(one).state,'running');assert.match(get(one).history.at(-1).note,/started automatically/)
  const pass=async(name,f)=>{const id=by(name).id;put(get(id).tree.cwd,f,name+'\n');await answer(id,'Built\nWORK_DONE');await answer(id,'Good\nWORK_DONE')}
  await pass('One a','one-a.txt');await minutes(1);assert.equal(get(one).state,'verification','results wait too');assert.equal(get(two).state,'backlog')
  await act('auto',null,{...upTo(3),at:3});put(cwd,'one-a.txt','mine\n');await minutes(1);assert.equal(get(one).state,'verification');assert.match(get(one).note,/Not done automatically: /);assert.match(P().pilot,/waits for other work/);assert.equal(read(cwd,'one-a.txt'),'mine\n')
  rmSync(join(cwd,'one-a.txt'));save('more.txt','m\n');await minutes(1);assert.equal(get(one).state,'accepted',get(one).note);assert.equal(read(cwd,'one-a.txt'),'One a\n');assert.ok(get(two).live)
  // A plan with a new role, or without the model the owner named, stays with the owner. Known roles in a new combination do not
  assert.match(started.at(-1)[1],/recommendation by the owner is a decision/);assert.match(started.at(-1)[1],/Available: opus/)
  const tuned=models=>JSON.stringify({objectives:[{id:'1',goal:'Two a',after:[],team:'New team',tasks:['x']}],newTeams:[{name:'New team',useFor:'x',roles:[{role:'Tuner',mandate:'Tune',scope:'workspace edits'}]}],models})
  // A model the owner named that is not here: nothing is approved in its place
  await answer(two,tuned([{team:'New team',role:'Tuner',model:'Best 9'}]));await minutes(1);assert.equal(get(two).state,'staffing');assert.match(get(two).note,/You asked for Best 9 for Tuner/);assert.ok(!get(two).proposal.teams[0].roles[0].selection)
  await act('replan',two,{selection:claude,feedback:'x'});await ticks()
  await answer(two,tuned([{team:'New team',role:'Tuner',model:'opus'}]));await minutes(1);assert.equal(get(two).state,'staffing','a new role, even with a model that is there');assert.match(get(two).note,/Uses the models you named: opus for Tuner\. New role: Tuner\./);assert.deepEqual([get(two).proposal.teams[0].roles[0].selection.model,get(two).unmet],['opus',undefined])
  await act('replan',two,{selection:claude,feedback:'x'});await ticks()
  await answer(two,JSON.stringify({objectives:[{id:'1',goal:'Two a',after:[],team:'New team',tasks:['x']}],newTeams:[{name:'New team',useFor:'x',roles:[{role:'engineer',mandate:'Anything',scope:'read only'}]}]}));await minutes(1)
  assert.equal(get(two).state,'running',get(two).note);{const x=get(by('Two a').id).items[0];assert.deepEqual([x.selection,x.role,x.mandate,x.scope,get(two).novel],[claude,'Engineer','Build','workspace edits',undefined],'the role as it is in the library')}
  // Doing something next, and stopping when three wait for the owner
  const five=await draft('Five'),six=await draft('Six');await act('auto',null,{...upTo(0),at:1});await act('first',five);await act('auto',null,{...upTo(2),at:4});await minutes(1);assert.ok(get(five).live)
  await answer(five,'no plan');await minutes(1);assert.equal(get(five).state,'blocked');await answer(six,'no plan');await answer(by('Two a').id,'Stuck\nBLOCKED');await act('pause',two);await draft('Seven');await minutes(1)
  assert.ok(by('Seven').live,'what the owner paused does not hold up the rest');await answer(by('Seven').id,'no plan');await minutes(1);const eight=await draft('Eight');await minutes(1)
  assert.equal(get(eight).state,'backlog');assert.match(P().pilot,/3 are waiting for you/)
  console.log('PASS backlog in order, plans and merges only as far as allowed')

  // A session that ended its turn for a test run is still working, also across a restart
  {
    let phase;const tests={of:()=>phase,stop:()=>{phase=undefined}};app.close();app=engine(ctx,file,trees,{tests});for(let i=0;i<4;i++)await minutes(1)
    const o=P().objectives.find(x=>x.live&&x.state==='running'&&S(x.live.sid).running);assert.ok(o,'someone works');const id=o.id,at=sid(id);phase='waiting';say(at,'The tests are in line.');stop(at);await ticks();assert.equal(get(id).live?.sid,at);assert.equal(get(id).testing,'waiting');phase='running';await ticks();assert.equal(get(id).testing,'running')
    phase='over';await ticks();assert.equal(get(id).live?.sid,at);assert.equal(get(id).testing,undefined)
    log(S(at),'turn/start');S(at).running=true;phase=undefined;await ticks();phase='waiting';say(at,'Once more.');stop(at);await ticks();const before=started.length;phase=undefined;await minutes(1);assert.equal(get(id).live?.sid,at,get(id).note);assert.equal(started.length,before+1);assert.match(started.at(-1)[1],/start a test run again/)
    const i=get(id).index;await answer(id,'ok\nWORK_DONE');assert.ok(get(id).index!==i||get(id).state!=='running'||get(id).live?.sid!==at,'its report counts');console.log('PASS a session may end its turn while its tests wait or run')
  }

  // The test slot
  let at=0;const store={},s=slot({wait:50,max:1000,now:()=>at,store});assert.match(await s.take('a','AB-1 QA'),/yours/);assert.match(await s.take('a','AB-1 QA'),/You have the test slot/)
  at=300000/1000;const q1=s.take('b','AB-2 QA');assert.match(await q1,/AB-1 QA has had it/);const q2=s.take('c','GR-3 QA'),q3=s.take('b','AB-2 QA');s.done('a');assert.match(await q3,/yours/,'keeps its place');assert.match(await q2,/AB-2 QA has had it/)
  assert.match(s.done('c'),/did not have/);const q4=s.take('d','x');s.ended('b');assert.match(await q4,/yours/,'given back when the turn ends');assert.match(await slot({wait:20,store,now:()=>at}).take('e','y'),/x has had it/,'survives a reload')
  at+=2000;assert.match(await s.take('f','z'),/yours/,'not held for ever');const off=new AbortController(),q5=s.take('g','g',off.signal);off.abort();await q5;s.done('f');assert.equal(store[Symbol.for('workstreams.slot')].holders.length,0);assert.equal(store[Symbol.for('workstreams.slot')].line.map(x=>x.sid).join(),'e','someone who asked before keeps a place')
  console.log('PASS one full test run at a time')
}finally{
  app?.close();Date.now=now
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-unattended-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}