// Pausing and resuming all work at once, against real Git worktrees and a mock DSH.
import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {suggestion,unteam} from '../src/engine/review.js'
import {regroup,regroupPrompt} from '../src/engine/milestone.js'
import {needs} from '../src/discord/notify.js'
import {hint,reply} from '../src/discord/replies.js'
import {gather,quiet} from '../src/discord/report.js'
import {asks} from '../src/engine/asks.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const claude={provider:'anthropic',model:'opus'},feature=[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',task:'do',selection:claude,instance:1,instances:1},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',task:'check',selection:claude,instance:1,instances:1}]
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-rest-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const PEND=id=>sessions.get(id)?.pend?[{}]:[],sessions=new Map(),started=[];let app,n=0;const jobs=new Map(),quieted=[],tests={of(){},job:sid=>jobs.get(sid),stop(){},quiet:sid=>{quieted.push(sid);jobs.delete(sid)}}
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
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:PEND(sessionId),queue:[]}),
    prompt:async a=>{const s=S(a.sessionId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
    events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:PEND(sessionId),queue:[]},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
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
  await rest({on:false});assert.equal(app.db.rest,undefined);await ticks(6);assert.deepEqual([run(a).sid,run(b).sid],[sa,sb]);assert.ok(running(a)&&running(b));const told=started.filter(x=>x[0]===sa).at(-1)[1];assert.match(told,/the owner paused your work for a while/);assert.match(told,/start a test run again/)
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
  // The daily report asks nothing about a paused project, and it does not wait there
  {const x={id:'o',key:'X-1',state:'staffing',history:[{state:'staffing',at:1}],runs:[],items:[]},of=p=>gather({projects:[{id:'p',name:'P',objectives:[x],...p}],from:1,to:36e5+1,need:()=>({head:'Plan ready'})})[0];assert.equal(of({}).needs.length,1);assert.equal(of({rest:{at:1,now:true}}).needs.length,0);assert.equal(of({rest:{at:1,now:true}}).wait,0);assert.ok(of({}).wait>0)}
  // --- Only one project: it stops, keeps its places in the work, and the other project goes on
  {
    const other=join(temp,'other');mkdirSync(other);git(other,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false']])git(other,'config',k,x);writeFileSync(join(other,'a.txt'),'a\n');git(other,'add','-A');git(other,'commit','-qm','a')
    await app.action({op:'project',name:'Other',cwd:other});const O=()=>app.db.projects.find(p=>p.name==='Other'),R=()=>app.db.projects.find(p=>p.name==='Racer'),on=(p,op,data={},o)=>app.action({op,project:p.id,id:o?.id,prev:p.rev||0,orev:o?.rev||0,...data})
    await on(O(),'plan',{goal:'Elsewhere',selection:claude});await ticks(3);const e=O().objectives[0],b1=R().objectives.find(x=>x.id===b);assert.ok(e.live&&S(e.live.sid).running&&b1.live&&S(b1.live.sid).running);const sid=b1.live.sid
    await assert.rejects(on(R(),'park',{on:1}),/when to pause/);await on(R(),'park',{on:true,now:true});await ticks(2);assert.ok(!S(sid).running&&S(e.live.sid).running,'only this project');assert.match(R().objectives.find(x=>x.id===b).note,/paused with its project/);assert.ok(quiet(R())&&!quiet(O()))
    await on(R(),'plan',{goal:'Later work',selection:claude});const count=started.length;app.close();open();await ticks(6);assert.equal(started.length,count,'nothing starts, also after a restart')
    // A pause of everything in between does not wake it
    await rest({on:true,now:true});await ticks(2);await rest({on:false});await ticks(4);assert.ok(!S(sid).running&&S(e.live.sid).running)
    await on(R(),'park',{on:false});assert.equal(R().rest,undefined);await ticks(5);assert.ok(S(sid).running,'the same session goes on');assert.equal(R().objectives.find(x=>x.id===b).live.sid,sid);assert.ok(R().objectives.find(x=>x.goal==='Later work').live)
    // After the current steps: it finishes its step, and the next one waits
    await on(R(),'park',{on:true,now:false});await ticks(2);assert.ok(S(sid).running&&!quiet(R()));{const s=S(sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text:'Bad\nCHANGES_NEEDED'}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}await ticks(4);assert.equal(R().objectives.find(x=>x.id===b).state,'queued');assert.ok(!R().objectives.find(x=>x.id===b).live)
    await on(R(),'park',{on:false});await ticks(3);assert.ok(R().objectives.find(x=>x.id===b).live)
    await on(O(),'cancel',{},O().objectives[0]);await ticks(2);await on(O(),'removeProject',{confirm:'Other'});assert.equal(app.db.projects.length,1)
    console.log('PASS one project paused, the other goes on')
  }
  // --- Only one objective, at once: its session stops and gives its place to other work, the others go on
  {
    for(const o of P().objectives)if(o.live)await act('cancel',o.id);await ticks(2);for(const o of P().objectives)if(o.state==='queued')await act('pause',o.id);await app.action({op:'settings',limit:1})
    const x=await begin('Five'),sx=run(x).sid;await act('plan',null,{goal:'Six',selection:claude});const y=by('Six').id;await ticks(3);assert.ok(!get(y).live,'no place');await act('pause',x);assert.ok(running(x));await act('pause',x,{now:true});assert.ok(get(x).still);await ticks(1);assert.ok(!running(x));assert.equal(get(x).state,'paused');assert.equal(get(x).aside,true,'he put it aside himself');assert.match(get(x).note,/is paused, and goes on where it was when you continue/)
    await assert.rejects(act('pause',x,{now:true}),/still active/);await ticks(4);assert.ok(running(y),'its place is used');assert.equal(run(x).sid,sx);assert.ok(!running(x));await act('message',x,{sid:sx,text:'Use wood'});app.close();{const b=JSON.parse(readFileSync(file,'utf8'));for(const o of b.projects.flatMap(p=>p.objectives))delete o.aside;writeFileSync(file,JSON.stringify(b))}open();assert.equal(get(x).aside,true,'known from the history of an older board');await ticks(4);assert.ok(!running(x),'also after a restart');assert.ok(get(x).live)
    // A pause of everything in between does not wake it
    await rest({on:true,now:true});await ticks(2);await rest({on:false});await ticks(4);assert.ok(running(y)&&!running(x));assert.ok(run(x).waits.some(w=>w.why==='rest'&&!w.end))
    // It may go on, but only when there is a place. Nothing new takes that place first.
    await act('plan',null,{goal:'Seven',selection:claude});await act('unpause',x);assert.equal(get(x).still,undefined);await ticks(4);assert.ok(!running(x));assert.match(get(x).note,/goes on when a place is free/);await turn(y,'{}');await ticks(3);assert.ok(running(x));assert.equal(run(x).sid,sx);assert.ok(!get(by('Seven').id).live);assert.ok(started.some(s=>s[0]===sx&&/Use wood/.test(s[1])));assert.ok(!run(x).rested&&run(x).waits.every(w=>w.why!=='rest'||w.end))
    // A report that was finished in that moment counts, and the next step waits
    await act('pause',x,{now:true});{const s=S(sx);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text:'Built\nWORK_DONE'}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}put(x,'z.txt');await ticks(3);assert.ok(!get(x).live);assert.equal(get(x).state,'paused');await act('resume',x,{selection:claude});assert.deepEqual([get(x).still,get(x).aside],[undefined,undefined])
    for(const o of P().objectives)if(o.live)await act('cancel',o.id);await ticks(2);for(const o of P().objectives)if(o.state==='queued')await act('pause',o.id);await app.action({op:'settings',limit:10})
    // A milestone: all its sessions stop, and all go on
    await act('plan',null,{goal:'Big',selection:claude,milestone:true});const m=by('Big').id;await ticks(2);await turn(m,JSON.stringify({objectives:[1,2].map(i=>({goal:'Part '+i,after:[],team:[{role:'Engineer',task:'Do it',model:'anthropic/opus'},{role:'Reviewer',task:'Check it',model:'anthropic/opus'}]}))}));assert.equal(get(m).state,'staffing',get(m).note)
    await act('approveMilestone',m,{objectives:[1,2].map(i=>({id:String(i),goal:'Part '+i,after:[],team:'Pair',tasks:['do','check']})),teams:[{name:'Pair',roles:feature}]});await ticks(6);const [q,w]=[by('Part 1').id,by('Part 2').id];assert.ok(running(q)&&running(w));const ids=[run(q).sid,run(w).sid]
    await act('pause',m,{now:true});await ticks(2);assert.ok(!running(q)&&!running(w));assert.match(get(q).note,/is paused with [A-Z]+-\d+, and goes on/);assert.equal(get(q).state,'running');await ticks(5);assert.ok(!running(q));await act('continue',m);await ticks(6);assert.ok(running(q)&&running(w));assert.deepEqual([run(q).sid,run(w).sid],ids);assert.equal(get(m).still,undefined)
    for(const o of P().objectives)if(o.live)await act('cancel',o.id);await ticks(2);await act('pause',m)
  }
  console.log('PASS one objective or milestone stopped at once')
  // --- A session that waits for an answer: a pause sends it nothing, and its question outlives a restart of DSH
  let shelf1=new Map(),box;const on=()=>{open();box=asks({open:shelf1,live:sid=>P().objectives.find(o=>o.live?.sid===sid)?.live,hand:(...x)=>app.hand(...x),over:(...x)=>app.over(...x)});app.recall(box)};app.close();on()
  const which=[{id:'x',question:'Red or blue?',options:[{label:'Red'},{label:'Blue'}]}],said=sid=>started.filter(x=>x[0]===sid),c=await begin('Four'),sc=run(c).sid
  const ask=(sid,kind='question',request={questions:which})=>{S(sid).pend=true;const own=new AbortController();box[kind]({agent:{id:sid},signal:own.signal,...request},()=>new Promise((_,no)=>own.signal.addEventListener('abort',()=>no(own.signal.reason)))).then(v=>{S(sid).pend=false;S(sid).got=v},()=>{});return own}
  // DSH ends: its requests are aborted, and the turn is cut off. A crash leaves a turn without an end.
  const restart=async(own,crash)=>{if(!crash)own.abort(Error('DSH stops'));app.close();shelf1=new Map();for(const s of sessions.values()){s.pend=false;if(s.running){s.running=false;if(!crash)log(s,'turn/end',{reason:{kind:'aborted',reason:{kind:'disposed'}}})}}on()}
  let own=ask(sc);await ticks(2);assert.ok(get(c).input);let before=said(sc).length;for(const now of [true,false]){await rest({on:true,now});await ticks(4);await rest({on:false});await ticks(6);assert.ok(running(c)&&get(c).input)}assert.equal(said(sc).length,before,'nothing is sent to it')
  const key=box.list()[0].id
  for(const crash of [false,true]){
    if(crash){own=ask(sc);await ticks(2)}
    const id=box.list().find(x=>x.sid===sc).id;if(!crash)assert.equal(id,key);await rest({on:true,now:true});await ticks(2);await restart(own,crash)
    assert.equal(box.list().find(x=>x.sid===sc)?.id,id,'there at once, with the same ID');await ticks(5);await rest({on:false});before=said(sc).length;await ticks(12);assert.ok(get(c).input&&get(c).live&&!running(c));assert.equal(said(sc).length,before,'it is not told to go on without the answer')
    // A message for it waits too. Another restart changes nothing.
    if(!crash){await act('message',c,{sid:sc,text:'Also green'});await ticks(3);assert.equal(said(sc).length,before)}await restart(own,true);await ticks(4);assert.equal(box.list().find(x=>x.sid===sc)?.id,id)
    if(crash)await rest({on:true,now:true})
    // From Discord, by a reply to the message from before the restart
    const post={o:c,q:id,input:true,whole:true,key:needs(get(c),box.open.get(id)).key};assert.match(post.key,new RegExp(id));const out=await reply({text:'Blue',post,board:()=>app.db,asked:box.open,needs,run:f=>f(),action:app.action,give:box.give});assert.match(out,/Blue|sent|answer/i);assert.ok(!get(c).input);assert.equal(box.list().filter(x=>x.sid===sc).length,0)
    if(crash){await ticks(5);assert.equal(said(sc).length,before);assert.match(get(c).note,/your answer when the pause ends/);await rest({on:false})}
    await ticks(6);const mine=said(sc).slice(before).map(x=>x[1]).filter(x=>/You asked: Red or blue\?\nThe owner answered: Blue/.test(x));assert.equal(mine.length,1);assert.match(mine[0],/do not ask it again/);assert.ok(running(c));assert.equal(run(c).sid,sc);for(const k of ['cards','unanswered','answers','unallowed'])assert.equal(k in run(c),false,k)
  }
  assert.ok(said(sc).some(x=>/Also green/.test(x[1])))
  // A request for permission is not kept: it asks again
  own=ask(sc,'permission',{toolName:'pwsh',reason:'r'});await ticks(2);assert.equal(run(c).cards.length,1);await restart(own);assert.equal(box.list().length,0);before=said(sc).length;await ticks(6);assert.equal(said(sc).length,before+1);assert.match(said(sc).at(-1)[1],/allow something \(pwsh\)[^]*ask again/);assert.ok(!('unallowed' in run(c)))
  // Answered as always, answered in its session after a restart, and stopped
  own=ask(sc);await ticks(2);box.settle({prompt:box.list()[0].id,answers:[{id:'x',selected:['Red']}]});assert.ok(!('cards' in run(c)));await ticks(2);assert.equal(S(sc).got.answers[0].selected[0],'Red');assert.ok(!get(c).input)
  own=ask(sc);await ticks(2);await restart(own);await ticks(2);assert.ok(get(c).input);log(S(sc),'turn/start');S(sc).running=true;await ticks(2);assert.ok(!get(c).input);assert.equal(box.list().length,0)
  // The owner had also paused the objective after this step: the step still gets its answer
  own=ask(sc);await ticks(2);await act('pause',c);await restart(own);await ticks(4);assert.equal(get(c).state,'paused');assert.ok(get(c).input);box.settle({prompt:box.list()[0].id,answers:[{id:'x',custom:'Neither'}]});await ticks(6);assert.equal(run(c).sid,sc);assert.ok(running(c));assert.equal(get(c).state,'paused');assert.match(said(sc).at(-1)[1],/The owner answered: Neither/);await act('unpause',c)
  own=ask(sc);await ticks(2);await restart(own);await ticks(2);await act('cancel',c);await ticks(2);assert.equal(get(c).state,'blocked');assert.ok(!get(c).live&&!get(c).input);assert.equal(box.list().length,0)
  console.log('PASS a question outlives a pause and a restart')
}finally{Date.now=now;app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5})}
