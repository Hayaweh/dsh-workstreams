import assert from 'node:assert/strict'
import {engine,quota} from '../src/engine/core.js'
import {permissions} from '../src/engine/isolation.js'
import {refuse} from '../src/guards/guard.js'
import {mkdtempSync,realpathSync,symlinkSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-test-')),cwd=join(temp,'owner repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
let work,sandbox='workspace-write'
const selection={provider:'anthropic',model:'fable',reasoningEffort:'high'}
const window=(label,leftPct)=>({window:label,leftPct,resetsAt:new Date(Date.now()+3600000).toISOString()})
const plan={provider:'anthropic',measuredMinutesAgo:3,windows:[window('7d',50),window('7d · Fable',18)]}
const prompts=[],selected=[]
let message='',busy=false
let moved;const filed=[]
const ctx={get:()=>undefined,workspaceRegistry:{create:async path=>{assert.equal(path,cwd);return {id:'home'}},archiveSession:async sid=>filed.push(sid)},workingDirectory:{get:()=>moved??cwd,set:async(_,path)=>{moved=work=path;assert.notEqual(work,cwd);assert.equal(dirname(work),trees)}},tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan]})})},llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'fable'}],resolveModelInfo:async()=>({reasoning:{efforts:[{id:'high'}]}})},
  agents:{get:()=>({model:{select:s=>selected.push(s)}})},sessionController:{
    create:async a=>{assert.deepEqual(a,{workspaceId:'home'});moved=undefined;return {sessionId:'session-'+prompts.length}},resolveAgent:async()=>{},state:async()=>({cursor:1,pendingInput:[]}),prompt:async a=>prompts.push(a.content[0].text),
    events:async()=>({cursor:1,hasMore:false,records:[{event:{seq:0,type:'sandbox/mode',data:{mode:sandbox}}},{event:{seq:1,type:'approval/policy',data:{policy:'ask'}}}]}),projections:async()=>({kind:'sequenced',asOfSeq:1,values:{workingDirectory:work,permissions:{currentValue:sandbox}}}),
    wait:async()=>({state:{cursor:42,running:busy,pendingInput:[]},reason:busy?'timeout':'idle',output:{records:[{event:{type:'assistant/message',seq:40,data:{message:{source:selection,content:[{type:'text',text:message}]}}}},{event:{type:'assistant/message',seq:36,data:{message:{source:selection,content:[{type:'tool-call'}]}}}}]}})
  }}
