import {engine} from '../src/engine/core.js'
import {hub} from '../src/machines/hub.js'
import {worker} from '../src/machines/worker.js'
import {tap,speaks,fits} from '../src/machines/wire.js'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,existsSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Two computers on one: each has a DSH of its own (made up), real Git folders and a real connection between them.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-machines-')),cwd=join(temp,'repo')
const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
const sleep=ms=>new Promise(go=>setTimeout(go,ms)),until=async(f,what,ms=120000)=>{const end=performance.now()+ms;while(!await f()){if(performance.now()>end)throw Error('Never: '+what+' '+JSON.stringify(app.db.projects[0]?.objectives.map(o=>[o.goal,o.state,o.note,o.live?.host]))+JSON.stringify(hosts.view()).slice(0,900)+' '+JSON.stringify(far?.view()));await sleep(20)}}
// fresh: the permissions that new chats start with in this DSH.
function dsh(letter,home,models,fresh='workspace-write'){
  const asks=mode=>mode==='danger-full-access'?'never':'ask'
  const sessions=new Map(),started=[],cancelled=[],asked=[],lent=new Map();let n=0,answer=async function*(){yield {type:'text-delta',index:0,text:'Hi'};yield {type:'finish',reason:{kind:'stop'}}};const S=id=>{const s=sessions.get(id);if(!s){const e=Error('unknown');e.code='session/not-found';throw e}return s},log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
  const soon=new Date(now()+90*3600000).toISOString(),st=s=>({cursor:s.log.length-1,running:!!s.running,pendingInput:s.asks??[],queue:[]})
  return {asked,lent,saved:[],answer(f){answer=f},start(mode){fresh=mode},sessions,started,cancelled,S,log,ctx:{
    tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:['anthropic','openai'].map(provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:soon}]}))})}:undefined},
    llm:{listProviders:()=>Object.keys(models).map(id=>({id})),listModels:async p=>[{id:models[p]}],resolveModelInfo:async(provider,id)=>({provider,id,name:id.toUpperCase(),reasoning:{efforts:[{id:'high',name:'High'}]}}),fileRequestText:x=>'at '+x.name,stream(o){asked.push(o);return answer(o)},
      registerAdapter(routes,a){const set=list=>{lent.clear();for(const r of list){assert.equal(a.providerInfo(r).id,r);lent.set(r,a)}};set(routes);return Object.assign(()=>lent.clear(),{replace:set})}},
    get:k=>k==='attachments'?{imageHostPath:x=>x.file,saveImage:async x=>({attachmentId:'here:'+x.data,mediaType:x.mediaType})}:undefined,
    workspaceRegistry:{create:async path=>{assert(existsSync(path));return {id:path}},archiveSession:async()=>{}},
    workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
    agents:{get:id=>sessions.has(id)?{session:{id,header:{cwd:home}},model:{select(m){S(id).model=m}}}:undefined},
    permissionPresets:{resolve:name=>({sandbox:name,approval:asks(name)}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode});log(S(s.id),'approval/policy',{policy:asks(mode)})}},
    sessionController:{
      create:async()=>{const sessionId=letter+n++,s={cwd:home,mode:fresh,log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:asks(fresh)});return {sessionId}},
      resolveAgent:async()=>({}),cancel:async({sessionId})=>{cancelled.push(sessionId);const s=S(sessionId);if(s.running){log(s,'turn/end',{reason:{kind:'aborted'}});s.running=false}},
      state:async({sessionId})=>st(S(sessionId)),
      prompt:async a=>{const s=S(a.sessionId);if((s.seen??=new Set()).has(a.requestId))return;s.seen.add(a.requestId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
      events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
      projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
      wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:st(s),reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
    }}}
}
const vault=()=>{let v;return {get:async()=>v,set:async x=>{v=x},unset:async()=>{v=undefined}}}
const here=dsh('m',cwd,{anthropic:'opus',openai:'astra'}),there=dsh('w',join(temp,'away'),{},'danger-full-access'),mainDir=join(temp,'main'),farDir=join(temp,'far'),farHome=join(temp,'fartrees'),farLogs=join(temp,'farlogs');for(const d of [mainDir,farDir,farLogs])mkdirSync(d)
const mainVault=vault(),farVault=vault(),mainAsks=new Map(),farAsks=new Map(),file=join(mainDir,'board.json');let app,hosts,far,stopped=[],running
const openMain=()=>{
  hosts=hub({ctx:here.ctx,dir:mainDir,db:()=>app.db,save:()=>app.save(),version:'1',secrets:mainVault,prompts:()=>mainAsks,sha:async()=>'c'.repeat(64),over:(a,b)=>app.over(a,b),network:()=>['127.0.0.1'],every:700,bind:'127.0.0.1'})
  app=engine(here.ctx,file,join(temp,'trees'),{access:async()=>true,hosts})
}
const box={had:[],failed:[],list:()=>box.had,jobs:()=>box.failed,refresh:async()=>{},forget:x=>{box.failed=box.failed.filter(j=>j.need!==x);far.tell()},install(needs){if(!box.works){box.failed=needs.map(need=>({need,state:'failed',why:'Broken'}));return far.tell()}box.had=[{name:'blender',version:'5.2.1',at:'/tools/blender-5.2.1/blender',own:true}];far.tell()}}
const openFar=(more={})=>{far=worker(there.ctx,{kit:box,dir:farDir,home:()=>farHome,version:'2',secrets:farVault,prompts:()=>farAsks,sessions:farLogs,step:20,look:20,tests:{most:()=>3,of:()=>running,job:()=>undefined,stop:s=>stopped.push(s),quiet:s=>stopped.push(s)},...more})}
const P=()=>app.db.projects[0],by=t=>P().objectives.find(x=>x.goal.startsWith(t)),act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?P().objectives.find(x=>x.id===id).rev||0:0,...data})
const tick=async(k=1)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick();await sleep(5)}},till=(f,what)=>until(async()=>{await tick();return f()},what)
const F='```',plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),pair={name:'Pair',roles:[{role:'Engineer',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',selection:gpt}]}
const say=(d,sid,text)=>{const s=d.S(sid);d.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});d.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}
// The form of everything the two say: names and kinds of values, without the values. What DSH itself answers, and conversations, are not ours.
const talk=new Set(),kinds=(v,at,out)=>{
  if(v===undefined)return;if(v===null||typeof v!=='object')return void out(at+': '+(v===null?'null':typeof v))
  if(Array.isArray(v)){out(at+': list');for(const x of v)kinds(x,at+'[]',out);return}
  for(const [k,x] of Object.entries(v)){const p=at+'.'+(/^refs\//.test(k)?'(branch)':k);if(/^(call api|flow model) (asks\.args|gets)|^flow model asks\.messages|\.reasoning\.|\.setup\./.test(p))out(p.replace(/(asks\.args|gets).*/,'$1'));else kinds(x,p,out)}
}
tap.heard=(what,said,answer)=>{kinds(said,what+' asks',x=>talk.add(x));kinds(answer,what+' gets',x=>talk.add(x))}
const connected=()=>hosts.view().list[0]?.on
try{
  mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  openMain();await hosts.begun;openFar();app.db.network={port:0}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'savePreset',...pair});await app.action({op:'settings',limit:1})

  await assert.rejects(far.join('nonsense'),/not a code/);await hosts.action({op:'machineAdd'});const {code}=hosts.view().pair;await far.join(code);app.db.network.port=hosts.port();await until(connected,'connected')
  assert.equal(P().machines,undefined);assert.equal(hosts.view().pair,undefined);assert.ok(!JSON.stringify([app.db,hosts.view()]).includes(JSON.parse(await mainVault.get())[app.db.machines[0].id]),'the key is not on the board')
  await far.leave();await far.join(code).then(()=>assert.fail('used twice'),e=>assert.match(e.message,/cannot be reached|expired/))
  await hosts.action({op:'machineRemove',id:app.db.machines[0].id});await hosts.action({op:'machineAdd'});await hosts.action({op:'machineAddFor',projects:[]});await far.join(hosts.view().pair.code);await until(connected,'connected again');const m=app.db.machines[0];await hosts.action({op:'machineEdit',id:m.id,name:'Laptop'})
  // Its own setting counts until the main computer says a number, which it keeps
  assert.equal(far.suites(),undefined);assert.equal(hosts.view().list[0].suites,3);for(const suites of [0,9,1.5,'2'])await assert.rejects(hosts.action({op:'machineEdit',id:m.id,suites}),/1–8 full test runs/);await hosts.action({op:'machineEdit',id:m.id,suites:2});await until(()=>far.suites()===2&&hosts.view().list[0].suites===2,'the number arrives')
  far.close();await until(()=>!connected(),'away');await hosts.action({op:'machineEdit',id:m.id,suites:4});openFar();assert.equal(far.suites(),2,'remembered');await until(()=>far.suites()===4,'said with the next contact');assert.equal(far.view().suites,4);await until(connected,'back with four')
  console.log('PASS a computer is added with a code that works once')

  // Without the owner's word nothing goes there.
  await act('plan',null,{goal:'Boat',selection:claude});const o=by('Boat');await till(()=>o.live,'planner');assert.equal(o.live.host,undefined);assert.equal(there.started.length,0);say(here,o.live.sid,plan('Build it','Check it'));await till(()=>o.state==='staffing','plan')
  // A rule sends the Engineer there: the plan, the files of the owner and the project's code go along.
  await hosts.action({op:'machineEdit',id:m.id,tags:'fast'});await hosts.action({op:'machineRule',project:P().id,role:'Engineer',kind:'only',words:'Fast'});const paper=app.attach('photo of it.txt',Buffer.from('picture'))
  await act('approve',o.id,{items:o.items,preset:''});await till(()=>/^Waiting for a computer/.test(o.note),'waits');assert.match(o.note,/not this PC, because it is not fast\. No other computer may work on this project/)
  // It has what the project needs only after an install, and the session is told where that is.
  await hosts.action({op:'machineNeeds',project:P().id,add:['Blender 5.2']});await hosts.action({op:'machineEdit',id:m.id,projects:null});await till(()=>/Laptop.*Blender 5\.2 is missing there/.test(o.note),'a tool is missing')
  let look=hosts.view();assert.deepEqual(look.fit[P().id][m.id].missing.map(x=>[x.label,x.able]),[['Blender 5.2',true]]);assert.deepEqual([look.waits[0].count,look.waits[0].missing],[1,['Blender 5.2']])
  await hosts.action({op:'machineTools',id:m.id,project:P().id});await until(()=>hosts.view().list[0].jobs[0]?.why==='Broken','told what went wrong');await hosts.action({op:'machineTools',id:m.id,forget:'blender 5.2'});await until(()=>!hosts.view().list[0].jobs.length,'forgotten');await hosts.action({op:'machineTools',id:m.id,look:true})
  box.works=true;await hosts.action({op:'machineTools',id:m.id});await till(()=>o.live,'engineer there');const e=o.live;assert.equal(e.host,m.id);assert.equal(e.role,'Engineer');assert.deepEqual(e.access,{sandbox:'workspace-write',approval:'ask'},'new chats there have full access, this role does not')
  await until(()=>there.started.length===1,'prompt');const s1=there.S(e.sid);assert.ok(s1.cwd.startsWith(realpathSync(farHome)));assert.equal(e.cwd,s1.cwd);assert.deepEqual(s1.model,{provider:'workstreams-anthropic',model:'opus'});assert.equal(readFileSync(join(s1.cwd,'a.txt'),'utf8'),'a\n');assert.match(there.started[0][1],/You work on the computer Laptop/);assert.match(there.started[0][1],/Blender 5\.2\.1: \/tools\/blender/);assert.match(far.env(e.sid).BLENDER??process.env.BLENDER,/blender/);assert.equal(far.env('other'),undefined);assert.equal(hosts.view().waits.length,0)
  assert.deepEqual(far.find({id:e.sid}),{tree:s1.cwd,worker:true});assert.deepEqual(await app.peek(e.sid),{host:'Laptop'})
  console.log('PASS a step starts on the other computer, in its own copy of the code')

  // Messages and files, a question, a test that runs.
  await act('message',o.id,{sid:e.sid,text:'Look at this',files:[paper]});await till(()=>there.started.length===2,'message');const told=there.started[1][1],path=told.match(/- (.+photo of it\.txt)/)[1];assert.ok(path.startsWith(farDir),path);assert.equal(readFileSync(path,'utf8'),'picture')
  let heard,lost=true;farAsks.set('q1',{id:'q1',sid:e.sid,role:'Engineer',at:1,questions:[{id:'a',question:'Red?',options:[]}],answer(v){if(lost){lost=false;throw Error('It broke')}heard=v;farAsks.delete('q1');return true}});await until(()=>mainAsks.has('q1'),'question');assert.equal(mainAsks.get('q1').answer({answers:[{id:'a',selected:[],custom:'Green'}]}),true);assert.equal(mainAsks.size,0);await until(()=>mainAsks.has('q1'),'a lost answer brings the question back');assert.equal(heard,undefined);assert.equal(mainAsks.get('q1').answer({answers:[{id:'a',selected:[],custom:'Blue'}]}),true);await until(()=>heard,'answer');assert.equal(heard.answers[0].custom,'Blue');assert.equal(mainAsks.size,0)
  running='running';await tick(2);assert.equal(o.testing,'running');running=undefined;await tick();assert.equal(o.testing,undefined)
  // A file of the work there opens here, and nothing else does.
  mkdirSync(join(e.cwd,'shots'));writeFileSync(join(e.cwd,'shots','one two.png'),'shot');const copy=await hosts.fetch(m.id,{oid:o.id,path:'shots/one two.png'});assert.equal(readFileSync(copy.path,'utf8'),'shot');assert.ok(copy.path.startsWith(mainDir)&&copy.path.endsWith('one two.png'),copy.path)
  assert.deepEqual(await hosts.fetch(m.id,{oid:o.id,path:'shots'}),{folder:true,path:undefined});assert.equal((await hosts.fetch(m.id,{oid:o.id,path:'shots/none.png'})).path,undefined);await assert.rejects(hosts.fetch(m.id,{oid:o.id,path:process.execPath}),/Only files of the work/);rmSync(join(e.cwd,'shots'),{recursive:true})
  console.log('PASS messages, files, questions and test runs pass between them')

  // The other computer has no accounts. Its session asks the model through this one, and only the one it was given.
  const ad=()=>there.lent.get('workstreams-anthropic'),msg=(role,t)=>({role,content:[{type:'text',text:t}]}),ask=async(messages,more={})=>{const out=[];for await(const x of ad().stream({provider:'workstreams-anthropic',model:'opus',sessionId:e.sid,messages,...more}))out.push(x);return out}
  assert.deepEqual([...there.lent.keys()],['workstreams-anthropic']);assert.deepEqual((await ad().listModels('workstreams-anthropic')).map(x=>[x.id,x.name]),[['opus','OPUS']]);assert.equal((await ad().resolveModel('workstreams-anthropic','opus')).reasoning.efforts[0].id,'high')
  const pic=join(temp,'p.png');writeFileSync(pic,'pixels');const first=[msg('user','one'),{role:'assistant',content:[],source:{kind:'model',provider:'workstreams-anthropic',model:'opus',replayState:{a:1}}},{role:'user',content:[{type:'image',attachment:{attachmentId:'x1',mediaType:'image/png',file:pic}},{type:'file',attachment:{name:'x.csv'}}]}]
  assert.deepEqual((await ask(first)).map(x=>x.type),['text-delta','finish']);let got=here.asked.at(-1);assert.equal(got.provider,'anthropic');assert.equal(got.messages.length,3);assert.deepEqual(got.messages[1].source,{kind:'model',provider:'anthropic',model:'opus',replayState:{a:1}});assert.equal(got.messages[2].content[0].attachment.attachmentId,'here:pixels');assert.deepEqual(got.messages[2].content[1],{type:'text',text:'at x.csv'})
  rmSync(pic);await ask([...first,msg('user','two')]);assert.equal(here.asked.at(-1).messages.length,4);await ask([msg('user','short')]);assert.equal(here.asked.at(-1).messages.length,1)
  const before=here.asked.length;there.lent.get('workstreams-anthropic');await assert.rejects(async()=>{for await(const _ of ad().stream({provider:'workstreams-openai',model:'astra',sessionId:e.sid,messages:[]}));},/no session here that uses this model/);assert.equal(here.asked.length,before)
  // Cut in the middle of an answer: DSH is told to ask again, and that waits until the contact is back.
  here.answer(async function*(){yield {type:'text-delta',index:0,text:'Ha'};await sleep(60);const n=app.db.machines[0].id;hosts.close();yield {type:'text-delta',index:0,text:n}});assert.deepEqual((await ask(first)).map(x=>x.reason?.failure.code??x.text),['Ha','TRANSPORT'])
  writeFileSync(pic,'pixels');let back;const late=ask(first).then(x=>{back=x});await sleep(150);assert.equal(back,undefined);here.answer(async function*(){yield {type:'finish',reason:{kind:'stop'}}});app.close();openMain();await hosts.begun;await late;assert.deepEqual(back.map(x=>x.type),['finish']);assert.equal(here.asked.at(-1).messages.length,3)
  console.log('PASS sessions there use the models of this computer, without accounts of their own')

  // A question that was open while the main computer got a new version of the plugin: the answer goes over the new line
  let word;farAsks.set('q2',{id:'q2',sid:e.sid,role:'Engineer',at:2,guarded:true,permission:{tool:'pwsh',command:'ls'},answer(v){word=v;farAsks.delete('q2');return true}});await until(()=>mainAsks.has('q2'),'request');const left=mainAsks.get('q2');hosts.close();app.close();assert.throws(()=>left.answer('allowed-once'),/No contact/);openMain();await hosts.begun;await until(()=>mainAsks.get('q2')!==left,'the new copy takes it over');assert.equal(mainAsks.get('q2').answer('allowed-once'),true);await until(()=>word,'allowed there');assert.equal(word,'allowed-once');assert.equal(mainAsks.size,0)
  // Contact is lost. The session goes on there and nothing is decided here, also not after a restart of the main computer.
  await until(connected,'connected 3');const o3=by('Boat');far.close();await until(()=>!connected(),'lost');await tick(30);assert.ok(o3.away);assert.deepEqual([o3.state,o3.live===o3.runs.at(-1)],['running',true])
  hosts.close();app.close();openMain();await hosts.begun;const q=by('Boat');await tick(5);assert.equal(q.state,'running');assert.ok(q.live)
  writeFileSync(join(s1.cwd,'boat.txt'),'boat\n');mkdirSync(join(farLogs,'p',e.sid),{recursive:true});writeFileSync(join(farLogs,'p',e.sid,'session.v4.jsonl.zstd'),'log');say(there,e.sid,`Built in ${s1.cwd}\nWORK_DONE`)
  openFar();await until(connected,'back');await till(()=>q.index===1,'engineer done')
  assert.equal(q.away,undefined);const r=q.runs.at(q.runs.findIndex(x=>x.role==='Engineer'));assert.equal(readFileSync(join(q.tree.cwd,'boat.txt'),'utf8'),'boat\n');assert.equal(git(q.tree.cwd,'rev-parse','HEAD'),r.commit);assert.equal(r.commit,q.tree.head);assert.match(git(q.tree.cwd,'log','-1','--format=%B'),/^Engineer: Build it[^]*Workstreams-Session: w/);assert.ok(r.reply.includes(q.tree.cwd)&&!r.reply.includes(s1.cwd))
  await until(()=>existsSync(join(mainDir,'machines',m.id,e.sid,'session.v4.jsonl.zstd')),'log')
  console.log('PASS lost contact and a restart of either side lose nothing, and the work comes home')

  // The review stays here by its rule.
  await hosts.action({op:'machineRule',project:P().id,role:'Reviewer',kind:'only',on:['']});await till(()=>q.live,'reviewer');assert.equal(q.live.host,undefined);assert.equal(q.live.role,'Reviewer');say(here,q.live.sid,`Fine\n${F}review\n{"findings":[]}\n${F}\nWORK_DONE`);await till(()=>q.state==='verification','reviewed')
  // Stopped in the middle: what it changed stays there, and the next session of this step goes there as well.
  await act('plan',null,{goal:'Sail',selection:claude,preset:''});const z=by('Sail');await till(()=>z.live,'planner 2');say(z.live.host?there:here,z.live.sid,plan('Sew','Check'));await till(()=>z.state==='staffing','plan 2');await act('approve',z.id,{items:z.items,preset:''});await till(()=>z.live,'engineer 2');const one=z.live;assert.equal(one.host,m.id);await until(()=>there.started.some(x=>x[0]===one.sid),'prompt 2')
  writeFileSync(join(one.cwd,'half.txt'),'half');await act('cancel',z.id);await till(()=>z.state==='blocked','stopped');assert.ok(there.cancelled.includes(one.sid));assert.equal(existsSync(join(z.tree.cwd,'half.txt')),false)
  far.set({paused:true});await until(()=>hosts.view().list[0].paused,'paused');await act('resume',z.id,{selection:claude});await till(()=>/unfinished work of this step is there, and it is paused/.test(z.note),'waits for it')
  far.set({paused:false});await till(()=>z.live&&z.live!==one,'again');assert.equal(z.live.host,m.id);assert.equal(readFileSync(join(z.live.cwd,'half.txt'),'utf8'),'half')
  // DSH restarts over there in the middle of the turn: the same session is told to go on.
  const cut=z.live;await until(()=>there.started.some(x=>x[0]===cut.sid),'prompt 2b');there.S(cut.sid).running=false;await till(()=>there.started.filter(x=>x[0]===cut.sid).length===2,'goes on there');assert.equal(z.live,cut);assert.equal(there.S(cut.sid).running,true)
  // Without contact it can be stopped too. Back again, the session there is told.
  const two=z.live;await until(()=>there.started.some(x=>x[0]===two.sid),'prompt 3');far.close();await until(()=>!connected(),'lost 2');await act('cancel',z.id);assert.equal(z.live,null);assert.match(z.note,/Stopped without contact with Laptop/);ahead+=300000;openFar();await until(()=>there.cancelled.includes(two.sid),'told to stop')
  await act('resume',z.id,{selection:claude});await hosts.action({op:'machineRelease',project:P().id,id:z.id});await hosts.action({op:'machineRule',project:P().id,drop:P().rules.find(r=>r.role==='Engineer').id});await hosts.action({op:'machineEdit',id:m.id,projects:[]});await till(()=>z.live,'here');assert.equal(z.live.host,undefined)
  assert.equal(z.runs.at(-2).claimed,true,'what arrived before is taken over');assert.equal(readFileSync(join(z.tree.cwd,'half.txt'),'utf8'),'half');await until(()=>here.started.some(x=>x[0]===z.live.sid),'prompt here');assert.match(here.started.find(x=>x[0]===z.live.sid)[1],/as the newest commits: the last one may hold unfinished work/)
  console.log('PASS stopped work stays where it is, and the owner can go on without it')

  // A plan can bind a step to a computer. The owner's exceptions count for the planner, and what he chooses himself counts more.
  await act('cancel',z.id);await till(()=>!z.live,'z stopped');const drop=role=>hosts.action({op:'machineRule',project:P().id,drop:P().rules.find(r=>r.role===role).id});await drop('Reviewer');await hosts.action({op:'machineEdit',id:m.id,projects:null});await until(connected,'back 0')
  await hosts.action({op:'machineRule',project:P().id,role:'Engineer',kind:'never',on:[m.id]});await act('plan',null,{goal:'Bind',selection:claude,preset:''});const b=by('Bind');await till(()=>b.live&&[...here.started,...there.started].some(x=>x[0]===b.live.sid),'planner b')
  assert.match([...here.started,...there.started].find(x=>x[0]===b.live.sid)[1],/Computers that can do the work: .*\(the main computer\).*; Laptop: .*tag fast/);say(b.live.host?there:here,b.live.sid,JSON.stringify({team:'Pair',tasks:['Do','Look'],places:['Laptop','Laptop']}));await till(()=>b.state==='staffing','plan b')
  assert.deepEqual(b.items.map(x=>x.on),[undefined,m.id]);assert.deepEqual(b.adrift,['Engineer: not on Laptop, because you decided against it']);assert.match(b.note,/Check where these steps run/);assert.deepEqual(app.offer(b).where,{[m.id]:'Laptop'})
  await act('approve',b.id,{items:b.items.map((x,i)=>i?x:{...x,on:m.id}),preset:''});assert.equal(b.adrift,undefined);await till(()=>b.live&&there.started.some(x=>x[0]===b.live.sid),'bound engineer');assert.equal(b.live.host,m.id)
  await assert.rejects(act('place',b.id,{index:0,role:'Engineer',on:''}),/moved on/);await assert.rejects(act('place',b.id,{index:1,role:'Reviewer',on:'gone'}),/removed/);await act('place',b.id,{index:1,role:'Reviewer',on:''});assert.equal(b.items[1].on,'')
  // Unfinished work ties the step to where it is
  await act('cancel',b.id);await till(()=>!b.live,'b stopped');await assert.rejects(act('place',b.id,{index:0,role:'Engineer',on:''}),/not finished, and it is on Laptop/);await act('resume',b.id,{selection:claude});await till(()=>b.live&&there.started.some(x=>x[0]===b.live.sid),'bound again');assert.equal(b.live.host,m.id)
  say(there,b.live.sid,'Done\nWORK_DONE');await till(()=>b.live?.role==='Reviewer','bound reviewer');assert.equal(b.live.host,undefined);await act('cancel',b.id);await till(()=>!b.live,'b over')
  // Bound to one that takes nothing: it waits for that one and says why
  await act('place',b.id,{index:1,role:'Reviewer',on:m.id});await hosts.action({op:'machineEdit',id:m.id,off:true});await act('resume',b.id,{selection:gpt});await till(()=>/^Waiting for Laptop: it is paused\./.test(b.note),'waits for it');await hosts.action({op:'machineEdit',id:m.id,off:false});await till(()=>b.live,'runs there');assert.equal(b.live.host,m.id);await until(()=>there.started.some(x=>x[0]===b.live.sid),'prompt b');
    // It only reads, so a build in its own worktree is allowed without the owner. Full access is not
    let let1;const beg=(k,rights)=>farAsks.set(k,{id:k,sid:b.live.sid,role:'Reviewer',at:3,guarded:true,permission:{tool:'pwsh',command:'cargo test',rights,reason:`escalate sandbox to ${rights}: To test`},answer(v){let1=[k,v];farAsks.delete(k);return true}});assert.equal(b.live.access.sandbox,'read-only');beg('h1','workspace-write');await until(()=>let1,'allowed by itself');assert.deepEqual(let1,['h1','allowed-once']);assert.equal(mainAsks.size,0);beg('h2','danger-full-access');await until(()=>mainAsks.has('h2'),'asked');assert.equal(let1[0],'h1');mainAsks.get('h2').answer('rejected');await until(()=>let1[0]==='h2','refused');await act('cancel',b.id);await till(()=>!b.live,'b over 2');await drop('Engineer')
  console.log('PASS a step that is bound to a computer runs there and nowhere else')

  // QA here writes notes, sends the work back and commits nothing. The next step over there gets them, and what changes on both sides is joined
  {const step=(role,scope,on)=>({...b.items[0],role,job:role,scope,task:role+' does it',on}),there1=()=>there.started.some(x=>x[0]===w.live?.sid);await act('plan',null,{goal:'Joint',selection:claude,preset:''});const w=by('Joint');await till(()=>w.live,'planner w');say(w.live.host?there:here,w.live.sid,plan('Do','Look'));await till(()=>w.state==='staffing','plan w')
    await act('approve',w.id,{items:[step('Engineer','workspace edits',m.id),step('QA','workspace edits','')],preset:''});await till(there1,'engineer w');writeFileSync(join(w.live.cwd,'log.md'),'# Log\n\n- Built\n');writeFileSync(join(w.live.cwd,'code.js'),'1\n');say(there,w.live.sid,'Done\nWORK_DONE')
    await till(()=>w.live?.role==='QA'&&here.started.some(x=>x[0]===w.live.sid),'qa w');assert.equal(w.live.host,undefined);writeFileSync(join(w.tree.cwd,'qa.md'),'It leaks\n');say(here,w.live.sid,'It leaks\nCHANGES_NEEDED')
    await till(there1,'engineer w2');assert.equal(readFileSync(join(w.live.cwd,'qa.md'),'utf8'),'It leaks\n','the notes went along');assert.equal(git(w.tree.cwd,'status','--porcelain'),'')
    writeFileSync(join(w.live.cwd,'log.md'),'# Log\n\n- Built\n- Fixed there\n');writeFileSync(join(w.live.cwd,'code.js'),'2\n');writeFileSync(join(w.tree.cwd,'log.md'),'# Log\n\n- Built\n- Seen here\n');const e2=w.live;say(there,w.live.sid,'Done\nWORK_DONE');await till(()=>w.live?.role==='QA'&&here.started.some(x=>x[0]===w.live.sid),'joined')
    const both=readFileSync(join(w.tree.cwd,'log.md'),'utf8');assert.match(both,/- Fixed there/);assert.match(both,/- Seen here/);assert.equal(readFileSync(join(w.tree.cwd,'code.js'),'utf8'),'2\n');assert.equal(w.runs.find(x=>x.sid===e2.sid).commit,git(w.tree.cwd,'rev-parse','HEAD'))
    // Two versions of one line of code: it stops, says where, and a restart fetches it once the reason is gone
    say(here,w.live.sid,'Still\nCHANGES_NEEDED');await till(there1,'engineer w3');const base=git(w.tree.cwd,'rev-parse','HEAD');writeFileSync(join(w.live.cwd,'code.js'),'3\n');writeFileSync(join(w.tree.cwd,'code.js'),'4\n');const e3=w.live;say(there,w.live.sid,'Done\nWORK_DONE')
    await till(()=>w.state==='blocked','does not fit');assert.match(w.note,/both do not fit together: code\.js\. Merge commit [0-9a-f]{12} in .*The work is kept on Laptop\./);assert.equal(readFileSync(join(w.tree.cwd,'code.js'),'utf8'),'4\n');await act('recheck',w.id);assert.match(w.note,/do not fit together/,'the same reason again')
    git(w.tree.cwd,'reset','-q','--hard',base);hosts.close();app.close();openMain();await hosts.begun;await until(connected,'back w');const w4=by('Joint');await till(()=>w4.live?.role==='QA','fetched by itself');assert.equal(readFileSync(join(w4.tree.cwd,'code.js'),'utf8'),'3\n');assert.ok(w4.runs.find(x=>x.sid===e3.sid).passed)
    await act('cancel',w4.id);await till(()=>!w4.live,'w over')}
  console.log('PASS what changed here and there comes together')

  // Refused before a prompt was sent: the step goes elsewhere, and that computer is not asked for it again.
  const made=async goal=>{there.start('danger-full-access');await act('plan',null,{goal,selection:claude,preset:''});const o=by(goal);await till(()=>o.live&&[...here.started,...there.started].some(x=>x[0]===o.live.sid),'planner '+goal);say(o.live.host?there:here,o.live.sid,plan('Do','Look'));await till(()=>o.state==='staffing','plan '+goal);there.start('custom');return o},times=o=>o.history.filter(x=>x.note==='Laptop did not take this step: This session needs workspace-write with Ask approval').length
  await app.action({op:'settings',limit:1});const t=await made('Turn');await act('plan',null,{goal:'Fill',selection:claude,preset:''});const full=by('Fill');await till(()=>full.live,'this PC is full');assert.equal(full.live.host,undefined);let sent=there.started.length
  await act('approve',t.id,{items:t.items,preset:''});await till(()=>times(t)&&t.note==='Waiting for a free session.','waits for this PC');await tick(3);assert.deepEqual([times(t),t.state,there.started.length],[1,'queued',sent])
  await act('cancel',full.id);await till(()=>t.live,'goes on here');assert.deepEqual([t.live.host,t.live.role,times(t)],[undefined,'Engineer',1]);await act('cancel',t.id);await till(()=>!t.live,'t over')
  // Nobody else is left: it says who refused and why. One that is only away may come back.
  const s=await made('Stuck');sent=there.started.length;await act('approve',s.id,{items:s.items.map((x,i)=>i?x:{...x,on:m.id}),preset:''});await till(()=>s.state==='blocked','bound and refused');assert.equal(s.note,'Could not start on Laptop: it did not take this step (This session needs workspace-write with Ask approval).')
  await hosts.action({op:'machineRule',project:P().id,role:'Engineer',kind:'only',on:[m.id]});app.db.machines.push({id:'desk',name:'Desk',limit:1});await hosts.action({op:'machineRule',project:P().id,role:'Engineer',kind:'only',on:[m.id,app.db.machines[1].id]});await act('place',s.id,{index:0,role:'Engineer',on:null});await act('resume',s.id,{selection:claude})
  await till(()=>/^Waiting for a computer: not this PC, because you chose other computers for it\. Laptop: it did not take this step \(.*\); Desk: it is not connected\. Pause and continue it to ask all again\.$/.test(s.note),'waits for the other one');assert.deepEqual([s.state,times(s)],['queued',2])
  await act('crew',s.id,{items:s.items});await till(()=>times(s)===3&&/ask all again/.test(s.note),'another team may suit it');app.db.machines.pop()
  await till(()=>s.state==='blocked','nobody left');assert.match(s.note,/^Could not start on any computer: not this PC, because .*\. Laptop: it did not take this step \(.*\)\.$/)
  const send=hosts.prepare;hosts.prepare=()=>({state:'failed',why:'The project could not be copied to Laptop.'});await act('resume',s.id,{selection:claude});await till(()=>s.state==='blocked'&&/\(The project could not be copied to Laptop\)/.test(s.note),'not copied');hosts.prepare=send;assert.equal(there.started.length,sent)
  // After a repair the owner lets it go on, and it is asked again. Unfinished work does not move.
  there.start('danger-full-access');await act('resume',s.id,{selection:claude});await till(()=>s.live&&there.started.some(x=>x[0]===s.live.sid),'repaired');assert.equal(s.live.host,m.id);await act('cancel',s.id);await till(()=>!s.live,'s stopped');there.start('custom');for(const r of P().rules.filter(r=>r.role==='Engineer'))await hosts.action({op:'machineRule',project:P().id,drop:r.id})
  await act('resume',s.id,{selection:claude});await till(()=>s.state==='blocked','stays');assert.match(s.note,/^Could not start on Laptop: unfinished work of this step is there, and it did not take this step \(/);there.start('danger-full-access')
  console.log('PASS a computer that refused a step is not asked again for it')
  // Versions that do not fit: what runs there waits for a model as if the contact was lost, and nothing new goes there.
  await until(connected,'back 1');assert.ok(fits({})&&fits({speaks:9,hears:speaks})&&!fits({speaks:9,hears:speaks+1})&&!fits({speaks:9})&&!fits({speaks:1},{speaks:9,hears:2}))
  await hosts.action({op:'machineRule',project:P().id,role:'Engineer',kind:'only',on:[m.id]});await hosts.action({op:'machineEdit',id:m.id,projects:null});await act('plan',null,{goal:'Fly',selection:claude,preset:''});const w=by('Fly');await till(()=>w.live,'planner 3');say(w.live.host?there:here,w.live.sid,plan('Wing','Check'));await till(()=>w.state==='staffing','plan 3')
  await act('approve',w.id,{items:w.items.map((x,i)=>({...x,selection:i?gpt:claude})),preset:''});await till(()=>w.live?.host&&there.started.some(x=>x[0]===w.live.sid),'engineer 3');const three=w.live;far.close();await until(()=>!connected(),'lost 3')
  const asks=[];openFar({talk:{speaks:9,hears:9},update:{pick:async sha=>{asks.push(sha)},install:async()=>{asks.push('install')},failed:()=>undefined}});await until(connected,'connected, but does not fit');const row=()=>hosts.view().list[0]
  assert.equal(row().old,'2');assert.equal(hosts.has(m.id),false);assert.match(hosts.unfit(app.db.machines[0],{p:P(),role:'Engineer'}),/does not fit/);await until(()=>far.view().state==='old','knows it');assert.match(far.view().error,/Update the older one/)
  await till(()=>w.away,'away');assert.deepEqual([w.state,w.live===three],['running',true]);let done;const model=(async()=>{for await(const x of ad().stream({provider:'workstreams-anthropic',model:'opus',sessionId:three.sid,messages:[msg('user','x')]}))done=x})();await sleep(200);assert.equal(done,undefined,'waits')
  // The update passes all the same, and does not wait for a session that cannot go on.
  assert.equal(row().ahead,true);await hosts.action({op:'machineUpdate',id:m.id});assert.equal(asks[0],'c'.repeat(64));await until(()=>asks.includes('install'),'installs')
  model.catch(()=>{});far.close();await until(()=>!connected(),'lost 4');asks.length=0;let broken='';openFar({version:'0.9',update:{pick:async()=>{if(broken)throw new RangeError(broken)},install:async()=>{asks.push('install');throw new RangeError('No room')},failed:()=>undefined}});await until(connected,'fits again');await till(()=>!w.away,'back in contact');assert.equal(w.live,three)
  assert.deepEqual([row().behind,row().version],['can','0.9']);broken='Not published';await assert.rejects(hosts.action({op:'machineUpdate',id:m.id}),/Not published/);assert.equal(row().updating,undefined);broken=''
  // While a session works there it waits, and nothing new starts.
  there.S(three.sid).running=true;await hosts.action({op:'machineUpdate',id:m.id});await until(()=>row().updating==='1','says so');assert.match(hosts.unfit(app.db.machines[0],{p:P(),role:'Engineer'}),/being updated/);await sleep(400);assert.equal(asks.length,0,'waits for the session')
  say(there,three.sid,'Done\nWORK_DONE');await until(()=>asks.length,'after the session');await until(()=>row().trouble,'told why not');assert.equal(row().trouble,'No room');assert.equal(row().updating,undefined);await till(()=>w.index===1,'home')
  far.close();openFar();await until(()=>connected()&&row().version==='2','as before');await assert.rejects(hosts.action({op:'machineUpdate',id:m.id}),/cannot be updated from here/);if(w.live)await act('cancel',w.id)
  console.log('PASS versions that do not fit wait for each other, and one computer updates another')

  // Unfinished work is saved here while the session goes on, and nobody there notices.
  await until(connected,'back 2');await app.action({op:'settings',limit:6});await hosts.action({op:'machineEdit',id:m.id,limit:4,off:false});for(const goal of ['Keep','Lose']){await act('plan',null,{goal,selection:claude,preset:''});const o=by(goal);await till(()=>o.live,'planner '+goal);say(o.live.host?there:here,o.live.sid,plan('Do','Look'));await till(()=>o.state==='staffing','plan '+goal);await act('approve',o.id,{items:o.items.map((x,i)=>i?x:{...x,on:m.id}),preset:''});await till(()=>o.live?.host===m.id&&there.started.some(x=>x[0]===o.live.sid),'engineer '+goal)}
  const keep1=by('Keep'),lose1=by('Lose'),kr=keep1.live,gitIn=(cwd,...a)=>execFileSync('git',['-C',cwd,...a],{encoding:'utf8'}).trim();writeFileSync(join(kr.cwd,'one.txt'),'one');gitIn(kr.cwd,'add','one.txt');gitIn(kr.cwd,'commit','-qm','First part');writeFileSync(join(kr.cwd,'two.txt'),'two');writeFileSync(join(kr.cwd,'a.txt'),'changed\n')
  const asItWas=[gitIn(kr.cwd,'rev-parse','HEAD'),gitIn(kr.cwd,'status','--porcelain')];await hosts.mark(P(),keep1,kr);/* one that began before the commit may have been under way */await hosts.mark(P(),keep1,kr);assert.ok(kr.kept?.head);assert.deepEqual([gitIn(kr.cwd,'rev-parse','HEAD'),gitIn(kr.cwd,'status','--porcelain')],asItWas,'the worktree there stays as it is');assert.equal(keep1.live,kr)
  assert.equal(gitIn(cwd,'rev-parse','refs/workstreams/kept/'+keep1.key),kr.kept.head);assert.equal(gitIn(cwd,'show',kr.kept.head+':two.txt'),'two');assert.equal(gitIn(cwd,'rev-parse',kr.kept.head+'^'),asItWas[0]);assert.equal(existsSync(join(keep1.tree.cwd,'two.txt')),false,'not used yet');assert.equal(gitIn(kr.cwd,'branch','--list','kept/*'),'')
  const firstCopy=kr.kept.head;await hosts.mark(P(),keep1,kr);assert.equal(kr.kept.head,firstCopy,'nothing new');writeFileSync(join(kr.cwd,'three.txt'),'three');await hosts.mark(P(),q);assert.equal(lose1.live.kept,undefined,'no changes')
  await assert.rejects(hosts.action({op:'machineRemove',id:m.id}),/Sessions still run/);await act('cancel',keep1.id);await act('cancel',lose1.id);await till(()=>!keep1.live&&!lose1.live,'both stopped')

  // Removed: its sessions are gone, and what it had is cleaned up there without losing a commit.
  for(const o of P().objectives.filter(o=>o.live?.host===m.id)){await act('cancel',o.id);await till(()=>!o.live,'none left')}
  await hosts.action({op:'machineRemove',id:m.id});assert.notEqual(kr.kept.head,firstCopy,'the last state came along');await until(()=>/refused|reached|removed/.test(far.view().error),'refused');await far.leave();assert.equal(far.view(),undefined)
  for(const o of [keep1,lose1]){await assert.doesNotReject(act('resume',o.id,{selection:claude}));await till(()=>/the one this step was meant for is gone/.test(o.note),'bound to it');await act('place',o.id,{index:0,role:'Engineer',on:null});await till(()=>o.live&&here.started.some(x=>x[0]===o.live.sid),'goes on here')}
  assert.deepEqual(['one','two','three'].map(x=>readFileSync(join(keep1.tree.cwd,x+'.txt'),'utf8')),['one','two','three']);assert.equal(kr.claimed,true);assert.throws(()=>gitIn(cwd,'rev-parse','--verify','-q','refs/workstreams/kept/'+keep1.key))
  assert.equal(lose1.runs.at(-2).claimed,false);assert.match(here.started.find(x=>x[0]===lose1.live.sid)[1],/nothing of what it changed is here\. Start from the beginning/)
  console.log('PASS unfinished work outlives the computer it was done on')
  const kept=join(farHome,readdirSync(farHome)[0],'.repos');assert.ok(existsSync(kept))
  console.log('PASS a removed computer is refused')

  // Compared with the record. After a deliberate change: raise speaks (and hears, if an older one would get it wrong), then run with RECORD=1.
  const record=new URL('talk.json',import.meta.url),said=[...talk].sort(),was=existsSync(record)?JSON.parse(readFileSync(record,'utf8')):{speaks:0,talk:[]},fresh=said.filter(x=>!was.talk.includes(x)),gone=was.talk.filter(x=>!talk.has(x))
  if(process.env.RECORD){assert.ok(speaks>was.speaks||!fresh.length&&!gone.length,'Raise speaks first');writeFileSync(record,JSON.stringify({speaks,talk:said},null,1)+'\n')}
  else{
    assert.deepEqual({fresh,gone},{fresh:[],gone:[]},'What the computers tell each other has changed. Raise speaks in wire.js, and hears if an older version would get it wrong. Then run this with RECORD=1.')
    assert.equal(speaks,was.speaks,'speaks was raised: record what is said now with RECORD=1')
  }
  console.log('PASS nothing in what they say changed unnoticed')
}finally{Date.now=now;far?.close();hosts?.close();app?.close();await sleep(100);rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}