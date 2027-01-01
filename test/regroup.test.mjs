import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {suggestion,unteam} from '../src/engine/review.js'
import {regroup,regroupPrompt,proposal,approved,milestonePrompt,teamPrompt} from '../src/engine/milestone.js'
import {needs} from '../src/discord/notify.js'
import {hint} from '../src/discord/replies.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// An agent that finds a role missing suggests the team from there on. The owner approves it.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const block=v=>`${F}team\n${typeof v==='string'?v:JSON.stringify(v)}\n${F}`
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const art={name:'3D Art',roles:[make('3D Artist','workspace edits',claude),make('Look reviewer','read only',gpt)]}
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'}),make('QA','read only',gpt,{task:'test'})]

// --- Reading a suggestion
assert.deepEqual(suggestion('x\n'+block({steps:[]})+'\nBLOCKED').steps,[]);assert.equal(suggestion('plain\nBLOCKED'),undefined);assert.match(suggestion(block('{oops')).issue,/could not be read/)
assert.equal(unteam('a\n'+block({steps:[]})+'\nBLOCKED'),'a\nBLOCKED')
{
  const o={index:0,items:feature},go=(steps,x=o,...rest)=>regroup({why:' no artist ',steps},x,[art],...rest)
  const t=go([{role:'3d artist',team:'3D Art',task:'model it'},{role:'Look reviewer'},{role:'Engineer',task:'measure'},{role:'Reviewer',scope:'workspace edits',mandate:'Do anything'}])
  assert.equal(t.why,'no artist');assert.deepEqual(t.steps.map(x=>[x.role,x.was,x.task,x.scope,x.selection.model]),[['3D Artist','new','model it','workspace edits','opus'],['Look reviewer','new','Do the Look reviewer part of this objective.','read only','astra'],['Engineer','changed','measure','workspace edits','opus'],['Reviewer','kept','review','read only','astra']])
  assert.equal(t.steps[3].mandate,'General Reviewer','an agent cannot change the rights of a role that exists');assert.deepEqual(t.dropped,['QA'],'a role that would no longer run is named')
  for(const steps of [[{role:'Engineer'},{role:'Reviewer'},{role:'QA'}],[{role:'Reviewer'},{role:'QA'}]])assert.equal(go(steps),undefined,'the team it already has')
  for(const [steps,why] of [[undefined,/no sessions/],[[],/no sessions/],['x',/no sessions/],[[null],/session 1 has no role/],[[{role:'QA'},{}],/session 2 has no role/],[[{role:'Painter'}],/what Painter is for/],[Array(12).fill({role:'QA'}),/12 in total/]])assert.match(go(steps).issue,why,JSON.stringify(steps))
  const [q]=go([{role:'Painter',task:'Paint the car'}]).steps;assert.deepEqual([q.mandate,q.scope,q.was],['Paint the car','read only','new'],'an assignment is enough')
  const [p]=go([{role:'Painter',mandate:'Paint',scope:'everything'}]).steps;assert.equal(p.scope,'read only');assert.equal(p.selection,null,'the owner chooses the model')
  assert.equal(go([{role:'Painter',mandate:'Paint'}],o,()=>gpt).steps[0].selection.model,'astra')
  assert.deepEqual(go([{role:'Engineer',task:'again'},{role:'QA'}],{index:2,items:feature}).steps.map(x=>x.was),['new','kept'],'a finished role can come back')
  // Another model is a change of the team too
  {
    const pick=n=>n==='Opus'?{provider:'anthropic',model:'opus'}:undefined,m=go([{role:'Reviewer',model:'Opus'},{role:'QA'}],{index:1,items:[feature[0],{...feature[1],fallbacks:[{provider:'x',model:'y'}]},feature[2]]},undefined,pick)
    assert.equal(m.models,true);assert.deepEqual(m.steps.map(x=>[x.role,x.was,x.selection.model,x.swap,x.fallbacks]),[['Reviewer','kept','opus','astra',undefined],['QA','kept',feature[2].selection.model,undefined,undefined]])
    assert.equal(go([{role:'Engineer',model:'Opus'},{role:'Reviewer'},{role:'QA'}],o,undefined,()=>feature[0].selection),undefined,'the model it already has')
    const no=go([{role:'Engineer'},{role:'Reviewer',model:'Ear 9'},{role:'QA'}],o,undefined,pick);assert.deepEqual([no.steps[1].unmet,no.steps[1].selection.model,no.models],['Ear 9','astra',true]);assert.match(regroupPrompt({index:0,items:feature},[art],['opus','astra','opus']),/Models here: opus, astra\./)
  }
  // A step can move to a certain computer, and only that is a change then
  {
    const place=(role,s)=>s==='Laptop'?{on:'m1'}:s?{no:'there is no computer called '+s}:{},steps=(...on)=>feature.map((x,i)=>({role:x.role,...(on[i]?{on:on[i]}:{})}))
    const t=go(steps('Laptop'),o,undefined,undefined,place);assert.deepEqual(t.steps.map(x=>[x.was,x.on]),[['moved','m1'],['kept',undefined],['kept',undefined]])
    const bound={index:0,items:[{...feature[0],on:'m1'},...feature.slice(1)]};assert.equal(go(steps('Laptop'),bound,undefined,undefined,place),undefined);assert.equal(go(steps(),bound,undefined,undefined,place),undefined);assert.equal(go([{role:'Engineer',task:'other'}],bound,undefined,undefined,place).steps[0].on,'m1','stays where it was bound')
    assert.match(go(steps('Moon'),o,undefined,undefined,place).steps[0].adrift,/no computer called Moon/);assert.match(regroupPrompt(o,[art],[],false,'Desk: windows; Laptop: linux'),/add "on" with its name.*Desk: windows; Laptop/);assert.doesNotMatch(regroupPrompt(o,[art]),/certain computer/)
  }
  assert.match(regroupPrompt({index:1,items:feature},[art]),/planned from here on: Reviewer \([\w.-]+\), QA \([\w.-]+\)\..*Library: 3D Art \(3D Artist, Look reviewer\)/s)
}
// --- What agents wrote instead of the form they were given
{
  const o={index:1,items:[{role:'Engineer',result:'passed'},...feature]},read=body=>regroup(suggestion('Done.\n'+block(body)+'\n\nBLOCKED'),o,[art]),roles=v=>v.steps.map(x=>x.role+':'+x.was)
  const bare=read('[\n  {"role": "3D Artist", "task": "Refresh, then \\"look\\""},\n  {"role": "Engineer", "task": "Run"},\n  {"role": "Reviewer", "task": "Check X.cs."},\n  {"role": "QA"}\n]')
  assert.deepEqual(roles(bare),['3D Artist:new','Engineer:changed','Reviewer:changed','QA:kept']);assert.equal(bare.steps[0].task,'Refresh, then "look"');assert.equal(bare.why,'')
  const long=read(['why: Five models move 3.05 mm: that is 3D art. # note','steps:','  - role: 3D Artist','    team: 3D Art','    task: |','      In W:\\Work\\X, refresh: body, "rear".','','        - keep the rest','      Done: all pass.','  - role: Look reviewer','    team: 3D Art','    task: >-','      Look at','      all corners.','  - role: Engineer','    team: Engineering','    task: Run all checks,','      then stop.','  - role: "Reviewer"',"    task: 'It''s the rule'",'  - role: QA'].join('\n'))
  assert.deepEqual(roles(long),['3D Artist:new','Look reviewer:new','Engineer:changed','Reviewer:changed','QA:kept'],'an unknown team name does not matter for a known role')
  assert.equal(long.why,'Five models move 3.05 mm: that is 3D art.');assert.deepEqual(long.steps.map(x=>x.task),['In W:\\Work\\X, refresh: body, "rear".\n\n  - keep the rest\nDone: all pass.','Look at all corners.','Run all checks, then stop.',"It's the rule",'test'])
  assert.deepEqual(roles(read('why: x\nsteps:\n- role: 3D Artist\n  task: a\n-\n  role: QA')),['3D Artist:new','QA:kept'],'a list below its key');assert.deepEqual(roles(read('- 3D Artist\n- QA')),['3D Artist:new','QA:kept'],'only names')
  assert.equal(read('{"why":"x","steps":[{"role":"3D Artist","task":"In W:\\Dsh\\GR\nline two",},],}').steps[0].task,'In W:\\Dsh\\GR\nline two','line breaks, paths and extra commas')
  assert.deepEqual(roles(read({team:[{role:'3D Artist'}]})),['3D Artist:new'])
  // Other data in a report is not a team, unless it is one
  assert.deepEqual(suggestion(`${F}json\n{"why":"y","steps":[{"role":"QA"}]}\n${F}\nBLOCKED`),{why:'y',steps:[{role:'QA'}]})
  for(const x of [`${F}yaml\nsteps:\n  - run: npm test\n${F}`,`${F}json\n[{"role":"admin"}]\n${F}`,`${F}json\n{oops\n${F}`]){assert.equal(suggestion(x+'\nBLOCKED'),undefined,x);assert.equal(unteam(x),x)}
  for(const x of ['why: a\n  steps: [','just words','steps:\n  - role: QA\n junk',"why: 'open"])assert.match(read(x).issue,/could not be read|no sessions/,x)
  assert.match(suggestion(`${F}team\n{"steps":[]}\nBLOCKED`).issue,/no end/)
}
// --- The plan of a milestone binds steps of its objectives
{
  const lib=[{name:'Pair',roles:feature.slice(0,2).map(({task,...r})=>r)}],v=proposal(JSON.stringify({objectives:[{id:'A',goal:'Build',team:'Pair',tasks:['a','b'],places:['','Laptop']},{id:'B',goal:'Test',after:['A'],team:'Pair',tasks:['c','d']}]}),lib,undefined,[],(role,s)=>s==='Laptop'?'m1':undefined)
  assert.deepEqual(v.objectives.map(x=>x.places),[[null,'m1'],undefined]);assert.deepEqual(approved({objectives:v.objectives,teams:v.teams}).objectives.map(x=>x.items.map(y=>y.on)),[[undefined,'m1'],[undefined,undefined]])
  assert.deepEqual(approved({objectives:[{...v.objectives[0],places:['',{}]}],teams:v.teams}).objectives[0].items.map(y=>y.on),['',undefined])
  for(const f of [milestonePrompt,teamPrompt]){assert.match(f(lib,[],'Desk (the main computer): windows; Laptop: linux'),/"places":\["","Desk"\]/);assert.doesNotMatch(f(lib),/places/)}
}
console.log('PASS reading a suggested team')

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-regroup-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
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
  const team=id=>get(id).runs.at(-1).team
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10});await app.action({op:'savePreset',...art})

  // --- The case it was made for: the engineer is done with the code and the models still have to be rebuilt
  const a=await begin('Fit check');assert.match(last(),/```team\n\{"why"/);assert.match(last(),/Library: 3D Art \(3D Artist, Look reviewer\)/)
  put(a,'code.txt');const wish={why:'Nobody here may rebuild the models.',steps:[{role:'3D Artist',team:'3D Art',task:'Rebuild both models'},{role:'Look reviewer',team:'3D Art',task:'Judge them'},{role:'Engineer',task:'Measure again'},{role:'Reviewer'},{role:'QA'}]}
  await turn(a,`Code is done, 12 tests pass.\n\nOWNER DECISION\nMay the models be rebuilt here?\n${block(wish)}\n\nBLOCKED`)
  assert.equal(get(a).state,'blocked');assert.equal(get(a).note,'Engineer suggests a different team: 3D Artist, Look reviewer, Engineer, Reviewer, QA.')
  assert.equal(get(a).asks.question,'May the models be rebuilt here?','without the block');assert.deepEqual(get(a).asks.team,wish.steps.map(x=>x.role))
  assert.match(needs(get(a)).text,/Suggested team: 3D Artist, Look reviewer/);assert.match(hint(get(a)),/Approve the team in Workstreams/)
  await ticks();assert.ok(!get(a).live,'nothing starts before the owner approves');assert.deepEqual(get(a).items.map(x=>x.role),['Engineer','Reviewer','QA'])
  app.close();open();assert.equal(get(a).asks.team.length,5,'still there after a restart')
  const bad=structuredClone(team(a).steps);bad[0].selection=null;await assert.rejects(act('decide',a,{then:'team',items:bad,text:'Lost?'}),/eligible model/)
  await assert.rejects(act('decide',a,{then:'team',items:Array(12).fill(team(a).steps[1])}),/12 sessions/);assert.equal(get(a).decisions,undefined,'a refused choice records nothing');assert.equal(get(a).items.length,3)
  await act('decide',a,{then:'team',items:team(a).steps,text:'Keep the 3 mm margin'});await ticks()
  assert.deepEqual(get(a).items.map(x=>x.role+(x.result?':'+x.result:'')),['Engineer:regrouped','3D Artist','Look reviewer','Engineer','Reviewer','QA'])
  assert.equal(get(a).live.role,'3D Artist');assert.match(git(get(a).tree.cwd,'log','-1','--format=%s'),/^Engineer: build/,'finished work is committed under its own role');assert.equal(git(get(a).tree.cwd,'status','--porcelain'),'')
  assert.match(last(),/Only perform: Rebuild both models/);assert.match(last(),/stopped to ask for a different team, which the owner approved">\nCode is done, 12 tests pass/);assert.match(last(),/- Keep the 3 mm margin\n- The owner approved this team from here on: 3D Artist.*Nobody here may rebuild the models\..*the assignment counts\./)
  put(a,'model.txt');await turn(a,'Rebuilt\nWORK_DONE');assert.equal(get(a).live.role,'Look reviewer')
  await turn(a,'Too flat\nCHANGES_NEEDED');assert.equal(get(a).live.role,'3D Artist','findings go to the artist, not to the engineer');put(a,'model2.txt');await turn(a,'Fixed\nWORK_DONE');await turn(a,'Good\nWORK_DONE')
  assert.match(last(),/Only perform: Measure again/);put(a,'pins.txt');for(const x of ['Pinned','Fine','Works'])await turn(a,x+'\nWORK_DONE');assert.equal(get(a).state,'verification',get(a).note)
  console.log('PASS a missing role, from the report to the finished objective')

  // --- A reviewer that wants changes nobody here can make asks for the team instead of sending the work back
  const b=await begin('Second');put(b,'b.txt');await turn(b,'Built\nWORK_DONE');assert.equal(get(b).live.role,'Reviewer')
  await turn(b,`The model is wrong\n${block({why:'It is a model',steps:[{role:'3D Artist'},{role:'Reviewer'}]})}\nCHANGES_NEEDED`)
  assert.equal(get(b).state,'blocked');assert.equal(get(b).asks.changes,false);assert.equal(get(b).asks.question,'It is a model');assert.deepEqual(team(b).dropped,['QA'])
  await act('decide',b,{then:'retry',text:'No, judge only the code'});await ticks();assert.equal(get(b).live.role,'Reviewer','the owner can keep the team');assert.deepEqual(get(b).items.map(x=>x.role),['Engineer','Reviewer','QA'])
  await assert.rejects(act('decide',b,{then:'team',items:feature}),/still active/)
  await turn(b,'No idea\nBLOCKED');assert.equal(get(b).asks.team,undefined)
  // A block that cannot be used leaves the question to the owner as before
  await act('decide',b,{then:'retry',text:'Again'});await ticks();await turn(b,'Hm\nOWNER DECISION\nWho paints?\n'+block('{oops')+'\nBLOCKED');assert.equal(get(b).state,'blocked');assert.equal(get(b).asks.team,undefined)
  assert.match(get(b).note,/^Reviewer suggests a different team, but its team block could not be read\. Choose the team yourself\.$/);assert.equal(get(b).asks.misfit,'its team block could not be read');assert.equal(get(b).asks.question,'Who paints?')
  assert.match(needs(get(b)).text,/Who paints\?\nIt also suggests a different team, but its team block could not be read/);assert.match(hint(get(b)),/Choose the team in Workstreams/)
  // The owner can choose the team himself in the same place, also when a reviewer asked for changes
  const c=await begin('Third');put(c,'c.txt');await turn(c,'Built\nWORK_DONE');await turn(c,'Bad\n'+block('just words')+'\nCHANGES_NEEDED');assert.equal(get(c).state,'blocked','not sent back to a role that cannot fix it');assert.equal(get(c).asks.changes,true)
  await act('decide',c,{then:'team',items:[{...art.roles[0],task:'Paint'},...feature.slice(1)]});await ticks();assert.equal(get(c).live.role,'3D Artist');assert.match(last(),/The owner approved this team from here on: 3D Artist, Reviewer, QA\. Where an/);assert.match(last(),/approved">\nBad/)
  // The owner can have the same step done again on another model, also without words and on one that has to wait for quota
  {
    const d=await begin('Fourth');put(d,'d.txt');await turn(d,'Built\nWORK_DONE');const on=()=>get(d).live?.selection.model,was=on(),other=was==='opus'?gpt:claude;await turn(d,'I cannot hear this\nOWNER DECISION\nWho listens?\nBLOCKED');assert.equal(get(d).state,'blocked')
    await assert.rejects(act('decide',d,{then:'next',selection:other}),/only do this step again/);await assert.rejects(act('decide',d,{then:'retry',selection:{provider:'x',model:'none'}}),/eligible/);assert.ok(get(d).asks,'a refused choice changes nothing')
    await act('decide',d,{then:'retry',selection:other});assert.match(get(d).history.at(-1).note,/Owner has Reviewer do this step again on /);await ticks();assert.deepEqual([get(d).live.role,on()],['Reviewer',other.model]);assert.match(last(),/The owner has Reviewer do this step again on \w+\. The session before ran on \w+/)
    // The agent asks for it: one click for the owner
    await turn(d,'Not me either\n'+block({why:'It has to be heard',steps:[{role:'Reviewer',model:was},{role:'QA'}]})+'\nBLOCKED');assert.equal(get(d).note,'Reviewer suggests another model: Reviewer on '+was+'.');assert.equal(team(d).models,true)
    await act('decide',d,{then:'team',items:team(d).steps});await ticks();assert.deepEqual([get(d).live.role,on()],['Reviewer',was])
    // Or another team, without anyone suggesting one
    await turn(d,'Stuck\nBLOCKED');await turn(d,'Stuck\nOWNER DECISION\nWhat now?\nBLOCKED').catch(()=>{});assert.equal(get(d).state,'blocked');await act('decide',d,{then:'team',items:[{...art.roles[0],task:'Paint'},feature[1]]});await ticks();assert.equal(get(d).live.role,'3D Artist')
    await act('cancel',d);if(get(d).live){const s=S(get(d).live.sid);s.running=false;log(s,'turn/end',{reason:{kind:'aborted',reason:{kind:'user'}}});await ticks()}
    console.log('PASS the same step on another model, chosen by the owner or suggested by the agent')
  }
  // Passed work goes on, whatever else is in the report
  await act('decide',b,{then:'retry',text:'Again'});await ticks();await turn(b,'Fine\n'+block({steps:[{role:'3D Artist'}]})+'\nWORK_DONE');assert.equal(get(b).live.role,'QA')
  console.log('PASS reviewers, keeping the team and unusable suggestions')
}finally{Date.now=now;app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5})}
