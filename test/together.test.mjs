import {engine} from '../src/engine/core.js'
import {hub} from '../src/machines/hub.js'
import {worker} from '../src/machines/worker.js'
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dsh,vault} from './dsh.mjs'
import {approved,milestonePrompt} from '../src/engine/milestone.js'
import {facing} from '../src/engine/together.js'
import {readFileSync} from 'node:fs'

// Tests on two computers at the same time: they start together, nobody goes on before both have reported, and nothing they change counts.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-together-')),cwd=join(temp,'repo')
const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
const sleep=ms=>new Promise(go=>setTimeout(go,ms))
const here=dsh('m',cwd,{anthropic:'opus',openai:'astra'}),there=dsh('w',join(temp,'away'),{},'danger-full-access'),mainDir=join(temp,'main'),farDir=join(temp,'far'),logs=join(temp,'farlogs');for(const d of [mainDir,farDir,logs])mkdirSync(d)
const mainVault=vault(),farVault=vault(),asks=new Map(),farAsks=new Map(),file=join(mainDir,'board.json');let app,hosts,far
const openMain=()=>{
  hosts=hub({ctx:here.ctx,dir:mainDir,db:()=>app.db,save:()=>app.save(),version:'1',secrets:mainVault,prompts:()=>asks,sha:async()=>'c'.repeat(64),over:(a,b)=>app.over(a,b),network:()=>['127.0.0.1'],every:700,bind:'127.0.0.1'})
  app=engine(here.ctx,file,join(temp,'trees'),{access:async()=>true,hosts})
}
const kit={list:()=>[],jobs:()=>[],refresh:async()=>{},forget(){},install(){}}
const openFar=()=>{far=worker(there.ctx,{kit,dir:farDir,home:()=>join(temp,'fartrees'),version:'1',secrets:farVault,prompts:()=>farAsks,sessions:logs,step:20,look:20,tests:{most:()=>1,of(){},job(){},stop(){},quiet(){}}})}
const P=()=>app.db.projects[0],by=t=>P().objectives.find(x=>x.goal.startsWith(t)),act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?P().objectives.find(x=>x.id===id).rev||0:0,...data})
const tick=async(k=1)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick();await sleep(5)}}
const till=async(f,what,ms=60000)=>{const end=performance.now()+ms;while(!await f()){if(performance.now()>end)throw Error('Never: '+what+' '+JSON.stringify(P()?.objectives.map(o=>[o.goal,o.index,o.state,o.note,o.live?.sid,o.twins?.map(t=>[t.index,t.state,t.note,t.live?.sid])])));if(P()?.objectives.length)await tick();await sleep(15)}}
const say=(d,sid,text)=>{const s=d.S(sid);d.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});d.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}
const told=(d,sid)=>d.started.filter(x=>x[0]===sid).map(x=>x[1]).join('\n'),F='```'
const review=(pass,title)=>F+'review\n'+JSON.stringify({findings:pass?[]:[{severity:'must',title,where:'b.txt',why:'It fails',detail:'Seen here'}]})+'\n'+F+'\n'+(pass?'WORK_DONE':'CHANGES_NEEDED')
const roles=[{role:'Engineer',job:'Engineer',kind:'make',mandate:'Build',scope:'workspace edits',selection:claude},{role:'QA',job:'QA',kind:'test',mandate:'Test',scope:'workspace edits',selection:gpt},{role:'Laptop tester',job:'QA',kind:'test',mandate:'Test',scope:'workspace edits',selection:gpt}]
const main=()=>hosts.name(''),plan=()=>JSON.stringify({team:'Trio',tasks:['Build it','Run all tests','Run all tests'],places:['',main(),'Laptop'],together:true})
{const own=s=>s.replace(/\s+/g,''),page=readFileSync(new URL('../src/client.js',import.meta.url),'utf8');assert.ok(own(page).includes(own(facing.toString())),'the page has the same function')}
// In a milestone each objective says it for itself.
{const team={name:'Trio',roles:roles.map(r=>({...r,tools:'',count:1}))},one=(id,more)=>({id,goal:'Part '+id,after:[],team:'Trio',tasks:['a','b','c'],places:[null,'','m2'],...more}),plan1=approved({teams:[team],objectives:[one('A',{together:true}),one('B')]}).objectives
  assert.deepEqual(plan1.map(x=>x.items.map(y=>!!y.beside)),[[false,false,true],[false,false,false]]);assert.match(milestonePrompt([team],[],'This PC (the main computer): x; Laptop: y',undefined,0,0,true),/"places" and "together" belong into each objective/);assert.doesNotMatch(milestonePrompt([team],[],'This PC (the main computer): x; Laptop: y',undefined,0,0),/"together"/)}
