import assert from 'node:assert/strict'
import {suiteBy,engine} from '../src/engine/core.js'
import {catalog,unusable} from '../src/quota/quota.js'
import {evidence,prose,demands} from '../src/engine/review.js'
import {slot,slotTool,jobsOf} from '../src/engine/slot.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// Unattended work: 1 starts approved plans, 2 also approves plans, 3 also accepts results.
const upTo=n=>({start:n>0,plans:n>1,teams:false,results:n>2})

// --- The fixed form of a review
const F='```',block=(v,kind='review')=>`${F}${kind}\n${typeof v==='string'?v:JSON.stringify(v)}\n${F}`
const good={commit:'ABCDEF1234',tests:[{name:'unit',result:'passed',detail:42},{name:'smoke',result:'FAILED'},{name:'ui',result:'n/a'}],findings:[{severity:'Critical',title:'Wheel is square',where:'wheel.js:4',detail:'x'},{severity:'major',title:'b'},{title:'c'},'junk']}
const v=evidence('Looked at it.\n'+block(good)+'\nCHANGES_NEEDED')
assert.equal(v.commit,'abcdef1234');assert.deepEqual(v.tests.map(x=>x.result),['pass','fail','skipped']);assert.equal(v.tests[0].detail,'42');assert.deepEqual(v.findings.map(x=>x.severity),['must','should','idea'])
assert.deepEqual(evidence(block({...good,findings:['bug','Requirement','unclear plan','missing test','taste',undefined].map(reason=>({title:'x',reason}))})).findings.map(x=>x.reason),['bug','requirement','plan','proof',undefined,undefined])
assert.equal(prose('Looked at it.\n'+block(good)+'\nCHANGES_NEEDED'),'Looked at it.\nCHANGES_NEEDED')
assert.ok(evidence('```json\n{"commit":"abcdef1","tests":[],"findings":[]}\n```\nWORK_DONE'),'json with the same fields counts');assert.equal(evidence('```json\n{"findings":[]}\n```'),undefined,'other json does not')
for(const x of ['plain\nWORK_DONE',block('{oops')+'\nWORK_DONE',block([1]),block('null')]){assert.equal(evidence(x),undefined);assert.equal(prose(x),x)}
assert.equal(evidence(block({commit:'$(rm)',tests:[],findings:[]})).commit,'');assert.equal(evidence(block({commit:'abcdef1',tests:Array(200).fill({name:'n'}),findings:[]})).tests.length,60)
assert.equal(evidence(block({...good,commit:'1111111'})+'\nThen again:\n'+block({...good,commit:'2222222'})).commit,'2222222','the last one counts')
assert.ok(demands({review:v}));assert.ok(!demands({}))
console.log('PASS evidence form, odd input and plain reports')

// --- Where quota comes from
const soon=new Date(Date.now()+90*3600000).toISOString(),win=(leftPct,more={})=>({window:'7d',leftPct,resetsAt:soon,...more})
const llm={listProviders:()=>[{id:'anthropic'},{id:'paid'}],listModels:async p=>[{id:p+'-big'},{id:p+'-small'}],resolveModelInfo:async()=>({})}
const names=async(ctx,o)=>(await catalog({llm,get:()=>undefined,...ctx},o)).map(x=>x.model+':'+x.left)
const service=(...providers)=>({get:k=>k==='workstreamsQuota'?{read:async()=>({providers})}:undefined})
assert.deepEqual(await names({},{unmetered:true}),['anthropic-big:null','anthropic-small:null','paid-big:null','paid-small:null'],'works without any quota source');assert.deepEqual(await names({}),[])
const read={provider:'anthropic',label:'My plan',measuredMinutesAgo:1,windows:[win(40),win(10,{models:['big']})]}
assert.deepEqual(await names(service(read)),['anthropic-big:10','anthropic-small:40'],'a window can cover some models');assert.deepEqual(await names(service(read),{unmetered:true,allowed:['paid']}),['paid-big:null','paid-small:null'])
assert.deepEqual(await names(service({...read,active:false}),{unmetered:true}),['paid-big:null','paid-small:null'],'an inactive plan is never taken for an unmetered one');assert.deepEqual(await names(service({...read,measuredMinutesAgo:30})),[])
assert.deepEqual(await names({tools:{get:k=>k==='plan_quota'?{execute:async()=>JSON.stringify({providers:[read]})}:undefined}}),['anthropic-big:10','anthropic-small:40'],'the tool gives the same');await assert.rejects(catalog({llm,get:()=>({read:async()=>({})})}),/list of providers/)
{
  const ids=['openai','anthropic','credits'],off=(ctx,o)=>unusable({llm,get:()=>undefined,...ctx},ids,{viaTools:x=>x==='credits',...o})
  assert.deepEqual(await off({}),['openai'],'no provider belongs to it');assert.deepEqual(await off(service(read,{provider:'credits',active:false})),['openai','credits']);assert.deepEqual(await off(service({...read,stale:true})),['openai'],'an old reading is not an inactive plan')
  const both={listProviders:()=>[{id:'anthropic'},{id:'codex-runtime'}]};assert.deepEqual(await off({llm:both}),[],'another route of the same subscription');assert.deepEqual(await off({llm:both,...service({provider:'openai',active:false})}),['openai']);assert.deepEqual(await off({llm:both},{allowed:['codex-runtime']}),['anthropic'])
  assert.deepEqual(await off({llm:both,get:()=>({read:async()=>{throw Error('down')}})}),[],'a source that fails hides nothing')
}
console.log('PASS quota from a service, a tool or nowhere')

