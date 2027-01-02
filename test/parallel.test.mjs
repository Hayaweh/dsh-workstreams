import assert from 'node:assert/strict'
import {engine,acronym} from '../src/engine/core.js'
import {place,workspace} from '../src/engine/isolation.js'
import {stay} from '../src/guards/guard.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// Several objectives at once, against real Git worktrees and a mock DSH.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-parallel-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const window=leftPct=>({window:'7d',leftPct,resetsAt:new Date(Date.now()+3600000).toISOString()})
const plans=[{provider:'anthropic',measuredMinutesAgo:1,windows:[window(50)]},{provider:'openai',measuredMinutesAgo:1,windows:[window(50)]}]
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'gpt'}
const sessions=new Map(),prompts=[],archived=new Set();let broken='',stuck='',app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:plans})})},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'}],listModels:async p=>[{id:p==='openai'?'gpt':'opus'}],resolveModelInfo:async()=>({})},
  get:name=>name==='sessionTitle'?{rename:(s,title)=>{sessions.get(s.id).title=title}}:undefined,
  workspaceRegistry:{create:async path=>({id:'w:'+path}),archiveSession:async sid=>{if(sid===stuck)throw Error('busy');archived.add(sid)}},
  workingDirectory:{get:s=>sessions.get(s.id).cwd,set:async(agent,path)=>{const s=sessions.get(agent.session.id);assert.equal(s.cwd,s.home);assert.ok(app.find(agent.session).worker);s.cwd=path;s.queue=[{placement:'context'}]}},
  agents:{get:sid=>({session:{id:sid,header:{cwd:sessions.get(sid).home}},model:{select:s=>{sessions.get(sid).model=s}}})},
  permissionPresets:{resolve:()=>({sandbox:'read-only',approval:'ask'}),current:s=>sessions.get(s.id).mode,set:(s,mode)=>{sessions.get(s.id).mode=mode}},
  sessionController:{
    create:async a=>{const id='s'+sessions.size;assert.equal(a.workspaceId,'w:'+cwd);assert.equal(a.cwd,undefined);sessions.set(id,{cwd,home:cwd,busy:true,reply:'',mode:'workspace-write'});return {sessionId:id}},
    resolveAgent:async()=>{},cancel:async({sessionId})=>{sessions.get(sessionId).busy=false},
    state:async({sessionId})=>({cursor:1,pendingInput:[],queue:sessions.get(sessionId).queue}),prompt:async a=>prompts.push([a.sessionId,a.content[0].text]),
    events:async({address:{sessionId}})=>({cursor:1,hasMore:false,records:[{event:{seq:0,type:'sandbox/mode',data:{mode:sessions.get(sessionId).mode}}},{event:{seq:1,type:'approval/policy',data:{policy:'ask'}}}]}),
    projections:async({sessionId})=>({kind:'sequenced',asOfSeq:1,values:{workingDirectory:sessions.get(sessionId).cwd,permissions:{currentValue:sessions.get(sessionId).mode}}}),
    wait:async({sessionId})=>{
      if(sessionId===broken)throw Error('monitor down')
      const s=sessions.get(sessionId)
      return {state:{cursor:42,running:s.busy,pendingInput:s.asks?[{}]:[]},reason:s.busy?'timeout':'idle',output:{records:s.reply?[{event:{type:'assistant/message',seq:40,data:{message:{source:s.model,content:[{type:'text',text:s.reply}]}}}}]:[]}}
    }}}
