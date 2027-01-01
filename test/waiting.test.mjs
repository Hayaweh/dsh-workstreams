import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// A session that waits for its own command is not blocked, and one that ends unclearly is asked before the owner is.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-waiting-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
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
    state:async({sessionId})=>{const s=S(sessionId);return {cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:[]}},
    prompt:async a=>{
      const s=S(a.sessionId);if(drop){drop--;throw Error('timeout')}
      if(s.ids.has(a.requestId))return
      s.ids.add(a.requestId);started.push([a.sessionId,a.content[0].text]);log(s,'user/message',{source:{kind:'user',rpcId:a.requestId}});log(s,'turn/start');s.running=true
      if(refuse){refuse--;throw Error('answer lost')}
    },
    events:async({address:{sessionId},maxMessages})=>{
      const {log:l}=S(sessionId);let cut=l.length,left=maxMessages;while(cut>0&&left)if(l[--cut].type==='assistant/message')left--
      if(left)cut=0;return {cursor:l.length-1,hasMore:cut>0,records:l.slice(cut).map(event=>({event}))}
    },
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:s.loaded?[]:null},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).slice(-8).map(event=>({event}))}}}
  }}
const say=(id,text,tool)=>log(S(id),'assistant/message',{message:{source:claude,content:[{type:'text',text},...(tool?[{type:'tool-call',id:'c'}]:[])]}})
function stop(id,reason={kind:'completed'}){const s=S(id);if(s.running)log(s,'turn/end',{reason});s.running=false}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
const jobs=new Map(),start0=()=>engine(ctx,file,trees,{chase:true,tests:{of(){},stop(){},job:id=>jobs.get(id)}})
try{
  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(name,text)=>{put(cwd,name,text);git(cwd,'add','-A');git(cwd,'commit','-qm',name)}
  save('car.txt','body\n');app=start0()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=6)=>{for(let i=0;i<k;i++)await app.tick()},minutes=async m=>{ahead+=m*60000;await ticks()}
  const sid=o=>get(o).live.sid,later=async s=>{ahead+=s*1000;await ticks()},end=async(o,text)=>{const id=sid(o);say(id,text);stop(id);await ticks()},wake=id=>{log(S(id),'turn/start');S(id).running=true},last=()=>started.at(-1)
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20});await act('selfcheck',null,{on:false})
  const roles=[{role:'Engineer',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',selection:claude}]
  await app.action({op:'savePreset',name:'Pair',roles})
  const begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await end(id,'{"team":"Pair","tasks":["Do it","Do it"]}');await act('approve',id,{items:roles.map(x=>({...x,task:'Do it'})),preset:''});await ticks();return id}

  // Its own background command: in progress, however long it takes, and also after the plugin was loaded again
  let o=await begin('Waits'),id=sid(o),k=started.length;jobs.set(id,{label:'run  the\nsuite',at:Date.now()});await end(o,'The suite takes 5 minutes. I will report then.')
  assert.deepEqual([get(o).state,get(o).testing,get(o).job.label,get(o).live.heard],['running','command','run the suite','The suite takes 5 minutes. I will report then.']);await later(600);app.close();app=start0();await later(60);assert.equal(get(o).state,'running');assert.equal(started.length,k)
  jobs.delete(id);await later(20);assert.equal(get(o).live.sid,id,'DSH is about to wake it');wake(id);await ticks();assert.ok(!get(o).testing&&!get(o).job)
  put(get(o).tree.cwd,'a.txt','a');await end(o,'Built\n**WORK_DONE**');assert.equal(get(o).live.role,'Reviewer');assert.equal(get(o).runs.at(-2).reply,'Built\n**WORK_DONE**');assert.equal(started.length,k+1)
  // A command that never ends: the session is asked once an hour. The owner pausing changes nothing about waiting
  id=sid(o);jobs.set(id,{label:'server',at:Date.now()});await act('pause',o);await end(o,'Started it.');assert.deepEqual([get(o).state,get(o).testing],['paused','command']);await act('unpause',o);assert.deepEqual([get(o).state,get(o).note],['running','Reviewer']);await act('pause',o);await later(3700);await later(10)
  assert.equal(last()[0],id);assert.match(last()[1],/running for over an hour/);jobs.delete(id);await end(o,'Fine\nWORK_DONE');assert.equal(get(o).state,'verification')
  console.log('PASS waiting for a command of its own')

  // No clear end: asked in the same session, and both messages are its report
  o=await begin('Vague');id=sid(o);k=started.length;await end(o,'All parts are in.');assert.equal(get(o).state,'running');assert.equal(started.length,k,'not at once');await later(40)
  assert.equal(started.length,k+1);assert.equal(last()[0],id);assert.match(last()[1],/without the last line/);assert.ok(!/CHANGES_NEEDED/.test(last()[1]));await end(o,'Nothing is missing.\nWORK_DONE');assert.equal(get(o).runs.at(-2).reply,'All parts are in.\n\nNothing is missing.\nWORK_DONE');assert.equal(get(o).live.role,'Reviewer')
  // Blocked without a question: asked for it, then the owner reads it on the card
  id=sid(o);await end(o,'I found a thing.\nBLOCKED');await later(10);assert.equal(last()[0],id);assert.match(last()[1],/did not write what the owner has to do/)
  await end(o,'OWNER DECISION\nShould the **wheels** be red or blue? Blue is recommended.\nBLOCKED');assert.equal(get(o).state,'blocked');assert.equal(get(o).note,'Reviewer needs your decision: Should the wheels be red or blue?');assert.match(get(o).runs.at(-1).reply,/^I found a thing\.\n\nOWNER DECISION/)
  await assert.rejects(act('decide',o,{then:'retry',text:''}),/Write your decision/);await act('decide',o,{then:'retry',text:'Blue'});await ticks()
  // Never clear: after two questions the owner is told so, and may simply let it try again
  await end(o,'Hm');await later(40);await end(o,'Hm hm');await later(40);k=started.length;await end(o,'Hm hm hm');assert.equal(get(o).state,'blocked');assert.equal(started.length,k);assert.equal(get(o).note,'Reviewer stopped without a clear result.');assert.equal(get(o).asks.question,undefined)
  await act('decide',o,{then:'retry',text:''});assert.match(get(o).history.at(-1).note,/lets Reviewer try again/);await ticks();assert.equal(get(o).live.role,'Reviewer')
  // Stopped by hand in DSH: nobody is asked
  k=started.length;id=sid(o);say(id,'Half');stop(id,{kind:'aborted',reason:{kind:'user'}});await later(60);assert.equal(get(o).state,'blocked');assert.equal(started.length,k)
  console.log('PASS unclear endings are asked back')

  // A question in finished work: the work goes on, and the question stays until it is answered
  o=await begin('Asks');id=sid(o);await end(o,'Built\nOWNER DECISION\nRed or blue? I recommend blue.\nWORK_DONE');assert.equal(get(o).live.role,'Reviewer');assert.deepEqual(get(o).open.map(x=>[x.sid,x.role,x.question]),[[id,'Engineer','Red or blue? I recommend blue.']]);assert.match(last()[1],/has not answered yet.*\n- Engineer: Red or blue/)
  await end(o,'It is wrong\nOWNER DECISION: Big or small?\nCHANGES_NEEDED');assert.equal(get(o).live.role,'Engineer');assert.deepEqual(get(o).open.map(x=>x.question),['Red or blue? I recommend blue.','Big or small?'])
  await act('reply',o,{sid:id,text:''});await assert.rejects(act('reply',o,{sid:id,text:'x'}),/already settled/);await act('reply',o,{sid:get(o).open[0].sid,text:'Small'});assert.ok(!get(o).open);await end(o,'Fixed\nWORK_DONE');assert.match(last()[1],/Engineer asked: Red or blue\? I recommend blue\.\) Answer: Agreed/);assert.match(last()[1],/Big or small\?\) Answer: Small/)
  app.close();app=start0();await end(o,'Good\nOWNER DECISION: Ship it?\nWORK_DONE');assert.deepEqual([get(o).state,get(o).open,get(o).asks.done,get(o).asks.question],['blocked',undefined,true,'Ship it?'],'after the last step nobody else could use the answer');assert.match(get(o).note,/^The work is done, but Reviewer has a question: Ship it\?/)
  await act('auto',null,{start:false,plans:false,teams:false,results:true,at:1});await later(20);assert.equal(get(o).state,'blocked','not accepted while a question is open')
  await act('decide',o,{then:'retry',text:'Yes, ship it'});await ticks();assert.equal(get(o).live.role,'Reviewer');assert.match(last()[1],/Reviewer asked: Ship it\?\) Answer: Yes, ship it/);await end(o,'Shipped\nWORK_DONE');await later(20);assert.equal(get(o).state,'accepted');await act('auto',null,{start:false,plans:false,teams:false,results:false,at:1})
  // Asked earlier and still open at the end: one answer settles both, and he may also leave it as it is
  o=await begin('Asks twice');await end(o,'Built\nOWNER DECISION\nRed or blue?\nWORK_DONE');assert.equal(get(o).open.length,1);const asked1=get(o).open[0].sid;await end(o,'Good\nWORK_DONE');assert.deepEqual([get(o).state,get(o).asks.question,get(o).asks.next,get(o).open],['blocked','Red or blue?',undefined,undefined],'asked in one place only');await assert.rejects(act('reply',o,{sid:asked1,text:'Red'}),/already settled/);assert.match(get(o).note,/but Engineer has a question: Red/)
  await act('decide',o,{then:'retry',text:'Red'});await ticks();assert.equal(get(o).decisions.length,1);assert.match(last()[1],/Engineer asked: Red or blue\?\) Answer: Red/);assert.ok(!/has not answered yet/.test(last()[1]));await end(o,'Good\nOWNER DECISION\nTests too?\nWORK_DONE');assert.equal(get(o).asks.question,'Tests too?')
  await act('decide',o,{then:'next',text:''});assert.deepEqual([get(o).state,get(o).open,get(o).asks,get(o).runs.at(-1).passed],['verification',undefined,undefined,true])
  console.log('PASS questions stay open until answered')

  // Before a review the same session looks at its work once more. Both answers are its report, and its question stays at the end
  await act('selfcheck',null,{on:true});o=await begin('Looks again');get(o).checklist={at:1,by:'planner',list:['It is blue. Check: npm test colour']};id=sid(o);k=started.length;put(get(o).tree.cwd,'look.txt','red')
  await end(o,'Built\nOWNER DECISION\nDark or light blue?\nWORK_DONE');assert.equal(started.length,k,'not at once');await later(10);assert.deepEqual([started.length,last()[0],get(o).state,get(o).note,get(o).tree.head],[k+1,id,'running','Engineer checks its own work once more before the review.',undefined])
  assert.match(last()[1],/^Before a review[^]*1\. It is blue\. Check: npm test colour/);app.close();app=start0();put(get(o).tree.cwd,'look.txt','blue');await end(o,'It was red, now it is blue.\nWORK_DONE')
  assert.equal(get(o).live.role,'Reviewer');assert.equal(get(o).runs.at(-2).reply,'Built\n\n## Self-check\n\nIt was red, now it is blue.\n\nOWNER DECISION\nDark or light blue?\nWORK_DONE');assert.deepEqual(get(o).open.map(x=>x.question),['Dark or light blue?']);assert.equal(git(get(o).tree.cwd,'show','HEAD:look.txt'),'blue')
  // A review does not check itself, and the one who fixes looks again too
  k=started.length;await end(o,'It is too dark.\nCHANGES_NEEDED');assert.equal(started.length,k+1);assert.equal(get(o).live.role,'Engineer');await end(o,'Lighter\nWORK_DONE');await later(10);assert.match(last()[1],/findings of this round/);await end(o,'The colour cannot be made here.\nBLOCKED');await later(10)
  assert.match(last()[1],/did not write what the owner has to do/);await end(o,'OWNER DECISION\nBuy paint?\nBLOCKED');assert.equal(get(o).state,'blocked');assert.match(get(o).runs.at(-1).reply,/^Lighter\n\n## Self-check\n\nThe colour cannot be made here\.\n\nOWNER DECISION\nBuy paint\?\nBLOCKED$/);await act('selfcheck',null,{on:false})
  console.log('PASS a session checks its own work before a review')

  // Given up too early, as versions before did: a result that comes later still counts, and a pause stays a pause
  for(const paused of [false,true]){
    o=await begin(paused?'Late two':'Late one');id=sid(o);const r=get(o).live;if(paused)await act('pause',o)
    say(id,'I will report later.');stop(id);const x=get(o);Object.assign(r,{endedAt:Date.now(),reply:'I will report later.'});x.live=null;x.state='blocked';x.note='Engineer is blocked. Read its report.';x.history.push({at:Date.now(),state:'blocked',note:x.note})
    await later(61);assert.equal(get(o).state,'blocked','nothing new');say(id,'Built late\nWORK_DONE');put(x.tree.cwd,'late.txt','x');await later(61);await ticks()
    assert.equal(get(o).items[0].result??(get(o).runs[1].passed&&'passed'),'passed');assert.deepEqual([get(o).state,get(o).index,get(o).live?.role],paused?['paused',1,undefined]:['running',1,'Reviewer'])
  }
  console.log('PASS a late result is picked up')

  // The queue: the owner's order counts, and the top is also before the next steps of what runs
  for(const x of P().objectives)if(x.live)await act('cancel',x.id);await ticks();for(const x of P().objectives)if(x.state==='queued')await act('pause',x.id)
  const runs=await begin('Runs');assert.ok(get(runs).live);await app.action({op:'settings',limit:1});for(const goal of ['Plan A','Plan B','Plan C','Plan D']){ahead+=1000;await act('plan',null,{goal,selection:claude,...(goal==='Plan D'?{milestone:true}:{})})}
  const [A,B,C,D]=['Plan A','Plan B','Plan C','Plan D'].map(x=>by(x).id),line=()=>P().objectives.filter(x=>x.state==='queued'&&!x.live).sort((a,b)=>a.queuedAt-b.queuedAt).map(x=>x.goal.at(-1)).join(''),move=(x,to)=>act('queue',x,to)
  await ticks();assert.equal(line(),'ABCD');await move(D,{before:B});assert.equal(line(),'ADBC');await move(A,{after:C});assert.equal(line(),'DBCA');await move(A,{before:D});assert.equal(line(),'ADBC');await move(A,{after:D});assert.equal(line(),'DABC')
  assert.ok(P().objectives.filter(x=>x.state==='queued').every(x=>x.queuedAt>get(runs).queuedAt),'behind what runs');assert.ok(!get(A).raised&&get(D).raised)
  await assert.rejects(move(B,{before:runs}),/queue changed/);await assert.rejects(move(B,{before:B}),/queue changed/);await assert.rejects(move(B,{}),/queue changed/);await assert.rejects(move(runs,{top:true}),/no longer in the queue/);await assert.rejects(act('queue',B,{top:true,orev:-1}),/changed while/);assert.equal(line(),'DABC')
  for(const x of [A,B,C,D])get(x).queuedAt=get(A).queuedAt;await move(C,{before:A});assert.equal(line().indexOf('A')-line().indexOf('C'),1,'also when they were approved in the same moment')
  await move(B,{top:true});assert.equal(line()[0],'B');assert.ok(get(B).queuedAt<get(runs).queuedAt);const second=line()[1]
  put(get(runs).tree.cwd,'runs.txt','r');await end(runs,'Built\nWORK_DONE');assert.ok(get(B).live,'before the review of what ran');assert.equal(get(runs).state,'queued')
  await end(B,'{"team":"Pair","tasks":["Do it","Do it"]}');assert.ok(get(runs).live,'then the review');assert.equal(line()[0],second)
  console.log('PASS the owner orders the queue')
}finally{
  app?.close();Date.now=now
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-waiting-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}