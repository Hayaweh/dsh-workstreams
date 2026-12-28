import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// Sessions that DSH does not have open, as after a restart. This mock keeps DSH's time limits: a closed session is read from
// its log, which takes a while, and wait() counts that reading against timeoutMs. A read that is cut short leaves nothing behind.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-closed-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const claude={provider:'anthropic',model:'opus'},sessions=new Map(),started=[],waited=[];let app,left=90,n=0,reading=30,broken=false,reads=0,gate
const missing=()=>Object.assign(Error('not found'),{code:'session/not-found'}),S=id=>{const s=sessions.get(id);if(!s)throw missing();return s}
const log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data}),sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function read(id,limit,code){
  const s=S(id);if(s.loaded)return s
  reads++;if(broken)throw Error('disk')
  if(gate){await gate;return S(id)}
  await sleep(Math.min(reading,limit));if(limit<reading)throw Object.assign(Error('No Session state arrived before the wait deadline'),{code})
  return S(id)
}
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[{provider:'anthropic',measuredMinutesAgo:1,windows:[{window:'7d',leftPct:left,resetsAt:new Date(Date.now()+90*3600000).toISOString()}]}]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>sessions.get(id)?.loaded?{session:{id,header:{cwd}},model:{select(){}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,loaded:true,mode:'workspace-write',log:[],ids:new Set()};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async id=>{const s=sessions.get(id);if(!s)return {error:missing()};s.loaded=true;return {}},
    cancel:async({sessionId})=>stop(sessionId,{kind:'aborted',reason:{kind:'user'}}),
    state:async({sessionId})=>{const s=await read(sessionId,5000,'gateway/cancelled');return {cursor:s.log.length-1,active:!!s.loaded,running:!!s.running,pendingInput:[],queue:s.loaded?[]:null}},
    prompt:async a=>{
      const s=S(a.sessionId);if(s.ids.has(a.requestId))return
      s.loaded=true;s.ids.add(a.requestId);started.push([a.sessionId,a.content[0].text]);log(s,'user/message',{source:{kind:'user',rpcId:a.requestId}});log(s,'turn/start');s.running=true
    },
    events:async({address:{sessionId},maxMessages})=>{
      const {log:l}=await read(sessionId,5000,'gateway/cancelled');let cut=l.length,left=maxMessages;while(cut>0&&left)if(l[--cut].type==='assistant/message')left--
      if(left)cut=0;return {cursor:l.length-1,hasMore:cut>0,records:l.slice(cut).map(event=>({event}))}
    },
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq,timeoutMs})=>{
      const s=await read(sessionId,timeoutMs,'session/wait-timeout')
      // A session that works is waited for until the limit.
      if(s.running)waited.push(timeoutMs)
      return {state:{cursor:s.log.length-1,active:!!s.loaded,running:!!s.running,pendingInput:[],queue:s.loaded?[]:null},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).slice(-8).map(event=>({event}))}}
    }
  }}
