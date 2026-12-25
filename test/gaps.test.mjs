import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {gaps,worth,mending} from '../src/engine/gaps.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// What reviews let pass, and the objective that fixes it later.
{
  const f=(severity,title,more={})=>({severity,title,where:'',detail:'',...more}),run=(sid,role,target,findings,more={})=>({sid,role,index:1,target,passed:true,review:{findings,tests:[]},...more})
  const o={id:'m',key:'A-1',goal:'Big\nmore',runs:[],items:[]},x={id:'x',key:'A-2',parent:'m',items:[{},{},{recheck:true}],runs:[
    run('r1','Reviewer','v1',[f('must','Broken'),f('should','Old one')],{passed:undefined,returned:true}),run('r2','Reviewer','v2',[f('idea','Nicer name'),f('should','Slow start',{where:'a.js:3',detail:'Takes 4 s'})]),
    run('r3','QA','v2',[f('should','slow start!'),f('must','No sound')],{passed:undefined,overruled:true}),run('r4','Reviewer','v3',[f('should','Merge note')],{index:2})]},p={objectives:[o,x]}
  assert.deepEqual(gaps(p,o).map(g=>g.title),['No sound','Slow start','Merge note','Nicer name'],'most important first, each once, without what a new round solved');assert.deepEqual(gaps(p,x),[],'a part leaves them to its milestone')
  x.runs.push(run('r5','Reviewer','v4',[]));assert.deepEqual(gaps(p,o).map(g=>g.title),['No sound','slow start!','Merge note'],'a newer review replaces the older one of the same role')
  x.runs.pop();const all=gaps(p,o);assert.deepEqual(worth(all),['x|r3|1','x|r2|1','x|r4|0'],'no ideas');const goal=mending(o,all.slice(0,2));assert.match(goal,/^Fix 2 known gaps from A-1: Big\n/);assert.match(goal,/2\. Slow start\n   Found by Reviewer in A-2, at a\.js:3\n   Takes 4 s/)
  // Picked under the name the other reviewer gave it
  p.objectives.push({id:'y',items:[],runs:[],fixes:{of:'m',keys:['x|r3|0']}});assert.equal(gaps(p,o).find(g=>g.title==='Slow start').in,'y');assert.equal(worth(gaps(p,o)).length,2)
  assert.ok(mending(o,Array.from({length:60},()=>({...all[1],detail:'x'.repeat(1500)}))).length<50000)
  console.log('PASS which gaps count, in which order, and the text for the next objective')
}

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-gaps-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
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
  const roles=o=>get(o).items.map(x=>x.role+(x.round>1?x.round:'')),auto=x=>act('auto',null,{start:false,plans:false,teams:false,results:false,gaps:false,at:3,...x}),minute=async()=>{for(let i=0;i<3;i++){ahead+=31000;await app.tick()}},pass=async(o,f)=>{if(f)put(o,f);await turn(o,'Built\nWORK_DONE');await turn(o,'Good\nWORK_DONE')}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair})
  const report=(...findings)=>`Fine.\n${F}review\n${JSON.stringify({commit:'',tests:[],findings:findings.map(([severity,title])=>({severity,title,where:'a.txt:1',detail:'Because '+title}))})}\n${F}\nWORK_DONE`
  const work=async(o,name,...findings)=>{put(o,name);await turn(o,'Built\nWORK_DONE');await turn(o,report(...findings))},mended=()=>P().objectives.filter(x=>x.fixes)

  // --- One objective: ticked when it is accepted
  const a=await begin('Paint job');assert.match(last(),/build/);put(a,'one.txt');await turn(a,'Built\nWORK_DONE');assert.match(last(),/knowingly left for later/);assert.match(last(),/not make anything less strict/)
  await turn(a,report(['should','Drips'],['idea','Gold trim'],['should','Dull']));assert.equal(get(a).state,'verification');const [drips,dull,gold]=get(a).gaps.map(g=>g.key)
  await assert.rejects(act('accept',a,{merge:true,gaps:['nonsense']}),/list of known gaps changed/);await assert.rejects(act('accept',a,{gaps:'x'}),/which gaps/);assert.equal(get(a).state,'verification');assert.ok(!existsSync(join(cwd,'one.txt')),'nothing is merged before the list is right');await assert.rejects(act('gaps',a,{gaps:[drips]}),/no longer available/)
  await act('backlog',null,{goal:'Older idea'});await act('accept',a,{merge:true,gaps:[drips]});assert.ok(existsSync(join(cwd,'one.txt')));assert.deepEqual([get(a).state,get(a).unsifted,mended().length],['accepted',undefined,1])
  const [fix]=mended();assert.deepEqual([fix.state,fix.after,fix.items.length,fix.milestone],['backlog',[a],0,undefined]);assert.match(fix.goal,/^Fix a known gap from \S+: Paint job\n/);assert.match(fix.goal,/1\. Drips\n   Found by Reviewer in \S+, at a\.txt:1\n   Because Drips/);assert.ok(!/Dull|Gold/.test(fix.goal))
  assert.deepEqual(get(a).gaps,[{key:drips,in:fix.id},{key:dull},{key:gold}])
  // Later, from the accepted work. What has an objective cannot be picked twice, until that is deleted
  await assert.rejects(act('gaps',a,{gaps:[drips]}),/changed/);await act('gaps',a,{gaps:[dull,gold]});assert.equal(mended().length,2);assert.match(mended()[0].goal,/^Fix 2 known gaps/);await act('gaps',a,{gaps:[]});assert.equal(mended().length,2)
  await act('preview',fix.id);await act('delete',fix.id);assert.deepEqual(get(a).gaps[0],{key:drips})
  console.log('PASS picked gaps become one objective in the backlog')

  // --- A milestone collects the gaps of its parts. Accepted without the list in view, it says so
  await act('plan',null,{goal:'Garage',selection:claude,milestone:true});const m=by('Garage').id;await ticks();await turn(m,JSON.stringify({objectives:['Doors','Lamps'].map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))}));await act('approveMilestone',m,get(m).proposal);await ticks()
  await work(by('Doors').id,'doors.txt',['should','Squeaks']);await work(by('Lamps').id,'lamps.txt',['idea','Dimmer'],['should','Flickers']);await ticks();assert.deepEqual([get(m).state,get(m).gaps.length,by('Doors').gaps],['verification',3,undefined])
  const before=mended().length;await auto({results:true});await ticks(3);assert.deepEqual([get(m).state,get(m).unsifted,mended().length],['accepted',true,before],'nothing is made without a switch')
  app.close();open();assert.equal(get(m).gaps.length,3);await act('gaps',m,{gaps:[]});assert.equal(get(m).unsifted,undefined)
  // The switch: faults only, once, and not again for the work that fixes them
  await auto({results:true,gaps:true});const b=await begin('Garden');await work(b,'garden.txt',['should','Weeds'],['idea','Pond']);await ticks(3);assert.equal(get(b).state,'accepted');const auto1=mended()[0];assert.deepEqual([auto1.fixes.of,mended().length,get(b).unsifted],[b,before+1,undefined]);assert.match(auto1.goal,/Weeds/);assert.ok(!/Pond/.test(auto1.goal))
  await act('startDraft',auto1.id,{selection:claude});await ticks();await turn(auto1.id,'{}');await act('approve',auto1.id,{items:feature,preset:''});await ticks();await work(auto1.id,'weeds.txt',['should','Roots']);await ticks(3);assert.deepEqual([get(auto1.id).state,get(auto1.id).unsifted,mended().length],['accepted',true,before+1],'this would never end')
  const c=await begin('Fence');await work(c,'fence.txt',['idea','Paint it']);await ticks(3);assert.deepEqual([get(c).state,get(c).unsifted],['accepted',undefined],'ideas alone ask for nothing')
  console.log('PASS gaps of a milestone, accepted by itself, with and without the switch')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}