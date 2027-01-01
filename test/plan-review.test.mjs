import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {judge,heed,verdict,unvetted,stillOpen,vetPrompt,fixPrompt} from '../src/engine/vet.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const block=v=>'Looked at it.\n```review\n'+(typeof v==='string'?v:JSON.stringify(v))+'\n```',found=(...xs)=>block({findings:xs.map(([severity,title])=>({severity,title,where:'a.txt:1',detail:'Because '+title}))})
// What the reports mean, without any session
{
  const v=unvetted('Review it.','Make it blue');assert.equal(judge(v,'No list','astra'),false);assert.equal(v.done,0)
  assert.ok(judge(v,found(['must','Wrong file'],['must','Too vague'],['should','Shorter']),'astra'));assert.deepEqual([v.done,stillOpen(v).length,v.hints.map(x=>x.title)],[1,2,['Shorter']])
  assert.match(fixPrompt(v,{a:1}),/1\. Wrong file \(a\.txt:1\): Because Wrong file\n2\. Too vague/);assert.match(fixPrompt(v,{}),/it still counts: Make it blue/)
  heed(v,'```json\n'+JSON.stringify({team:'Pair',answers:[{point:1,fixed:false,note:'The file is right'},{point:2,fixed:true,note:'Said how much'},{point:9,fixed:false}]})+'\n```')
  const again=vetPrompt(v,{b:2});assert.match(again,/The planner disagrees: The file is right/);assert.match(again,/says it is fixed: Said how much/);assert.match(again,/"open":\[1\]/)
  assert.ok(judge(v,block({open:[],findings:[]}),'astra'));assert.deepEqual(v.points.map(x=>x.state),['dropped','fixed']);assert.equal(verdict(v),'Checked by astra: 2 rounds, 1 point fixed.')
  const w=unvetted('');judge(w,found(['must','Gone']),'astra');heed(w,'no json');judge(w,block({open:[1],findings:[{severity:'must',title:'Another'}]}),'astra')
  assert.equal(verdict(w),'Checked by astra: 2 rounds, 0 points fixed. 2 points still open: Gone; Another.');assert.doesNotMatch(vetPrompt(unvetted(''),{}),/earlier version/)
  assert.equal(verdict({...unvetted(''),skipped:true}),'You skipped the check of this plan.')
  console.log('PASS what a report of the plan reviewer means')
}

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-vet-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0,chase=false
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
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true,chase})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n')
  const start=async(goal,data={})=>{await act('plan',null,{goal,selection:claude,...data});const {id}=by(goal);await ticks();return id},live=id=>[get(id).live?.role,get(id).live?.selection.model],roles=id=>get(id).runs.map(r=>r.role)
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair});await assert.rejects(app.action({op:'settings',planRounds:11}),/0–10/)

  // --- One objective: only when it is chosen. Back to the planner and checked again.
  {
    const plain=await start('No check');await turn(plain,plan('Build it','Check it'));assert.deepEqual([get(plain).state,get(plain).vet],['staffing',undefined])
    const a=await start('Tidy up',{checker:gpt});assert.equal(P().checker,undefined,'one objective is no choice for the project');await turn(a,plan('Change nofile.txt','Check it'))
    assert.deepEqual([get(a).state,...live(a),get(a).live.access.sandbox,get(a).items.length],['running','Plan reviewer','astra','read-only',2]);assert.match(last(),/Role: Plan reviewer/);assert.match(last(),/Objective: Tidy up/);assert.match(last(),/Change nofile\.txt/);assert.match(last(),/"model":"opus"/)
    await turn(a,found(['must','There is no nofile.txt'],['should','Name the size']));assert.deepEqual([get(a).vet.phase,...live(a)],['fix','Orchestrator','opus']);assert.match(last(),/1\. There is no nofile\.txt/);assert.match(last(),/- Name the size/);assert.match(last(),/"answers":/);assert.match(last(),/Change nofile\.txt/)
    await turn(a,JSON.stringify({...JSON.parse(plan('Change a.txt','Check it')),answers:[{point:1,fixed:true,note:'It is a.txt'}]}));assert.deepEqual(live(a),['Plan reviewer','astra']);assert.match(last(),/says it is fixed: It is a\.txt/)
    await turn(a,block({open:[],findings:[]}));assert.deepEqual([get(a).state,get(a).index,get(a).items[0].task],['staffing',-1,'Change a.txt']);assert.match(get(a).note,/Checked by astra: 2 rounds, 1 point fixed\.$/);assert.deepEqual(roles(a),['Orchestrator','Plan reviewer','Orchestrator','Plan reviewer'])
    await act('approve',a,{items:feature,preset:''});await ticks();assert.deepEqual(live(a),['Engineer','opus']);assert.doesNotMatch(last(),/nofile/);put(a,'one.txt');await turn(a,'Built\nWORK_DONE');await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'verification')
    // Changes the owner asks for get a plan too, and the same check
    await act('revise',a,{text:'Make it louder',selection:claude});await ticks();await turn(a,plan('Louder','Check'));assert.deepEqual([...live(a),get(a).items.length,get(a).index],['Plan reviewer','astra',5,2]);assert.match(last(),/asks for changes, and the plan is only about these:\nMake it louder/);assert.doesNotMatch(last(),/"task":"build"/)
    await turn(a,found());assert.deepEqual([get(a).state,get(a).index],['staffing',2]);assert.match(get(a).note,/^Review the steps for your changes\..*nothing to fix\.$/);await act('keep',a);assert.deepEqual([get(a).state,get(a).vet],['verification',undefined])
    console.log('PASS a plan goes back to the planner, is checked again and then goes to the owner')
  }
  // --- After the last round the owner decides, also when plans are approved by themselves
  await app.action({op:'settings',planRounds:0});await act('auto',null,{start:false,plans:true,teams:false,results:false,gaps:false,at:3})
  {
    const m=await start('Harbour',{milestone:true,checker:gpt});assert.deepEqual(P().checker,gpt);await turn(m,split('Pier','Boats'));assert.match(last(),/Milestone: Harbour/);assert.match(last(),/do not change the same files/);await turn(m,found(['must','Both change a.txt']));await ticks()
    assert.deepEqual([get(m).state,get(m).vet.phase],['staffing','done']);assert.match(get(m).note,/1 point still open: Both change a\.txt\.$/)
    // The revised plan is checked as well. Without anything open, it is approved by itself.
    await act('replan',m,{selection:claude,feedback:'One after the other'});await ticks();assert.match(last(),/different one: One after the other/);await turn(m,split('Pier and boats'));assert.deepEqual(live(m),['Plan reviewer','astra']);assert.match(last(),/asked for this: One after the other/);assert.doesNotMatch(last(),/Both change/)
    await turn(m,found(['should','Name it']));await ticks();assert.deepEqual([get(m).state,get(m).ready],['backlog',true])
    const next=await start('Lighthouse',{milestone:true});await turn(next,split('Tower'));assert.deepEqual(live(next),['Plan reviewer','astra'],'the project remembers it');await turn(next,found())
    const none=await start('Beach',{milestone:true,checker:null});await turn(none,split('Sand'));assert.deepEqual([P().checker,get(none).runs.length],[undefined,1])
    console.log('PASS open points wait for the owner, and the choice for milestones is remembered')
  }
  await act('auto',null,{start:false,plans:false,teams:false,results:false,gaps:false,at:3});for(const o of P().objectives)if(o.live)await act('cancel',o.id);await ticks()
  // --- Defaults from the settings: for every plan where nothing else was chosen
  {
    await app.action({op:'settings',planner:claude,checker:gpt});assert.deepEqual([app.db.planner,app.db.checker],[claude,gpt]);await assert.rejects(app.action({op:'settings',planner:{model:7}}))
    const a=await start('Default');await turn(a,plan('Build','Check'));assert.deepEqual(live(a),['Plan reviewer','astra'],'also one objective');await turn(a,found());const b=await start('Without',{checker:null});await turn(b,plan('Build','Check'));assert.deepEqual([get(b).state,get(b).vet],['staffing',undefined])
    await app.action({op:'settings',planner:null,checker:null});assert.deepEqual([app.db.planner,app.db.checker],[undefined,undefined]);const c=await start('None again');await turn(c,plan('Build','Check'));assert.equal(get(c).vet,undefined)
    console.log('PASS default models for planning')
  }
  // --- Quota kept for reviews may be used, an empty one waits, and the owner can go on without the check
  {
    await app.action({op:'settings',reserves:{openai:50}});left.openai=40;const a=await start('Reserved',{checker:gpt});await turn(a,plan('Build','Check'));assert.deepEqual(live(a),['Plan reviewer','astra']);await turn(a,found())
    left.openai=0;const b=await start('Dry',{checker:gpt});await turn(b,plan('Build','Check'));await ticks();assert.deepEqual([get(b).state,get(b).live],['queued',null]);assert.match(get(b).note,/^Waiting for quota/)
    await act('unvet',b);assert.equal(get(b).state,'staffing');assert.match(get(b).note,/You skipped the check of this plan\.$/);await assert.rejects(act('unvet',b),/no longer available/)
    left.openai=90;console.log('PASS quota of the plan reviewer, and going on without it')
  }
  // --- What cannot be read
  {
    await app.action({op:'settings',planRounds:2});const a=await start('Unclear',{checker:gpt});await turn(a,plan('Build','Check'));await turn(a,'Looks fine to me');assert.equal(get(a).state,'staffing');assert.match(get(a).note,/not checked: the report of the plan reviewer could not be read/)
    const b=await start('Garbled',{checker:gpt});await turn(b,plan('Build well','Check'));await turn(b,found(['must','Too short']));await turn(b,'Sorry');assert.deepEqual([get(b).state,get(b).items[0].task],['staffing','Build well']);assert.match(get(b).note,/one before it\. 1 point still open/)
    app.close();chase=true;open();const c=await start('Asked again',{checker:gpt});await turn(c,plan('Build','Check'));const sid=get(c).live.sid,before=started.length;await turn(c,'Two things are wrong')
    assert.deepEqual([get(c).live?.sid,started.length],[sid,before+1]);assert.match(last(),/no result block/);await turn(c,found(['must','Wrong']));assert.equal(get(c).vet.phase,'fix');assert.match(get(c).runs[1].reply,/^Two things are wrong/)
    // A plan that cannot be used goes back to its planner once, with the reason. The owner gets it only then
    const d=await start('Broken off',{checker:null}),own=get(d).live.sid,n1=started.length;await turn(d,plan('Build','Check').slice(0,-9));assert.deepEqual([get(d).live?.sid,started.length],[own,n1+1]);assert.match(last(),/Your plan could not be used: it is not valid JSON, or it breaks off/)
    await turn(d,JSON.stringify({...JSON.parse(plan('Build','Check')),done:['x'.repeat(501)]}));assert.equal(get(d).state,'staffing','asked only once');assert.equal(get(d).items[0].task,'Build')
    const e=await start('Wordy',{checker:null});await turn(e,JSON.stringify({...JSON.parse(plan('Build','Check')),done:['It opens','x'.repeat(501)]}));assert.match(last(),/point 2 in "done" has more than 500 characters/);await turn(e,JSON.stringify({...JSON.parse(plan('Build','Check')),done:['It opens','It closes']}));assert.deepEqual(get(e).checklist.list,['It opens','It closes'])
    const g=await start('Many parts',{milestone:true,checker:null});await turn(g,JSON.stringify({objectives:[{id:'A',goal:'One',after:[],team:'Nobody',tasks:['do']}],newTeams:[{name:'Nobody',roles:[]}]}));assert.match(last(),/Your plan could not be used/);await turn(g,split('One'));assert.equal(get(g).proposal.objectives.length,1)
    // A long one arrives whole
    const long='word '.repeat(9000).trim(),k=await start('Very long',{milestone:true,checker:gpt});await turn(k,split('Short'));await turn(k,found(['must','Say more']));const n2=started.length;await turn(k,split('Long\\n'+long));assert.equal(started.length,n2+1);assert.deepEqual([get(k).vet.phase,live(k)[0]],['check','Plan reviewer']);assert.ok(last().includes(long));assert.ok(get(k).runs.at(-2).reply.length>45000)
    // Cut off by an older version: it is read again by itself
    {const o=get(k),planner=o.runs.at(-2),old=o.proposal;S(o.live.sid).running=false;o.runs.pop();o.live=null;planner.reply=planner.reply.slice(0,32000);o.proposal={...old,objectives:old.objectives.map(x=>({...x,goal:'Short'}))};o.vet.phase='done';o.vet.unclear=true;o.state='staffing'}
    await ticks();assert.deepEqual([get(k).vet.phase,get(k).vet.unclear,live(k)[0]],['check',undefined,'Plan reviewer']);assert.ok(get(k).proposal.objectives[0].goal.endsWith(long));await turn(k,found());assert.equal(get(k).state,'staffing');assert.doesNotMatch(get(k).note,/could not be read/)
    console.log('PASS a report or a plan that cannot be read')
  }
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
