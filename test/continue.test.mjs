import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {branches} from '../src/engine/isolation.js'
import {staffing} from '../src/engine/milestone.js'
import {scan} from '../src/engine/memory.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Continuing existing branches, and the 3D Art team. Real Git worktrees, mock DSH.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-continue-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const plan=provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const claude={provider:'anthropic',model:'opus'}
const sessions=new Map(),prompts=new Map(),archived=new Set();let app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan('anthropic')]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'},{id:'sculptor'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async sid=>archived.add(sid)},
  workingDirectory:{get:s=>sessions.get(s.id).cwd,set:async(a,path)=>{sessions.get(a.session.id).cwd=path}},
  agents:{get:id=>({session:{id,header:{cwd}},model:{select(x){sessions.get(id).model={provider:x.provider,model:x.model}}}})},
  permissionPresets:{resolve:()=>({sandbox:'read-only',approval:'ask'}),current:s=>sessions.get(s.id).mode,set:(s,mode)=>{sessions.get(s.id).mode=mode}},
  sessionController:{
    create:async()=>{const sessionId='s'+sessions.size;sessions.set(sessionId,{cwd,busy:true,reply:'',mode:'workspace-write'});return {sessionId}},
    resolveAgent:async()=>{},cancel:async({sessionId})=>{sessions.get(sessionId).busy=false},state:async()=>({cursor:1,pendingInput:[]}),prompt:async a=>{prompts.set(a.sessionId,a.content[0].text)},
    events:async({address:{sessionId}})=>({cursor:1,hasMore:false,records:[{event:{seq:0,type:'sandbox/mode',data:{mode:sessions.get(sessionId).mode}}},{event:{seq:1,type:'approval/policy',data:{policy:'ask'}}}]}),
    projections:async({sessionId})=>({kind:'sequenced',asOfSeq:1,values:{workingDirectory:sessions.get(sessionId).cwd,permissions:{currentValue:sessions.get(sessionId).mode}}}),
    wait:async({sessionId})=>{const s=sessions.get(sessionId);return {state:{cursor:42,running:s.busy,pendingInput:[]},reason:s.busy?'timeout':'idle',output:{records:s.reply?[{event:{type:'assistant/message',seq:40,data:{message:{source:s.model??claude,content:[{type:'text',text:s.reply}]}}}}]:[]}}}
  }}