try{
  mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  openMain();await hosts.begun;openFar();app.db.network={port:0}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'savePreset',name:'Trio',roles});await app.action({op:'settings',limit:2})
  await hosts.action({op:'machineAdd'});await far.join(hosts.view().pair.code);app.db.network.port=hosts.port();await till(()=>hosts.view().list[0]?.on,'connected');const m=app.db.machines[0];await hosts.action({op:'machineEdit',id:m.id,name:'Laptop',projects:null})
  await assert.rejects(act('together',null,{on:1}),/on or off/);await act('together',null,{on:true})

  await act('plan',null,{goal:'Boat',selection:claude});const o=()=>by('Boat');await till(()=>o().live,'planner')
  if(o().live.host){say(there,o().live.sid,plan())}else{assert.match(told(here,o().live.sid),/tests on several computers run at the same time/);say(here,o().live.sid,plan())}
  await till(()=>o().state==='staffing','plan');assert.deepEqual(o().items.map(x=>[x.role,x.on,x.beside]),[['Engineer',undefined,undefined],['QA','',undefined],['Laptop tester',m.id,true]])
  // The Engineer stays here, so that its files are easy to write.
  await act('approve',o().id,{items:o().items.map((x,i)=>i?x:{...x,on:''}),preset:''});await till(()=>o().live?.role==='Engineer','engineer');assert.equal(o().twins,undefined)
  const tree=o().tree.cwd;writeFileSync(join(tree,'b.txt'),'one\n');say(here,o().live.sid,'Built.\nWORK_DONE')
  const both=()=>o().live&&o().twins?.[0]?.live;await till(both,'both tests')
  let q=o().live,l=o().twins[0].live;assert.deepEqual([q.role,q.host,l.role,l.host],['QA',undefined,'Laptop tester',m.id]);assert.equal(q.target,l.target);assert.equal(git(l.cwd,'rev-parse','HEAD'),git(tree,'rev-parse','HEAD'))
  await till(()=>told(there,l.sid),'its assignment');assert.match(told(here,q.sid),/this version is also tested by Laptop tester on Laptop/);assert.ok(told(there,l.sid).includes('this version is also tested by QA on '+main()));for(const x of [told(here,q.sid),told(there,l.sid)])assert.match(x,/You are the one who runs the full test suite/)
  console.log('PASS two tests start together on the same version, each on its own computer')

  // Stopped at once, and on again.
  await act('pause',o().id,{now:true});await till(()=>!here.S(q.sid).running&&!there.S(l.sid).running&&q.rested&&l.rested,'both stop');await tick(2);assert.equal(o().live.sid,q.sid)
  await act('unpause',o().id);await till(()=>here.S(q.sid).running&&there.S(l.sid).running,'both go on');assert.equal(o().state,'running')
  // Messages reach the one that is meant.
  await act('message',o().id,{sid:l.sid,text:'Mind the fan'});await till(()=>/Mind the fan/.test(told(there,l.sid)),'message');assert.doesNotMatch(told(here,q.sid),/Mind the fan/)

  // The first one finds a fault. Nobody starts before the other has reported, also after a restart.
  writeFileSync(join(tree,'c.txt'),'trash\n');writeFileSync(join(tree,'b.txt'),'changed\n');say(here,q.sid,'Too slow at 30 fps. '+review(false,'Too slow'));await till(()=>/^QA is done on .*Waiting for Laptop tester on Laptop\.$/.test(o().note),'waits');await tick(5)
  assert.equal(o().state,'running');assert.equal(o().live,null);assert.equal(o().index,1);assert.equal(existsSync(join(tree,'c.txt')),false,'what a test changed is put aside');assert.equal(git(tree,'status','--porcelain'),'');assert.equal(git(tree,'show',o().runs.at(-1).aside.head+':c.txt'),'trash')
  const saved=JSON.stringify(app.db);assert.equal(JSON.parse(saved).projects[0].objectives[0].twins[0].runs.length,1,'only its own sessions are saved with it')
  app.close();hosts.close();openMain();await hosts.begun;await till(()=>hosts.view().list[0]?.on,'connected again');assert.equal(JSON.stringify(app.db.projects),JSON.stringify(JSON.parse(saved).projects));await tick(3);assert.equal(o().state,'running');assert.equal(o().runs.filter(r=>r.role==='Engineer').length,1)
  assert.equal(o().twins[0].tree,o().tree)
  l=o().twins[0].live;writeFileSync(join(l.cwd,'d.txt'),'trash\n');writeFileSync(join(l.cwd,'.scratch','keep','fps.log'),'30');await sleep(50);writeFileSync(join(tree,'.scratch','keep','fps.log'),'60');say(there,l.sid,'Crashes on the small GPU. '+review(false,'Out of memory'))
  await till(()=>o().live?.role==='Engineer','the fix round');assert.equal(o().twins,undefined);const fix=told(o().live.host?there:here,o().live.sid)
  for(const x of [/Too slow/,/Out of memory/,/Laptop/])assert.match(fix,x);{const keep=join(tree,'.scratch','keep');assert.deepEqual([readFileSync(join(keep,'fps.log'),'utf8'),readFileSync(join(keep,'from Laptop','fps.log'),'utf8')],['60','30'],'both files are there')}assert.equal(existsSync(join(tree,'d.txt')),false);assert.deepEqual(o().items.map(x=>[x.role,x.round||1,!!x.beside,x.result]),[['Engineer',1,false,'done'],['QA',1,false,'returned'],['Laptop tester',1,true,'returned'],['Engineer',2,false,undefined],['QA',2,false,undefined],['Laptop tester',2,true,undefined]].map((x,i)=>i?x:[...x.slice(0,3),o().items[0].result]))
  assert.deepEqual(o().runs.map(r=>r.index),[-1,0,1,2,3]);console.log('PASS the next step waits for both and gets both reports')

  // After the fix both test again. One passes and one asks: the owner decides, and only once.
  writeFileSync(join(tree,'b.txt'),'two\n');say(o().live.host?there:here,o().live.sid,'Fixed.\nWORK_DONE');await till(both,'both again');q=o().live;l=o().twins[0].live
  say(there,l.sid,'It runs at 60 fps. '+review(true));await till(()=>o().twins[0].state==='done','the laptop is first');await tick(3);assert.equal(o().live.sid,q.sid)
  say(here,q.sid,'OWNER DECISION\nIs 59 fps enough?\n- A (recommended): yes\n- B: no\nBLOCKED');await till(()=>o().state==='blocked','asks');assert.match(o().asks.question,/59 fps/);assert.equal(o().asks.role,'QA');assert.deepEqual(o().items.slice(4).map(x=>x.role),['Laptop tester','QA'])
  await act('decide',o().id,{then:'retry',text:'Yes',sid:o().asks.sid,selection:gpt});await till(()=>o().live?.role==='QA','tests again with the answer');assert.equal(o().twins,undefined);assert.equal(o().live.apart,undefined);say(o().live.host?there:here,o().live.sid,'Fine. '+review(true));await till(()=>o().state==='verification','finished');console.log('PASS a question of one test is asked when all have reported')

  // Stopped and continued: both start anew. What one of them already reported stays.
  await act('plan',null,{goal:'Kite',selection:claude});const k=()=>by('Kite');await till(()=>k().live,'planner 3');say(k().live.host?there:here,k().live.sid,plan());await till(()=>k().state==='staffing','plan 3')
  await act('approve',k().id,{items:k().items.map((x,i)=>i?x:{...x,on:''}),preset:''});await till(()=>k().live?.role==='Engineer','engineer 3');writeFileSync(join(k().tree.cwd,'k.txt'),'one\n');say(here,k().live.sid,'Built.\nWORK_DONE')
  const two=()=>k().live&&k().twins?.[0]?.live;await till(two,'both 3');await act('cancel',k().id);await till(()=>k().state==='blocked'&&k().twins[0].state==='blocked','both stopped');await tick(3);assert.ok(!k().live&&!k().twins[0].live)
  await act('resume',k().id,{selection:gpt});await till(two,'both anew');say(here,k().live.sid,'Fine. '+review(true));await till(()=>/Waiting for/.test(k().note),'one reported');await act('cancel',k().id);await till(()=>k().state==='blocked','stopped again');assert.match(k().note,/^Stopped/);const kept=k().runs.at(-1).sid
  await act('resume',k().id,{selection:gpt});await till(()=>k().twins[0].live,'only the laptop');assert.equal(k().live,null);assert.equal(k().runs.at(-1).sid,kept);say(there,k().twins[0].live.sid,'Fine. '+review(true));await till(()=>k().state==='verification','finished 3');assert.equal(k().twins,undefined)
  assert.deepEqual(k().runs.filter(r=>r.passed).map(r=>r.role),['Engineer','QA','Laptop tester']);console.log('PASS stopping and continuing keeps what was reported')

  // The laptop is off: the step waits, until the owner goes on without it.
  await act('plan',null,{goal:'Car',selection:claude});const c=()=>by('Car');await till(()=>c().live,'planner 2');say(c().live.host?there:here,c().live.sid,plan());await till(()=>c().state==='staffing','plan 2')
  await act('approve',c().id,{items:c().items.map((x,i)=>i?x:{...x,on:''}),preset:''});await till(()=>c().live?.role==='Engineer','engineer 2');far.close();await till(()=>!hosts.view().list[0].on,'off')
  writeFileSync(join(c().tree.cwd,'e.txt'),'one\n');say(here,c().live.sid,'Built.\nWORK_DONE');await till(()=>c().live?.role==='QA'&&/Laptop/.test(c().twins?.[0]?.note),'one waits');say(here,c().live.sid,'Fine. '+review(true));await till(()=>/Waiting for Laptop tester on Laptop/.test(c().note),'waits for the laptop');await tick(5);assert.equal(c().state,'running')
  await assert.rejects(act('without',c().id,{index:1,role:'QA'}),/not open any more/);await act('without',c().id,{index:2,role:'Laptop tester'});await till(()=>c().state==='verification','goes on')
  assert.deepEqual(c().items.map(x=>x.role),['Engineer','QA']);assert.match(c().decisions.at(-1).text,/without the test of Laptop tester on Laptop/);assert.equal(c().runs.at(-1).passed,true);console.log('PASS the owner can go on without a computer that is off')
}finally{app?.close();hosts?.close();far?.close();Date.now=now;await sleep(300);try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{ /* Windows may still hold a file. */ }}
process.exit(process.exitCode??0)
