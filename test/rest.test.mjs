// Pausing and resuming all work at once, against real Git worktrees and a mock DSH.
import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {suggestion,unteam} from '../src/engine/review.js'
import {regroup,regroupPrompt} from '../src/engine/milestone.js'
import {needs} from '../src/discord/notify.js'
import {hint} from '../src/discord/replies.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const claude={provider:'anthropic',model:'opus'},feature=[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',task:'do',selection:claude,instance:1,instances:1},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',task:'check',selection:claude,instance:1,instances:1}]
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-rest-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0;const jobs=new Map(),quieted=[],tests={of(){},job:sid=>jobs.get(sid),stop(){},quiet:sid=>{quieted.push(sid);jobs.delete(sid)}}
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,mode:'workspace-write',log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async()=>({}),cancel:async({sessionId})=>{const s=S(sessionId);if(s.running){log(s,'turn/end',{reason:{kind:'aborted',reason:{kind:'user'}}});s.running=false}},
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:[],queue:[]}),
    prompt:async a=>{const s=S(a.sessionId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
    events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:[]},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
  }}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd);const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true,tests})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const team=id=>get(id).runs.at(-1).team
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10})
  const rest=x=>app.action({op:'rest',...x}),run=id=>get(id).runs.at(-1),running=id=>!!S(run(id).sid).running
  const a=await begin('One'),b=await begin('Two');assert.ok(running(a)&&running(b))
  // --- Stop now: both stop, keep their place and their session, and nothing new starts
  await act('plan',null,{goal:'Third',selection:claude});await rest({on:true,now:true});await ticks(1);assert.ok(!running(a)&&!running(b));assert.ok(quieted.includes(run(a).sid));const [sa,sb]=[run(a).sid,run(b).sid],count=started.length
  await ticks(20);assert.equal(started.length,count,'nothing starts or goes on');assert.equal(get(by('Third').id).state,'queued');for(const id of [a,b]){assert.equal(get(id).state,'running');assert.ok(get(id).live);assert.match(get(id).note,/paused with all other work/)}
  // A command that ends wakes the session again: it is stopped again. A command that still runs is stopped too.
  {const s=S(sa);log(s,'turn/start');s.running=true;await ticks(2);assert.ok(!running(a));jobs.set(sb,{label:'x',at:1});await ticks(1);assert.ok(!jobs.has(sb))}
  // It lasts through a restart
  app.close();open();await ticks(4);assert.equal(started.length,count);assert.ok(app.db.rest.now)
  // Resume: the same sessions go on, one after the other, and the queue moves again
  await rest({on:false});assert.equal(app.db.rest,undefined);await ticks(6);assert.deepEqual([run(a).sid,run(b).sid],[sa,sb]);assert.ok(running(a)&&running(b));const told=started.filter(x=>x[0]===sa).at(-1)[1];assert.match(told,/the owner paused all work for a while/);assert.match(told,/start a test run again/)
  assert.ok(!run(a).rested);assert.ok(run(a).waits.filter(x=>x.why==='rest').every(x=>x.end));assert.ok(get(by('Third').id).live);await ticks(2);assert.equal(started.filter(x=>x[0]===sa).length,2,'told once')
  console.log('PASS stop everything now, restart and resume')
  // --- Often: that is no reason to give up on a session
  for(let i=0;i<5;i++){await rest({on:true,now:true});await ticks(2);await rest({on:false});await ticks(4)}assert.equal(get(a).state,'running');assert.ok(running(a));assert.equal(run(a).sid,sa)
  // One that the owner had paused after its step still finishes that step
  await act('pause',b);await rest({on:true,now:true});await ticks(2);await rest({on:false});await ticks(4);assert.equal(run(b).sid,sb);assert.ok(running(b));assert.equal(get(b).state,'paused');await act('unpause',b)
  // --- After the current steps: nobody is stopped, the next step waits
  await rest({on:true,now:false,hours:2});await ticks(2);assert.ok(running(a));put(a,'x.txt');await turn(a,'Done\nWORK_DONE');assert.equal(get(a).state,'queued');assert.ok(!get(a).live);await ticks(3);assert.ok(!get(a).live)
  // Stop the rest now, with the same end
  const until=app.db.rest.until;await rest({on:true,now:true,keep:true});assert.equal(app.db.rest.until,until);await ticks(2);assert.ok(!running(b));ahead+=2*3600000;await ticks(6);assert.equal(app.db.rest,undefined,'goes on by itself');assert.equal(get(a).live?.role,'Reviewer');assert.ok(running(b))
  // A report that was finished in that moment counts
  await rest({on:true,now:true});{const s=S(sb);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text:'Built\nWORK_DONE'}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}put(b,'y.txt');await ticks(2);assert.equal(get(b).state,'queued');assert.ok(run(b).passed);await rest({on:false});await ticks(3);assert.equal(get(b).live?.role,'Reviewer')
  await assert.rejects(rest({on:true,hours:0}),/hours/);assert.equal(app.db.rest,undefined)
  console.log('PASS after the current steps, a set time, and often')
}finally{Date.now=now;app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5})}