try{
  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL','-C',at,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trimEnd()
  git(cwd,'init','-q','-b','main');git(cwd,'config','user.email','t@example.com');git(cwd,'config','user.name','T');git(cwd,'config','core.autocrlf','false')
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(at,name,text)=>{put(at,name,text);git(at,'add','-A');git(at,'commit','-qm',name);return git(at,'rev-parse','HEAD')}
  const old=save(cwd,'car.txt','body\n')
  const branch=(name,...files)=>{git(cwd,'checkout','-q','-b',name,old);for(const [f,t] of files)save(cwd,f,t);const sha=git(cwd,'rev-parse','HEAD');git(cwd,'checkout','-q','main');return sha}
  const kits=branch('ABC-1',['kit.txt','kit\n']);branch('ABC-2',['car.txt','body wide\n']);const fit=branch('ABC-3',['fit.txt','fit\n']);git(cwd,'branch','done',old)
  git(cwd,'update-ref','refs/remotes/origin/ABC-1',kits);git(cwd,'update-ref','refs/remotes/origin/ABC-9',branch('tmp',['car.txt','body flared\n']));git(cwd,'branch','-qD','tmp')
  save(cwd,'news.txt','new\n');const newest=save(cwd,'car.txt','body red\n')
  assert.deepEqual((await branches(cwd)).map(x=>x.name).sort(),['ABC-1','ABC-2','ABC-3','origin/ABC-9']) // merged work and copies are left out

  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(n=6)=>{for(let i=0;i<n;i++)await app.tick()}
  const prompt=o=>prompts.get(o.runs.at(-1).sid)
  const turn=async(id,reply,edit)=>{const o=get(id);assert.ok(o.live,o.key+' '+o.state+' '+o.note);edit?.(o.tree.cwd);const s=sessions.get(o.live.sid);s.reply=reply;s.busy=false;await ticks()}
  const sculptor={provider:'anthropic',model:'sculptor'}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:4});await app.action({op:'auto',project:app.db.projects[0].id,prev:app.db.projects[0].rev||0,start:false,plans:false,teams:false,results:false,conflicts:false,at:1})
  const work=[{role:'Engineer',mandate:'Build',task:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',mandate:'Check',task:'Check',scope:'read only',selection:claude}]

  // One objective continues a branch: it starts there, the project is merged in, and only its own work counts
  await assert.rejects(act('plan',null,{goal:'X',selection:claude,branch:'done'}),/no branch done with work/);assert.equal(P().objectives.length,0)
  await act('plan',null,{goal:'Finish kits',selection:claude,branch:'ABC-1'});const k=by('Finish kits').id;assert.equal(get(k).branch,'refs/heads/ABC-1');await ticks()
  assert.ok(existsSync(join(get(k).tree.cwd,'kit.txt'))&&existsSync(join(get(k).tree.cwd,'news.txt')))
  assert.equal(get(k).tree.base,newest);assert.match(prompt(get(k)),/continues earlier work from the branch ABC-1\./);assert.match(prompt(get(k)),/All 3D art content/)
  assert.equal(git(cwd,'diff','--name-only',get(k).tree.base,get(k).tree.branch),'kit.txt')
  await turn(k,'[{"role":"Engineer","mandate":"M","task":"T"}]');assert.equal(get(k).state,'staffing')
  await act('approve',k,{items:work});await ticks();assert.match(prompt(get(k)),/git log --oneline/);assert.match(prompt(get(k)),/only the job "3D Artist" does that/)
  await turn(k,'Done\nWORK_DONE',at=>put(at,'wheel.glb','x'));assert.deepEqual(get(k).runs.at(-2).art,['wheel.glb']);assert.ok(get(k).history.some(e=>/only the job 3D Artist should change: wheel\.glb/.test(e.note)))
  assert.doesNotMatch(prompt(get(k)),/only the job "3D Artist" does that/) // a reviewer edits nothing
  await turn(k,'Good\nWORK_DONE');await act('accept',k,{merge:true});assert.equal(read(cwd,'kit.txt'),'kit\n');assert.equal(git(cwd,'rev-parse','ABC-1'),kits)

  // A branch that conflicts with the project: planning still works, then the owner decides before anyone edits
  await act('plan',null,{goal:'Wide body',selection:claude,branch:'ABC-2'});const w=by('Wide body').id;await ticks()
  assert.match(prompt(get(w)),/still conflicts with the current project version/)
  await turn(w,'[{"role":"Engineer","mandate":"M","task":"T"}]');await act('approve',w,{items:work});await ticks()
  assert.equal(get(w).state,'blocked');assert.match(get(w).note,/ABC-2|branch it continues conflicts/);assert.deepEqual(get(w).clash.filter(c=>c.conflict),[{id:null,conflict:true,files:['car.txt']}]);assert.equal(git(get(w).tree.cwd,'status','--porcelain'),'')
  await act('resume',w,{selection:claude});await ticks();assert.equal(get(w).state,'blocked') // retrying does not skip it
  await act('resolve',w,{other:null,selection:claude});await ticks();assert.equal(get(w).live.role,'Integrator')
  await turn(w,'Merged\nWORK_DONE',at=>put(at,'car.txt','body wide red\n'));assert.equal(get(w).live?.role,'Engineer',get(w).note)
  assert.equal(get(w).tree.base,git(cwd,'rev-parse','HEAD'));assert.equal(git(cwd,'diff','--name-only',get(w).tree.base,get(w).tree.branch),'car.txt')
  await turn(w,'Done\nWORK_DONE');await turn(w,'Good\nWORK_DONE');assert.equal(get(w).state,'verification')

  // 3D Art team: proposed when missing, saved with the owner's model, and reused with it
  const art={name:'3D Art',useFor:'3D',roles:[{role:'3D Artist',mandate:'Model',scope:'workspace edits'},{role:'Look reviewer',mandate:'Look',scope:'read only'}]}
  const objectives=[{id:'A',goal:'Wheels',branch:'ABC-3',team:'3D Art',tasks:['Model it','Look']},{id:'B',goal:'Paint',branch:'nowhere',team:'3D Art',tasks:[]}]
  await act('plan',null,{goal:'New wheels',selection:claude,milestone:true});const m=by('New wheels').id;await ticks()
  assert.match(prompt(get(m)),/Work that belongs to the job "3D Artist" alone is a separate objective/);assert.match(prompt(get(m)),/belongs to the job "3D Artist"\. Give it to a team/)
  await turn(m,JSON.stringify({objectives,newTeams:[art]}));assert.deepEqual(get(m).proposal.objectives.map(x=>x.branch),['refs/heads/ABC-3',undefined]);assert.equal(get(m).proposal.teams[0].roles[0].selection,undefined)
  const plan=()=>{const x=JSON.parse(JSON.stringify(get(m).proposal));x.teams[0].roles[0].selection=sculptor;x.teams[0].roles[1].selection=claude;return x}
  {const x=plan();x.objectives[1].branch=x.objectives[0].branch;await assert.rejects(act('approveMilestone',m,x),/same branch/)}
  await act('approveMilestone',m,plan());const a=by('Wheels').id;assert.equal(app.db.presets[0].name,'3D Art');assert.deepEqual(app.db.presets[0].roles[0].selection,sculptor)
  await ticks();assert.ok(existsSync(join(get(a).tree.cwd,'fit.txt'))&&existsSync(join(get(a).tree.cwd,'kit.txt')))
  assert.deepEqual(sessions.get(get(a).live.sid).model,sculptor);assert.match(prompt(get(a)),/nobody else does: 3D art content.*Judge your work from renders/s);assert.doesNotMatch(prompt(get(a)),/only the job "3D Artist" does that/)
  await turn(a,'Done\nWORK_DONE',at=>put(at,'rim.glb','x'));assert.equal(get(a).runs.at(-2).art,undefined)
  await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'accepted',get(a).note);assert.equal(read(get(m).tree.cwd,'fit.txt'),'fit\n');assert.equal(git(cwd,'rev-parse','ABC-3'),fit)
  const lib=app.db.presets,mixed=staffing(JSON.stringify({newTeam:{name:'Mixed',roles:[{role:'Engineer',mandate:'E',scope:'workspace edits'},art.roles[0]]},tasks:[]}),lib)
  assert.deepEqual(mixed.items.map(x=>x.selection),[undefined,sculptor]) // a mixed team keeps the owner's 3D model
  assert.equal(staffing('{"team":"3D Art","tasks":[]}',lib).items[0].selection.model,'sculptor')

  // A milestone whose own branch conflicts waits before any part starts
  await act('pause',m);save(cwd,'car.txt','body blue\n')
  await act('plan',null,{goal:'Wide kit',selection:claude,milestone:true,branch:'origin/ABC-9'});const z=by('Wide kit').id;await ticks()
  await turn(z,JSON.stringify({objectives:[{id:'1',goal:'Flares',team:'3D Art',tasks:[]}]}));await act('approveMilestone',z,get(z).proposal);await ticks();const fl=by('Flares').id
  assert.equal(get(z).state,'paused');assert.match(get(z).note,/Resolve that first/);assert.equal(get(fl).state,'queued');assert.ok(!get(fl).tree)
  await act('resolve',z,{other:null,selection:claude});await ticks();assert.equal(get(z).live.role,'Integrator');assert.ok(!get(fl).live)
  await turn(z,'Merged\nWORK_DONE',at=>put(at,'car.txt','body wide blue\n'));assert.ok(get(fl).live,get(fl).state+' '+get(fl).note+' / '+get(z).state+' '+get(z).note);assert.equal(read(get(fl).tree.cwd,'car.txt'),'body wide blue\n')

  // Project context: the newest status note wins, and a register is read from its newest end
  mkdirSync(join(cwd,'docs','Plans'),{recursive:true});mkdirSync(join(cwd,'docs','Decisions'))
  put(join(cwd,'docs','Plans'),'2026-01-01_car-status.md','# Old\nstale words\n');put(join(cwd,'docs','Plans'),'2026-06-01_current-status.md','# Now\nfresh words\n')
  put(join(cwd,'docs','Decisions'),'Design log.md','Rulings; newest at the bottom.\n'+Array.from({length:400},(_,i)=>'- ruling '+i+' '+'x'.repeat(60)).join('\n')+'\n- the secret one\n')
  const seen=(await scan({cwd},true)).draft;assert.match(seen,/fresh words/);assert.doesNotMatch(seen,/stale words|secret|ruling 1 /);assert.match(seen,/ruling 399 /)
  console.log('Branch, 3D Artist and context checks passed')
}finally{app?.close();rmSync(temp,{recursive:true,force:true})}