// --- Test slot: a limit that can change, and more time for whoever asks
{let t=0,max=60;const s=slot({max:()=>max*60000,now:()=>t,store:{},wait:20});assert.match(await s.take('a','A'),/60 minutes/);t=50*60000;assert.match(await s.take('a','A'),/60 more/);t=100*60000;assert.match(await s.take('b','B'),/Not free yet/);max=30;assert.match(await s.take('b','B'),/yours for 30/);s.close()}
// One turn is one run: no more time while others wait, and a new run goes behind everyone who asked before
{let t=0;const min=60000,store={},s=slot({now:()=>t,store,wait:20});await s.take('a','A');t=50*min;assert.match(await s.take('b','B'),/Not free yet/)
  t=55*min;assert.match(await s.take('a','A'),/1 waiting.*5 min left/);assert.match(s.done('a'),/Thanks/)
  assert.match(await s.take('a','A'),/asked before you, and 1 more in front/,'not again while B keeps its place, also when B is busy');assert.match(await s.take('b','B'),/yours/);assert.match(await s.take('a','A'),/B has had it/)
  t=116*min;assert.match(await s.take('c','C'),/yours/,'a newcomer may pass a place that is not waiting');t=177*min;assert.match(await s.take('a','A'),/yours/,'time is up, and a place lapses after ten minutes');s.close()
  // Time runs out for whoever holds it while someone waits
  t=0;const z=slot({now:()=>t,store:{},wait:20});await z.take('a','A');await z.take('b','B');t=59*min;await z.take('b','B');t=61*min;assert.match(await z.take('a','A'),/asked before you/);assert.match(await z.take('b','B'),/yours/);z.close()}
// A command that waited starts as if the call had done it, not as a part of whatever gave the slot back
{const {AsyncLocalStorage}=await import('node:async_hooks'),in_=new AsyncLocalStorage(),seen=[],z=slot({now:()=>0,store:{},wait:20,jobs:{start:async sid=>{seen.push([sid,in_.getStore()]);return 'j'},active:()=>true,list:()=>[]}})
  await z.take('a','A');await in_.run('call',()=>z.run('b','B',{command:'x',description:'d'}));assert.equal(seen.length,0);in_.run('reload',()=>z.done('a'));await 0;assert.deepEqual(seen,[['b','call']]);z.close()}
// More than one at once, changed while it is used, and what an older version left behind
{let n=2;const store={[Symbol.for('workstreams.slot')]:{holder:{sid:'old',name:'Old',at:0},line:[]}},s=slot({now:()=>0,store,count:()=>n,wait:20})
  assert.match(await s.take('a','A'),/yours.*Up to 2 full runs.*run it again alone/);assert.match(await s.take('b','B'),/Old has had it.*A has had it/);n=3;assert.match(await s.take('b','B'),/yours/)
  n=1;s.done('old');s.done('a');assert.match(await s.take('c','C'),/B has had it/,'fewer from now on, but nothing is stopped');const c=s.take('c','C');s.done('b');const last=await c;assert.match(last,/yours/);assert.ok(!/Up to/.test(last));s.close()}
console.log('PASS test slot: limit, extension, fair turns and several at once')

