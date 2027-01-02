import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {stay} from '../src/guards/guard.js'
import {library,order,proposal,staffing,teamPrompt} from '../src/engine/milestone.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,chmodSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// A milestone against real Git worktrees and a mock DSH.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-milestone-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const plan=provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const claude={provider:'anthropic',model:'opus'}
const sessions=new Map(),prompts=new Map(),archived=new Set();let app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan('anthropic')]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'},{id:'sonnet'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async sid=>archived.add(sid)},
  workingDirectory:{get:s=>sessions.get(s.id).cwd,set:async(a,path)=>{sessions.get(a.session.id).cwd=path}},
  agents:{get:id=>({session:{id,header:{cwd}},model:{select(){}}})},
  permissionPresets:{resolve:()=>({sandbox:'read-only',approval:'ask'}),current:s=>sessions.get(s.id).mode,set:(s,mode)=>{sessions.get(s.id).mode=mode}},
  sessionController:{
    create:async()=>{const sessionId='s'+sessions.size;sessions.set(sessionId,{cwd,busy:true,reply:'',mode:'workspace-write'});return {sessionId}},
    resolveAgent:async()=>{},cancel:async({sessionId})=>{sessions.get(sessionId).busy=false},state:async()=>({cursor:1,pendingInput:[]}),prompt:async a=>{prompts.set(a.sessionId,a.content[0].text)},
    events:async({address:{sessionId}})=>({cursor:1,hasMore:false,records:[{event:{seq:0,type:'sandbox/mode',data:{mode:sessions.get(sessionId).mode}}},{event:{seq:1,type:'approval/policy',data:{policy:'ask'}}}]}),
    projections:async({sessionId})=>({kind:'sequenced',asOfSeq:1,values:{workingDirectory:sessions.get(sessionId).cwd,permissions:{currentValue:sessions.get(sessionId).mode}}}),
    wait:async({sessionId})=>{const s=sessions.get(sessionId);return {state:{cursor:42,running:s.busy,pendingInput:[]},reason:s.busy?'timeout':'idle',output:{records:s.reply?[{event:{type:'assistant/message',seq:40,data:{message:{source:claude,content:[{type:'text',text:s.reply}]}}}}]:[]}}}
  }}
