import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,chmodSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'

// Review rounds, a fresh look after some of them, and conflicts in notes, against real Git worktrees and a mock DSH.
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-rounds-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const plan=provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const claude={provider:'anthropic',model:'opus'}
const sessions=new Map(),prompts=new Map(),archived=new Set();let app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan('anthropic')]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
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
  const feature={name:'Feature team',project:null,roles:[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',count:1,selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',count:1,selection:claude}]}

  mkdirSync(cwd)
  const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const put=(at,name,text)=>writeFileSync(join(at,name),text),read=(at,name)=>readFileSync(join(at,name),'utf8')
  const save=(at,name,text)=>{put(at,name,text);git(at,'add','-A');git(at,'commit','-qm',name);return git(at,'rev-parse','HEAD')}
  save(cwd,'car.txt','body\n')
  // A project with a code graph and a symbol index, both ignored by Git
  writeFileSync(join(cwd,'.git','info','exclude'),'graphify-out/\n.codegraph/\n');for(const [dir,name] of [['game/graphify-out','graph.json'],['.codegraph','codegraph.db']]){mkdirSync(join(cwd,dir),{recursive:true});put(join(cwd,dir),name,'x')}
  app=engine(ctx,file,trees)
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(n=6)=>{for(let i=0;i<n;i++)await app.tick()}
  const prompt=o=>prompts.get(o.runs.at(-1).sid)
  // Ends the running session of an objective and lets the scheduler continue.
  const turn=async(id,reply,edit)=>{const o=get(id);assert.ok(o.live,o.key+' '+o.state+' '+o.note);edit?.(o.tree.cwd);const s=sessions.get(o.live.sid);s.reply=reply;s.busy=false;await ticks()}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20})
  await app.action({op:'savePreset',name:'Feature team',about:'Normal features',roles:feature.roles})

  const sel=x=>({...x,selection:claude}),now=Date.now;let ahead=0;Date.now=()=>now()+ahead
  const minute=async()=>{ahead+=61000;await ticks(8)},one=async goal=>{await act('plan',null,{goal,selection:claude});const id=by(goal).id;await ticks();await turn(id,JSON.stringify({team:'Feature team',tasks:['do','check']}));await act('approve',id,{items:get(id).items.map(sel)});await ticks();return id}
  const F='```',wish=steps=>`Two faults.\n${F}team\n${JSON.stringify({why:'It has to be fixed.',steps})}\n${F}\nBLOCKED`
  // --- A review that names its own author and itself as "another team" asks for a normal round
  const a=await one('Rounds');await turn(a,'Built\nWORK_DONE',at=>put(at,'a.txt','1\n'));assert.equal(get(a).live.role,'Reviewer')
  assert.match(prompt(get(a)),/end with CHANGES_NEEDED, and every review runs again by itself/);assert.match(prompt(get(a)),/"- A \(recommended\): what happens"/);assert.doesNotMatch(prompt(get(a)),/Other teams change the same notes/)
  await turn(a,wish([{role:'Engineer',task:'Fix both'},{role:'Reviewer',task:'Look again'}]));assert.equal(get(a).live?.role,'Engineer',get(a).note);assert.deepEqual(get(a).items.map(x=>[x.role,x.round]),[['Engineer',undefined],['Reviewer',undefined],['Engineer',2],['Reviewer',2]]);assert.match(prompt(get(a)),/Fix these findings from Reviewer[^]*Fix both/);assert.match(prompt(get(a)),/Other teams change the same notes/)
  // With a question, or with a role that is not there, the owner decides
  await turn(a,'Built\nWORK_DONE',at=>put(at,'a.txt','2\n'));await turn(a,wish([{role:'Painter',mandate:'Paint',scope:'workspace edits',task:'Paint it'},{role:'Reviewer'}]));assert.equal(get(a).state,'blocked');assert.match(get(a).note,/suggests a different team/)
  const b=await one('Asking');await turn(b,'Built\nWORK_DONE',at=>put(at,'b.txt','1\n'));await turn(b,'OWNER DECISION\nRed or blue?\n'+wish([{role:'Engineer',task:'Paint'},{role:'Reviewer'}]));assert.equal(get(b).state,'blocked');assert.equal(get(b).asks.question,'Red or blue?\nTwo faults.')
  console.log('PASS a review that asks for its own team')

  // --- After every few rounds a new session reads all of them first
  await app.action({op:'settings',fresh:2,rounds:9});assert.equal(app.db.fresh,2);await assert.rejects(app.action({op:'settings',fresh:-1}),/0–100/)
  const c=await one('Going round'),again=async(k,word)=>{await turn(c,'Built\nWORK_DONE',at=>put(at,'c.txt',k+'\n'));await turn(c,word+'\nCHANGES_NEEDED')}
  await again(1,'Fault one');assert.equal(get(c).live.role,'Engineer');await again(2,'Fault two');assert.equal(get(c).live.role,'Adviser',get(c).note)
  assert.match(prompt(get(c)),/All rounds so far[^]*Round 1, Reviewer: Fault one[^]*Round 2, Reviewer: Fault two/);assert.match(prompt(get(c)),/sent back 2 times/);assert.doesNotMatch(prompt(get(c)),/CHANGES_NEEDED if the work must change/);assert.equal(get(c).live.target,undefined)
  await turn(c,'Do it in one go: rebuild the table.\nWORK_DONE');assert.equal(get(c).live.role,'Engineer');assert.match(prompt(get(c)),/Fix these findings from Reviewer[^]*Fault two[^]*Follow it, unless/);assert.match(prompt(get(c)),/rebuild the table/)
  await again(3,'Fault three');assert.equal(get(c).live.role,'Engineer');assert.equal(get(c).items.filter(x=>x.advice).length,1,'not in every round')
  await again(4,'Fault four');assert.equal(get(c).live.role,'Adviser');await turn(c,'OWNER DECISION\nStop here?\n- A (recommended): accept with known gaps\n- B: go on\n\nBLOCKED');assert.equal(get(c).state,'blocked');assert.match(get(c).note,/Stop here/);assert.equal(get(c).review,undefined,'nothing to send back')
  await act('decide',c,{then:'next',text:'Option B: go on'});await ticks();assert.equal(get(c).live?.role,'Engineer',get(c).note);await turn(c,'Built\nWORK_DONE',at=>put(at,'c.txt','5\n'));await turn(c,'Good\nWORK_DONE');assert.equal(get(c).state,'verification')
  await act('accept',c,{merge:true});console.log('PASS a fresh look after some rounds')

  // --- Notes: both sides added something, so nothing needs a session
  const log='# Log\n\n- start\n';save(cwd,'log.md',log);save(cwd,'code.cs','base\n')
  const heads=()=>git(cwd,'rev-list','--count','HEAD'),d=await one('Notes');await turn(d,'Built\nWORK_DONE',at=>{put(at,'log.md',log+'- mine\n');put(at,'d.txt','d\n')});await turn(d,'Good\nWORK_DONE');assert.equal(get(d).state,'verification');const count=get(d).runs.length
  save(cwd,'log.md',log+'- theirs\n');await minute();assert.equal(get(d).state,'verification');assert.equal(get(d).runs.length,count,'no session');assert.ok(!get(d).clash?.some(x=>x.conflict));assert.equal(read(get(d).tree.cwd,'log.md'),log+'- theirs\n- mine\n');assert.equal(git(get(d).tree.cwd,'status','--porcelain'),'')
  // Also in the moment of merging, when the project moved a second ago
  save(cwd,'log.md',log+'- theirs\n- later\n');await act('accept',d,{merge:true});assert.equal(get(d).state,'accepted');assert.ok(get(d).merged);assert.equal(read(cwd,'log.md'),log+'- theirs\n- later\n- mine\n');assert.ok(existsSync(join(cwd,'d.txt')));assert.equal(git(cwd,'status','--porcelain'),'')
  // Code and notes: the session gets only the code
  const now1=read(cwd,'log.md'),e=await one('Both');await turn(e,'Built\nWORK_DONE',at=>{put(at,'log.md',now1+'- e\n');put(at,'code.cs','mine\n')});await turn(e,'Good\nWORK_DONE');save(cwd,'log.md',now1+'- x\n');save(cwd,'code.cs','theirs\n');await minute()
  assert.equal(get(e).live?.role,'Integrator',get(e).note);assert.deepEqual(get(e).items[get(e).index].merge.files,['code.cs']);assert.match(prompt(get(e)),/already combined these documents, so leave them alone: log\.md/);await turn(e,'Merged\nWORK_DONE',at=>put(at,'code.cs','both\n'));assert.equal(get(e).live.role,'Reviewer','code is reviewed again');await turn(e,'Good\nWORK_DONE');await act('accept',e,{merge:true});assert.equal(read(cwd,'log.md'),now1+'- x\n- e\n')
  // Notes that contradict need a session, but no new review
  const was=read(cwd,'log.md'),g=await one('Words');await turn(g,'Built\nWORK_DONE',at=>put(at,'log.md',was.replace('start','begin')));await turn(g,'Good\nWORK_DONE');save(cwd,'log.md',was.replace('start','origin'));await minute();assert.equal(get(g).live?.role,'Integrator',get(g).note);assert.match(prompt(get(g)),/Only documents conflict, so run no tests/);assert.match(get(g).history.map(x=>x.note).join('\n'),/resolving it(\n|$)/)
  await turn(g,'Merged\nWORK_DONE',at=>put(at,'log.md',was.replace('start','begin, origin')));assert.equal(get(g).state,'verification',get(g).note);await act('accept',g,{merge:true})
  // Parts of a milestone
  await act('plan',null,{goal:'Pair',selection:claude,milestone:true});const m=by('Pair').id;await ticks();await turn(m,JSON.stringify({objectives:['Left','Right'].map((goal,i)=>({id:String(i),goal,after:[],team:'Feature team',tasks:['do','check']}))}));await act('approveMilestone',m,get(m).proposal);await ticks()
  const base=read(cwd,'log.md');for(const k of ['Left','Right']){const x=by(k).id;await turn(x,'Built\nWORK_DONE',at=>put(at,'log.md',base+`- ${k}\n`));await turn(x,'Good\nWORK_DONE');await ticks();assert.equal(get(x).state,'accepted',get(x).note)}
  assert.equal(get(m).state,'verification');assert.equal(read(get(m).tree.cwd,'log.md'),base+'- Left\n- Right\n');assert.ok(!P().objectives.some(o=>o.parent===m&&o.items.some(x=>x.merge)))
  console.log('PASS conflicts in notes')

  // --- Start only starts approved plans, and says so when there is none
  await act('accept',m,{merge:true});for(const o of P().objectives)if(['blocked','paused'].includes(o.state))await act('decide',o.id,{then:'next'}).catch(()=>{});await ticks()
  const auto=x=>app.action({op:'auto',project:P().id,prev:P().rev||0,start:true,plans:false,teams:false,results:false,at:9,...x});await auto({});await minute();assert.equal(P().pilot,undefined,'an empty backlog is no problem')
  for(const goal of ['Later','Much later'])await act('backlog',null,{goal,...(goal==='Later'?{}:{after:[by('Later').id]})});await minute();assert.match(P().pilot,/one item in the backlog has no approved plan/)
  await auto({start:false});await minute();assert.equal(P().pilot,undefined);console.log('PASS nothing approved to start')
}finally{
  app?.close()
  assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-rounds-/);rmSync(temp,{recursive:true,maxRetries:5,retryDelay:200})
}