try{
  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at}).toString().trim()
  git(cwd,'init','-q');git(cwd,'config','user.name','Test');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgSign','false');git(cwd,'config','core.autocrlf','false')
  const put=(at,name,text)=>writeFileSync(join(at,name),text)
  put(cwd,'shared.txt','1\n2\n3\n4\n5\n6\n7\n');git(cwd,'add','-A');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD')
  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id)
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  await app.action({op:'project',name:'Trial',cwd})
  // Skips planning: that path is covered by test.mjs.
  async function add(goal,selection=claude,tasks=['Work']){
    await act('backlog',null,{goal});const o=P().objectives[0];o.state='staffing';o.index=0;o.brief='';o.planner=selection
    await act('approve',o.id,{items:tasks.map(task=>({role:'Engineer',mandate:'Build',task,scope:'workspace edits',selection}))});return o.id
  }
  const live=()=>P().objectives.filter(o=>o.live).length
  function done(id,reply='ok\nWORK_DONE'){const s=sessions.get(get(id).live.sid);s.busy=false;s.reply=reply}

  // Limit and order
  const a=await add('Alpha',claude,['One','Two']),b=await add('Beta'),c=await add('Gamma',gpt)
  await app.tick();await app.tick();await app.tick()
  assert.equal(live(),2);assert.ok(get(a).live&&get(b).live);assert.equal(get(c).state,'queued');assert.notEqual(get(a).tree.cwd,get(b).tree.cwd)
  await assert.rejects(app.action({op:'settings',limit:101}),/1–100/);await assert.rejects(app.action({op:'settings',limit:'2'}),/1–100/);await assert.rejects(app.action({op:'settings',limit:0}),/1–100/)
  await app.action({op:'settings',limit:1});await app.tick();assert.equal(live(),2) // lowering never stops work
  // A click on one objective survives progress in another, but a stale click on the same one does not.
  const stale={op:'pause',project:P().id,id:a,prev:0,orev:get(a).rev}
  done(b);put(get(b).tree.cwd,'shared.txt','1\n2\n3\n4\n5\n6\nBETA\n');await app.tick();assert.equal(get(b).state,'verification')
  await app.action(stale);assert.equal(get(a).state,'paused');assert.ok(get(a).live);await assert.rejects(app.action(stale),/changed while/)
  assert.equal(get(c).state,'queued') // limit 1 and Alpha is still running
  done(a);put(get(a).tree.cwd,'shared.txt','ALPHA\n2\n3\n4\n5\n6\n7\n');await app.tick();assert.equal(get(a).state,'paused');assert.equal(get(a).index,1)
  console.log('PASS session limit, approval order, independent clicks and pause')

  // Waits are kept for the timeline: a question to the owner here, quota below
  {const id=await add('Asks',gpt);await app.action({op:'settings',limit:4});await app.tick();const s=sessions.get(get(id).live.sid),r=get(id).runs[0]
   assert.equal(r.waits,undefined);s.asks=true;await app.tick();await app.tick();assert.equal(r.waits.length,1);assert.ok(r.waits[0].at>=r.at&&!r.waits[0].end)
   s.asks=false;await app.tick();assert.ok(r.waits[0].end>=r.waits[0].at);s.asks=true;await app.tick();assert.equal(r.waits.length,2)
   s.asks=false;done(id,'nope');await app.tick();await act('remove',id).catch(()=>{});await app.action({op:'settings',limit:1})}

  // Pacing: per subscription, only when it is on, and never for windows of a few hours
  {const w=plans[1].windows[0],set=x=>app.action({op:'settings',pacing:{account:'openai',...x}}),keep=w.leftPct
   for(const [bad,why] of [[{keep:91},/0–90/],[{mode:'fast'},/continuous/],[{every:5},/how often/],[{at:'25:00'},/time of day/],[{amount:0},/automatic/],[{last:99},/0–72/],[{account:'../x'},/subscription/]])await assert.rejects(set(bad),why);await assert.rejects(app.action({op:'settings',shares:{nobody:1}}),/share/);assert.equal(app.db.pacing,undefined)
   await set({mode:'steady',keep});const id=await add('Paced',gpt);await app.action({op:'settings',limit:100});await app.tick();assert.equal(get(id).state,'queued');assert.match(get(id).note,/^Waiting for pacing: this step would leave ChatGPT below 50%/)
   const other=await add('Unpaced plan');await app.tick();assert.ok(get(other).live,'the other subscription has room')
   w.window='5h';await app.action({op:'settings',limit:100});await app.tick();assert.ok(get(id).live,'a short window is not paced');done(id,'nope');done(other,'nope');await app.tick()
   w.window='7d';const low=await add('Lower target',gpt);await app.tick();assert.equal(get(low).state,'queued');await set({keep:4});await app.tick();assert.ok(get(low).live);assert.equal(app.db.pacing.openai.keep,4);done(low,'nope');await app.tick()
   // A budget needs the session logs. Without them nothing starts on it, and the page gets its state
   await set({mode:'budget',amount:50});const off=await add('Switched off',gpt);await app.tick();assert.equal(get(off).state,'queued');assert.match(get(off).note,/pacing: reading what was spent/);assert.deepEqual((await app.paces()).find(x=>x.id==='openai').mode,'budget');await app.action({op:'settings',shares:{[P().id]:3}});assert.deepEqual(app.db.shares,{[P().id]:3})
   await set({mode:'off',amount:null});assert.equal('amount' in app.db.pacing.openai,false);await app.action({op:'settings',shares:null});await app.tick();assert.ok(get(off).live);assert.equal(app.db.shares,undefined);done(off,'nope');await app.tick();delete app.db.pacing
   await app.action({op:'settings',limit:1});console.log('PASS pacing per subscription, target, short windows and off')}

  // Same file in two objectives, not merged yet: nothing to report
  assert.deepEqual([get(a).clash,get(b).clash],[[],[]])

  // Quota: each running session on the same subscription raises the bar; other providers are unaffected.
  await app.action({op:'settings',limit:4});await app.tick();assert.ok(get(c).live)
  plans[0].windows[0].leftPct=6;await act('resume',a,{selection:claude});await app.tick();assert.ok(get(a).live) // first on Claude needs over 5
  const d=await add('Delta');await app.tick();assert.equal(get(d).state,'queued');assert.match(get(d).note,/has 6% left, and a new session needs more than 6%\. Of that, 5% is always kept free, and 1% is for the session already running on it\./)
  // The owner's own limits: what is always kept free, and the share for each running session
  {
    await assert.rejects(app.action({op:'settings',free:{key:'anthropic',keep:91}}),/0–90/);await assert.rejects(app.action({op:'settings',free:{key:'a/b',keep:1}}),/subscription/);await assert.rejects(app.action({op:'settings',each:21}),/0–20/)
    await app.action({op:'settings',free:{key:'anthropic',keep:6},each:0});await app.tick();assert.equal(get(d).state,'queued');assert.match(get(d).note,/has 6% left, and a new session needs more than 6%\. Of that, 6% is always kept free\. It starts/)
    await app.action({op:'settings',free:{key:'anthropic',keep:40}});assert.ok(!(await app.route()).some(x=>x.provider==='anthropic'));assert.deepEqual(app.db.floors,{anthropic:40})
    plans[0].windows[0].leftPct=0;await app.action({op:'settings',each:3,free:{key:'anthropic',keep:0}});await app.tick();assert.match(get(d).note,/has 0% left, and a new session needs more than 0%\. It starts/)
    plans[0].windows[0].leftPct=6;await app.action({op:'settings',each:1,free:{key:'anthropic',keep:5}});assert.deepEqual(app.db.floors,{});await app.tick();assert.equal(get(d).state,'queued')
  }
  const e=await add('Epsilon',gpt);await app.tick();assert.ok(get(e).live) // not held up by Delta
  plans[0].windows[0].leftPct=11;await app.action({op:'settings',limit:4});await app.tick();assert.ok(get(d).live)
  {const waited=P().objectives.flatMap(o=>o.history).filter(e=>e.quota);assert.ok(waited.length>0&&waited.every(e=>e.state==='queued'&&e.quota>=e.at),'the start of a quota wait is kept')}
  console.log('PASS quota steps per subscription, waiting without blocking others')

  // Failure stays in one objective
  broken=get(c).live.sid;done(d,'Cannot continue\nBLOCKED');await app.tick()
  assert.equal(get(c).state,'running','one missed look is no reason to stop');{const now=Date.now;Date.now=()=>now()+301000;await app.tick();Date.now=now}
  assert.equal(get(c).state,'paused');assert.ok(get(c).live);assert.equal(get(d).state,'blocked');assert.equal(get(a).state,'running');assert.equal(get(e).state,'running')
  broken='';await app.tick();assert.equal(get(c).state,'running','goes on once it can be seen again');await act('cancel',e);await app.tick();assert.equal(get(e).state,'blocked');assert.equal(get(a).state,'running')
  done(c);await app.tick();assert.equal(get(c).state,'verification')

  // Restart with two running and one queued
  await act('resume',e,{selection:gpt});await app.tick();assert.ok(get(e).live);await app.action({op:'settings',limit:2})
  await act('resume',d,{selection:claude});await app.tick();const sent=prompts.length
  app.close();app=engine(ctx,file,trees,{access:async()=>true})
  assert.deepEqual([a,e,d].map(x=>get(x).state),['running','running','queued']);await app.tick();assert.equal(prompts.length,sent);assert.equal(app.db.limit,2)
  done(e);await app.tick();assert.equal(get(e).state,'verification')
  console.log('PASS isolated failures, stop, and restart without replay')

  // They conflict with each other, but neither is in the project yet, so there is nothing to resolve
  done(a);put(get(a).tree.cwd,'shared.txt','ALPHA\n2\n3\n4\n5\n6\nALPHA\n');await app.tick();assert.equal(get(a).state,'verification')
  assert.deepEqual([get(a).clash,get(b).clash],[[],[]]);await act('survey',a);assert.deepEqual(get(a).clash,[]);await assert.rejects(act('resolve',a,{other:b,selection:claude}),/counts once it is merged/)
  // Sessions belong to the project, work in the worktree, carry a name, and are archived on acceptance.
  {
    const r=get(a).runs.at(-1),s=sessions.get(r.sid),own={id:r.sid,header:{cwd}}
    assert.equal(s.home,cwd);assert.equal(s.cwd,get(a).tree.cwd);assert.match(s.title,/ · Engineer$/);assert.ok(!archived.has(r.sid))
    stay(app.find,own,null);stay(app.find,own,s.cwd);assert.throws(()=>stay(app.find,own,cwd),/stay in their worktree/);stay(app.find,{id:'other',header:{cwd}},cwd)
    const tree=get(a).tree,real=tree.cwd;tree.cwd+='-gone';assert.throws(()=>stay(app.find,own,null),/is gone/);tree.cwd=real
    stuck=r.sid;await act('accept',a);assert.equal(get(a).state,'accepted');assert.deepEqual(get(a).unfiled,[r.sid]);assert.match(get(a).note,/still busy/)
    stuck='';app.close();app=engine(ctx,file,trees,{access:async()=>true});await app.tick();assert.ok(archived.has(r.sid));assert.equal(get(a).unfiled,undefined)
  }
  await act('accept',b);assert.equal(get(b).note,'Sessions archived');assert.ok(get(b).runs.every(r=>archived.has(r.sid)))
  // Once one of them is merged, the other conflicts with the project
  const its=git(get(b).tree.cwd,'rev-parse','HEAD');await act('merge',b);assert.deepEqual([get(a).clash,get(b).clash],[[{id:null,conflict:true,files:['shared.txt']}],[]])
  const w=get(a).tree.cwd,before=git(w,'rev-parse','HEAD'),theirs=git(cwd,'rev-parse','HEAD')
  // Refused while the worktree is dirty; cancel restores the exact state
  put(w,'stray','x');await assert.rejects(act('resolve',a,{other:null,selection:claude}),/not committed/);rmSync(join(w,'stray'));assert.equal(get(a).items.length,2)
  await act('resolve',a,{other:null,selection:claude});assert.equal(get(a).items[2].role,'Integrator');assert.match(readFileSync(join(w,'shared.txt'),'utf8'),/<<<<<<<[\s\S]*\|\|\|\|\|\|\|/)
  await assert.rejects(act('unmerge',a),/No merge/);await act('pause',a);put(w,'junk','x');await act('unmerge',a)
  assert.equal(get(a).state,'verification');assert.equal(get(a).items.length,2);assert.equal(git(w,'status','--porcelain'),'');assert.equal(git(w,'rev-parse','HEAD'),before);assert.ok(get(a).clash[0].conflict)
  // Leftover markers are never committed; Retry commit works once they are gone
  await act('resolve',a,{other:null,selection:claude});await app.tick();const [sid,prompt]=prompts.at(-1);assert.equal(sid,get(a).live.sid);assert.match(prompt,/These files conflict:\nshared\.txt/);assert.match(prompt,/Merge the current project version/)
  done(a);await app.tick();assert.equal(get(a).state,'blocked');assert.match(get(a).note,/Conflict markers remain in shared\.txt/);assert.equal(git(w,'rev-parse','HEAD'),before)
  put(w,'shared.txt','ALPHA\n2\n3\n4\n5\n6\nBOTH\n');await act('recheck',a)
  assert.equal(get(a).state,'verification');assert.equal(git(w,'log','-1','--format=%P'),before+' '+theirs);assert.deepEqual([get(a).clash,get(b).clash],[[],[]])
  assert.equal(git(cwd,'rev-parse','HEAD'),theirs);assert.equal(git(cwd,'status','--porcelain'),'');assert.equal(git(get(b).tree.cwd,'rev-parse','HEAD'),its)
  // Conflict with the project's own newer commits
  put(cwd,'shared.txt','OWNER\n2\n3\n4\n5\n6\n7\n');git(cwd,'commit','-qam','owner');const mine=git(cwd,'rev-parse','HEAD')
  await act('survey',a);assert.deepEqual(get(a).clash,[{id:null,conflict:true,files:['shared.txt']}])
  await act('resolve',a,{other:null,selection:claude});await app.tick();put(w,'shared.txt','OWNER+ALPHA\n2\n3\n4\n5\n6\nBOTH\n');done(a);await app.tick()
  assert.equal(get(a).state,'verification');assert.deepEqual(get(a).clash,[]);assert.equal(git(cwd,'rev-parse','HEAD'),mine);git(cwd,'merge','-q','--ff-only',get(a).tree.branch)
  await assert.rejects(act('resolve',a,{other:null,selection:claude}),/no conflict/)
  console.log('PASS conflicts reported, resolved in the worktree, cancelled cleanly and never committed with markers')

  // Review feedback loop
  await app.action({op:'settings',limit:4});plans[0].windows[0].leftPct=90
  for(const suites of [0,9,1.5,'2'])await assert.rejects(app.action({op:'settings',suites}),/1–8 full test runs/);await app.action({op:'settings',suites:2});assert.equal(app.db.suites,2)
  await assert.rejects(app.action({op:'settings',rounds:101}),/0–100/)
  const roles=[['Engineer','workspace edits'],['Reviewer','read only'],['QA','read only']]
  async function crew(goal){
    await act('backlog',null,{goal});const o=P().objectives[0];Object.assign(o,{state:'staffing',index:0,brief:'',planner:claude})
    await act('approve',o.id,{items:roles.map(([role,scope])=>({role,mandate:'M',task:role+' task',scope,selection:claude}))});return o.id
  }
  let n=0
  async function turn(id,reply,edit=false){
    await app.tick();const o=get(id);assert.ok(o.live,o.state+' '+o.note);const text=prompts.at(-1)[1],role=o.live.role
    if(edit)put(o.tree.cwd,'loop.txt',String(n++));done(id,reply);await app.tick();return [role,text]
  }
  const shape=id=>get(id).items.map(x=>x.role[0]+(x.round||1)+(x.result?x.result[0]:'')).join(' ')
  let f=await crew('Loop')
  await turn(f,'v1\nWORK_DONE',true);let [,ask]=await turn(f,'Reviewed\nWORK_DONE');assert.match(ask,/CHANGES_NEEDED if the work must change/)
  await turn(f,'QA finding one\nCHANGES_NEEDED')
  // The engineer fixes it, then the earlier review and QA both run again.
  assert.equal(shape(f),'E1 R1 Q1r E2 R2 Q2');assert.equal(get(f).live.role,'Engineer');assert.ok(get(f).history.some(x=>x.note==='QA asked for changes. Round 2 starts with Engineer.'))
  let [who,text]=await turn(f,'v2\nWORK_DONE',true);assert.equal(who,'Engineer');assert.match(text,/Fix these findings from QA: "QA finding one/)
  ;[who,text]=await turn(f,'ok\nWORK_DONE');assert.equal(who,'Reviewer');assert.match(text,/earlier findings from QA/)
  await turn(f,'QA finding two\n**CHANGES_NEEDED**');await turn(f,'v3\nWORK_DONE',true);await turn(f,'ok\nWORK_DONE');await turn(f,'QA finding three\nCHANGES_NEEDED')
  assert.equal(get(f).state,'blocked');assert.match(get(f).note,/QA asks for changes after 2 extra rounds/);assert.deepEqual({...get(f).review,sid:0},{sid:0,role:'QA',fixer:'Engineer'})
  // One more round, then the owner is asked again.
  await act('again',f);await turn(f,'v4\nWORK_DONE',true);await turn(f,'ok\nWORK_DONE');await turn(f,'QA finding four\nCHANGES_NEEDED');assert.equal(get(f).state,'blocked');assert.match(get(f).note,/3 extra/)
  // Without a limit it goes on by itself, but stops when a round changes no files.
  await act('again',f,{unlimited:true});assert.ok(get(f).unlimited);await turn(f,'v5\nWORK_DONE',true);await turn(f,'ok\nWORK_DONE');await app.action({op:'settings',adviser:{provider:'openai',model:'gpt'}});await turn(f,'QA finding five\nCHANGES_NEEDED')
  // After five rounds of changes somebody looks at all of them first.
  assert.deepEqual([get(f).live.role,get(f).live.selection.model,get(f).items[get(f).index].fallbacks?.[0].model],['Adviser','gpt','opus']);await app.action({op:'settings',adviser:null});await turn(f,'Rebuild it\nWORK_DONE');
  assert.equal(get(f).live.role,'Engineer');assert.ok(get(f).history.some(x=>/Round 6 starts/.test(x.note)));await turn(f,'I disagree\nWORK_DONE');await turn(f,'ok\nWORK_DONE');await turn(f,'QA finding six\nCHANGES_NEEDED')
  assert.equal(get(f).state,'blocked');assert.match(get(f).note,/changed no files/)
  await act('rounds',f,{unlimited:false});assert.equal(get(f).unlimited,undefined);assert.ok(get(f).review)
  await act('overrule',f);assert.equal(get(f).state,'verification');assert.match(get(f).note,/Owner continued despite/);assert.ok(get(f).runs.at(-1).overruled);assert.ok(!get(f).runs.at(-1).passed);assert.equal(get(f).review,undefined)
  await assert.rejects(act('overrule',f),/no failed review/);await act('accept',f)
  // A reviewer that is stuck, an engineer that is blocked, a stopped review and a pause
  f=await crew('Stuck');await turn(f,'No idea\nBLOCKED');assert.equal(get(f).state,'blocked');assert.equal(get(f).review,undefined);await assert.rejects(act('again',f),/no failed review/)
  await act('resume',f,{selection:claude});await turn(f,'v1\nWORK_DONE',true);await turn(f,'No editor open\nBLOCKED');assert.equal(get(f).state,'blocked');assert.equal(get(f).items.length,3);assert.ok(get(f).review)
  app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.ok(get(f).review) // survives a restart
  await act('overrule',f);await app.tick();assert.ok(get(f).live);assert.match(prompts.at(-1)[1],/owner chose to continue despite this report">\nNo editor open/)
  sessions.get(get(f).live.sid).reply='partial\nCHANGES_NEEDED';await act('cancel',f);await app.tick();assert.equal(get(f).state,'blocked');assert.equal(get(f).review,undefined)
  await act('resume',f,{selection:claude});await app.tick();await act('pause',f);done(f,'Late finding\nCHANGES_NEEDED');await app.tick()
  assert.equal(get(f).state,'paused');assert.equal(shape(f),'E1 R1o Q1r E2 R2 Q2');await app.tick();assert.ok(!get(f).live)
  // Setting 0 always asks
  await app.action({op:'settings',rounds:0});f=await crew('Ask');await turn(f,'v1\nWORK_DONE',true);await turn(f,'Fix it\nCHANGES_NEEDED');assert.equal(get(f).state,'blocked');assert.match(get(f).note,/Reviewer asks for changes\.$/)
  // Owner decisions reach every later role, and a blocked report reaches the next attempt
  await app.action({op:'settings',rounds:2});f=await crew('Decide')
  ;[who,text]=await turn(f,'Two rules clash.\n**OWNER DECISION**\nKeep v2 or convert it? I recommend converting.\nBLOCKED',true);assert.match(text,/a line OWNER DECISION/);assert.ok(!/An earlier attempt|Owner decisions/.test(text))
  assert.equal(get(f).state,'blocked');assert.deepEqual({...get(f).asks,sid:0},{sid:0,role:'Engineer',changes:false,question:'Keep v2 or convert it? I recommend converting.',next:'Reviewer'});assert.equal(get(f).review,undefined)
  app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.ok(get(f).asks,'survives a restart')
  await assert.rejects(act('decide',f,{then:'retry',text:'  '}),/Write your decision/);await assert.rejects(act('decide',f,{then:'fix',text:'x'}),/Only a review/);await assert.rejects(act('decide',f,{then:'accept',text:'x'}),/what happens next/);assert.equal(get(f).decisions,undefined,'a refused choice records nothing')
  await act('decide',f,{then:'retry',text:'Convert it.'});assert.equal(get(f).state,'queued');assert.equal(get(f).asks,undefined);await assert.rejects(act('decide',f,{then:'retry',text:'again'}),/nothing to decide/)
  await act('pause',f);assert.equal(get(f).asks,undefined,'an answered question does not come back');await act('resume',f,{selection:claude})
  ;[who,text]=await turn(f,'v1\nWORK_DONE',true);assert.equal(who,'Engineer');assert.match(text,/earlier attempt at this assignment stopped[^\n]*Two rules clash/);assert.match(text,/They replace the objective[^\n]*:\n- Convert it\./)
  // A reviewer that needs an answer reviews again itself. The engineer is not involved.
  ;[who,text]=await turn(f,'Cannot run the lane\nBLOCKED');assert.equal(who,'Reviewer');assert.match(text,/- Convert it\./);assert.ok(!/An earlier attempt/.test(text));assert.equal(get(f).asks.question,undefined)
  await act('decide',f,{then:'retry',text:'Use the saved log.'});assert.equal(shape(f),'E1 R1 Q1');[who,text]=await turn(f,'ok\nWORK_DONE');assert.equal(who,'Reviewer');assert.match(text,/Cannot run the lane/);assert.match(text,/- Convert it\.\n- Use the saved log\./)
  ;[who,text]=await turn(f,'Wrong colour\nCHANGES_NEEDED');assert.equal(who,'QA');assert.equal(get(f).live.role,'Engineer','asking for changes still loops by itself');await act('cancel',f);await app.tick();assert.equal(get(f).asks,undefined,'nothing to decide after Stop')
  await act('resume',f,{selection:claude});await turn(f,'Nothing to fix\nBLOCKED',true);const kept=get(f).tree.head;await act('pause',f).catch(()=>{});await act('decide',f,{then:'next',text:'Blue is right.'})
  assert.equal(get(f).state,'queued');assert.notEqual(get(f).tree.head,kept,'its edits are committed before the review');assert.equal(shape(f),'E1 R1 Q1r E2o R2 Q2');[who,text]=await turn(f,'ok\nWORK_DONE');assert.equal(who,'Reviewer');assert.match(text,/owner chose to continue despite this report">\nNothing to fix/);assert.match(text,/- Blue is right\./)
  await turn(f,'Still wrong\nBLOCKED');assert.equal(get(f).asks.role,'QA');await act('decide',f,{then:'fix',text:'Make it blue.'});assert.equal(shape(f),'E1 R1 Q1r E2o R2 Q2r E3 R3 Q3');await turn(f,'v3\nWORK_DONE',true);await turn(f,'ok\nWORK_DONE');await turn(f,'Hm\nBLOCKED')
  await assert.rejects(act('decide',f,{then:'next',text:'x'.repeat(50001)}),/1–50000/);await act('decide',f,{then:'next'});assert.equal(get(f).state,'verification');await act('accept',f)
  f=await crew('Alone');get(f).items.length=1;await turn(f,'Stuck\nBLOCKED');assert.equal(get(f).asks.next,undefined);await assert.rejects(act('decide',f,{then:'next',text:'go on'}),/no next role/);assert.equal(get(f).decisions,undefined);await act('decide',f,{then:'retry',text:'Try X'});await turn(f,'v\nWORK_DONE',true);await act('accept',f)
  // Research: agreeing goes on to the next role, which gets the whole report. Only sending it back repeats it.
  const study=async goal=>{const id=await crew(goal),o=get(id);Object.assign(o.items[0],{role:'Researcher',scope:'read only',job:'Researcher',kind:'research'});Object.assign(o.items[1],{role:'Artist',scope:'workspace edits',job:'Designer',kind:'make'});return id},long='Plants: cedar, beech\n'+'x'.repeat(9000)
  f=await study('Study');[who,text]=await turn(f,long+'\nLicence is open\nBLOCKED');assert.equal(who,'Researcher');assert.match(text,/no reason for BLOCKED/)
  assert.deepEqual([get(f).state,get(f).asks.research,get(f).asks.next,get(f).review],['blocked',true,'Artist',undefined]);assert.match(get(f).note,/needs your decision/)
  await act('decide',f,{then:'retry',text:'Check the fern too.'});[who,text]=await turn(f,long+'\nFern added\nBLOCKED');assert.equal(who,'Researcher');assert.match(text,/Plants: cedar/);assert.match(text,/Build on it/);assert.match(text,/- Check the fern too\./)
  await act('decide',f,{then:'next',text:'Follow your recommendation.'});assert.equal(shape(f),'R1 A1 Q1');assert.ok(get(f).runs.at(-1).passed);assert.match(get(f).note,/Artist is next/)
  ;[who,text]=await turn(f,'v1\nWORK_DONE',true);assert.equal(who,'Artist');assert.match(text,/Plants: cedar/);assert.match(text,/- Follow your recommendation\./);assert.ok(!/continue despite/.test(text))
  await turn(f,'Which one?\nBLOCKED');assert.deepEqual([get(f).asks.research,get(f).review.fixer],[undefined,'Artist']);await act('decide',f,{then:'next',text:'The first.'});assert.equal(get(f).state,'verification');await act('accept',f)
  // On its own it ends the objective. A check of existing work is still a review.
  f=await study('Only study');get(f).items.length=1;await turn(f,'Answer\nBLOCKED');assert.equal(get(f).asks.next,undefined);await act('decide',f,{then:'next'});assert.equal(get(f).state,'verification');await act('accept',f)
  f=await study('Check');Object.assign(get(f).items[0],{role:'Reviewer',job:'Reviewer',kind:'check'});await app.tick();get(f).branch='main';await turn(f,'Broken\nBLOCKED');assert.deepEqual([get(f).asks.research,get(f).review.fixer],[undefined,null]);await act('delete',f,{keep:false}).catch(()=>{})
  console.log('PASS research goes on with the owner\'s answer and hands over the whole report')
  console.log('PASS owner decisions, blocked reports, skipping an editor and refused choices')
  console.log('PASS review rounds, limits, owner choices, idle rounds, stuck reviewers, pause and restart')

  // IDs: defaults, uniqueness, collisions, renaming, and boards from before IDs
  assert.deepEqual(['SpaceRacer','Recipe book','SandGarden','.dsh','x','3D 日本'].map(x=>acronym(x)),['SR','RB','SG','DSH','WS','WS'])
  assert.equal(acronym('SpaceRacer',k=>['SR','SR2'].includes(k)),'SR3')
  const twin=join(temp,'twin');mkdirSync(twin);await app.action({op:'project',name:'Trial',cwd:twin});assert.equal(P().key,'TRI2')
  await assert.rejects(app.action({op:'key',project:P().id,prev:P().rev||0,key:'TRI'}),/already uses/);await assert.rejects(app.action({op:'key',project:P().id,prev:P().rev||0,key:'A-B'}),/2–6/)
  await app.action({op:'key',project:P().id,prev:P().rev||0,key:' tw '});assert.equal(P().key,'TW')
  mkdirSync(join(trees,'TW-1'));git(twin,'init','-q');git(twin,'config','user.name','T');git(twin,'config','user.email','t@example.invalid');git(twin,'commit','-q','--allow-empty','-m','x');git(twin,'branch','workstreams/TW-2')
  await act('backlog',null,{goal:'Skip used names'});assert.equal(P().objectives[0].key,'TW-3')
  // Worktree folder: outside repositories only, and changing it leaves existing worktrees alone.
  {
    const set=home=>app.action({op:'settings',home}),before=app.db.home;assert.equal(before,trees)
    await assert.rejects(set('trees'),/full folder path/);await assert.rejects(set(join(cwd,'inside','deep')),/inside a Git repository/);assert.ok(!existsSync(join(cwd,'inside')))
    writeFileSync(join(temp,'plain'),'x');await assert.rejects(set(join(temp,'plain','x')),/Cannot use the worktree folder/);assert.equal(app.db.home,before)
    const q=app.db.projects.find(x=>x.cwd===cwd),o=q.objectives.find(x=>x.tree?.home&&!x.tree.removed),was=o.tree.cwd;assert.equal(dirname(was),trees)
    await set(join(temp,'new','home'));assert.equal(app.db.home,join(temp,'new','home'));assert.ok(existsSync(app.db.home))
    assert.equal(await workspace(q,o,()=>{},app.db.home),was)
    const fresh={id:o.id.replace(/^.{8}/,'00000000'),key:'TRI-900',runs:[]};assert.equal(await workspace(q,fresh,()=>{},app.db.home),join(temp,'new','home','TRI-900'));assert.equal(fresh.tree.home,app.db.home)
    app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.equal(app.db.home,join(temp,'new','home'))
  }
  app.close();{
    const old=JSON.parse(readFileSync(file,'utf8')),p=old.projects.find(x=>x.name==='Trial'&&x.key==='TRI'),n=p.objectives.length,keep=p.objectives.at(-1)
    for(const x of old.projects){delete x.key;delete x.last;for(const o of x.objectives)delete o.key}
    keep.tree={...keep.tree,home:undefined,cwd:join(temp,'ws-'+keep.id),branch:'workstreams/'+keep.id};writeFileSync(file,JSON.stringify(old))
    app=engine(ctx,file,trees,{access:async()=>true});const q=app.db.projects.find(x=>x.id===p.id),o=q.objectives.at(-1)
    assert.deepEqual([q.objectives.at(-1).key.split('-')[1],q.objectives[0].key.split('-')[1],q.last],['1',String(n),n]);assert.equal(new Set(app.db.projects.map(x=>x.key)).size,2)
    // Old work keeps its long folder; new work uses the ID.
    assert.equal(place(q,o).cwd,o.tree.cwd);assert.equal(place(q,{id:o.id,key:'GR-7'},trees).cwd,join(trees,'GR-7'));assert.throws(()=>place(q,{id:o.id,key:'../x'},trees),/Invalid/)
  }
  console.log('PASS objective IDs, short worktree names, used names skipped and old boards numbered')
}finally{
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-parallel-/);rmSync(temp,{recursive:true})
}
