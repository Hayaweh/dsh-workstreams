import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {gaps,worth,mending,stale,sift,sieve} from '../src/engine/gaps.js'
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
// What the check takes off the list, and when it is worth a session
{
  const F='```'
  const f=(severity,title)=>({severity,title,where:'a.js:1',detail:'Why '+title}),run=(sid,role,findings,more={})=>({sid,role,index:0,target:'v1',passed:true,review:{findings,tests:[]},...more})
  const o={id:'m',key:'A-1',goal:'Big',milestone:true,runs:[],items:[]},x={id:'x',key:'A-2',parent:'m',items:[{}],runs:[run('r1','Reviewer',[f('should','Slow'),f('should','No sound'),f('idea','Takes long')]),run('r2','QA',[f('should','Ugly')])]}
  const y={id:'y',key:'A-3',goal:'Fix 1 known gap from A-0: Old\n\n1. Ugly thing\n   Found by',state:'backlog',fixes:{of:'z',keys:[]},items:[],runs:[]},p={key:'A',objectives:[o,x,y]},keys=stale(p,o).map(g=>g.key);assert.equal(keys.length,4);assert.deepEqual(stale(p,x),[])
  const names=()=>gaps(p,o).map(g=>g.title),say=v=>'Text\n'+F+'gaps\n'+(typeof v==='string'?v:JSON.stringify(v))+'\n'+F+'\nWORK_DONE',text=sieve(p,o,keys,'abcdef0123456789')
  assert.match(text,/1\. \[should\] Slow \| a\.js:1 \| Reviewer in A-2 \| Why Slow/);assert.match(text,/- A-3: Fix 1 known gap from A-0: Old It fixes: Ugly thing/);assert.match(text,/git show abcdef012345:/)
  assert.deepEqual(names(),['Slow','No sound','Ugly','Takes long'])
  const v=sift(p,o,keys,say({fixed:[{gap:2,why:'Done in b.js:4'},{gap:9,why:'x'},{gap:1}],same:[{gap:1,as:4}],planned:[{gap:3,in:'A-3'},{gap:1,in:'A-99'}]}))
  assert.deepEqual(v.drop,{'x|r1|1':{fixed:'Done in b.js:4'},'x|r2|0':{in:'y'},'x|r1|2':{same:'x|r1|0'}},'the most important line of a fault stays, and nothing goes without a reason');assert.equal(v.note,'Known gaps checked: 1 already fixed, 1 named twice, 1 planned elsewhere, 1 left.')
  o.sifted={at:5,...v};assert.deepEqual(names(),['Slow']);assert.equal(gaps(p,o,true).length,4);assert.deepEqual(stale(p,o),[],'once')
  p.objectives.pop();assert.deepEqual(names(),['Slow','Ugly'],'the objective that covered it was deleted');assert.deepEqual(stale(p,o),[]);x.runs[0].commit='c';x.runs[0].endedAt=9;assert.equal(stale(p,o).length,2,'the work changed since');x.items[0].merge={};assert.deepEqual(stale(p,o),[],'a merge is no new work')
  for(const bad of ['No block\nWORK_DONE',say('nonsense {'),say([])])assert.deepEqual(sift(p,o,keys,bad).drop,{},bad)
  assert.deepEqual(sift(p,o,keys,say({fixed:null,same:[{gap:1,as:1},{gap:1,as:2},{gap:2,as:1},null],planned:'x'})).drop,{'x|r1|1':{same:'x|r1|0'}},'no circles')
  // One finished objective with one report is already right. Two reports may say the same
  const lone={id:'l',key:'A-4',goal:'Lone',items:[{}],runs:[run('q1','Reviewer',[f('should','A'),f('idea','B')])]},q={objectives:[lone]};assert.deepEqual(stale(q,lone),[]);lone.runs.push(run('q2','QA',[f('idea','C')]));assert.equal(stale(q,lone).length,3)
  console.log('PASS the check of the list: fixed, named twice, planned elsewhere')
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
  // Closed by the owner: off the list, nothing is made for it, and each can be put back. The lead proposes the same as a card, and he leaves out what should stay
  {const keys=()=>(get(a).gaps||[]).map(g=>g.key),had=keys(),n=mended().length,number=k=>gaps(P(),get(a),true).findIndex(g=>g.key===k)+1;await assert.rejects(act('closeGaps',a,{gaps:[]}),/Choose/);await assert.rejects(act('closeGaps',a,{gaps:['x']}),/changed/);await act('closeGaps',a,{gaps:[drips]})
    assert.ok(!keys().includes(drips)&&keys().length===had.length-1);assert.equal(mended().length,n);app.close();open();assert.ok(!keys().includes(drips),'it stays closed');await act('reopenGaps',a,{gaps:[drips]});assert.deepEqual(keys(),had);assert.equal(get(a).closed,undefined);await assert.rejects(act('reopenGaps',a,{gaps:[drips]}),/already/)
    await act('delete',mended()[0].id,{}).catch(()=>{});for(const x of mended()){await act('preview',x.id);await act('delete',x.id)}assert.equal(get(a).gaps.filter(g=>!g.in).length,3)
    const key=get(a).key,say=close=>app.suggest(P().id,{kind:'gaps',why:'They are overtaken.',close});assert.throws(()=>say([{key,gaps:[99],why:'x'}]),/has no gap 99/);assert.throws(()=>say([{key:mended()[0]?.key??by('Older idea').key,gaps:[1],why:'x'}]),/not finished/);assert.throws(()=>say([{key,gaps:[1]}]),/"why"/)
    assert.match(say([{key,gaps:[number(drips)],why:'Repainted since'},{key,gaps:[number(dull),number(gold)],why:'Not worth it'}]),/Close 3 known gaps of/);assert.throws(()=>say([{key,gaps:[1],why:'x'}]),/is about the same/);const card=P().cards.at(-1)
    await act('closeGaps',a,{gaps:[dull]});await act('card',null,{n:card.n,yes:true,gaps:[drips,dull]});assert.deepEqual(keys(),[gold]);assert.deepEqual([get(a).closed[drips].why,get(a).closed[dull].why],['Repainted since',undefined]);assert.match(card.result,/^Closed a known gap of/);assert.equal(card.edited,true)
    await act('reopenGaps',a,{gaps:[drips,dull]});await act('backlog',null,{goal:'Later'})}
  console.log('PASS picked gaps become one objective in the backlog')

  // --- A milestone collects the gaps of its parts. Accepted without the list in view, it says so
  await act('plan',null,{goal:'Garage',selection:claude,milestone:true});const m=by('Garage').id;await ticks();await turn(m,JSON.stringify({objectives:['Doors','Lamps'].map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))}));await act('approveMilestone',m,get(m).proposal);await ticks()
  await app.action({op:'settings',sifter:claude});await work(by('Doors').id,'doors.txt',['should','Squeaks']);await work(by('Lamps').id,'lamps.txt',['idea','Dimmer'],['should','Flickers']);await ticks()
  // One session compares the list with the finished work first
  assert.deepEqual([get(m).state,get(m).live.role,get(m).gaps,S(get(m).live.sid).mode,S(get(m).live.sid).model.model],['running','Gap checker',undefined,'read-only','opus'],'the model that the owner named');assert.deepEqual(get(m).items.at(-1).fallbacks,[gpt]);await app.action({op:'settings',sifter:null});assert.match(last(),/1\. \[should\] Squeaks[\s\S]*3\. \[idea\] Dimmer/);assert.match(last(),/Ask the owner nothing/);assert.ok(!/OWNER DECISION|full test suite/.test(last()))
  await turn(m,`Looked.\n${F}gaps\n{"fixed":[{"gap":2,"why":"lamps.txt"}],"same":[],"planned":[]}\n${F}\nWORK_DONE`);assert.deepEqual([get(m).state,get(m).note,get(m).gaps.length,by('Doors').gaps],['verification','Known gaps checked: 1 already fixed, 2 left.',2,undefined])
  const before=mended().length;await auto({results:true});await ticks(3);assert.deepEqual([get(m).state,get(m).unsifted,mended().length],['accepted',true,before],'nothing is made without a switch')
  app.close();open();assert.equal(get(m).gaps.length,2);await act('gaps',m,{gaps:[]});assert.equal(get(m).unsifted,undefined)
  // Skipped by the owner, or switched off
  {await act('plan',null,{goal:'Shed',selection:claude,milestone:true});const k=by('Shed').id;await ticks();await turn(k,split('Roof'));await act('approveMilestone',k,get(k).proposal);await ticks();put(by('Roof').id,'roof.txt');await turn(by('Roof').id,'Built\nWORK_DONE');left.openai=1;await turn(by('Roof').id,report(['should','Leaks']));await ticks();assert.deepEqual([get(k).state,get(k).items.at(-1).sift?.length,!!get(k).live],['queued',1,false],'it waits for quota');await act('unsift',k);assert.equal(get(k).items.length,0);left.openai=90;await ticks(3);assert.deepEqual([get(k).state,get(k).gaps?.length],['accepted',1]);await act('gaps',k,{gaps:[]})
    await assert.rejects(app.action({op:'settings',sift:'no'}),/known gaps/);await app.action({op:'settings',sift:false});assert.equal(app.db.sift,false);await app.action({op:'settings',sift:true});await assert.rejects(app.action({op:'settings',shelves:1}),/categories/);await app.action({op:'settings',shelves:false});assert.equal(app.db.shelves,false)}
  // The switch: faults only, once, and not again for the work that fixes them
  await auto({results:true,gaps:true});const b=await begin('Garden');await work(b,'garden.txt',['should','Weeds'],['idea','Pond']);await ticks(3);assert.equal(get(b).state,'accepted');const auto1=mended()[0];assert.deepEqual([auto1.fixes.of,mended().length,get(b).unsifted],[b,before+1,undefined]);assert.match(auto1.goal,/Weeds/);assert.ok(!/Pond/.test(auto1.goal))
  await act('startDraft',auto1.id,{selection:claude});await ticks();await turn(auto1.id,'{}');await act('approve',auto1.id,{items:feature,preset:''});await ticks();await work(auto1.id,'weeds.txt',['should','Roots']);await ticks(3);assert.deepEqual([get(auto1.id).state,get(auto1.id).unsifted,mended().length],['accepted',true,before+1],'this would never end')
  const c=await begin('Fence');await work(c,'fence.txt',['idea','Paint it']);await ticks(3);assert.deepEqual([get(c).state,get(c).unsifted],['accepted',undefined],'ideas alone ask for nothing')
  console.log('PASS gaps of a milestone, accepted by itself, with and without the switch')

  // --- The fix round: the team that did the work fixes the small faults before the work is finished
  const says=(list,extra={})=>`Fine.\n${F}review\n${JSON.stringify({commit:'',tests:[],findings:list.map(([severity,title,fixer,where='a.txt:1'])=>({severity,title,where,fixer,detail:'Because '+title})),...extra})}\n${F}\nWORK_DONE`,steps=o=>get(o).items.map(x=>x.role+(x.mend?'+':'')+(x.round>1?x.round:''))
  await auto({fix:true});assert.equal(P().auto.fix,true);const q=await begin('Bridge');put(q,'bridge.txt');await turn(q,'Built\nWORK_DONE');assert.match(last(),/Under fixer put who can fix it/);assert.match(last(),/The roles of this team that make changes: Engineer\./)
  const base=()=>get(q).tree.head.slice(0,12),was=base();await turn(q,says([['should','Rust','Engineer'],['idea','Flags','Engineer'],['should','Statue','3D Artist'],['should','Sign','Reviewer']]))
  assert.deepEqual([get(q).live?.role,get(q).gaps,get(q).note],['Engineer',undefined,get(q).note]);assert.deepEqual(steps(q),['Engineer','Reviewer','Engineer+','Reviewer+']);assert.match(last(),/Fix 2 known gaps before the work is finished/);assert.match(last(),/1\. Rust[^]*2\. Sign/);assert.ok(!/\d\. (Statue|Flags)/.test(last()),'another role and ideas are left out');assert.match(last(),/ask the owner nothing/);assert.ok(!/OWNER DECISION/.test(last()))
  // Sent back like any other work, then only the fixes are judged
  put(q,'rust.txt');await turn(q,'Built\nWORK_DONE');assert.match(last(),new RegExp('git diff '+was+' HEAD'));assert.match(last(),/"fixed":\[1,3\]/);await turn(q,'Wrong paint\nCHANGES_NEEDED');assert.deepEqual(steps(q),['Engineer','Reviewer','Engineer+','Reviewer+','Engineer+2','Reviewer+2']);assert.match(last(),/Wrong paint/)
  put(q,'rust2.txt');await turn(q,'Built\nWORK_DONE');await turn(q,says([['should','Bolts','Engineer']],{fixed:[1,9,'x']}))
  assert.deepEqual([get(q).state,steps(q).length],['verification',6],'once, although the last review found something new')
  const names=o=>get(o).gaps.map(g=>{const [id,sid,i]=g.key.split('|');return [get(id).runs.find(r=>r.sid===sid).review.findings[i].title,g.by??g.needs]})
  assert.deepEqual(names(q),[['Statue','3D Artist'],['Sign','Engineer'],['Bolts','Engineer'],['Flags','Engineer']],'only what the review saw fixed comes off, and nothing older gets lost');assert.match(Object.values(get(q).sifted.drop)[0].fixed,/checked by Reviewer/)
  // The owner picks more himself, also ideas. What needs another role is no reason to start
  const key=(o,name)=>get(o).gaps[names(o).findIndex(x=>x[0]===name)].key;await assert.rejects(act('mend',q,{gaps:[key(q,'Statue')]}),/Nobody in this team/);await assert.rejects(act('mend',q,{gaps:[]}),/Choose/);assert.equal(get(q).state,'verification')
  await act('mend',q,{gaps:[key(q,'Statue'),key(q,'Flags')]});assert.match(get(q).note,/Fixing a small fault/);await ticks();assert.match(last(),/1\. Flags/);assert.ok(!/\d\. Statue/.test(last()))
  // Nothing had to be changed: no review
  await turn(q,'Already there\nWORK_DONE');assert.deepEqual([get(q).state,steps(q).length,get(q).gaps.length],['verification',7,4])
  // Left alone by the owner before anything started. A restart keeps that
  left.openai=1;left.anthropic=1;await act('mend',q,{gaps:[key(q,'Bolts')]});assert.deepEqual([get(q).state,!!get(q).live],['queued',false]);app.close();open();await act('unmend',q);assert.deepEqual([get(q).state,steps(q).length,get(q).gaps.length],['verification',7,4]);await assert.rejects(act('unmend',q),/No fixes/);left.openai=90;left.anthropic=90;await ticks()
  // The provider of the model that did the work was switched off since: the round uses the model of its other step
  {const maker=get(q).items[0].selection,judge=get(q).items[1].selection;assert.notEqual(maker.provider,judge.provider);const was=app.db.providers;await app.action({op:'settings',providers:[judge.provider]});await act('mend',q,{gaps:[key(q,'Bolts')]});await ticks();assert.deepEqual([get(q).live?.role,get(q).live?.selection.provider],['Engineer',judge.provider]);await app.action({op:'settings',providers:was??null});await turn(q,'Already there\nWORK_DONE');get(q).items.pop();get(q).index=get(q).items.length}
  // --- With testers: only what changed is tested, by one of them in full at most, and not at all if only text changed
  {
    const testers=[...feature,{...feature[1],role:'Far tester',job:'QA',kind:'test',on:''},{...feature[1],role:'QA',job:'QA',kind:'test'}],round=async(goal,file)=>{
      await act('plan',null,{goal,selection:claude});const t=by(goal).id;await ticks();await turn(t,'{}');await act('approve',t,{items:testers,preset:''});await ticks()
      put(t,goal+'.js');await turn(t,'Built\nWORK_DONE');await turn(t,says([['should','Typo','Engineer']]));assert.equal(get(t).live.role,'Far tester');assert.match(last(),/QA runs the full test suite, once for all computers/)
      await turn(t,says([]));assert.equal(get(t).live.role,'QA');assert.match(last(),/You are the one who runs the full test suite/);await turn(t,says([]))
      assert.equal(get(t).live.role,'Engineer');assert.match(last(),/This round only fixes small faults/);put(t,file);await turn(t,'Fixed\nWORK_DONE')
      const who=[];while(get(t).live){who.push([get(t).live.role,last()]);await turn(t,says([],{fixed:[1]}))}
      assert.equal(get(t).state,'verification');return {who,t}
    }
    const code=await round('Tower','fix.js');console.log('  code changed:',code.who.map(x=>x[0]).join())
    assert.deepEqual(code.who.map(x=>x[0]),['Reviewer','Far tester','QA']);for(const [role,said] of code.who.slice(1)){assert.match(said,/Run only the tests that cover what changed since commit [0-9a-f]{12}/);assert.equal(/Run the full test suite again only if/.test(said),role==='QA');assert.doesNotMatch(said,/You are the one who runs the full/)}
    const words=await round('Bridge','fix.md');assert.deepEqual(words.who.map(x=>x[0]),['Reviewer'],'only text, so nobody tests');assert.ok(get(words.t).items.every(x=>!x.mend||x.kind!=='test'));assert.ok(get(words.t).history.some(x=>/Only text was changed/.test(x.note||'')))
  }
  // What is left goes into the backlog when it is accepted, and a merge check later uses the real review
  await act('accept',q,{merge:true,gaps:[key(q,'Statue')]});assert.equal(get(q).state,'accepted');assert.match(mended()[0].goal,/1\. Statue/)
  console.log('PASS a fix round for small faults that the team can fix')

  // --- 3D files need the 3D Artist, whoever is named. Ideas alone, or nothing for this team: no round
  const z=await begin('Gate');put(z,'gate.txt');await turn(z,'Built\nWORK_DONE');await turn(z,says([['should','Hinge','Engineer','art/gate.glb'],['should','Name','Owner'],['idea','Moat']]));assert.deepEqual([get(z).state,names(z)],['verification',[['Hinge','3D Artist'],['Name','Owner'],['Moat','Engineer']]])
  // A milestone: the check of the list says who is missing, the team of the part fixes the rest in the finished whole
  await act('plan',null,{goal:'Harbour',selection:claude,milestone:true});const y=by('Harbour').id;await ticks();await turn(y,JSON.stringify({objectives:['Pier','Crane'].map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))}));await act('approveMilestone',y,get(y).proposal);await ticks()
  await work(by('Pier').id,'pier.txt',['should','Planks']);await work(by('Crane').id,'crane.txt',['should','Hook']);await ticks();assert.deepEqual([get(y).live.role,get(y).live.selection.model],['Gap checker','astra']);assert.match(last(),/The roles of the team that make changes: Engineer\./)
  await turn(y,`Looked.\n${F}gaps\n{"fixed":[],"needs":[{"gap":2,"role":"Sound Designer"},{"gap":7,"role":"X"}]}\n${F}\nWORK_DONE`);await ticks();assert.deepEqual([get(y).live?.role,steps(y)],['Engineer',['Gap checker','Engineer+','Reviewer+']]);assert.match(last(),/1\. (Planks|Hook)/);assert.equal(last().match(/\d\. (Planks|Hook)/g).length,1)
  put(y,'planks.txt');await turn(y,'Built\nWORK_DONE');await turn(y,says([],{fixed:[1]}));assert.deepEqual([get(y).state,steps(y).length,names(y).map(x=>x[1])],['verification',3,['Sound Designer']],'no second check of the list')
  // The page shows it, and off stays off
  await auto({});assert.equal(P().auto,undefined);const w=await begin('Moor');await work(w,'moor.txt',['should','Fog']);assert.deepEqual([get(w).state,get(w).gaps[0].by],['verification','Engineer'])
  console.log('PASS who can fix a gap, milestones, and without the switch')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}