// A run holds the slot exactly as long as its process lives
{
  let t=0,id=0,bad='';const min=60000,live=new Map(),killed=[],told=[],store={},jobs={start:async(sid,x)=>{if(bad)throw Error(bad);live.set('j'+ ++id,sid);return 'j'+id},alive:(sid,j)=>live.get(j)===sid,kill:(sid,j)=>{killed.push(j);live.delete(j)},busy:sid=>[...live.values()].includes(sid),tell:(sid,x)=>told.push([sid,x])}
  const opts={now:()=>t,store,wait:20,max:60*min,jobs},spec={command:'npm test',description:'All tests'},settle=()=>new Promise(r=>setImmediate(r));let s=slot(opts)
  assert.match(await s.run('a','A',spec),/Started as background job j1/);assert.match(await s.run('b','B',spec),/In line: A has had it.*starts by itself/);assert.match(await s.run('b','B',spec),/takes its place/);assert.match(await s.run('c','C',spec),/1 more in front/)
  assert.deepEqual(['a','b','x'].map(s.testing),['running','waiting',undefined]);assert.match(await s.take('a','A'),/until it ends/);assert.match(s.done('a'),/still going.*job_kill j1/)
  s.ended('a');s.ended('b');s.look();assert.equal(live.size,1,'ending the turn changes nothing')
  s.close();s=slot(opts);live.delete('j1');assert.equal(s.testing('a'),'running');s.look();await settle();assert.equal(live.get('j2'),'b','the next one starts after the end, also after a reload');assert.equal(s.testing('a'),'over');s.ended('a');assert.equal(s.testing('a'),undefined,'it was woken')
  // Too long, but only when somebody waits
  t=59*min;s.look();assert.equal(killed.length,0);t=61*min;s.look();assert.deepEqual(killed,['j2']);s.look();await settle();assert.equal(live.get('j3'),'c');t=300*min;s.look();assert.equal(killed.length,1)
  // Cannot start: whoever waits is told and the next one goes on
  await s.run('d','D',spec);await s.run('e','E',spec);bad='no shell';live.delete('j3');s.look();await settle();await settle();assert.deepEqual(told.map(x=>x[0]),['d','e']);assert.match(told[0][1],/All tests.*no shell/);await assert.rejects(s.run('d','D',spec),/no shell/);bad=''
  // Leaving the line, and being stopped
  await s.run('a','A',spec);await s.run('b','B',spec);assert.match(s.done('b'),/out of the line/);await s.run('b','B',spec);s.ended('b',true);assert.equal(s.testing('b'),undefined);s.drop('a');s.look();assert.equal(killed.length,2);assert.equal(s.testing('b'),undefined)
  // Taken by hand: used for a run, and given back when nothing runs while others wait
  s.ended('a');assert.match(await s.take('a','A'),/yours/);await s.run('b','B',spec);assert.match(await s.run('a','A',spec),/Started/,'its own slot');live.clear();s.look();await settle();assert.equal(s.testing('b'),'running');live.clear();s.look()
  assert.match(await s.take('c','C'),/yours/);live.set('x','c');await s.run('a','A',spec);t+=20*min;s.look();assert.equal(s.testing('a'),'waiting');live.delete('x');t+=4*min;s.look();assert.equal(s.testing('a'),'waiting');t+=2*min;s.look();assert.equal(s.testing('a'),'running');s.close()
  // The tool, and DSH's answer
  // Only QA runs full suites, or else the last role. Others are turned away, unless the suite itself is their job
  {
    const E={role:'Engineer',scope:'workspace edits'},R={role:'Reviewer',scope:'read only'},Q={role:'QA',scope:'read only'},I={role:'Integrator',scope:'workspace edits',merge:{}},who=(...items)=>items.map(x=>suiteBy({items},x))
    assert.deepEqual(who(E,R,Q),[false,false,true]);assert.deepEqual(who(E,R),[false,true]);assert.deepEqual(who(E,{...Q,scope:'workspace edits'},R),[false,true,false],'QA may have rights to write temporary files');assert.deepEqual(who(E),[true]);assert.deepEqual(who(E,R,Q,I),[false,false,true,false]);assert.equal(suiteBy({items:[E]},undefined),false)
    // Testers on several computers: one of them has the full suite. A round for small faults counts by itself
    const L={...Q,role:'Laptop tester',on:'far'},M={...Q,on:''},m={at:5,base:'0123456789abcdef'},of=x=>({...x,mend:m});assert.deepEqual(who(E,R,L,M),[false,false,false,true]);assert.deepEqual(who(E,R,M,L),[false,false,true,false]);assert.deepEqual(who(E,L),[false,true],'the only one');assert.deepEqual(who(E,R,L,M,of(E),of(R),of(L),of(M)),[false,false,false,true,false,false,false,true])
    const ran=[],t=slotTool({run:(...a)=>ran.push(a)&&'ok',take:()=>'yours',done:()=>'free'},()=>'N',s=>s.id==='qa'),as=(id,x)=>t.execute(x,{agent:{session:{id}}})
    assert.match(await as('e',{op:'run',command:'x'}),/^Not started\. .*not your job/);assert.match(await as('e',{op:'take',why:' '}),/^Not started/);assert.equal(ran.length,0);assert.equal(await as('e',{op:'done'}),'free');assert.equal(await as('e',{op:'run',command:'x',why:'I repair the suite'}),'ok');assert.equal(await as('qa',{op:'run',command:'x'}),'ok')
  }
  const tool=slotTool({run:(...a)=>a},()=>'N');await assert.rejects(tool.execute({op:'run'},{agent:{session:{id:'q'}}}),/needs the command/);assert.deepEqual((await tool.execute({op:'run',command:'x'},{agent:{session:{id:'q'}}}))[2],{command:'x',description:'Full test run'})
  let said='started background job pwsh-12ab',got;const real=jobsOf({get:()=>({get:()=>({status:'running'}),list:()=>[{owner:'q',status:'completed'}]}),agents:{get:()=>({})},tools:{execute:async x=>{got=x;return {results:[{message:{content:[{type:'text',text:said}]}}]}}}});assert.equal(await real.start('q',spec),'pwsh-12ab');assert.equal(JSON.parse(got.calls[0].arguments).run_in_background,true);assert.ok(real.alive('q','x')&&!real.busy('q'));said='denied by policy';await assert.rejects(real.start('q',spec),/denied by policy/)
  console.log('PASS a test run holds the slot from its start to its end')
}

