// Split for speed: short chains, a review everywhere, and QA only at the checkpoints.
import assert from 'node:assert/strict'
import {engine,suiteBy} from '../src/engine/core.js'
import {grown,milestonePrompt,teamPrompt,proposal,approved,staffing,flow,slow} from '../src/engine/milestone.js'
import {vetPrompt,unvetted} from '../src/engine/vet.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
const role=(role,job,kind,scope='read only')=>({role,job,kind,mandate:'M',scope,tools:'',count:1,selection:kind==='make'?claude:gpt}),E=role('Engineer','Engineer','make','workspace edits'),R=role('Reviewer','Reviewer','check'),Q=role('QA','QA','test')
const lib=[{name:'Full',roles:[E,R,Q]},{name:'Bare',roles:[E,Q]},{name:'Quick',roles:[E,R]},{name:'Study',roles:[role('Researcher','Researcher','research')]}]
const x=(id,after=[],more={})=>({id,goal:'Goal '+id,after,team:'Full',tasks:['build '+id,'review '+id,'try '+id],...more}),plan=(...objectives)=>JSON.stringify({chain:'',objectives}),read=(s,fast=true)=>proposal(s,lib,undefined,[],undefined,undefined,fast)
{
  // Only what a later objective waits for can do without QA, and only if its team has a review
  const s=plan(x('A',[],{checkpoint:false}),x('B',['A'],{checkpoint:false}),x('C',['A'],{checkpoint:false,team:'Bare',tasks:['b','q']}),x('D',['A'],{checkpoint:true}),x('Z',['B','C','D'],{checkpoint:false})),light=p=>p.objectives.filter(y=>y.light).map(y=>y.id)
  const p=read(s);assert.deepEqual(light(p),['A','B']);assert.equal(p.fast,true);assert.deepEqual(light(read(s,false)),[],'as always without the switch');assert.equal(read(s,false).fast,undefined)
  const done=approved(p),team=id=>done.objectives.find(y=>y.id===id).items.map(y=>y.role+': '+y.task).join(', ');assert.equal(team('B'),'Engineer: build B, Reviewer: review B');assert.equal(team('C'),'Engineer: b, QA: q');assert.equal(team('Z'),'Engineer: build Z, Reviewer: review Z, QA: try Z')
  // The owner takes the last one away: the ones before it become checkpoints
  assert.equal(approved({...p,objectives:p.objectives.filter(y=>y.id!=='Z')}).objectives.find(y=>y.id==='B').items.length,3)
  assert.deepEqual(flow(p.objectives),{parts:5,chain:3,wide:3})
  // Chains are sent back, unless the planner says why. So is work without a review
  const line=[x('1'),x('2',['1']),x('3',['2']),x('4',['3'])];assert.match(slow(plan(...line),lib),/4 objectives, and its longest chain is 4/);assert.equal(slow(JSON.stringify({chain:'One thing is tuned',objectives:line}),lib),undefined)
  assert.equal(slow(plan(x('1'),x('2',['1']),x('3',['1']),x('4',['1']),x('5',['2','3','4'])),lib),undefined);assert.equal(slow(plan(x('1'),x('2',['1'])),lib),undefined,'two are no chain worth a question')
  assert.match(slow(plan(x('1',[],{team:'Bare'}),x('2')),lib),/needs a role that reviews it.*: 1\./);assert.equal(slow(plan(x('1',[],{team:'Study',tasks:['look']})),lib),undefined)
  const many=n=>plan(...Array.from({length:n},(_,i)=>x(String(i))));assert.equal(read(many(100)).objectives.length,100);assert.throws(()=>read(many(101)),/1–100/);assert.equal(slow(many(25),lib),undefined);assert.match(slow(many(26),lib),/26 objectives\. The owner allows 25/);assert.equal(slow(many(26),lib,40),undefined);assert.match(milestonePrompt(lib,[],'',undefined,40),/1–40 objectives/)
  // One objective alone
  const one=(checkpoint,fast=true,team='Full')=>staffing(JSON.stringify({team,checkpoint,tasks:['a','b','c']}),lib,undefined,[],undefined,undefined,fast).items.map(y=>y.role).join();assert.equal(one(false),'Engineer,Reviewer');assert.equal(one(true),'Engineer,Reviewer,QA');assert.equal(one(false,false),'Engineer,Reviewer,QA');assert.equal(one(false,true,'Bare'),'Engineer,QA')
  assert.equal(suiteBy({items:[E,R],light:true},R),false);assert.equal(suiteBy({items:[E,R]},R),true)
  // One objective that is really several
  assert.deepEqual(grown('{"milestone":true,"why":"Two\\n pages"}'),{planned:false,why:'Two pages'});assert.equal(grown(plan(x('1'))).planned,true)
  for(const s of ['{"team":"Full","tasks":["a"],"milestone":true}','{"milestone":false}','{"objectives":[]}','[]','no JSON',''])assert.equal(grown(s),undefined,s)
  assert.match(teamPrompt(lib,[],'',undefined,true,true),/side by side[\s\S]*"milestone":true/);const big=teamPrompt(lib,[],'',undefined,false,true);assert.match(big,/far too big for one team[\s\S]*"milestone":true[\s\S]*keep it as one/);assert.doesNotMatch(big,/side by side|checkpoint/);assert.match(vetPrompt(unvetted(''),[],{grow:true}),/far too big for one team/);assert.match(vetPrompt(unvetted(''),[],{milestone:true,grown:true}),/has to be worth it/);assert.doesNotMatch(teamPrompt(lib,[],'',undefined,true),/"milestone":true/)
  assert.match(vetPrompt(unvetted(''),[],{fast:true,grow:true}),/can turn it into a milestone/);assert.match(vetPrompt(unvetted(''),[],{milestone:true,grown:true}),/turned one objective into/)
  // What the planner and the plan reviewer are told
  const fast=milestonePrompt(lib,[],'',undefined,true),usual=milestonePrompt(lib);assert.match(fast,/1–25 objectives/);assert.match(fast,/longest chain/);assert.match(fast,/"checkpoint":false/);assert.match(usual,/1–10 objectives/);assert.match(usual,/Do not split only to have more parts/);assert.doesNotMatch(usual,/checkpoint|"chain"/);assert.match(teamPrompt(lib,[],'',undefined,true),/"checkpoint":false/);assert.doesNotMatch(teamPrompt(lib),/checkpoint/)
  assert.match(vetPrompt(unvetted(''),[],{milestone:true,fast:true}),/on purpose/);assert.doesNotMatch(vetPrompt(unvetted(''),[],{milestone:true}),/on purpose/)
}
console.log('PASS checkpoints, chains and what planners are told')

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-speed-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:name==='danger-full-access'?'never':'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode});log(S(s.id),'approval/policy',{policy:mode==='danger-full-access'?'never':'ask'})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,mode:'workspace-write',log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async()=>({}),cancel:async()=>{},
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
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true,chase:true})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id)?.rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n')
  await app.action({op:'project',name:'Racer',cwd});app.db.projects[0].selfcheck=false;await app.action({op:'settings',limit:10});app.db.presets.unshift(...structuredClone(lib).map(t=>({...t,project:null})))
  await assert.rejects(act('fast',null,{on:'yes'}),/how plans are split/);await act('fast',null,{on:true});assert.equal(P().fast,true)
  for(const most of [1,101,2.5,'9'])await assert.rejects(act('fast',null,{on:true,most}),/2–100/);await act('fast',null,{on:true,most:40})
  // A chain comes back to the planner once, the better plan counts
  await act('plan',null,{goal:'Big',selection:claude,milestone:true});const m=by('Big').id;await ticks();assert.match(last(),/finished as early as possible/);assert.match(last(),/1–40 objectives/)
  await turn(m,plan(x('1'),x('2',['1']),x('3',['2']),x('4',['3'])));assert.ok(get(m).live,'asked again');assert.match(last(),/longest chain is 4/);assert.match(get(m).note,/more work side by side/)
  await turn(m,plan(x('A',[],{checkpoint:false}),x('B',[],{checkpoint:false}),x('Z',['A','B'],{checkpoint:true})));assert.equal(get(m).state,'staffing');assert.deepEqual(get(m).proposal.objectives.map(y=>!!y.light),[true,true,false])
  await act('approveMilestone',m,get(m).proposal);await ticks();const a=by('Goal A').id,b=by('Goal B').id,z=by('Goal Z').id
  assert.ok(get(a).live&&get(b).live,'side by side');assert.equal(get(a).light,true);assert.deepEqual(get(a).items.map(y=>y.role),['Engineer','Reviewer']);assert.equal(get(z).items.length,3);assert.match(started.find(y=>y[0]===get(a).live.sid)[1],/a later checkpoint of this milestone does that/)
  put(a,'a1.txt');await turn(a,'Built\nWORK_DONE');assert.equal(get(a).live.role,'Reviewer');assert.match(last(),/a later checkpoint of this milestone does that/);await turn(a,'Wrong\nCHANGES_NEEDED');assert.equal(get(a).live.role,'Engineer','a review still sends it back');put(a,'a2.txt');await turn(a,'Fixed\nWORK_DONE');await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'accepted')
  put(b,'b1.txt');await turn(b,'Built\nWORK_DONE');await turn(b,'Good\nWORK_DONE');assert.equal(get(b).state,'accepted');await ticks()
  assert.equal(get(z).live.role,'Engineer');assert.match(last(),/QA does that once/);put(z,'z.txt');await turn(z,'Joined\nWORK_DONE');await turn(z,'Good\nWORK_DONE');assert.equal(get(z).live.role,'QA');assert.match(last(),/You are the one who runs the full test suite/)
  // The planner may keep a chain, and is not asked twice
  await act('plan',null,{goal:'Chain',selection:claude,milestone:true});const c=by('Chain').id,line=plan(x('1'),x('2',['1']),x('3',['2']));await ticks();await turn(c,line);assert.ok(get(c).live);await turn(c,line);assert.equal(get(c).state,'staffing')
  // Planned as one objective, but it is several: the same session plans the milestone
  const two=plan(x('A',[],{goal:'Left page'}),x('B',[],{goal:'Right page'}),x('Z',['A','B'],{goal:'Both pages'})),ask='{"milestone":true,"why":"Two pages that share nothing"}',single=JSON.stringify({team:'Quick',tasks:['build','review']})
  await act('plan',null,{goal:'Pages',selection:claude});const g=by('Pages').id;await ticks();assert.match(last(),/There is one exception/);const sid=get(g).live.sid
  await turn(g,ask);assert.equal(get(g).live?.sid,sid,'the same session goes on');assert.equal(get(g).milestone,true);assert.match(last(),/Yes, make this a milestone[\s\S]*1–40 objectives/);assert.match(get(g).note,/makes this a milestone/)
  await turn(g,two);assert.equal(get(g).state,'staffing');assert.equal(get(g).proposal.objectives.length,3);assert.match(get(g).note,/made this a milestone: Two pages that share nothing\. Review/);assert.equal(get(g).items.length,0)
  // The owner wants it as one after all. The planner is not offered the choice again
  await assert.rejects(act('replan',g,{milestone:true,selection:claude}),/has not started/);await act('replan',g,{milestone:false,selection:claude,feedback:'Keep it small'});assert.equal(get(g).milestone,undefined);await ticks();assert.doesNotMatch(last(),/There is one exception/);assert.match(last(),/asks for this one: Keep it small/)
  await turn(g,single);assert.equal(get(g).state,'staffing');assert.equal(get(g).items.length,2);assert.equal(get(g).proposal,undefined)
  // And the other way round, then it runs like any milestone
  await act('replan',g,{milestone:true,selection:claude});assert.deepEqual([get(g).milestone,get(g).items.length,get(g).from],[true,0,undefined]);await ticks();assert.match(last(),/1–40 objectives/);await turn(g,two);assert.doesNotMatch(get(g).note,/made this a milestone/);await act('approveMilestone',g,get(g).proposal);await ticks()
  assert.ok(by('Left page').live&&by('Right page').live);assert.equal(by('Left page').parent,g);await assert.rejects(act('replan',by('Left page').id,{milestone:true,selection:claude}),/still active/)
  // Objectives given right away count, with a second opinion too
  await act('plan',null,{goal:'Direct',selection:claude,checker:gpt});const d=by('Direct').id;await ticks();await turn(d,two);assert.equal(get(d).milestone,true);assert.equal(get(d).live?.role,'Plan reviewer');assert.match(last(),/turned one objective into this milestone/)
  // Off again: planned as before
  await act('fast',null,{on:false});assert.equal(P().fast,undefined);assert.equal(P().most,40,'kept for the next time');await act('plan',null,{goal:'Usual',selection:claude,milestone:true});const u=by('Usual').id;await ticks();assert.match(last(),/1–10 objectives/);await turn(u,line);assert.equal(get(u).state,'staffing','a chain is fine here');
  // An objective that is far too big becomes a milestone here too, by the usual rules
  await act('plan',null,{goal:'Massive',selection:claude});const w=by('Massive').id;await ticks();assert.match(last(),/far too big for one team/);await turn(w,ask);assert.equal(get(w).milestone,true);assert.match(last(),/Yes, make this a milestone[\s\S]*1–10 objectives/);await turn(w,two);assert.equal(get(w).state,'staffing');assert.equal(get(w).proposal.fast,undefined)
  app.close();console.log('PASS a milestone for speed: asked for a better plan, QA only at the checkpoint')
}finally{Date.now=now;rmSync(temp,{recursive:true,force:true,maxRetries:5})}
process.exit(0)