try{
  // Planner output
  const node=(id,...after)=>({id,after})
  assert.deepEqual(order([node('c','a','b'),node('b','a'),node('a')]).map(x=>x.id),['a','b','c'])
  assert.throws(()=>order([node('a','b'),node('b','a')]),/circle/);assert.throws(()=>order([node('a','x')]),/not in this plan/);assert.throws(()=>order([node('a'),node('a')]),/same ID/)
  const feature={name:'Feature team',project:null,roles:[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',count:1,selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',count:1,selection:claude}]}
  const reuse=staffing('```json\n{"team":"feature TEAM","tasks":["Build it"]}\n```',[feature]);assert.deepEqual(reuse.items.map(x=>[x.role,x.selection.model]),[['Engineer','opus'],['Reviewer','opus']]);assert.equal(reuse.items[0].task,'Build it');assert.match(reuse.items[1].task,/Reviewer/);assert.equal(reuse.from.fresh,undefined)
  const made=staffing('Here it is: {"newTeam":{"name":"Feature team","useFor":"VR","roles":[{"role":"XR","mandate":"M","scope":"anything"}]},"tasks":["T"]}',[feature]);assert.equal(made.from.name,'Feature team 2');assert.ok(made.from.fresh);assert.equal(made.items[0].scope,'inherit')
  assert.throws(()=>staffing('{"team":"Nobody"}',[feature]))
  assert.equal(proposal('{"objectives":[{"goal":"One","team":"missing"}]}',[feature]).objectives[0].team,'')

  // Models the owner named: in library teams and new ones, only for the roles they are meant for
  {
    const pick=(name,effort)=>/astra/i.test(name)?{provider:'x',model:'astra',...(effort?{reasoningEffort:effort}:{})}:undefined,node=(id,team)=>({id,goal:id,team,tasks:[]}),fresh={name:'Audio',roles:[{role:'Designer',mandate:'M',scope:'workspace edits'},{role:'Listener',mandate:'M',scope:'read only'}]}
    const v=proposal(JSON.stringify({objectives:[node('1','Audio'),node('2','Feature team')],newTeams:[fresh],models:[{team:'Audio',role:'listener',model:'Astra',effort:'high'},{team:'Feature team',role:'Reviewer',model:'Astra'},{team:'Audio',role:'Designer',model:'Other'},{team:'Audio',role:'Nobody',model:'Astra'}]}),[feature],pick)
    assert.deepEqual(v.teams.map(t=>t.roles.map(r=>r.selection?.model)),[[undefined,'astra'],['opus','astra']]);assert.equal(v.teams[0].roles[1].selection.reasoningEffort,'high');assert.equal(feature.roles[1].selection.model,'opus','the library stays')
    assert.deepEqual([v.asked,v.unmet],[['astra for Listener','astra for Reviewer'],['Other for Designer','Astra for Nobody']])
    assert.deepEqual(v.novel,['Designer','Listener'])
    const mix=proposal(JSON.stringify({objectives:[node('1','Mix')],newTeams:[{name:'Mix',roles:[{role:'reviewer',mandate:'Other',scope:'workspace edits',model:'astra'},{role:'Physicist',mandate:'Sums',scope:'read only',model:'astra',why:'Knows sums'}]}]}),[feature],pick)
    assert.deepEqual(mix.teams[0].roles.map(r=>[r.role,r.mandate,r.scope,r.selection.model,r.novel,r.why]),[['Reviewer','Check','read only','opus',undefined,undefined],['Physicist','Sums','read only','astra',true,'Knows sums']]);assert.deepEqual(mix.novel,['Physicist'])
    // Roles without a team are known too, but they are no team to choose
    const known=library([feature],'p',[{role:'Physicist',mandate:'Ours',scope:'read only',selection:claude}]),own=proposal(JSON.stringify({objectives:[node('1','Mix')],newTeams:[{name:'Mix',roles:[{role:'physicist',mandate:'Sums'}]}]}),known,pick)
    assert.deepEqual([own.novel,own.teams[0].roles.map(r=>[r.role,r.mandate,r.novel])],[[],[['Physicist','Ours',undefined]]]);assert.throws(()=>staffing('{"team":""}',known));assert.match(teamPrompt(known),/without a team, for new teams: \[\{"role":"Physicist"/);assert.doesNotMatch(teamPrompt([feature]),/without a team/);assert.equal(library([feature],'p').length,1)
    const one=staffing('{"team":"Feature team","tasks":[],"models":[{"role":"Reviewer","model":"astra"}]}',[feature],pick);assert.deepEqual(one.items.map(x=>x.selection.model),['opus','astra']);assert.equal(feature.roles[1].selection.model,'opus')
  }

  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(at,name,text)=>{put(at,name,text);git(at,'add','-A');git(at,'commit','-qm',name);return git(at,'rev-parse','HEAD')}
  save(cwd,'car.txt','body\n')
  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(n=6)=>{for(let i=0;i<n;i++)await app.tick()}
  const prompt=o=>prompts.get(o.runs.at(-1).sid)
  // Ends the running session of an objective and lets the scheduler continue.
  const turn=async(id,reply,edit)=>{const o=get(id);assert.ok(o.live,o.key+' '+o.state+' '+o.note);edit?.(o.tree.cwd);const s=sessions.get(o.live.sid);s.reply=reply;s.busy=false;await ticks()}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:4});await app.action({op:'auto',project:app.db.projects[0].id,prev:app.db.projects[0].rev||0,start:false,plans:false,teams:false,results:false,conflicts:false,at:1})
  await app.action({op:'savePreset',name:'Feature team',about:'Normal features',roles:feature.roles})

  // Plan: reuse a team, propose a new one
  await act('plan',null,{goal:'VR support\nInterior, runtime, foveation',selection:claude,milestone:true});const m=by('VR support').id
  await ticks();assert.match(prompt(get(m)),/Split this milestone/);assert.match(prompt(get(m)),/"useFor":"Normal features"/)
  await turn(m,'no plan here');assert.equal(get(m).state,'blocked');assert.match(get(m).note,/Ask for a new one/)
  await act('resume',m,{selection:claude});await ticks()
  const reply={objectives:[
    {id:'D',goal:'Cockpit test',after:['A','B','C'],team:'Feature team',tasks:['d']},{id:'C',goal:'Foveation',after:['A'],team:'XR team',tasks:['c','cr']},
    {id:'A',goal:'XR runtime\nWorks',after:[],team:'XR team',tasks:['a','ar']},{id:'B',goal:'Car interior',after:[],team:'Feature team',tasks:['b','br']}],
    newTeams:[{name:'XR team',useFor:'VR work',roles:[{role:'XR engineer',mandate:'Build XR',scope:'workspace edits'},{role:'XR reviewer',mandate:'Check XR',scope:'read only'}]}]}
  await turn(m,JSON.stringify(reply));assert.equal(get(m).state,'staffing');assert.deepEqual(get(m).proposal.objectives.map(x=>x.goal.split('\n')[0]),['XR runtime','Car interior','Foveation','Cockpit test'])
  await act('replan',m,{selection:claude,feedback:'Smaller parts'});await ticks();assert.match(prompt(get(m)),/different one: Smaller parts/)
  await turn(m,JSON.stringify(reply));assert.equal(get(m).state,'staffing')

  // Approve once
  const good=()=>{const x=JSON.parse(JSON.stringify(get(m).proposal));for(const t of x.teams)for(const r of t.roles)r.selection=claude;return x},teams=app.db.presets.length
  await assert.rejects(act('approveMilestone',m,get(m).proposal),/Choose a model for every role in XR team/)
  {const x=good();x.objectives[0].after=[x.objectives[3].id];await assert.rejects(act('approveMilestone',m,x),/circle/)}
  {const x=good(),t=x.teams.find(y=>y.fresh);for(const o of x.objectives)if(o.team===t.name)o.team='feature team 9';t.name='feature team 9';x.teams.push({...x.teams[0]});await assert.rejects(act('approveMilestone',m,x),/same name/)}
  assert.equal(app.db.presets.length,teams);assert.equal(P().objectives.length,1)
  await act('approveMilestone',m,good());assert.equal(app.db.presets.length,teams+1);assert.equal(app.db.presets[0].about,'VR work');assert.equal(app.db.presets[0].roles[0].selection.model,'opus')
  const [a,b,c,d]=['XR runtime','Car interior','Foveation','Cockpit test'].map(x=>by(x).id);assert.deepEqual([a,b,c,d].map(x=>get(x).key),['RAC-2','RAC-3','RAC-4','RAC-5'])

  // The project moved on since planning: independent parts start together, from the latest version
  const newer=save(cwd,'news.txt','new\n');await ticks()
  assert.ok(get(a).live&&get(b).live);assert.deepEqual([get(c).state,get(d).state],['waiting','waiting'])
  assert.equal(get(a).tree.base,newer);assert.equal(read(get(b).tree.cwd,'news.txt'),'new\n');assert.equal(git(cwd,'rev-parse',get(m).tree.branch),newer)
  assert.match(prompt(get(a)),/one part of milestone RAC-1: VR support/);assert.match(prompt(get(a)),/leave those alone: RAC-3 Car interior/)
  // A failing part does not hold up the rest
  await turn(b,'Cannot do it\nBLOCKED');assert.equal(get(b).state,'blocked');assert.equal(get(m).state,'running')
  await turn(a,'Built\nWORK_DONE',at=>{put(at,'xr.txt','runtime\n');put(at,'car.txt','body\nxr\n')});assert.ok(!get(c).live)
  await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'accepted');assert.equal(get(a).note,'Merged into RAC-1');assert.ok(get(a).runs.every(r=>archived.has(r.sid)))
  // The dependent part starts from the merged result
  assert.ok(get(c).live);assert.equal(read(get(c).tree.cwd,'xr.txt'),'runtime\n');assert.match(prompt(get(c)),/Already merged into this worktree: RAC-2 XR runtime/);assert.ok(!existsSync(join(cwd,'xr.txt')))
  assert.equal(get(d).state,'waiting')

  // Approved work: other models for steps that have not started, and another team for a part that has not
  {
    const sonnet={provider:'anthropic',model:'sonnet'},step=(id,index)=>({id,index,role:get(id).items[index].role,selection:sonnet}),was=JSON.stringify([get(c).items,get(d).items])
    await assert.rejects(act('remodel',m,{steps:[step(d,1),step(c,0)]}),/RAC-4 moved on/);await assert.rejects(act('remodel',m,{steps:[step(a,1)]}),/RAC-2 moved on/);await assert.rejects(act('remodel',m,{steps:[{...step(d,1),role:'Other'}]}),/moved on/)
    await assert.rejects(act('remodel',m,{steps:[step(d,1),{...step(d,0),selection:{provider:'anthropic',model:'gone'}}]}),/eligible model/);await assert.rejects(act('remodel',d,{steps:[step(c,1)]}),/moved on/);await assert.rejects(act('remodel',m,{steps:[]}),/Choose a model/)
    assert.equal(JSON.stringify([get(c).items,get(d).items]),was,'all or none')
    const note=get(c).note,live=get(c).live.sid;await act('remodel',m,{steps:[step(d,1),step(c,1)]})
    assert.deepEqual([get(c).items.map(x=>x.selection.model),get(d).items.map(x=>x.selection.model)],[['opus','sonnet'],['opus','sonnet']]);assert.deepEqual([get(c).state,get(c).note,get(c).live.sid,get(d).state],['running',note,live,'waiting']);assert.match(get(d).history.at(-1).note,/Reviewer uses sonnet/)
    await act('remodel',c,{steps:[{...step(c,1),selection:claude}]})
    const crew=[{role:'Tester',mandate:'Drive',scope:'read only',task:'Drive it',selection:sonnet},{role:'Reviewer',mandate:'Check',scope:'read only',task:'Check it',selection:claude}],tasks=get(d).items,after=get(d).after
    await assert.rejects(act('crew',c,{items:crew}),/already started/);await assert.rejects(act('crew',m,{items:crew}),/already started/);await assert.rejects(act('crew',d,{items:[{...crew[0],task:''}]}))
    await act('crew',d,{items:crew,team:'Testers'});assert.deepEqual([get(d).items.map(x=>x.role),get(d).team,get(d).state,get(d).after],[['Tester','Reviewer'],'Testers','waiting',after])
    await act('crew',d,{items:tasks.map(x=>({...x,selection:claude})),team:'Feature team'});assert.deepEqual(get(d).items.map(x=>[x.role,x.task,x.selection.model]),tasks.map(x=>[x.role,x.task,'opus']))
  }

  // Restart while the owner has it paused: nothing new starts before a click
  await turn(c,'Built\nWORK_DONE',at=>put(at,'fov.txt','f\n'));assert.ok(get(c).live)
  await act('pause',m);app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.equal(get(m).state,'paused');await turn(c,'Good\nWORK_DONE')
  assert.equal(get(c).state,'merging');await act('decide',b,{then:'retry',text:'Red seats.'});await ticks();assert.equal(get(b).state,'queued');assert.ok(!get(b).live)
  await act('continue',m);await act('pause',m);await ticks();assert.equal(get(c).state,'merging');assert.ok(!get(b).live)
  await act('continue',m);await ticks();assert.equal(get(c).state,'accepted');assert.ok(get(b).live)

  // A conflict with merged work is resolved in the part, then reviewed again
  await turn(b,'Built\nWORK_DONE',at=>put(at,'car.txt','body\ninterior\n'));await turn(b,'Good\nWORK_DONE')
  assert.equal(get(b).state,'blocked');assert.match(get(b).note,/conflicts with work already merged into RAC-1/);assert.deepEqual(get(b).clash.filter(x=>x.conflict),[{id:m,conflict:true,files:['car.txt']}])
  assert.equal(get(b).tree.base,newer);assert.equal(git(get(m).tree.cwd,'status','--porcelain'),'')
  await assert.rejects(act('resolve',b,{selection:claude}),/one at a time/)
  await act('resolve',b,{other:m,selection:claude});assert.deepEqual(get(b).items.slice(2).map(x=>x.role),['Integrator','Reviewer'])
  await act('pause',b);await act('unmerge',b);assert.equal(get(b).items.length,2);assert.equal(get(b).state,'merging');await ticks();assert.equal(get(b).state,'blocked')
  await act('resolve',b,{other:m,selection:claude});await ticks()
  await turn(b,'Merged\nWORK_DONE',at=>put(at,'car.txt','body\nxr\ninterior\n'));assert.equal(get(b).live.role,'Reviewer')
  await turn(b,'The seat is missing\nCHANGES_NEEDED');assert.equal(get(b).live.role,'Engineer');assert.match(prompt(get(b)),/seat is missing/)
  await turn(b,'Fixed\nWORK_DONE',at=>put(at,'seat.txt','s\n'));await turn(b,'Good\nWORK_DONE');assert.equal(get(b).state,'accepted')

  // The last part has everything; the milestone is then up to the owner
  assert.match(prompt(get(d)),/Owner decisions[^\n]*\n- \(about RAC-3\) Red seats\./) // a decision reaches the other parts
  assert.ok(get(d).live);assert.equal(read(get(d).tree.cwd,'car.txt'),'body\nxr\ninterior\n');for(const f of ['seat.txt','fov.txt','news.txt'])assert.ok(existsSync(join(get(d).tree.cwd,f)))
  await turn(d,'Nothing to change\nWORK_DONE');await turn(d,'Good\nWORK_DONE');assert.equal(get(d).state,'accepted');assert.equal(get(m).state,'verification');assert.match(get(m).note,/All 4 objectives/)
  assert.ok(!existsSync(join(cwd,'xr.txt')))
  console.log('PASS milestone plan, team reuse, parallel start, merged prerequisites, restart, conflict and re-review')

  // Merging into the project: refused while it conflicts or local edits are in the way, never touching them
  save(cwd,'car.txt','other\n');await assert.rejects(act('accept',m,{merge:true}),/conflicts with the current project version/);assert.equal(get(m).state,'verification');assert.ok(get(m).clash.some(x=>x.id===null&&x.conflict));assert.equal(read(cwd,'car.txt'),'other\n')
  await act('resolve',m,{selection:claude});await ticks();await turn(m,'Merged\nWORK_DONE',at=>put(at,'car.txt','other\nxr\ninterior\n'));assert.equal(get(m).state,'verification')
  put(cwd,'car.txt','unsaved\n');await assert.rejects(act('accept',m,{merge:true}),/local changes to the same files/);assert.equal(read(cwd,'car.txt'),'unsaved\n');assert.ok(!existsSync(join(cwd,'.git','MERGE_HEAD')));git(cwd,'checkout','--','car.txt')
  put(cwd,'mine.txt','keep');writeFileSync(join(cwd,'.git','hooks','post-merge'),'#!/bin/sh\necho ran > hook.log\n');chmodSync(join(cwd,'.git','hooks','post-merge'),0o755)
  await act('accept',m,{merge:true});assert.equal(get(m).state,'accepted');assert.equal(get(m).merged.into,'main');assert.equal(read(cwd,'car.txt'),'other\nxr\ninterior\n');assert.equal(read(cwd,'mine.txt'),'keep');assert.ok(existsSync(join(cwd,'hook.log')))
  await assert.rejects(act('merge',m),/no longer available/)
  // One removal covers the milestone and its parts
  put(get(c).tree.cwd,'stray.txt','x');await assert.rejects(act('inspect',m),/not committed/);rmSync(join(get(c).tree.cwd,'stray.txt'))
  await act('inspect',m);await act('cleanup',m,{confirm:get(m).tree.cwd});assert.ok([m,a,b,c,d].every(x=>get(x).tree.removed&&!existsSync(get(x).tree.cwd)));git(cwd,'rev-parse','--verify',get(a).tree.branch)
  rmSync(join(cwd,'hook.log'));rmSync(join(cwd,'mine.txt'))

  // Standalone objectives still work, reuse teams, and move to the latest version when work starts
  await act('plan',null,{goal:'Fix horn',selection:claude});const s=by('Fix horn').id;await ticks();assert.match(prompt(get(s)),/Choose the team for this objective/);assert.match(prompt(get(s)),/XR team/)
  await turn(s,'{"team":"Feature team","tasks":["Fix it","Check it"]}');assert.equal(get(s).state,'staffing');assert.equal(get(s).note,'Uses Feature team from your library.')
  const planned=get(s).tree.base,latest=save(cwd,'late.txt','l\n');await act('approve',s,{items:get(s).items});await ticks()
  assert.notEqual(planned,latest);assert.equal(get(s).tree.base,latest);assert.ok(existsSync(join(get(s).tree.cwd,'late.txt')));assert.match(prompt(get(s)),new RegExp(`git log --stat ${planned}\\.\\.${latest}`))
  // Once work exists, the start version stays
  await turn(s,'Built\nWORK_DONE',at=>put(at,'horn.txt','h\n'));save(cwd,'later.txt','l\n');await turn(s,'Good\nWORK_DONE');assert.equal(get(s).tree.base,latest);assert.equal(get(s).state,'verification')
  await act('accept',s);assert.ok(!get(s).merged);assert.ok(!existsSync(join(cwd,'horn.txt')));await act('merge',s);assert.ok(existsSync(join(cwd,'horn.txt')))
  // A milestone saved for later, and one that fails to merge for a technical reason
  await act('backlog',null,{goal:'Later',milestone:true});const l=by('Later').id;await act('startDraft',l,{selection:claude});await ticks();assert.match(prompt(get(l)),/Split this milestone/)
  await turn(l,JSON.stringify({objectives:[{id:'1',goal:'Only part',team:'Feature team',tasks:['x','y']}]}));await act('approveMilestone',l,get(l).proposal);await ticks()
  const o=by('Only part').id;await turn(o,'Built\nWORK_DONE',at=>put(at,'only.txt','o\n'));put(get(l).tree.cwd,'stray.txt','x');await turn(o,'Good\nWORK_DONE')
  assert.equal(get(o).state,'blocked');assert.match(get(o).note,/not committed.*safe on its branch/);rmSync(join(get(l).tree.cwd,'stray.txt'));await act('recheck',o);await ticks();assert.equal(get(o).state,'accepted');assert.equal(get(l).state,'verification')

  // Deleting. Merged parts stay, running work must be stopped, and the owner sees what is lost
  const branch=id=>git(cwd,'branch','--list',id),before=git(cwd,'rev-parse','HEAD')+git(cwd,'status','--porcelain')
  await assert.rejects(act('preview',o),/already merged into/);await assert.rejects(act('delete',l,{keep:false}),/changed since you looked/)
  await act('plan',null,{goal:'Unwanted',selection:claude,milestone:true});const k=by('Unwanted').id;await ticks()
  const node3=(id,goal,...after)=>({id,goal,after,team:'Feature team',tasks:['x','y']})
  await turn(k,JSON.stringify({objectives:[node3('1','First'),node3('2','Second','1'),node3('3','Third')]}));await act('approveMilestone',k,get(k).proposal);await ticks()
  const [x,y,z]=['First','Second','Third'].map(g=>by(g).id),part=get(x),sid=part.live.sid;assert.ok(get(z).live)
  await assert.rejects(act('preview',x),/still active/);await assert.rejects(act('preview',k),new RegExp(`Stop the running sessions first: ${part.key}, ${get(z).key}`))
  await act('cancel',k);await ticks();assert.equal(get(k).state,'paused');assert.deepEqual([x,y,z].map(i=>get(i).state),['blocked','waiting','blocked'])
  put(part.tree.cwd,'half.txt','x');put(part.tree.cwd,'car.txt','changed\n');await act('preview',x)
  assert.deepEqual(get(x).losses.files,['car.txt','half.txt']);assert.deepEqual(get(x).losses.waiting,[y]);assert.equal(get(x).losses.commits,0)
  put(part.tree.cwd,'more.txt','x');await assert.rejects(act('delete',x,{keep:false}),/changed since you looked/);assert.ok(existsSync(part.tree.cwd))
  await act('delete',x,{keep:false});assert.equal(get(x),undefined);assert.ok(!existsSync(part.tree.cwd));assert.equal(branch(part.tree.branch),'');assert.deepEqual(get(y).after,[]);assert.ok(archived.has(sid))
  assert.throws(()=>stay(app.find,{id:sid,header:{cwd}},cwd),/is gone/);assert.ok(P().gone.some(g=>g.cwd===part.tree.cwd))
  // The rest of the milestone goes on without it
  await act('continue',k);await ticks();assert.ok(get(y).live);await turn(y,'Built\nWORK_DONE',at=>put(at,'second.txt','s\n'))
  await act('cancel',k);await ticks();await act('preview',k);const lost=get(k).losses,[ky,kk,kz]=[y,k,z].map(i=>get(i).tree)
  assert.equal(lost.commits,1);assert.deepEqual(lost.unmerged,[ky.branch]);assert.equal(lost.branches.length,3)
  await assert.rejects(act('delete',k),/Choose whether/);await act('delete',k,{keep:true})
  assert.ok([k,y,z].every(i=>!get(i)));assert.ok([ky,kk,kz].every(t=>!existsSync(t.cwd)));assert.notEqual(branch(ky.branch),'');assert.equal(branch(kk.branch)+branch(kz.branch),'')
  // A branch open elsewhere is refused. Worktrees that were removed earlier are fine
  git(cwd,'checkout','-q',get(m).tree.branch);await assert.rejects(act('preview',m),/is open in/);git(cwd,'checkout','-q','main')
  const old=[m,a,b,c,d].map(i=>get(i).tree.branch);await act('preview',m);assert.equal(get(m).losses.commits,0);await act('delete',m);assert.ok(old.every(b=>branch(b)===''));assert.ok([m,a,b,c,d].every(i=>!get(i)))
  // Unmerged work can go too, and a saved draft loses its prerequisite
  await act('backlog',null,{goal:'Draft',after:l});const w=by('Draft').id,lt=get(l).tree;await act('preview',l);assert.ok(get(l).losses.commits>0);await act('delete',l,{keep:false});assert.equal(branch(lt.branch),'');assert.equal(get(w).after,null)
  await act('preview',w);await act('delete',w);assert.equal(get(w),undefined);assert.equal(git(cwd,'rev-parse','HEAD')+git(cwd,'status','--porcelain'),before)
  const last=P().last;await act('backlog',null,{goal:'Next'});assert.equal(by('Next').key,'RAC-'+(last+1))
  console.log('PASS deleting objectives and milestones, with kept or deleted commits')
  await act('removeProject',null,{confirm:'Racer'});assert.equal(app.db.projects.length,0)
  console.log('PASS merge into the project, removal, standalone reuse, latest version at start and merge retry')
  // Its own limit: within the limit for everything, begun parts first, and other work goes on
  {
    await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:6});await act('plan',null,{goal:'Narrow\nOne at a time',selection:claude,milestone:true});const n=by('Narrow').id;await ticks()
    const names=['Slim one','Slim two','Slim three'];await turn(n,JSON.stringify({objectives:names.map((goal,i)=>({id:'N'+i,goal,after:[],team:'Feature team',tasks:['x','y']}))}))
    const plan=()=>{const x=JSON.parse(JSON.stringify(get(n).proposal));for(const t of x.teams)for(const r of t.roles)r.selection=claude;return x}
    for(const limit of [-1,101,1.5,'2'])await assert.rejects(act('approveMilestone',n,{...plan(),limit}),/1–100 sessions/)
    await act('approveMilestone',n,{...plan(),limit:1});const ids=names.map(x=>by(x).id),live=()=>ids.filter(x=>get(x).live);await ticks()
    assert.equal(get(n).limit,1);assert.equal(live().length,1);const first=live()[0],rest=ids.filter(x=>x!==first);assert.match(get(rest[0]).note,/runs at most 1 session at once/)
    await turn(first,'done\nWORK_DONE',cwd=>put(cwd,'slim.txt','s\n'));assert.deepEqual(live(),[first],'its review goes before new parts');assert.equal(get(first).index,1)
    await act('queue',rest[1],{top:true});await turn(first,'Fix it\nCHANGES_NEEDED');assert.deepEqual(live(),[rest[1]],'unless the owner moved a new part up')
    await act('width',n,{limit:2});await ticks();assert.equal(live().length,2);await act('width',n,{limit:1});await ticks();assert.equal(live().length,2,'lowering never stops a session')
    await app.action({op:'settings',limit:live().length});await act('width',n,{limit:9});await ticks();assert.equal(live().length,2,'the limit for everything counts too');await app.action({op:'settings',limit:6});await act('width',n,{limit:null});assert.equal(get(n).limit,undefined);await act('width',n,{limit:2});await act('width',n,{limit:0});assert.equal(get(n).limit,undefined,'0 is no own limit');await ticks();assert.equal(live().length,3)
    await assert.rejects(act('width',first,{limit:2}),/no longer available/)
    for(const x of ids)await act('cancel',x);for(const x of ids){const s=sessions.get(get(x).runs.at(-1).sid);s.busy=false}await ticks();await app.action({op:'settings',limit:4})
    console.log('PASS a milestone with its own session limit')
  }
  {// A plan is taken back while nothing was done for it, and planned again
    const node4=(id,goal,...after)=>({id,goal,after,team:'Feature team',tasks:['x','y']}),ready=async(goal,...list)=>{await act('plan',null,{goal,selection:claude,milestone:true});const {id}=by(goal);await ticks();await turn(id,JSON.stringify({objectives:list}));return id}
    await act('plan',null,{goal:'Lights\nBright',selection:claude});const o=by('Lights').id;await ticks();await assert.rejects(act('unplan',o),/still active/);await turn(o,'{"team":"Feature team","tasks":["Fix it","Check it"],"done":["It shines. Check: look"]}')
    const key=get(o).key,base=get(o).tree.base;await act('unplan',o);assert.deepEqual([get(o).state,get(o).items,get(o).index,get(o).checklist,get(o).key,get(o).goal,get(o).runs.length],['backlog',[],-1,undefined,key,'Lights\nBright',1]);await assert.rejects(act('unplan',o),/no plan/)
    await act('goal',o,{goal:'Lights\nVery bright'});const fresh=save(cwd,'lights-base.txt','l\n');await act('startDraft',o,{selection:claude});await ticks();assert.match(prompt(get(o)),/Very bright/);assert.doesNotMatch(prompt(get(o)),/different one|earlier plan/);assert.notEqual(base,fresh);assert.equal(git(get(o).tree.cwd,'rev-parse','HEAD'),fresh,'its planner sees the newest version');assert.ok(!get(o).anew)
    // Approved for later, and in the queue
    await turn(o,'{"team":"Feature team","tasks":["Fix it","Check it"]}');await act('approve',o,{items:get(o).items,later:true});assert.ok(get(o).ready);await act('unplan',o);assert.ok(!get(o).ready)
    await act('startDraft',o,{selection:claude});await ticks();await turn(o,'{"team":"Feature team","tasks":["Fix it","Check it"]}');await act('approve',o,{items:get(o).items});await act('unplan',o);assert.equal(get(o).state,'backlog');await act('startDraft',o,{selection:claude});await ticks();await turn(o,'{"team":"Feature team","tasks":["Fix it","Check it"]}');await act('approve',o,{items:get(o).items});await ticks();assert.ok(get(o).live)
    await assert.rejects(act('unplan',o),/still active/);await act('cancel',o);await ticks();await assert.rejects(act('unplan',o),/started already/)
    // A whole milestone: its objectives go, it stays
    const whole=await ready('Roads',node4('1','Gravel'),node4('2','Tarmac','1'));await act('approveMilestone',whole,get(whole).proposal);await act('pause',whole);assert.ok(by('Gravel'));await act('unplan',whole);assert.deepEqual([get(whole).state,get(whole).milestone,get(whole).index,!!by('Gravel'),!!by('Tarmac')],['backlog',true,-1,false,false])
    await act('startDraft',whole,{selection:claude});await ticks();assert.match(prompt(get(whole)),/Split this milestone/);await act('cancel',whole).catch(()=>{});await turn(whole,JSON.stringify({objectives:[node4('1','Only road')]}));assert.equal(get(whole).state,'staffing');await act('unplan',whole)
    // One under way: what has started stays, the rest is planned when it is its turn
    await app.action({op:'settings',limit:20});const m=await ready('Town',node4('1','Houses'),node4('2','Shops','1'),node4('3','Park','2'));await act('approveMilestone',m,get(m).proposal);await ticks();const [a,b,c]=['Houses','Shops','Park'].map(x=>by(x).id),kb=get(b).key;assert.ok(get(a).live)
    await act('unplan',b);assert.deepEqual([get(b).state,get(b).after],['backlog',[a]]);await assert.rejects(act('after',b,{after:[]}),/part of its plan/);await assert.rejects(act('goal',b,{goal:'Shops',milestone:true}),/cannot be a milestone/);await act('goal',b,{goal:'Shops\nWith signs',files:[],milestone:false})
    await act('startDraft',b,{selection:claude});assert.equal(get(b).state,'waiting');await act('unplan',m,{selection:claude});assert.deepEqual([get(b).index,get(c).state,get(c).index,get(c).after],[-1,'waiting',-1,[b]]);assert.ok(get(a).live);await assert.rejects(act('unplan',m,{selection:claude}),/started already|no plan/)
    await turn(a,'Built\nWORK_DONE',at=>put(at,'houses.txt','h\n'));await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'accepted');assert.ok(get(b).live,get(b).state+' '+get(b).note);assert.equal(get(b).key,kb);assert.match(prompt(get(b)),/one part of milestone[^]*With signs|With signs[^]*one part of milestone/);assert.match(prompt(get(b)),/Choose the team for this objective/);assert.ok(existsSync(join(get(b).tree.cwd,'houses.txt')),'its planner sees what came before')
    await turn(b,'{"team":"Feature team","tasks":["Build shops","Check shops"],"tools":[{"need":"Godot 4.9","latest":false,"why":"Signs need it"},{"need":"sign maker"}]}');assert.equal(get(b).state,'staffing');assert.deepEqual(get(b).wanted,[{need:'godot 4.9',label:'Godot 4.9',why:'Signs need it'},{need:'sign maker',label:'sign maker',hand:true}]);assert.match(get(b).note,/needs Godot 4\.9 and sign maker/);await act('tools',b,{drop:'sign maker'});assert.ok(!get(b).milestone);await act('approve',b,{items:get(b).items,later:true});await ticks();assert.ok(get(b).live,'a part has no later start');assert.deepEqual([get(b).wanted,get(b).tools.map(x=>x.need),get(m).tools],[undefined,['godot 4.9'],undefined]);assert.equal(get(b).live.role,'Engineer')
    await turn(b,'Built\nWORK_DONE',at=>put(at,'shops.txt','s\n'));await turn(b,'Good\nWORK_DONE');assert.equal(get(b).state,'accepted');assert.deepEqual(get(m).tools.map(x=>x.need),['godot 4.9'],'the milestone goes on with it');await turn(c,'{"team":"Feature team","tasks":["Plant","Check"]}');assert.equal(get(m).state,'running')
    await act('unplan',c);await ticks();assert.deepEqual([get(c).state,get(m).state],['backlog','running'],'it is not finished without that part');await act('startDraft',c,{selection:claude});await ticks();assert.ok(existsSync(join(get(c).tree.cwd,'shops.txt')));await turn(c,'{"team":"Feature team","tasks":["Plant","Check"]}');await act('approve',c,{items:get(c).items});await ticks();await turn(c,'Built\nWORK_DONE',at=>put(at,'park.txt','p\n'));await turn(c,'Good\nWORK_DONE');assert.equal(get(m).state,'verification')
    console.log('PASS plans taken back before the work starts, also for the rest of a milestone')
  }
}finally{
  app?.close()
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-milestone-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}