try{
  mkdirSync(cwd)
  const git=(...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgSign=false','-c','core.hooksPath=NUL',...args],{cwd})
  git('init','-q');git('config','user.name','Test');git('config','user.email','test@example.invalid')
  writeFileSync(join(cwd,'sample'),'base');git('add','sample');git('commit','-qm','base');writeFileSync(join(cwd,'sample'),'dirty')
  const base=git('rev-parse','HEAD').toString().trim()
  assert.equal(quota([plan],'anthropic','fable'),18);assert.equal(quota([plan],'anthropic','opus'),50)
  assert.equal(quota([{...plan,stale:true}],'anthropic','fable'),null)
  let app=engine(ctx,file,trees,{access:async()=>true}),id,project
  const act=(op,data={})=>{const p=app.db.projects.find(x=>x.id===project);return app.action({op,project,id,prev:p?.rev||0,orev:p?.objectives.find(x=>x.id===id)?.rev||0,...data})}
  await act('project',{name:'Trial',cwd});project=app.db.projects[0].id
  await act('brief',{brief:'Important decisions'})
  await assert.rejects(act('plan',{selection:{provider:'kimi'},goal:'x'}))
  await act('plan',{selection,goal:'Fix issue'});id=app.db.projects[0].objectives[0].id
  const obj=()=>app.db.projects[0].objectives[0]
  assert.equal(app.db.projects[0].key,'TRI');assert.equal(obj().key,'TRI-1')
  await app.tick();assert.match(obj().note,/Read-only/);assert.equal(prompts.length,0)
  assert.equal(readFileSync(join(work,'sample'),'utf8'),'base')
  const api=ctx.sessionController
  const gate=()=>permissions(api,'session-0','workspace edits',work,1)
  assert.equal((await gate()).approval,'ask')
  await assert.rejects(permissions(api,'session-0','workspace edits',cwd,1))
  const events=api.events,page=await events();api.events=async()=>page
  page.records[1].event.data.policy='never';await assert.rejects(gate())
  page.records[1].event.data.policy='ask';page.hasMore=true;await assert.rejects(gate())
  api.events=events
  const get=ctx.agents.get
  ctx.agents.get=id=>({...get(id),session:{id,header:{cwd:work}}})
  ctx.permissionPresets={resolve:()=>({sandbox:'read-only',approval:'ask'}),current:()=>sandbox,set:(session,mode)=>{assert.equal(session.id,'session-0');assert.equal(mode,'read-only');sandbox=mode}}
  await act('recheck');await app.tick();assert.match(prompts[0],/Important decisions/);assert.equal(sandbox,'read-only')
  const items=['Engineer','Review'].map(role=>({role,task:role,mandate:'Focused work',selection}))
  message=JSON.stringify(items.map((x,i)=>({...x,scope:['full access','read only'][i]})));await app.tick();await app.tick();assert.equal(obj().state,'staffing');assert.deepEqual(obj().items.map(x=>x.scope),[undefined,'read only']);assert.match(prompts[0],/roles that check, test or research are "read only"/);assert.equal(prompts.length,1);assert.equal(obj().items[0].selection,undefined)
  await act('approve',{items,preset:'Default'});assert.equal(app.db.presets.length,1)
  const specialist={role:'QA',mandate:'Check results',scope:'read only',tools:'read only',count:2}
  await act('savePreset',{name:'Default',roles:[specialist]});assert.equal(app.db.presets.length,2)
  await assert.rejects(act('savePreset',{name:'Default',roles:[specialist]}))
  await act('savePreset',{name:'Default',roles:[{...specialist,count:3}],replace:true})
  assert.equal(app.db.presets[0].roles[0].count,3);assert.equal(obj().items.length,2)
  {
    // The role library: one role in all its teams, roles without a team, and what may not be removed
    const of=(team,role)=>app.db.presets.find(x=>x.name===team).roles.find(x=>x.role===role),count=app.db.presets.length,name=specialist.role
    await act('savePreset',{name:'Second',roles:[{...specialist,mandate:'Its own words'},{role:'Extra',mandate:'More'}]});await act('saveRole',{was:name.toUpperCase(),role:{scope:'read only'}})
    assert.deepEqual([of('Default',name).scope,of('Default',name).count,of('Second',name).scope,of('Second',name).mandate],['read only',3,'read only','Its own words'])
    await act('saveRole',{was:name,role:{role:'Renamed'}});assert.ok(of('Default','Renamed')&&of('Second','Renamed'));await assert.rejects(act('saveRole',{was:'Renamed',role:{role:'extra'}}),/already a role/);await assert.rejects(act('saveRole',{was:'Renamed',role:{mandate:' '}}));await assert.rejects(act('saveRole',{was:'Nobody',role:{mandate:'x'}}),/no longer/)
    // Models of several roles at once: each copy by what it has now, all or nothing
    {
      const m=(model,reasoningEffort)=>({provider:'p',model,...(reasoningEffort?{reasoningEffort}:{})}),shot=structuredClone([app.db.presets,app.db.roles]),sel=(t,r)=>of(t,r).selection
      await act('saveRole',{was:'Extra',role:{selection:m('one','high'),fallbacks:[m('two'),m('three')]}})
      const was=sel('Default','Renamed')??null;const had=(t,r,selection)=>({selection,scope:of(t,r).scope,tools:of(t,r).tools}),ex=s=>had('Second','Extra',s);await assert.rejects(act('roleSet',{changes:[{was:'extra',from:ex(m('one','high')),to:{selection:m('two','low')}},{was:'Extra',from:ex(m('one','low')),to:{selection:m('two')}}]}),/changed meanwhile/);assert.deepEqual(sel('Second','Extra'),m('one','high'),'nothing was saved')
      await act('roleSet',{changes:[{was:'extra',from:ex(m('one','high')),to:{selection:m('two','low')}},{was:'Renamed',from:had('Default','Renamed',was),to:{selection:m('one')}}]});assert.deepEqual(sel('Second','Extra'),m('two','low'));assert.deepEqual(of('Second','Extra').fallbacks,[m('three')]);assert.deepEqual(sel('Default','Renamed'),m('one'))
      // Rights and tool instructions alone leave the model, and a role that changed since then is not overwritten
      const old=ex(m('two','low'));await act('roleSet',{changes:[{was:'Extra',from:old,to:{scope:'read only',tools:'Read and search only'}}]});assert.deepEqual(ex(sel('Second','Extra')),{selection:m('two','low'),scope:'read only',tools:'Read and search only'});assert.deepEqual(of('Second','Extra').fallbacks,[m('three')])
      await assert.rejects(act('roleSet',{changes:[{was:'Extra',from:old,to:{selection:null}}]}),/changed meanwhile/)
      for(const to of [{scope:'everything'},{tools:'x'.repeat(401)},{},{mandate:'x'}])await assert.rejects(act('roleSet',{changes:[{was:'Extra',from:ex(m('two','low')),to}]}),RangeError)
      await act('roleSet',{changes:[{was:'Extra',from:ex(m('two','low')),to:{selection:null,tools:''}}]});assert.ok(!sel('Second','Extra'));assert.deepEqual([of('Second','Extra').scope,of('Second','Extra').tools],['read only','']);await assert.rejects(act('roleSet',{changes:[]}),/Select roles/)
      app.db.presets=shot[0];if(shot[1])app.db.roles=shot[1];else delete app.db.roles
    }
    await act('saveRole',{was:'Renamed',role:{role:name,scope:specialist.scope||'inherit'}});await act('saveRole',{role:{role:'Lonely',mandate:'Alone'}});await assert.rejects(act('saveRole',{role:{role:'lonely',mandate:'Again'}}),/already/);assert.deepEqual(app.db.roles.map(x=>x.role),['Lonely'])
    await assert.rejects(act('removeRole',{was:'Extra'}),/out of its teams first: Second/);await act('removePreset',{name:'Second',replace:true});assert.deepEqual(app.db.roles.map(x=>x.role),['Lonely','Extra'],'the roles of a removed team stay, unless another team has them')
    await act('savePreset',{name:'Third',project:null,roles:[{role:'extra',mandate:'More'}]});assert.deepEqual(app.db.roles.map(x=>x.role),['Lonely']);await act('removePreset',{name:'Third',project:null,replace:true});for(const was of ['Lonely','extra'])await act('removeRole',{was});assert.deepEqual(app.db.roles,[]);assert.equal(app.db.presets.length,count)
  }
  await act('removePreset',{name:'Default',replace:true});assert.equal(app.db.presets.length,1);app.db.roles=[]
  plan.windows[1].leftPct=3;await app.tick();assert.equal(obj().state,'queued');assert.match(obj().note,/Waiting/);await act('pause');assert.equal(prompts.length,1)
  sandbox='workspace-write';plan.windows[1].leftPct=9;await act('resume',{selection});await app.tick();busy=true;await app.tick()
  sandbox='read-only';writeFileSync(join(work,'engineer.txt'),'done')
  await act('pause');app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.equal(obj().state,'paused');busy=false;message='tests passed\nWORK_DONE';await app.tick();await app.tick();assert.equal(prompts.length,2)
  assert.match(prompts[1],/Do not run git add/);const first=obj().runs[1].commit
  assert.equal(git('log','-1','--format=%s',obj().tree.branch).toString().trim(),'Engineer: Engineer')
  assert.equal(git('rev-parse',first+'^').toString().trim(),base);assert.equal(git('show',first+':engineer.txt').toString(),'done')
  assert.equal(git('rev-parse','HEAD').toString().trim(),base)
  const revised={...specialist,task:'Verify tests',selection}
  await assert.rejects(act('restaff',{items:[{...revised,count:12}]}))
  await act('restaff',{items:[revised]});assert.equal(obj().items.length,3);assert.equal(obj().items[0].role,'Engineer')
  await app.tick();assert.match(prompts[2],/tests passed/);assert.match(prompts[2],/Instance 1 of 2/);assert.match(prompts[2],/Owner scope: read only/)
  await assert.rejects(act('restaff',{items:[revised]}))
  message='BLOCKED';await app.tick();assert.equal(obj().state,'blocked');await assert.rejects(act('accept'))
  await act('restaff',{items:[items[1]]});await app.tick();message='approved\nWORK_DONE'
  const lock=join(obj().tree.admin,'index.lock'),nested=join(work,'nested'),sent=prompts.length
  writeFileSync(join(work,'stray.txt'),'x');writeFileSync(lock,'');await app.tick()
  assert.equal(obj().state,'blocked');assert.ok(obj().unsaved);assert.match(obj().note,/Could not commit/);await assert.rejects(act('accept'))
  rmSync(lock);mkdirSync(nested);execFileSync('git',['init','-q'],{cwd:nested});execFileSync('git',['-c','user.name=T','-c','user.email=t@example.invalid','commit','-qm','n','--allow-empty'],{cwd:nested})
  await act('recheck');assert.match(obj().note,/nested Git/);assert.equal(obj().index,1)
  rmSync(nested,{recursive:true,force:true});await act('recheck');assert.equal(obj().state,'verification');assert.equal(prompts.length,sent)
  assert.equal(git('log','-1','--format=%s',obj().tree.branch).toString().trim(),'Changes present after read-only Review')
  assert.equal(git('ls-tree','--name-only',obj().tree.branch).toString().trim(),'engineer.txt\nsample\nstray.txt')
  await act('accept');assert.equal(obj().state,'accepted');console.log('PASS host commit per assignment, failure kept and retried without a new session')
  {
    let mode='workspace-write',list=[],fail=false
    const fake={sandboxPolicy:{resolve:()=>({mode})},tools:{execute:async a=>{assert.equal(a.agent,undefined);return {results:[{result:{isError:fail,content:[{text:JSON.stringify({sessions:list})}]}}]}}}}
    const sid=obj().runs[1].sid,call=(name,args={},session={id:sid})=>refuse(fake,app.find,{name,arguments:args,agent:{session}})
    const child={id:'child',header:{cwd:work}},g='mcp__godot-ai__'
    assert.equal(await call(g+'scene_save',{},{id:'other',header:{cwd}}),undefined)
    assert.equal(await call('write'),undefined);assert.equal(await call('skill_manage',{action:'patch'}),undefined)
    assert.match(await call(g+'scene_save'),/No Godot editor/)
    list=[{session_id:'main',project_path:cwd},{session_id:'sibling',project_path:temp}];assert.match(await call(g+'scene_save',{session_id:'main'}),/No Godot editor/)
    list.push({session_id:'mine',project_path:work.replaceAll('\\','/')+'/'})
    assert.match(await call(g+'scene_save'),/session_id.*mine/);assert.match(await call(g+'scene_save',{session_id:'main'}),/session_id/)
    assert.equal(await call(g+'scene_save',{session_id:'mine'}),undefined);assert.match(await call(g+'scene_save',{},child),/session_id/)
    for(const t of ['session_activate','client_manage','custom_thing'])assert.match(await call(g+t,{session_id:'mine'}),/outside this worktree/)
    assert.match(await call('read_mcp_resource',{server:'godot-ai'}),/active/)
    mode='read-only'
    assert.match(await call(g+'scene_save',{session_id:'mine'}),/read-only/);assert.equal(await call(g+'node_find',{session_id:'mine'}),undefined)
    assert.match(await call(g+'editor_screenshot',{session_id:'mine',save_to:'res://x.png'}),/read-only/)
    assert.match(await call('obsidian_create_note'),/read-only/);assert.match(await call('skill_manage',{action:'patch'}),/read-only/)
    assert.equal(await call('skill_manage',{action:'view'}),undefined);assert.equal(await call('skill_manage',{action:'patch'},child),undefined)
    fail=true;assert.match(await call(g+'node_find',{session_id:'mine'}),/No call was made/)
    console.log('PASS worktree-only Godot calls and read-only tool refusals')
  }
  console.log('PASS role presets, overrides, instance cap, live lock and revised staffing')
  assert.equal(selected.length,5);assert.deepEqual(selected[0],selection)
  assert.equal(work,obj().tree.cwd);writeFileSync(join(work,'sample'),'changed')
  await assert.rejects(act('inspect'),/not committed/);await assert.rejects(act('cleanup',{confirm:work}),/not committed/)
  writeFileSync(join(work,'sample'),'base');writeFileSync(join(cwd,'.git','info','exclude'),'cache/\n*.log\n')
  const outside=join(temp,'outside');mkdirSync(outside);writeFileSync(join(outside,'precious'),'keep')
  mkdirSync(join(work,'cache'));writeFileSync(join(work,'cache','blob'),'x');symlinkSync(outside,join(work,'cache','link'),'junction')
  await assert.rejects(act('cleanup',{confirm:work}),/Review the list/);assert.deepEqual(obj().tree.ignored,['cache/'])
  await act('inspect');writeFileSync(join(work,'new.log'),'x');await assert.rejects(act('cleanup',{confirm:work}),/Review the list/)
  await assert.rejects(act('cleanup',{confirm:cwd}),/path/);assert.ok(existsSync(join(work,'cache','blob')))
  const held=join(work,'cache','held');mkdirSync(held)
  const holder=spawn(process.execPath,['-e','console.log(1);setInterval(()=>{},1000)'],{cwd:held,stdio:['ignore','pipe','ignore']})
  try{await once(holder.stdout,'data');await assert.rejects(act('cleanup',{confirm:work}),/in use/)}finally{holder.kill();await once(holder,'exit')}
  assert.ok(obj().tree.removing);app.close();app=engine(ctx,file,trees,{access:async()=>true})
  await act('inspect');await act('cleanup',{confirm:work});assert.ok(!existsSync(work));assert.ok(obj().tree.removed)
  assert.equal(readFileSync(join(outside,'precious'),'utf8'),'keep');assert.equal(git('worktree','list').toString().trim().split('\n').length,1)
  git('rev-parse','--verify',obj().tree.branch);assert.equal(readFileSync(join(cwd,'sample'),'utf8'),'dirty')
  console.log('PASS isolated HEAD, native scope gate, dirty refusal, clean removal and retained branch')
  const accepted=id
  await assert.rejects(act('backlog',{goal:'Invalid',after:'missing'}))
  await act('backlog',{goal:'Failed acknowledgement',after:accepted});id=obj().id
  const ready=id
  await act('backlog',{goal:'Dependent',after:ready});id=obj().id
  assert.equal(new Set(app.db.projects[0].objectives.map(o=>o.key)).size,app.db.projects[0].objectives.length)
  app.close();app=engine(ctx,file,trees,{access:async()=>true});await app.tick();assert.equal(prompts.length,4)
  await assert.rejects(act('startDraft',{selection}),/prerequisite/)
  id=ready;await act('startDraft',{selection});await assert.rejects(act('startDraft',{selection}))
  const asked=[];ctx.sessionController.prompt=async a=>{asked.push(a.requestId);throw Error('timeout')}
  const started=()=>app.db.projects[0].objectives.find(x=>x.id===ready)
  message='';await app.tick();assert.equal(started().state,'running');assert.ok(started().live)
  await assert.rejects(act('removeProject',{confirm:'Trial'}),/active session/)
  app.close();app=engine(ctx,file,trees,{access:async()=>true});{const now=Date.now;let on=0;Date.now=()=>now()+on;for(let i=0;i<8;i++){await app.tick();on+=31000;plan.windows.forEach(w=>{w.resetsAt=new Date(now()+9e8).toISOString()})}Date.now=now}
  assert.equal(started().state,'blocked');assert.match(started().note,/did not accept/);assert.equal(asked.length,6);assert.equal(new Set(asked).size,1,'always the same request, which DSH accepts once')
  assert.equal(obj().state,'backlog');console.log('PASS persistent backlog, prerequisite gate and no duplicate start')
  {
    const tree=started().tree,p=app.db.projects[0],other=join(temp,'other');mkdirSync(other)
    await act('project',{name:'Other',cwd:other});await act('savePreset',{name:'Local',project,roles:[specialist]})
    await assert.rejects(act('removeProject',{}),/exactly/);await assert.rejects(act('removeProject',{confirm:'trial'}),/exactly/)
    writeFileSync(join(tree.cwd,'unsaved.txt'),'x');await assert.rejects(act('removeProject',{confirm:'Trial'}),e=>/not committed/.test(e.message)&&e.message.includes(tree.cwd))
    assert.ok(existsSync(join(tree.cwd,'unsaved.txt')));assert.ok(app.db.projects.includes(p))
    rmSync(join(tree.cwd,'unsaved.txt'));mkdirSync(join(tree.cwd,'cache'));writeFileSync(join(tree.cwd,'cache','x'),'x')
    ctx.sessionController.state=async()=>{throw Object.assign(Error('gone'),{code:'session/not-found'})}
    const sids=p.objectives.flatMap(o=>o.runs.map(r=>r.sid));filed.length=0
    await act('removeProject',{confirm:'Trial'});assert.ok(sids.length&&sids.every(x=>filed.includes(x)))
    app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.deepEqual(app.db.projects.map(x=>x.name),['Other']);assert.deepEqual(app.db.presets.map(x=>x.name),['Default'])
    assert.match(basename(tree.cwd),/^TRI-\d+$/);assert.equal(tree.branch,'workstreams/'+basename(tree.cwd))
    assert.ok(!existsSync(tree.cwd));git('rev-parse','--verify',tree.branch);assert.equal(git('worktree','list').toString().trim().split('\n').length,1)
    assert.equal(readFileSync(join(cwd,'sample'),'utf8'),'dirty');assert.ok(existsSync(other))
    console.log('PASS ignored files reviewed, links not followed, locked files retried, project removal by typed name')
  }
  console.log('PASS quota, project memory, proposal, owner gates, staffing, restart, handoff, blocked review and acceptance')
}finally{
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-test-/);rmSync(temp,{recursive:true})
}
