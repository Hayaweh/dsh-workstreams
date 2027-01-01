import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {needs} from '../src/discord/notify.js'
import {hint,buttons} from '../src/discord/replies.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// The owner asks for changes to finished work before he accepts it, and the four switches for unattended work.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((x,i)=>{const [goal,...after]=[].concat(x);return {id:String(i+1),goal,after,team:'Pair',tasks:['do','check']}})})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-changes-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0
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
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const roles=o=>get(o).items.map(x=>x.role+(x.round>1?x.round:'')),auto=x=>act('auto',null,{start:false,plans:false,teams:false,results:false,at:3,...x}),minute=async()=>{for(let i=0;i<3;i++){ahead+=31000;await app.tick()}},pass=async(o,f)=>{if(f)put(o,f);await turn(o,'Built\nWORK_DONE');await turn(o,'Good\nWORK_DONE')}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair})

  // --- One objective: further steps after the finished ones, in the same worktree
  const a=await begin('Paint job');await assert.rejects(act('revise',a,{text:'Red'}),/Session still active|finished and not accepted/);await pass(a,'one.txt');assert.equal(get(a).state,'verification')
  assert.match(hint(get(a)),/what should change/);assert.match(JSON.stringify(buttons(get(a),needs(get(a)))),/Request changes/)
  await assert.rejects(act('revise',a,{text:' '}));assert.equal(get(a).state,'verification');const tree=get(a).tree.cwd,head=get(a).tree.head
  await act('revise',a,{text:'Make it red, not blue.',selection:gpt});assert.equal(get(a).state,'queued');await ticks()
  assert.deepEqual([get(a).live.role,get(a).live.cwd,get(a).live.access.sandbox,get(a).live.selection.model,get(a).live.target],['Orchestrator',tree,'read-only','astra',undefined])
  assert.match(last(),/asks for changes:\nMake it red, not blue\./);assert.match(last(),/Plan only what these changes need/);assert.match(last(),/<report from=.Engineer.>\nBuilt\n/);assert.match(last(),/Reply ONLY with JSON: \{"team"/);assert.ok(!/OWNER DECISION/.test(last()))
  await turn(a,plan('Paint it','Check the colour'));assert.deepEqual([get(a).state,get(a).index,roles(a)],['staffing',2,['Engineer','Reviewer','Orchestrator','Engineer','Reviewer']]);assert.match(get(a).note,/for your changes.*Uses Pair/);assert.equal(get(a).tree.head,head);assert.equal(get(a).asks,undefined)
  assert.match(hint(get(a)),/revised/)
  // Another plan for the same request
  await act('replan',a,{selection:claude,feedback:'Only the hood.'});await ticks();assert.match(last(),/Your earlier plan for these changes: \[\{"role":"Engineer","task":"Paint it"/);assert.match(last(),/different one: Only the hood\./)
  await turn(a,plan('Paint the hood','Check the hood'));assert.deepEqual([get(a).items[3].task,get(a).items.length,get(a).feedback],['Paint the hood',5,undefined])
  await assert.rejects(act('approve',a,{items:get(a).items.slice(3),preset:'',later:true}),/started already/);await assert.rejects(act('approve',a,{items:Array(13).fill(feature[0]),preset:''}))
  await act('approve',a,{items:get(a).items.slice(3),preset:''});await ticks();assert.deepEqual([get(a).live.role,get(a).index,get(a).items[2].result,get(a).tree.cwd],['Engineer',3,'done',tree]);assert.match(last(),/Owner decisions[^]*Make it red, not blue\./)
  // A review in the new steps goes back to its own engineer, and the plan is not run again
  put(a,'two.txt');await turn(a,'Painted\nWORK_DONE');assert.ok(get(a).live.target);await turn(a,'Too dark\nCHANGES_NEEDED');assert.deepEqual(roles(a),['Engineer','Reviewer','Orchestrator','Engineer','Reviewer','Engineer2','Reviewer2']);assert.equal(get(a).items[5].task,'Paint the hood')
  await pass(a,'three.txt');assert.equal(get(a).state,'verification')
  // Taken back: before and after the plan is there
  await act('revise',a,{text:'Also the wheels'});await act('keep',a);assert.deepEqual([get(a).state,get(a).index,get(a).items.length,get(a).items.at(-1).result,get(a).decisions.length],['verification',8,8,'dropped',1])
  await act('revise',a,{text:'Also the wheels'});await ticks();await assert.rejects(act('keep',a),/still active/);await turn(a,'no plan');assert.deepEqual([get(a).state,get(a).items.length],['staffing',9]);assert.match(get(a).note,/Invalid proposal/)
  await act('keep',a);assert.equal(get(a).index,9);await assert.rejects(act('keep',a),/no longer available/)
  // More than twelve sessions in all, because each plan counts by itself
  await act('revise',a,{text:'Last polish'});await ticks();await turn(a,plan());await act('approve',a,{items:Array(12).fill(feature[0]),preset:''});assert.equal(get(a).items.length,22);await act('restaff',a,{items:feature}).catch(()=>{});await ticks();await act('pause',a);await turn(a,'Polished\nWORK_DONE');await act('restaff',a,{items:feature});await ticks();await pass(a,'four.txt')
  await act('accept',a,{merge:true});assert.equal(get(a).state,'accepted');assert.ok(['one.txt','two.txt','four.txt'].every(f=>existsSync(join(cwd,f))));await assert.rejects(act('revise',a,{text:'x'}),/not accepted yet/)
  console.log('PASS changes to a finished objective')

  // --- A milestone gets more objectives
  const start=async(goal,...goals)=>{await act('plan',null,{goal,selection:claude,milestone:true});const {id}=by(goal);await ticks();await turn(id,split(...goals));await act('approveMilestone',id,get(id).proposal);await ticks();return id}
  const m=await start('Garage','Doors','Lamps'),kids=()=>P().objectives.filter(x=>x.parent===m).map(x=>x.goal+' '+x.state);for(const k of ['Doors','Lamps'])await pass(by(k).id,k+'.txt');await ticks();assert.equal(get(m).state,'verification')
  await assert.rejects(act('revise',by('Doors').id,{text:'x'}),/finished and not accepted/)
  await act('revise',m,{text:'The doors squeak.'});await ticks();assert.deepEqual([get(m).live.role,get(m).live.cwd],['Orchestrator',get(m).tree.cwd]);assert.match(last(),/Finished objectives[^]*Doors\. Last report/);assert.match(last(),/do not wait for finished ones/);assert.match(last(),/The doors squeak\./)
  await turn(m,'nonsense');assert.equal(get(m).state,'blocked');assert.match(get(m).note,/could not be used/);await act('resume',m,{selection:claude});await ticks();await turn(m,split('Oil'));assert.deepEqual([get(m).state,get(m).index,kids().length],['staffing',0,2])
  await assert.rejects(act('approveMilestone',m,{...get(m).proposal,later:true}),/no longer available/);await act('approveMilestone',m,get(m).proposal);await ticks();assert.deepEqual(kids(),['Doors accepted','Lamps accepted','Oil running']);assert.deepEqual([get(m).state,get(m).index,get(m).proposal],['running',1,undefined]);assert.match(last(),/about the whole milestone\) The doors squeak/)
  assert.ok(existsSync(join(get(by('Oil').id).tree.cwd,'Doors.txt')),'starts from the finished milestone');await pass(by('Oil').id,'oil.txt');await ticks();assert.equal(get(m).state,'verification')
  await act('revise',m,{text:'More'});await ticks();await turn(m,split('Extra'));await act('keep',m);assert.deepEqual([get(m).state,get(m).proposal,kids().length],['verification',undefined,3]);await act('accept',m,{merge:true});assert.ok(existsSync(join(cwd,'oil.txt')))
  // A question is still open after the last step of a part: it is not merged before the answer, whatever the others do
  {
    const m=await start('House','Roof','Walls',['Paint','1']),roof=by('Roof').id,walls=by('Walls').id,paint=by('Paint').id,asks='Good\nOWNER DECISION\nDo you approve the roof?\nWORK_DONE'
    put(roof,'roof.txt');await turn(roof,'Built\nWORK_DONE');assert.match(last(),/the work waits for his answer before it is merged/);await turn(roof,asks);await ticks();assert.deepEqual([get(roof).state,get(roof).asks.done,get(walls).live.role,get(paint).state],['blocked',true,'Engineer','waiting'],'the others go on, and what builds on it waits')
    // Not approved: the review sends it back, and he is asked again about the new version
    await act('decide',roof,{then:'retry',text:'No, it is too flat'});await ticks();assert.equal(get(roof).live.role,'Reviewer');assert.match(last(),/Do you approve the roof\?\) Answer: No, it is too flat/);await turn(roof,'Too flat\nCHANGES_NEEDED');assert.deepEqual([get(roof).live.role,roles(roof)],['Engineer',['Engineer','Reviewer','Engineer2','Reviewer2']]);assert.match(last(),/the next steps go on with your recommendation meanwhile/)
    put(roof,'steep.txt');await turn(roof,'Steeper\nWORK_DONE');await turn(roof,asks);await ticks();assert.deepEqual([get(roof).state,get(paint).state],['blocked','waiting'])
    await act('decide',roof,{then:'next',text:'Approved'});await ticks();assert.deepEqual([get(roof).state,get(paint).live.role],['accepted','Engineer']);assert.ok(existsSync(join(get(paint).tree.cwd,'steep.txt')))
    // Asked by an earlier role: the review was told not to ask it again
    put(walls,'walls.txt');await turn(walls,'Built\nOWNER DECISION\nWhite walls?\nWORK_DONE');await turn(walls,'Good\nWORK_DONE');await ticks();assert.deepEqual([get(walls).state,get(walls).asks.done,get(walls).asks.question],['blocked',true,'White walls?'])
    await act('decide',walls,{then:'retry',text:'Yes'});await ticks();assert.equal(get(walls).live.role,'Reviewer');assert.match(last(),/What that attempt checked and passed still counts[^]*do not check it again/);await turn(walls,'Good\nWORK_DONE');await ticks();assert.equal(get(walls).state,'accepted')
    // He went on without the review, and a question from before it is still open: the milestone waits for that answer
    put(paint,'paint.txt');await turn(paint,'Painted\nOWNER DECISION\nGloss or matt?\nWORK_DONE');await turn(paint,'No light here\nOWNER DECISION\nGo on without a look?\nBLOCKED');await act('overrule',paint);await ticks()
    assert.deepEqual([get(paint).state,get(paint).open.length,get(m).state],['accepted',1,'running']);assert.match(get(m).note,new RegExp('Answer the open question in '+get(paint).key));const n=get(m).history.length;await ticks();assert.equal(get(m).history.length,n)
    await act('pause',m);await act('continue',m);await ticks();assert.equal(get(m).state,'running')
    await act('reply',paint,{sid:get(paint).open[0].sid,text:''});await ticks();assert.equal(get(m).state,'verification')
    // Files with a request for changes are added to those that are there, and marked as new for the planner
    const file=(n,s='x')=>app.attach(n,Buffer.from(s)),old=file('old.txt'),fresh=file('fresh.png'),more=file('more.png');await act('files',m,{files:[old]});await act('revise',m,{text:'Look at this',files:[fresh]});await ticks()
    assert.deepEqual(get(m).files.map(x=>x.name),['old.txt','fresh.png']);assert.match(last(),/F1: .*old\.txt \(1 bytes\)\n/);assert.match(last(),/F2: .*fresh\.png \(1 bytes\), new with this request for changes/)
    await turn(m,split('Extra'));await act('replan',m,{selection:claude,feedback:'And this',files:[more]});await ticks();assert.deepEqual(get(m).files.length,3);assert.ok(!/fresh\.png \(1 bytes\), new/.test(last()));assert.match(last(),/more\.png \(1 bytes\), new/)
    await turn(m,split('Extra'));await act('keep',m);assert.deepEqual([get(m).state,get(m).files],['verification',[old]],'taken back, with its files')
  }
  console.log('PASS changes to a finished milestone')

  // --- Each switch by itself
  await assert.rejects(act('auto',null,{start:true,at:1}),/what happens/)
  await auto({plans:true});await act('plan',null,{goal:'Only planned',selection:claude});const b=by('Only planned').id;await act('backlog',null,{goal:'Untouched'});await ticks();await turn(b,plan('x','y'));await minute()
  assert.deepEqual([get(b).state,get(b).ready,by('Untouched').state],['backlog',true,'backlog'],'approved, but nothing starts');await auto({start:true});await minute();assert.ok(get(b).live);assert.equal(by('Untouched').runs.length,0,'no plan, so it waits')
  await pass(b,'b.txt');await minute();assert.equal(get(b).state,'verification')
  // Plans on: the steps for requested changes go on by themselves too. Results off: the owner still looks at the end
  await auto({plans:true});await act('revise',b,{text:'Greener'});await ticks();await turn(b,plan('green','see'));await minute();assert.deepEqual([get(b).live?.role,get(b).index],['Engineer',3]);assert.ok(get(b).history.some(x=>/changes approved automatically/.test(x.note)));await pass(b,'green.txt');await minute();assert.equal(get(b).state,'verification')
  await auto({});assert.equal(P().auto,undefined);await minute();assert.equal(get(b).state,'verification');await auto({results:true});await minute();assert.equal(get(b).state,'accepted');assert.ok(existsSync(join(cwd,'green.txt')))
  // Teams: a known role takes over; a question or a new role waits
  const ask=(steps,q='')=>'Missing.\n'+q+F+'team\n'+JSON.stringify({why:'Someone is missing',steps})+'\n'+F+'\nBLOCKED',c=await begin('Needs help');await turn(c,ask([{role:'Reviewer',task:'look first'},{role:'Engineer',task:'then build'}]));await minute();assert.equal(get(c).state,'blocked','off')
  await auto({teams:true});await minute();assert.deepEqual([get(c).live?.role,roles(c)],['Reviewer',['Engineer','Reviewer','Engineer']]);assert.ok(get(c).history.some(x=>/suggested by Engineer approved automatically/.test(x.note)));assert.match(last(),/approved automatically, as the owner set it/)
  const d=await begin('Needs a painter');await turn(d,ask([{role:'Painter',mandate:'Paint',task:'p'},{role:'Reviewer'}]));await minute();assert.equal(get(d).state,'blocked');assert.deepEqual(get(d).runs.at(-1).team.novel,['Painter'])
  const e=await begin('Has a question');await turn(e,ask([{role:'Reviewer',task:'look'},{role:'Engineer',task:'b'}],'OWNER DECISION\nRed or blue?\n'));await minute();assert.equal(get(e).state,'blocked')
  const g=await begin('Unreadable team');await turn(g,'Missing.\n'+F+'team\n{oops\n'+F+'\nBLOCKED');await minute();assert.deepEqual([get(g).state,!!get(g).asks.misfit,get(g).runs.at(-1).role],['blocked',true,'Engineer'],'only the owner can choose that team')
  console.log('PASS four separate switches')

  // --- A board from before the switches
  app.close();const old=JSON.parse(readFileSync(file,'utf8'));old.projects[0].auto={level:2,at:4};old.autoresolve=false;writeFileSync(file,JSON.stringify(old));open();assert.deepEqual(P().auto,{start:true,plans:true,teams:false,results:false,at:4});assert.deepEqual([P().autoresolve,app.db.autoresolve],[false,undefined],'the setting for all projects moved into each')
  console.log('PASS older settings')
}finally{app?.close();Date.now=now;rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