// --- In the engine, against real Git worktrees and two subscriptions
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-evidence-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},left={anthropic:90,openai:90}
const sessions=new Map(),started=[];let app,n=0,access=async()=>true,source=true
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>source&&k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,mode:'workspace-write',log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async()=>({}),cancel:async()=>{},
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:[],queue:S(sessionId).box||[]}),
    prompt:async a=>{const s=S(a.sessionId);if(a.mode==='steer'){if(s.deaf)throw Error('busy');(s.box??=[]).push({rpcId:a.requestId,placement:'steering',text:a.content[0].text});s.running=true;return}started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
    events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:[]},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
  }}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd);const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  const open=()=>{app=engine(ctx,file,trees,{access:p=>access(p)})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],crew=(a,b)=>[{role:'Engineer',mandate:'Build',scope:'workspace edits',selection:a},{role:'Reviewer',mandate:'Check',scope:'read only',selection:b}]
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:3})
  assert.ok(!(await app.route()).some(x=>x.provider==='paid'),'a provider without quota data is left out once a source exists')
  source=false;assert.deepEqual(await app.route(),[],'also when that source is gone');source=true
  const team=(goal,a=claude,b=gpt,more=[])=>act('plan',null,{goal,selection:a}).then(async()=>{const id=by(goal).id;await ticks();await turn(id,'{}');await act('approve',id,{items:[...crew(a,b),...more].map(x=>({...x,task:'do it'})),preset:''});await ticks();return id})

  const a=await team('One');assert.doesNotMatch(last(),/```review/,'only reviewers get the form')
  writeFileSync(join(get(a).tree.cwd,'a.txt'),'b\n');await turn(a,'Built\nWORK_DONE');const head=git(get(a).tree.cwd,'rev-parse','HEAD')
  assert.equal(get(a).live.role,'Reviewer');assert.equal(get(a).live.target,head);assert.match(last(),/```review\n\{"commit"/);assert.match(last(),/after any evidence block: a line OWNER DECISION/)
  // Passed, although it lists something that must change: the finding counts
  await turn(a,`Fine\n${block({commit:head.slice(0,12),tests:[{name:'unit',result:'pass'}],findings:[{severity:'must',title:'No brakes',where:'a.txt:1',detail:'none'}]})}\nWORK_DONE`)
  assert.equal(get(a).live.role,'Engineer');assert.match(last(),/No brakes/);assert.match(get(a).history.at(-2).note,/asked for changes/);assert.equal(get(a).runs.at(-2).review.commit,head.slice(0,12))
  writeFileSync(join(get(a).tree.cwd,'a.txt'),'c\n');await turn(a,'Fixed\nWORK_DONE');await turn(a,`OWNER DECISION is not here\n${block({commit:'1234567',tests:[],findings:[]})}\nOWNER DECISION\nRed or blue?\n- A (recommended): Red\n- B: Blue\nBLOCKED`)
  assert.equal(get(a).state,'blocked');assert.match(get(a).asks.question,/^Red or blue\?/);await assert.rejects(act('decide',a,{then:'retry',text:'',picks:[2]}),/question changed/)
  await act('decide',a,{then:'retry',text:'Dark',picks:[1]});assert.equal(get(a).decisions.at(-1).text,'Option B: Blue\n\nDark');await ticks();await turn(a,'Good, in plain text\nWORK_DONE');assert.equal(get(a).state,'verification','a plain report still counts');assert.equal(get(a).runs.at(-1).review,undefined)
  console.log('PASS review evidence in the engine, contradictions and plain reports')

  // --- Messages to a session that works
  {
    const m=await team('Mail'),r=()=>get(m).live,sid=r().sid;await assert.rejects(act('message',m,{sid,text:' '}),/Write a message/);await assert.rejects(act('message',m,{sid:'other',text:'Hi'}),/has ended meanwhile/)
    await act('message',m,{sid,text:'Drop the speed test'});assert.equal(S(sid).box.length,1);assert.match(S(sid).box[0].text,/^Message from the owner while you work[\s\S]*Drop the speed test$/);assert.ok(r().mail[0].sent)
    await ticks();assert.ok(!r().mail[0].read,'it waits for the next step');S(sid).box=[];await ticks();assert.ok(r().mail[0].read);assert.equal(get(m).state,'running')
    // Not through at once: it is sent again, one time
    S(sid).deaf=true;const [file]=[app.attach('plan.txt',Buffer.from('x'))];await act('message',m,{sid,text:'',files:[file]});assert.ok(!r().mail[1].sent);S(sid).deaf=false;await ticks();assert.equal(S(sid).box.length,1);assert.match(S(sid).box[0].text,/See the attached files\.\n\nFiles from the owner[\s\S]*plan\.txt \(/);S(sid).box=[]
    // It ended its turn just before: the message wakes it, and its new report counts
    S(sid).running=false;log(S(sid),'turn/end',{reason:{kind:'completed'}});await act('message',m,{sid,text:'One more thing'});assert.ok(S(sid).running);await ticks();assert.equal(r().sid,sid);S(sid).box=[]
    writeFileSync(join(get(m).tree.cwd,'m.txt'),'m\n');await turn(m,'Built\nOWNER DECISION\nRed?\nWORK_DONE');assert.equal(r().role,'Reviewer');assert.match(last(),/Owner decisions[\s\S]*\(to Engineer while it worked\) Drop the speed test/)
    assert.equal(get(m).open?.length,1,'a message does not answer a question of the same session');await act('reply',m,{sid,text:'Red'});await turn(m,'ok\nWORK_DONE');assert.equal(get(m).state,'verification')
    console.log('PASS messages to a working session, with files, and for the later steps')
  }

  // --- Quota kept for reviews
  await assert.rejects(app.action({op:'settings',each:3,free:{key:'openai',keep:20},reserve:{key:'openai',keep:95}}),/0–90/);assert.deepEqual([app.db.each,app.db.floors?.openai],[undefined,undefined],'a part that is refused leaves the others as they were');await app.action({op:'settings',reserve:{key:'openai',keep:30}});left.openai=25
  await act('plan',null,{goal:'Two',selection:gpt});const b=by('Two').id;await ticks();assert.equal(get(b).state,'queued');assert.match(get(b).note,/25% left, and a new session needs more than 30%\. Of that, 30% is kept for reviews/)
  const c=await team('Three',claude,gpt,[{role:'QA',mandate:'Test',scope:'workspace edits',selection:gpt}]);writeFileSync(join(get(c).tree.cwd,'b.txt'),'b\n');await turn(c,'Built\nWORK_DONE');assert.equal(get(c).live.role,'Reviewer','a review may use what is kept');await turn(c,'ok\nWORK_DONE');assert.equal(get(c).live?.role,'QA','QA too, also with rights to write');await turn(c,'ok\nWORK_DONE')
  await app.action({op:'settings',reserve:{key:'openai/astra',keep:20}});await app.action({op:'settings',reserve:{key:'openai',keep:0}});assert.deepEqual(app.db.reserves,{'openai/astra':20});await ticks();assert.ok(get(b).live,'the lower limit for one model applies')
  await turn(b,'{}');await act('hold',b).catch(()=>{});await act('delete',b).catch(()=>{});await act('preview',b);await act('delete',b)
  await act('accept',a,{merge:true});await act('accept',c,{merge:true})
  console.log('PASS quota kept for reviews, per subscription and per model')

  // --- Work that waits for a model does not hold up work for another one
  await app.action({op:'settings',reserve:{key:'openai/astra',keep:0}});await app.action({op:'savePreset',name:'Feature team',roles:crew(claude,gpt)})
  for(const goal of ['Oldest','Middle','Newest']){await act('backlog',null,{goal});ahead+=1000}
  await act('after',by('Newest').id,{after:[by('Middle').id]});await act('auto',null,{...upTo(3),at:1});await ticks()
  const [o1,o2,o3]=['Oldest','Middle','Newest'].map(x=>by(x).id);assert.ok(get(o1).live);assert.equal(get(o2).state,'backlog','one at a time')
  const plan=JSON.stringify({team:'Feature team',tasks:['do','check']});await turn(o1,plan);assert.equal(get(o1).live.role,'Engineer')
  left.openai=3;writeFileSync(join(get(o1).tree.cwd,'c.txt'),'1\n');await turn(o1,'Built\nWORK_DONE')
  assert.equal(get(o1).state,'queued');assert.match(get(o1).note,/\d% left, and a new session needs more than/);assert.ok(get(o2).live,'the next item starts while the review waits for its model');assert.equal(get(o3).state,'backlog','an unmet prerequisite still holds')
  await turn(o2,plan);assert.equal(get(o2).live.role,'Engineer');left.openai=80;await ticks();assert.equal(get(o1).live.role,'Reviewer','the review goes on once there is quota')
  // Nothing can start: say which model is missing
  left.anthropic=left.openai=3;await turn(o1,'ok\nWORK_DONE');writeFileSync(join(get(o2).tree.cwd,'d.txt'),'1\n');await turn(o2,'Built\nWORK_DONE');await act('hold',o3,{on:false}).catch(()=>{});await act('after',o3,{after:[]});await ticks()
  assert.equal(get(o3).state,'backlog');assert.match(P().pilot,/until opus has more quota/);left.anthropic=left.openai=90;await ticks()
  assert.ok(get(o2).live);assert.equal(get(o3).state,'backlog','with quota back, only one at a time again');await turn(o2,'ok\nWORK_DONE')
  console.log('PASS work without quota does not block other work')

  // --- A folder DSH cannot work in
  for(let i=0;i<6&&!get(o3).live;i++)await ticks();await turn(o3,plan);assert.equal(get(o3).live.role,'Engineer')
  access=async()=>false;app.close();open();writeFileSync(join(get(o3).tree.cwd,'e.txt'),'1\n');await turn(o3,'Built\nWORK_DONE')
  assert.equal(get(o3).state,'queued');assert.match(get(o3).note,/full control/);assert.equal(app.db.denied.path,trees);assert.match(app.db.denied.fix,/^icacls ".*" \/grant ".*:\(OI\)\(CI\)F"$/)
  access=async()=>true;await app.action({op:'settings',recheck:true});assert.equal(app.db.denied,undefined);await ticks();assert.equal(get(o3).live.role,'Reviewer','it goes on by itself')
  console.log('PASS worktree folder without the needed permissions')

  // --- A board from before these settings
  assert.equal(JSON.parse(readFileSync(file,'utf8')).metered!==undefined,true,'a new board is never taken for an old one after a restart')
  app.close();const old=JSON.parse(readFileSync(file,'utf8'));for(const k of ['metered','providers','unmetered'])delete old[k];writeFileSync(file,JSON.stringify(old));open()
  assert.deepEqual(app.db.providers.toSorted(),['anthropic','codex-runtime','openai']);assert.equal((await app.supply()).unmetered,false)
  await assert.rejects(app.action({op:'settings',providers:[]}),/at least one/);await app.action({op:'settings',providers:null,unmetered:true});assert.ok((await app.route()).some(x=>x.model==='pricey'&&x.left===null))
  console.log('PASS older boards keep their providers')
}finally{Date.now=now;app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5})}