const say=(id,text,tool)=>log(S(id),'assistant/message',{message:{source:claude,content:[{type:'text',text},...(tool?[{type:'tool-call',id:'c'}]:[])]}})
function stop(id,reason={kind:'completed'}){const s=S(id);if(s.running)log(s,'turn/end',{reason});s.running=false}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  writeFileSync(join(cwd,'car.txt'),'body\n');git(cwd,'add','-A');git(cwd,'commit','-qm','car');app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=6)=>{for(let i=0;i<k;i++)await app.tick()},minutes=async m=>{ahead+=m*60000;await ticks()}
  const sid=o=>get(o).live.sid,end=async(o,text)=>{const id=sid(o);say(id,text);stop(id);await ticks()}
  // DSH goes down in the middle of the work and starts again. No session is open then.
  const restart=options=>{for(const s of sessions.values())s.running=s.loaded=false;app.close();app=engine(ctx,file,trees,options)}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20})
  const roles=[{role:'Engineer',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',selection:claude}]
  const begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await end(id,'{}');await act('approve',id,{items:roles.map(x=>({...x,task:'Do it'})),preset:''});await ticks();return id}

  // After a restart every session is found again and goes on, however long its log takes to read
  const many=[];for(const x of ['One','Two','Three'])many.push(await begin(x))
  const was=many.map(sid);was.forEach(id=>say(id,'Working',true));let k=started.length;restart();await ticks()
  assert.deepEqual(many.map(o=>get(o).state),['running','running','running']);assert.deepEqual(many.map(sid),was,'the same sessions');assert.equal(started.length,k+3,'each is told once')
  assert.ok(started.slice(k).every(x=>/cut off before you finished/.test(x[1])));await minutes(6);assert.deepEqual(many.map(o=>get(o).state),['running','running','running'])
  // Looking at a session that works must not hold up the others
  assert.deepEqual(waited,[],'nobody waits for a session that works');console.log('PASS closed sessions are read in full and go on after a restart')

  // A report that was ready before the restart is used
  say(was[0],'Built\nWORK_DONE');stop(was[0]);restart();await ticks();assert.equal(get(many[0]).live.role,'Reviewer');assert.equal(sid(many[1]),was[1])
  console.log('PASS a report from before the restart')

  // Waiting for quota can take hours. The log of a closed session does not change, so it is not read again and again.
  await end(many[0],'Good\nWORK_DONE');for(const o of many.slice(1)){const id=sid(o);say(id,'Working',true)}
  left=1;restart();await ticks();assert.match(get(many[1]).note,/when it has quota again|when opus has quota again/);reads=0
  for(let i=0;i<8;i++)await minutes(1);assert.equal(reads,0,'read once')
  // Now and then it is checked all the same, in case something else changed it: 60 ticks for two sessions, 3 reads each.
  for(let i=0;i<10;i++)await minutes(1);assert.ok(reads>0&&reads<=12,`${reads} reads`);assert.deepEqual(many.slice(1).map(sid),was.slice(1))
  k=started.length;left=90;await minutes(10);await minutes(10);assert.equal(started.length,k+2,'with quota again, both go on');console.log('PASS a closed session is read once')
  // Opened and closed again between two looks: the end of its turn makes the kept reading invalid
  left=1;say(was[1],'Working',true);restart();await ticks();const s1=S(was[1]);say(was[1],'Built by hand\nWORK_DONE');log(s1,'turn/end',{reason:{kind:'completed'}});app.used(was[1]);left=90;await ticks()
  assert.equal(get(many[1]).live.role,'Reviewer','the new report counts');console.log('PASS a session that moved is read again')
  await minutes(10);await minutes(1);assert.equal(sid(many[2]),was[2])

  // A real failure is still reported after five minutes. When it is over, the same session goes on.
  const id=was[2];say(id,'Half done',true);broken=true;restart();await ticks();assert.equal(get(many[2]).state,'running');await minutes(6)
  assert.equal(get(many[2]).state,'paused');assert.match(get(many[2]).note,/^Monitoring unavailable/)
  restart();await minutes(1);assert.match(get(many[2]).note,/^Monitoring unavailable/);k=started.length;broken=false;await ticks()
  assert.equal(get(many[2]).state,'running');assert.equal(sid(many[2]),id,'not given up');assert.equal(started.length,k+1+(get(many[1]).live.cuts?.length?1:0));assert.match(get(many[2]).note,/goes on where it was cut off/)
  await end(many[2],'Built\nWORK_DONE');assert.equal(get(many[2]).live.role,'Reviewer');console.log('PASS a pause by the monitor is lifted without losing the session')

  // The owner's own pause is something else: after a restart, that session is not told to go on
  const o=await begin('Mine'),mine=sid(o);say(mine,'Working',true);await act('pause',o);assert.match(get(o).note,/^Pauses when/);k=started.filter(x=>x[0]===mine).length
  restart();await ticks();assert.equal(get(o).state,'paused');assert.equal(get(o).live,null);assert.match(get(o).note,/Continue starts a new one/);assert.equal(started.filter(x=>x[0]===mine).length,k)
  console.log('PASS a pause by the owner stays')

  // A session that was given up as blocked and finished after all is found too when it is closed
  const b=await begin('Late'),late=sid(b);await end(b,'I will report later.');assert.equal(get(b).state,'blocked')
  say(late,'Found out myself\nWORK_DONE');restart();await minutes(2);for(let i=0;i<200&&!get(b).live;i++){await ticks(1);await sleep(20)}assert.equal(get(b).live?.role,'Reviewer');console.log('PASS a late result of a closed session')

  // Deleted while it waited for quota: that is noticed when it is its turn
  const g=await begin('Gone'),lost=sid(g);say(lost,'Working',true);left=1;restart();await ticks();sessions.delete(lost);left=90
  await minutes(10);await minutes(10);assert.notEqual(get(g).live?.sid,lost);console.log('PASS a closed session that no longer exists')

  // Deleted, but what was read of it is still known: when it does not open, it is looked up again instead of being tried for minutes
  const h=await begin('Lost'),dead=sid(h);say(dead,'Working',true);left=1;restart();await ticks();sessions.delete(dead);left=90
  for(let i=0;i<3;i++)await minutes(1);assert.notEqual(get(h).live?.sid,dead);assert.doesNotMatch(get(h).note,/Trying to open/);console.log('PASS a session that does not open is read again')

  // A very slow disk does not hold up the page: the read goes on by itself, once, and its result is used
  const w=await begin('Slow'),slow=sid(w);say(slow,'Working',true);k=started.length;let open;gate=new Promise(r=>{open=r});restart({patience:20});reads=0
  const began=performance.now();await ticks();assert.ok(performance.now()-began<10000,'tick does not wait for the read');const asked=reads;assert.ok(asked>0);await ticks();assert.equal(reads,asked,'the same read goes on');assert.equal(get(w).state,'running');assert.ok(!started.slice(k).some(x=>x[0]===slow))
  gate=undefined;open();app.close();app=engine(ctx,file,trees,{access:async()=>true});await ticks();assert.equal(sid(w),slow);assert.ok(started.slice(k).some(x=>x[0]===slow&&/cut off before you finished/.test(x[1])));console.log('PASS a slow read holds nobody up')
  assert.ok(JSON.parse(readFileSync(file,'utf8')).projects.length)
}finally{
  app?.close();Date.now=now
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-closed-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}
