import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {ledger,unmoved,points,spelled,versions,toFix,toCheck,unlisted} from '../src/engine/rounds.js'
import {evidence} from '../src/engine/review.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// What counts as done, the findings that stay open over the rounds, and another approach when fixes stop helping.
const F='```',block=(findings,more={})=>`${F}review\n${JSON.stringify({commit:'',tests:[],findings,...more})}\n${F}`
const must=(title,more={})=>({severity:'must',title,where:'a.js:1',detail:title+' in detail',...more})
{
  const judging=x=>x.scope==='read only',E={role:'Engineer',scope:'workspace edits'},R={role:'Reviewer',scope:'read only'},Q={role:'QA',scope:'read only'}
  // Builds a board item from what happened: [step, report, how it ended, more].
  const story=list=>{const o={items:[],runs:[],index:0};list.forEach(([x,reply,end,more],i)=>{o.items.push({...x});o.runs.push({sid:'s'+i,role:x.role,index:i,reply,...(end?{[end]:true}:{}),...(evidence(reply)?{review:evidence(reply)}:{}),...more})});o.index=o.items.length;return o}
  const titles=o=>ledger(o,judging).open.map(e=>`${e.title}:${e.same}${e.better?'+':''}`)
  const built=[E,'Built','passed'],first=[R,block([must('One'),must('Two'),{severity:'should',title:'Later'}]),'returned']
  assert.deepEqual(titles(story([built,first])),['One:0','Two:0'],'only what has to change')
  const keys={earlier:['s1|0','s1|1']},then=(findings,more)=>[R,block(findings,more),'returned',keys]
  assert.deepEqual(titles(story([built,first,built,then([{...must('First, in other words'),earlier:1,progress:'same'}],{fixed:[2]})])),['One:1'],'by its number')
  assert.deepEqual(titles(story([built,first,built,then([must('ONE!')])])),['One:1'],'by its title, and what is not named again is gone')
  assert.deepEqual(titles(story([built,first,built,then([{...must('x'),earlier:1,progress:'better'},must('New')])])),['One:0+','New:0'],'better is progress')
  assert.deepEqual(titles(story([built,first,built,then([{...must('x'),severity:'should',earlier:1},must('Two')])])),['Two:1'],'no longer a must')
  // Another role: what it does not mention stays, what it saw fixed goes.
  const qa=(findings,end='returned',more={})=>[Q,block(findings,more),end,keys]
  assert.deepEqual(titles(story([built,first,built,qa([must('Slow')])])),['One:0','Two:0','Slow:0']);assert.deepEqual(titles(story([built,first,built,qa([],'passed',{fixed:[1]})])),['Two:0'])
  assert.deepEqual(titles(story([built,first,built,[R,'Fine','passed',keys]])),[]);assert.deepEqual(titles(story([built,first,built,then([must('One')]),[R,'x','overruled']])),[],'the owner went on')
  // Two reviews of the same version are one round.
  assert.deepEqual(titles(story([built,first,built,then([must('One')]),qa([must('One')])])),['One:1'])
  // A report without a list is kept in its own words, and a follow-up plan starts over.
  assert.match(spelled(ledger(story([built,[R,'The door is red\nCHANGES_NEEDED','returned']]),judging).open),/^1\. As the report says · Reviewer, round 1\n   The door is red/)
  assert.deepEqual(titles(story([built,first,[{role:'Orchestrator',scope:'read only',plan:{}},'{}','passed']])),[])
  const twice=[built,first,built,then([must('One')]),built,[R,block([must('One')]),undefined,keys]],o=story(twice),now=o.runs.at(-1)
  assert.equal(unmoved(o,judging).list.length,0,'not yet on the board');assert.deepEqual(unmoved(o,judging,now).list.map(e=>e.title),['One']);assert.equal(unmoved(o,judging,now).turns,0)
  now.returned=true;const turned=[...twice.slice(0,5),[R,block([must('One')]),'returned',keys],[{role:'Adviser',scope:'read only',advice:true,turn:true},'Take the other way','passed'],built]
  assert.deepEqual(titles(story(turned)),['One:0']);assert.equal(unmoved(story([...turned,then([must('One')])]),judging).list.length,1,'once is enough after another approach');assert.equal(unmoved(story([...turned,then([must('New')])]),judging).list.length,0)
  assert.equal(unmoved(story([...turned,then([must('New')]),built,then([must('New')]),built,then([must('New')])]),judging).turns,1)
  // Never says more than is true about the end.
  const from=o.runs[1],open=ledger(story([built,first]),judging).open
  assert.match(toFix({round:2,most:4,open,from}),/^\nThis is round 2 of 4\. After round 4 the work stops and goes to the owner\.\nWhat still has to change[^]*1\. One \(a\.js:1\) · Reviewer, round 1\n   One in detail\n2\. Two/);assert.match(toFix({round:4,most:4,open,from}),/the last one\. After its reviews the work goes to the owner, done or not\. Make changes that you can finish/)
  assert.match(toFix({round:5,most:4,open,from}),/The limit was 4, and the owner allowed this one more/);assert.match(toFix({round:9,open,from}),/This is round 9\. This work has no round limit/);assert.doesNotMatch(toFix({round:2,most:4,open,from}),/```/,'the list is not repeated as JSON')
  assert.match(toCheck({round:1,most:4,open:[],first:true}),/in one go/);assert.equal(toCheck({round:1,most:4,open:[]}),'','a check after a merge');assert.match(toCheck({round:2,most:4,open,from,since:'0123456789abcdef'}),/"fixed":\[1,3\][^]*git diff 0123456789ab\.\.HEAD[^]*only if it is serious/);assert.doesNotMatch(toCheck({round:2,most:4,open,from,mend:true}),/"fixed"/,'a fix round has numbers of its own')
  assert.match(versions({items:[E,R],runs:[{index:1,role:'Reviewer',reply:'x',returned:true,target:'a'.repeat(40),review:{findings:[must('One')]}}]},judging),/^- Round 1, commit a{12}\. Reviewer: 1 finding that had to change$/)
  assert.deepEqual(points('1. One\n\n- Two\n  3) Three  '),['One','Two','Three']);assert.deepEqual(points([1,'a',' ']),['a']);assert.equal(points(Array(30).fill('x')).length,15);assert.deepEqual(points(undefined),[])
  const read=evidence(block([{severity:'must',title:'T',why:'Because',earlier:'2',progress:'Unchanged'},{severity:'must',title:'U',earlier:0,progress:'?'}])).findings
  assert.deepEqual([read[0].why,read[0].earlier,read[0].progress,'earlier' in read[1],'progress' in read[1]],['Because',2,'same',false,false])
  console.log('PASS what stays open over the rounds')
}

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-stall-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const plan=provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const claude={provider:'anthropic',model:'opus'},sessions=new Map(),prompts=new Map();let app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan('anthropic')]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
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
  mkdirSync(cwd);const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  writeFileSync(join(cwd,'a.txt'),'0\n');git(cwd,'add','-A');git(cwd,'commit','-qm','start')
  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=t=>P().objectives.find(x=>x.goal.startsWith(t)),prompt=o=>prompts.get(get(o).runs.at(-1).sid)
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data}),ticks=async(n=6)=>{for(let i=0;i<n;i++)await app.tick()}
  const turn=async(id,reply,edit)=>{const o=get(id);assert.ok(o.live,o.key+' '+o.state+' '+o.note);edit?.(o.tree.cwd);const s=sessions.get(o.live.sid);s.reply=reply;s.busy=false;await ticks()}
  const role=id=>get(id).live?.role;let n=0;const build=id=>turn(id,'Built\nWORK_DONE',at=>writeFileSync(join(at,'a.txt'),++n+'\n')),back=(id,findings,more)=>turn(id,`Looked.\n${block(findings,more)}\nCHANGES_NEEDED`)
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:20,rounds:9,fresh:0})
  const roles=[{role:'Engineer',mandate:'Build',scope:'workspace edits',tools:'',count:1,selection:claude},{role:'Reviewer',mandate:'Check',scope:'read only',tools:'',count:1,selection:claude},{role:'QA',mandate:'Test',scope:'workspace edits',tools:'',count:1,selection:claude}]
  await app.action({op:'savePreset',name:'Team',about:'All',roles})
  const start=async(goal,done)=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();const asked=prompt(id);await turn(id,JSON.stringify({team:'Team',tasks:['do','check','test'],...(done?{done}:{})}));return [id,asked]},approve=async id=>{await act('approve',id,{items:get(id).items.slice(get(id).index+1).map(x=>({...x,selection:claude}))});await ticks()}

  // --- The list comes with the plan, the owner can change it, and every step gets it
  const [a,asked]=await start('Door',['The door opens in 0.5 s','- It closes again']);assert.match(asked,/"done" is the list of what counts as done for the whole objective/);assert.deepEqual([get(a).checklist.by,get(a).checklist.list],['planner',['The door opens in 0.5 s','It closes again']])
  await act('checklist',a,{list:['The door opens in 0.4 s','It closes again']});assert.equal(get(a).checklist.by,'owner');await assert.rejects(act('checklist',a,{list:Array(16).fill('x')}),/up to 15 points/);await assert.rejects(act('checklist',a,{list:['x'.repeat(401)]}),/400 characters/)
  await approve(a);assert.match(prompt(a),/What counts as done, fixed before the work started\. Only the owner changes it:\n1\. The door opens in 0\.4 s\n2\. It closes again\nYour assignment is one part/);assert.doesNotMatch(prompt(a),/This is round/)
  await build(a);assert.match(prompt(a),/Judge the work by these points/);assert.match(prompt(a),/You check this work for the first time/);assert.match(prompt(a),/"why":"what goes wrong/)
  // --- Round 2: the fixer gets the numbered list with the reasons, the reviewer has to say what became of each
  await back(a,[must('The door sticks',{why:'The player cannot leave'}),must('The door is loud')]);assert.equal(role(a),'Engineer');assert.match(prompt(a),/This is round 2 of 10\. After round 10 the work stops and goes to the owner\.[^]*1\. The door sticks \(a\.js:1\) · Reviewer, round 1\n   Why it matters: The player cannot leave\n[^]*Fix the cause, not only the place/)
  await build(a);assert.equal(role(a),'Reviewer');assert.match(prompt(a),/Look at each of these first[^]*git diff [0-9a-f]{12}\.\.HEAD/);assert.equal(get(a).live.earlier.length,2)
  await back(a,[{...must('Sticks'),earlier:1,progress:'better'}],{fixed:[2]});assert.equal(role(a),'Engineer');assert.match(prompt(a),/1\. The door sticks [^\n]*round 1, better, but not done/);assert.doesNotMatch(prompt(a),/The door is loud/,'fixed, so gone')
  // The full reports are in a file, because the session before is not remembered.
  const path=prompt(a).match(/All earlier reports in full, if you need them: (.+\.txt)/)[1];assert.match(readFileSync(path,'utf8'),/Round 1, Reviewer, looked at commit [^]*The door is loud[^]*Round 2, Reviewer/)
  // --- Better is progress; the same twice in a row is not, and then another approach is looked for instead of one more fix
  await build(a);await back(a,[{...must('Sticks'),earlier:1,progress:'same'}]);assert.equal(role(a),'Engineer');assert.match(prompt(a),/unchanged after 1 fix\b/)
  await build(a);await back(a,[{...must('Sticks'),earlier:1,progress:'same'}]);assert.equal(role(a),'Adviser',get(a).note);assert.ok(get(a).items[get(a).index].turn);assert.ok(get(a).history.some(x=>/1 finding did not change after two fixes, so another approach is looked for first/.test(x.note)))
  assert.match(prompt(a),/Find another approach, because fixing no longer helps[^]*two or three really different ways/);assert.match(prompt(a),/The findings that do not move:\n1\. The door sticks[^\n]*unchanged after 2 fixes/);assert.match(prompt(a),/The versions the reviews looked at:\n- Round 1, commit [0-9a-f]{12}\. Reviewer: 2 findings that had to change\n- Round 2[^\n]*: 1 finding/)
  await turn(a,'Use a hinge.\nWORK_DONE');assert.equal(role(a),'Engineer');assert.match(prompt(a),/Use a hinge[^]*Follow it, unless/)
  // --- Still the same after that: now the owner decides, although rounds are left
  await build(a);await back(a,[{...must('Sticks'),earlier:1,progress:'same'}]);assert.equal(get(a).state,'blocked');assert.match(get(a).note,/1 finding did not change, also after another approach/);assert.deepEqual(get(a).asks.stay,['The door sticks'])
  // Without an instruction yet another approach comes first, with one his answer counts
  await act('decide',a,{then:'fix'});await ticks();assert.equal(role(a),'Adviser');await turn(a,'Use a curtain.\nWORK_DONE');await build(a);await back(a,[{...must('Sticks'),earlier:1,progress:'same'}]);assert.equal(get(a).state,'blocked')
  await act('decide',a,{then:'fix',text:'Remove the door.'});await ticks();assert.equal(role(a),'Engineer');assert.match(prompt(a),/Remove the door\./);await build(a);await turn(a,'Good\nWORK_DONE');assert.equal(role(a),'QA');assert.match(prompt(a),/You check this work for the first time/);assert.match(prompt(a),/You may write files for your checks[^]*"why":"what goes wrong/,'QA reports in the same form')
  // --- Findings of QA are on the list too, and stay there although the Reviewer passes the fix
  await back(a,[must('Too slow')]);assert.equal(role(a),'Engineer');assert.match(prompt(a),/1\. Too slow [^\n]*QA, round/);await build(a);assert.equal(role(a),'Reviewer');assert.match(prompt(a),/1\. Too slow/);await turn(a,'Good\nWORK_DONE');assert.equal(role(a),'QA');assert.match(prompt(a),/1\. Too slow/);await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'verification',get(a).note)
  console.log('PASS another approach instead of the same fix again')

  // --- A follow-up plan brings its own list; without one the old list stays
  await act('revise',a,{selection:claude,text:'Make it green'});await ticks();assert.match(prompt(a),/What counted as done so far: \["The door opens in 0\.4 s"/);await turn(a,JSON.stringify({team:'Team',tasks:['paint','check','test']}));assert.equal(get(a).checklist.list.length,2);await approve(a);await build(a);assert.match(prompt(a),/You check this work for the first time/);assert.doesNotMatch(prompt(a),/Too slow/)
  // --- No limit: another approach each time
  const [b]=await start('Window');assert.equal(get(b).checklist,undefined);await act('rounds',b,{unlimited:true});await approve(b);assert.doesNotMatch(prompt(b),/What counts as done, fixed/)
  const same=()=>back(b,[must('It leaks')]);await build(b);await same();assert.match(prompt(b),/This is round 2\. This work has no round limit/);await build(b);await same();await build(b);await same();assert.equal(role(b),'Adviser');await turn(b,'x\nWORK_DONE');await build(b);await same();assert.equal(role(b),'Adviser',get(b).note)
  // --- A milestone: every objective has its own
  await act('plan',null,{goal:'House',selection:claude,milestone:true});const m=by('House').id;await ticks();assert.match(prompt(m),/so each objective has its own/);await turn(m,JSON.stringify({objectives:['Roof','Wall'].map((goal,i)=>({id:String(i),goal,done:i?undefined:['It is dry'],after:[],team:'Team',tasks:['do','check','test']}))}));assert.deepEqual(get(m).proposal.objectives[0].done,['It is dry']);await act('approveMilestone',m,get(m).proposal);await ticks()
  assert.deepEqual([by('Roof').checklist.list,by('Wall').checklist],[['It is dry'],undefined]);await assert.rejects(act('checklist',m,{list:['x']}),/objectives of a milestone have their own/)

  // --- Older plans: the lead proposes lists for several objectives in one card
  assert.deepEqual(P().objectives.filter(unlisted).map(o=>o.goal).sort(),['Wall','Window']);const w=by('Wall'),key=o=>o.key
  assert.throws(()=>app.suggest(P().id,{kind:'done',why:'x',lists:[{key:key(get(m)),done:['x']}]}),/is a milestone/);assert.throws(()=>app.suggest(P().id,{kind:'done',why:'x',lists:[{key:w.key,done:[]}]}),/Give the points/)
  assert.match(app.suggest(P().id,{kind:'done',why:'They have none.',lists:[{key:w.key,done:['It stands']},{key:get(b).key,done:['No water','It opens']},{key:by('Roof').key,done:['Dry and warm']}]}),/Say what counts as done for 3 objectives/)
  assert.throws(()=>app.suggest(P().id,{kind:'done',why:'x',lists:[{key:w.key,done:['x']}]}),/is about the same/)
  const card=P().cards.at(-1);await act('card',null,{n:card.n,yes:true,lists:[{id:w.id,done:['It stands for 10 years']},{id:b,done:card.lists[1].done},{id:by('Roof').id,done:[]}]})
  assert.deepEqual([w.checklist.by,w.checklist.list,get(b).checklist.list,by('Roof').checklist.list],['lead',['It stands for 10 years'],['No water','It opens'],['It is dry']]);assert.match(card.result,new RegExp('for '+w.key+', '+get(b).key+'$'));assert.equal(card.edited,true)
  await turn(b,'x\nWORK_DONE');assert.match(prompt(b),/Only the owner changes it:\n1\. No water/,'from the next step on')
  console.log('PASS lists of what counts as done, also for older plans')
}finally{app?.close();try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{}}
