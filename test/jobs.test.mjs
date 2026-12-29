// Jobs: what a role does comes from its job, not from its name, its rights or its tools.
import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {kindOf,dress,duty,starters,endings,jobOf,special} from '../src/engine/jobs.js'
import {milestonePrompt,teamPrompt,regroup,staffing,library} from '../src/engine/milestone.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
// Roles from before there were jobs
{
  const of=(role,scope)=>{const x=dress({role,scope},starters);return x.job+' '+x.kind}
  for(const [role,scope,want] of [['Engineer','workspace edits','Engineer make'],['Reviewer','full access','Reviewer check'],['Sound code reviewer','read only','Reviewer check'],['Look reviewer','full access','Look reviewer check'],['QA','workspace edits','QA test'],['Laptop tester','full access','QA test'],['Smoke test runner','workspace edits','QA test'],['UI Designer','workspace edits','Designer make'],['Audio Designer','full access','Audio Designer make'],['3D Artist','full access','3D Artist make'],['Researcher','full access','Researcher research'],['Analyst','read only','Analyst research'],['Somebody','read only','Reviewer check'],['Somebody','workspace edits','Engineer make']])assert.equal(of(role,scope),want,role)
  // The job counts, whatever the name and the rights say. Steps that Workstreams adds itself have a fixed kind
  assert.equal(kindOf({role:'Reviewer',scope:'read only',kind:'make'}),'make');assert.equal(kindOf({role:'QA',merge:{}}),'make');for(const k of ['plan','advice','sift'])assert.equal(kindOf({role:'Engineer',kind:'make',[k]:true}),'research');assert.equal(kindOf(undefined),'make')
  assert.deepEqual(dress({role:'X',job:'qa',kind:'make'},starters),{role:'X',job:'QA',kind:'test'},'the list decides the kind');assert.deepEqual(dress({role:'X',job:'Gone',kind:'check'},starters),{role:'X',job:'Gone',kind:'check'})
  assert.deepEqual(dress({role:'Tester',scope:'read only'},[{name:'Pilot',kind:'test'}]),{role:'Tester',scope:'read only',job:'Pilot',kind:'test'},'the owner may have another job of that kind')
  assert.deepEqual(duty({role:'Lawyer',job:'Legal check',jobKind:'checks',jobFor:'Contracts'},starters),{job:'Legal check',kind:'check',jobFor:'Contracts'});assert.deepEqual(duty({role:'R',job:'reviewer',jobKind:'makes'},starters),{job:'Reviewer',kind:'check'});assert.deepEqual(duty({role:'R',job:'Odd',jobKind:'cooks',scope:'read only'},starters),{job:'Reviewer',kind:'check'})
  const art=jobOf(starters,'3d artist');assert.ok(endings(art).test('a/wheel.GLB')&&endings(art).test('a/wheel.glb: line 3')&&!endings(art).test('a/wheel.glb.import')&&!endings(art).test('globe'));assert.ok(special({job:'3D Artist'},starters)&&!special({job:'Engineer'},starters))
}
// What planners are told. Without a job that has work of its own there is not a word about 3D
{
  const lib=library([{name:'Pair',roles:[{role:'Builder',job:'Engineer',kind:'make',mandate:'M',scope:'workspace edits'}]}],'p');for(const f of [teamPrompt,milestonePrompt]){const all=f(lib,[],'',starters);assert.match(all,/"role":"Builder","job":"Engineer"/);assert.match(all,/First decide which jobs the work needs/);assert.match(all,/"job":"QA","work":"tests"/);assert.match(all,/belongs to the job "3D Artist"/);assert.match(all,/"jobKind":/);assert.doesNotMatch(f(lib,[],'',[{name:'Translator',kind:'make',about:'Texts'}]),/3D/)}
  const s=staffing(JSON.stringify({newTeam:{name:'Law',useFor:'x',roles:[{role:'Lawyer',mandate:'Check contracts',job:'Legal check',jobKind:'checks',jobFor:'Contracts',scope:'read only'},{role:'Builder'}]},tasks:['a','b']}),lib,undefined,[],undefined,starters);assert.deepEqual(s.items.map(x=>[x.role,x.job,x.kind,x.jobFor]),[['Lawyer','Legal check','check','Contracts'],['Builder','Engineer','make',undefined]]);assert.deepEqual(s.novel,['Lawyer'])
  const o={index:0,items:[{role:'Builder',job:'Engineer',kind:'make',mandate:'M',task:'t',selection:claude}],runs:[]},w=regroup({why:'w',steps:[{role:'Builder'},{role:'Lawyer',mandate:'Check',job:'Legal check',jobKind:'checks',scope:'read only'}]},o,lib,undefined,undefined,undefined,starters);assert.deepEqual(w.steps.map(x=>[x.job,x.kind,x.jobFor]),[['Engineer','make',undefined],['Legal check','check','Check']])
}
console.log('PASS jobs of older roles, and what planners are told')

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-jobs-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:name==='danger-full-access'?'never':'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode});log(S(s.id),'approval/policy',{policy:mode==='danger-full-access'?'never':'ask'})}},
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
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id)?.rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const team=id=>get(id).runs.at(-1).team
  const make=(role,job,task,scope='full access')=>({role,job,task,mandate:'General '+role,scope,selection:job==='Reviewer'?gpt:claude}),jobs=()=>app.db.jobs.map(j=>j.name)
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10});assert.deepEqual(jobs(),starters.map(j=>j.name))
  const start1=async(goal,items)=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items,preset:''});await ticks();return id}

  // --- Everybody has full access, and the names say nothing: findings still go to who made the work, and every check runs again
  const a=await start1('All rights',[make('Ann','Researcher','look'),make('Bob','Engineer','build'),make('Cem','Reviewer','judge'),make('Dee','QA','try')])
  assert.deepEqual(get(a).items.map(x=>x.kind),['research','make','check','test']);assert.match(last(),/do not change the project: your report is the result/);assert.doesNotMatch(last(),/CHANGES_NEEDED if/)
  await turn(a,'Found it\nWORK_DONE');assert.equal(get(a).live.role,'Bob');assert.match(last(),/Dee|QA does that once/);put(a,'code.txt');await turn(a,'Built\nWORK_DONE')
  assert.equal(get(a).live.role,'Cem');assert.ok(get(a).live.target,'it has a version in front of it');assert.equal(get(a).live.access.sandbox,'danger-full-access');assert.match(last(),/you do not repair the work yourself: what you find goes back to Bob/);assert.match(last(),/The roles of this team that make changes: Bob\./)
  await turn(a,'Wrong\nCHANGES_NEEDED');assert.equal(get(a).live.role,'Bob');put(a,'code2.txt');await turn(a,'Fixed\nWORK_DONE');assert.equal(get(a).live.role,'Cem');await turn(a,'Good\nWORK_DONE');assert.equal(get(a).live.role,'Dee');assert.match(last(),/You are the one who runs the full test suite/)
  await turn(a,'Fails\nCHANGES_NEEDED');assert.equal(get(a).live.role,'Bob','not to the reviewer');put(a,'code3.txt');await turn(a,'Fixed\nWORK_DONE');await turn(a,'Good\nWORK_DONE');await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'verification');assert.deepEqual(get(a).runs.filter(r=>r.index>=0).map(r=>r.role).join(' '),'Ann Bob Cem Bob Cem Dee Bob Cem Dee','research runs once')

  // --- The list: add, change, rename, remove
  const job=(name,more={})=>({name,kind:'check',about:'Reads contracts',...more}),bad=(a,why)=>assert.rejects(app.action({op:'saveJob',...a}),why)
  await bad({job:job('qa')},/already a job/);await bad({job:job('X',{kind:'cook'})},/kind of work/);await bad({job:job('X',{about:' '})},/1–300/);await bad({job:job('X',{files:['po']})},/belongs only/);await bad({job:job('X',{area:'a',files:['p/o']})},/file endings/);await bad({was:'Nobody',job:job('X')},/no longer/)
  await app.action({op:'saveJob',job:job('Lawyer',{area:'All contracts',files:['.CON','con'],how:'Quote the clause.'})});assert.deepEqual(jobOf(app.db.jobs,'lawyer'),{name:'Lawyer',kind:'check',about:'Reads contracts',area:'All contracts',files:['con'],how:'Quote the clause.'})
  await app.action({op:'saveRole',role:{role:'Eve',mandate:'Checks',job:'Lawyer',scope:'full access'}});const eve=()=>app.db.roles.find(x=>x.role==='Eve');assert.deepEqual([eve().job,eve().kind],['Lawyer','check']);await assert.rejects(app.action({op:'saveRole',role:{role:'Fay',mandate:'x',job:'Nothing'}}),/no longer in the list/)
  await assert.rejects(app.action({op:'removeJob',was:'Lawyer'}),/another job first: Eve/);await app.action({op:'saveJob',was:'Lawyer',job:job('Legal',{kind:'make',area:'All contracts',files:['con']})});assert.deepEqual([eve().job,eve().kind],['Legal','make'])
  // What only one job may do: others are told, and changing its files is noticed
  const b=await start1('Contract',[make('Bob','Engineer','build'),make('Eve','Legal','write')]);assert.match(last(),/Do not create or change All contracts: only the job "Legal" does that/);put(b,'x.con');await turn(b,'Done\nWORK_DONE');assert.deepEqual([get(b).runs.at(-2).art,get(b).runs.at(-2).artOf],[['x.con'],'Legal']);assert.match(last(),/nobody else does: All contracts/);put(b,'y.con');await turn(b,'Done\nWORK_DONE');assert.equal(get(b).runs.at(-1).art,undefined)
  // Another kind counts for new plans only, a new name everywhere
  await app.action({op:'saveJob',was:'Legal',job:job('Law')});assert.deepEqual([eve().job,eve().kind],['Law','check']);assert.deepEqual([get(b).items[1].job,get(b).items[1].kind],['Law','make'])
  await app.action({op:'roleSet',changes:[{was:'Eve',from:{selection:eve().selection,scope:'full access',tools:'',job:'Law'},to:{job:'QA'}}]});assert.deepEqual([eve().job,eve().kind],['QA','test']);await app.action({op:'removeJob',was:'Law'});assert.ok(!jobs().includes('Law'))

  // --- A new job from a plan comes into the list when the owner approves it
  await act('plan',null,{goal:'New job',selection:claude});const c=by('New job').id;await ticks();await turn(c,JSON.stringify({newTeam:{name:'Words',useFor:'x',roles:[{role:'Translator',mandate:'Translate',job:'Translation',jobKind:'makes',jobFor:'Texts in other languages',scope:'workspace edits'},{role:'Cem'}]},tasks:['a','b']}))
  assert.equal(get(c).state,'staffing');assert.deepEqual(get(c).novel,['Translator']);assert.ok(!jobs().includes('Translation'));await act('approve',c,{items:get(c).items.map(x=>({...x,selection:claude})),preset:'Words'});assert.deepEqual(jobOf(app.db.jobs,'Translation'),{name:'Translation',kind:'make',about:'Texts in other languages'})
  assert.ok([...get(c).items,...app.db.presets.find(t=>t.name==='Words').roles].every(x=>x.job&&x.kind&&!x.jobFor));assert.deepEqual(get(c).items.map(x=>x.job),['Translation','Reviewer'])

  // --- A board from before there were jobs. A role that has full access now is known by what it could do in the newest plan
  app.close();const old=JSON.parse(readFileSync(file,'utf8'));delete old.jobs;const strip=x=>{delete x.job;delete x.kind};old.roles=[{role:'Gus',mandate:'Reads',scope:'full access',tools:'',count:1},{role:'Look reviewer',mandate:'Looks',scope:'full access',tools:'',count:1},{role:'Hal',mandate:'Works',scope:'full access',tools:'',count:1}]
  for(const o of old.projects[0].objectives)o.items.forEach(strip);old.presets.forEach(t=>t.roles.forEach(strip));old.projects[0].objectives.find(o=>o.id===a).items.push({role:'Gus',mandate:'Reads',scope:'read only',task:'t',selection:claude,instance:1,instances:1});writeFileSync(file,JSON.stringify(old));open()
  assert.deepEqual(jobs(),starters.map(j=>j.name));assert.deepEqual(app.db.roles.map(x=>[x.role,x.job,x.kind,x.scope]),[['Gus','Reviewer','check','full access'],['Look reviewer','Look reviewer','check','full access'],['Hal','Engineer','make','full access']]);assert.ok(app.db.projects[0].objectives.every(o=>o.items.every(x=>x.kind)))
  await app.action({op:'removeJob',was:'Analyst'});app.close();open();assert.ok(!jobs().includes('Analyst'),'a job the owner removed stays away')
  app.close();console.log('PASS full access for everybody, the list of jobs, jobs from plans and older boards')
}finally{Date.now=now;rmSync(temp,{recursive:true,force:true,maxRetries:5})}
process.exit(0)
