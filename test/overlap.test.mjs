import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,chmodSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// Two milestones at once that change the same files, against real Git worktrees and a mock DSH.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-overlap-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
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
    wait:async({sessionId})=>{const s=sessions.get(sessionId);return {state:{cursor:42,running:s.busy,pendingInput:[]},reason:s.busy?'timeout':'idle',output:{records:s.reply?[{event:{type:'assistant/message',seq:40,data:{message:{source:s.source??claude,content:[{type:'text',text:s.reply}]}}}}]:[]}}}
  }}
try{
  const feature={name:'Feature team',project:null,roles:[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',count:1,selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',count:1,selection:claude}]}

  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(at,name,text)=>{put(at,name,text);git(at,'add','-A');git(at,'commit','-qm',name);return git(at,'rev-parse','HEAD')}
  save(cwd,'car.txt','body\n')
  // A project with a code graph and a symbol index, both ignored by Git
  writeFileSync(join(cwd,'.git','info','exclude'),'graphify-out/\n.codegraph/\n');for(const [dir,name] of [['game/graphify-out','graph.json'],['.codegraph','codegraph.db']]){mkdirSync(join(cwd,dir),{recursive:true});put(join(cwd,dir),name,'x')}
  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(n=6)=>{for(let i=0;i<n;i++)await app.tick()}
  const prompt=o=>prompts.get(o.runs.at(-1).sid)
  // Ends the running session of an objective and lets the scheduler continue.
  const turn=async(id,reply,edit)=>{const o=get(id);assert.ok(o.live,o.key+' '+o.state+' '+o.note);edit?.(o.tree.cwd);const s=sessions.get(o.live.sid);s.reply=reply;s.source=o.live.selection;s.busy=false;await ticks()}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20})
  await app.action({op:'savePreset',name:'Feature team',about:'Normal features',roles:feature.roles})

  const sel=x=>({...x,selection:claude}),now=Date.now;let ahead=0;Date.now=()=>now()+ahead
  const start=async(name,goals)=>{
    await act('plan',null,{goal:name,selection:claude,milestone:true});const id=by(name).id;await ticks()
    const asked=prompt(get(id));await turn(id,JSON.stringify({objectives:goals.map(([goal,...after],i)=>({id:String(i),goal,after,team:'Feature team',tasks:['do','check']}))}))
    await act('approveMilestone',id,get(id).proposal);await ticks();return [id,asked,...goals.map(g=>by(g[0]).id)]
  }
  const pass=async(id,edit)=>{await turn(id,'Built\nWORK_DONE',edit);await turn(id,'Good\nWORK_DONE')}
  const minute=async()=>{ahead+=61000;await ticks(8)}
  const [one,,a,b]=await start('Alpha',[['Alpha paint'],['Alpha doors']]),[two,asked,x,y]=await start('Beta',[['Beta lamps'],['Beta check','0']])
  assert.match(asked,/Other work under way in this project[^\n]*RAC-1 Alpha \(workstreams\/RAC-1: Alpha paint; Alpha doors\)/)
  assert.match(asked,/Before you plan work that touches existing code, ask the graphify tool/);assert.match(prompt(get(a)),/Role: Engineer/);assert.match(prompt(get(a)),/Before you rename or remove a method[^\n]*codegraph tool/)
  assert.ok(get(a).live&&get(b).live&&get(x).live,'both milestones work at the same time');assert.equal(get(y).state,'waiting')

  // Two parts of one milestone change the same line: resolved and reviewed again without a click
  await pass(a,at=>put(at,'car.txt','body\npaint\n'));assert.equal(get(a).state,'accepted')
  // By itself the model that did the work combines it. The owner can name another one, and then the first takes its place when it has no quota
  await app.action({op:'settings',merger:{...claude,model:'sonnet'}});await pass(b,at=>put(at,'car.txt','body\ndoors\n'));assert.equal(get(b).live?.role,'Integrator',get(b).note);assert.deepEqual(get(b).live.selection,{...claude,model:'sonnet'});assert.deepEqual(get(b).items.find(x=>x.merge).fallbacks,[claude]);await app.action({op:'settings',merger:null});assert.equal(app.db.merger,undefined)
  assert.doesNotMatch(prompt(get(b)),/codegraph|graphify/,'resolving a merge is a different job')
  assert.match(prompt(get(b)),/These files conflict:\ncar\.txt/);assert.match(prompt(get(b)),/HEAD\.\.MERGE_HEAD/);assert.match(read(get(b).tree.cwd,'car.txt'),/<<<<<<</)
  // Left-over markers are never accepted
  await turn(b,'Merged\nWORK_DONE');assert.equal(get(b).state,'blocked');assert.match(get(b).note,/marker/i);put(get(b).tree.cwd,'car.txt','body\npaint\ndoors\n');await act('recheck',b);await ticks()
  assert.equal(get(b).live.role,'Reviewer');await turn(b,'Doors are gone\nCHANGES_NEEDED');assert.equal(get(b).live.role,'Engineer');await turn(b,'Built\nWORK_DONE',at=>put(at,'door.txt','d\n'));assert.match(prompt(get(b)),/Role: Reviewer/);assert.match(prompt(get(b)),/check that no caller was missed/);await turn(b,'Good\nWORK_DONE')
  assert.equal(get(b).state,'accepted');assert.equal(get(one).state,'verification')

  // The first milestone reaches the project while the second still works, and both changed the same line
  await pass(x,at=>put(at,'car.txt','body\nlamps\n'));assert.equal(get(x).state,'accepted');assert.ok(get(y).live)
  await act('accept',one,{merge:true});assert.equal(read(cwd,'car.txt'),'body\npaint\ndoors\n');const main=git(cwd,'rev-parse','HEAD')
  // What is merged conflicts with nobody any more, also not with a part whose milestone does not have it yet
  const free=()=>{assert.deepEqual(get(one).clash,[]);assert.ok(!P().objectives.some(o=>o.clash?.some(c=>c.id===one)))}
  free();await turn(y,'Built\nWORK_DONE',at=>put(at,'check.txt','c\n'));free()
  await turn(y,'Good\nWORK_DONE');assert.equal(get(y).state,'accepted');assert.equal(get(two).live?.role,'Integrator',get(two).note)
  await turn(two,'Merged\nWORK_DONE',at=>put(at,'car.txt','body\npaint\ndoors\nlamps\n'));assert.equal(get(two).live.role,'Reviewer');assert.match(prompt(get(two)),/Check the merge of the current project version/)
  await turn(two,'Both kept\nWORK_DONE');assert.equal(get(two).state,'verification');assert.equal(git(cwd,'rev-parse','HEAD'),main,'the project itself waits for the owner')

  // Finished and waiting for the owner when the project moves again: made mergeable, once
  save(cwd,'car.txt','body\npaint\ngates\n');await minute();assert.equal(get(two).live?.role,'Integrator',get(two).note)
  await turn(two,'Cannot\nBLOCKED');assert.equal(get(two).state,'blocked');await act('unmerge',two);assert.equal(get(two).state,'verification');assert.equal(git(get(two).tree.cwd,'status','--porcelain'),'')
  await minute();assert.ok(!get(two).live,'not tried again for the same version')
  save(cwd,'more.txt','m\n');await minute();await turn(two,'Merged\nWORK_DONE',at=>put(at,'car.txt','body\npaint\ngates\nlamps\n'));await turn(two,'Both kept\nWORK_DONE')
  await act('accept',two,{merge:true});assert.equal(read(cwd,'car.txt'),'body\npaint\ngates\nlamps\n');for(const f of ['door.txt','more.txt'])assert.ok(existsSync(join(cwd,f)));assert.equal(git(cwd,'status','--porcelain'),'')
  console.log('PASS two milestones at once, overlapping files, automatic resolution, second review and owner merge')

  // A part's worktree conflicts while its milestone is still going: the milestone is updated first
  const [three,,p1,p2]=await start('Gamma',[['Gamma one'],['Gamma two','0']]);await turn(p1,'Built\nWORK_DONE',at=>put(at,'car.txt','gamma\n'));save(cwd,'car.txt','moved\n')
  await turn(p1,'Good\nWORK_DONE');assert.equal(get(p1).state,'accepted');assert.equal(get(three).live?.role,'Integrator',get(three).note);assert.ok(!get(p2).live)
  await turn(three,'Merged\nWORK_DONE',at=>put(at,'car.txt','moved gamma\n'));assert.ok(get(p2).live,get(three).state+' '+get(three).note);assert.equal(read(get(p2).tree.cwd,'car.txt'),'moved gamma\n')
  // Restart during a resolution: it goes on by itself
  save(cwd,'car.txt','again\n');await pass(p2);assert.equal(get(three).live?.role,'Integrator');app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.equal(get(three).state,'running')
  await turn(three,'Merged\nWORK_DONE',at=>put(at,'car.txt','again gamma\n'));assert.equal(get(three).live.role,'Reviewer');await turn(three,'Good\nWORK_DONE');assert.equal(get(three).state,'verification')
  const auto=x=>app.action({op:'auto',project:app.db.projects[0].id,prev:app.db.projects[0].rev||0,start:false,plans:false,teams:false,results:false,at:1,...x});await auto({conflicts:false});assert.deepEqual([app.db.projects[0].autoresolve,app.db.projects[0].auto],[false,undefined]);await auto({});assert.equal(app.db.projects[0].autoresolve,false,'left alone when it is not named');save(cwd,'car.txt','off\n');await minute();assert.equal(get(three).state,'verification');assert.ok(!get(three).live);await assert.rejects(auto({conflicts:1}),/Choose who/)
  console.log('PASS milestone updated mid-way, restart during a resolution, and switched off')
}finally{
  app?.close()
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-overlap-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}
