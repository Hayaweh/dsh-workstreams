import {engine} from '../src/engine/core.js'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dsh} from './dsh.mjs'
import {cutsOf,pointsIn,groups,reopen} from '../src/engine/gates.js'
import {gatekeeper} from '../src/engine/gatekeeper.js'
import {facing} from '../src/engine/together.js'

// Review while building: the reviewer checks parts in its own copy, its findings reach the session that builds, and it does the final review too.
assert.deepEqual([cutsOf([5,2,2,9,0,'3',7],7),cutsOf(undefined,5),cutsOf([1,2,3,4],9)],[[2,3,5],[],[1,2,3]])
assert.deepEqual(groups({gates:{cuts:[2,5]},checklist:{list:Array(7)}}),[{n:1,from:1,to:2},{n:2,from:3,to:5},{end:true,from:6,to:7}])
{const o={gates:{cuts:[3],held:{1:{at:'a',files:['src/A.js']},2:{at:'a',files:['docs']},3:{at:'a',files:[]}}}};assert.deepEqual(await reopen(o,async()=>[]),[]);assert.deepEqual((await reopen(o,async()=>['Docs/x.md'])).sort(),[2,3]);assert.deepEqual(Object.keys(o.gates.held),['1'])}
{const kits=[],of=new Set(['a']),agent=id=>({session:{id},ctx:{tools:{register:t=>{kits.push(id+t.name);return ()=>kits.push('-'+id)}}}}),list=[agent('a'),agent('b')],on={},k=gatekeeper({on:(n,f)=>{on[n]=f},agents:{list:()=>list,get:id=>list.find(x=>x.session.id===id)}},{of:id=>of.has(id)});assert.deepEqual(kits,['agate_ready']);k.look('a');of.add('b');k.look('b');of.delete('a');k.look();k.close();assert.deepEqual(kits,['agate_ready','bgate_ready','-a','-b'])}

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-gates-')),cwd=join(temp,'repo'),file=join(temp,'board.json')
const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
const sleep=ms=>new Promise(go=>setTimeout(go,ms)),here=dsh('m',cwd,{anthropic:'opus',openai:'astra'});let app
const start=()=>{app=engine(here.ctx,file,join(temp,'trees'),{access:async()=>true})}
const P=()=>app.db.projects[0],by=t=>P().objectives.find(x=>x.goal.startsWith(t)),act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?P().objectives.find(x=>x.id===id).rev||0:0,...data})
const tick=async(k=1)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick();await sleep(5)}}
const till=async(f,what,ms=25000)=>{const end=performance.now()+ms;while(!await f()){if(performance.now()>end)throw Error('Never: '+what+' '+JSON.stringify(P()?.objectives.map(o=>[o.goal,o.index,o.state,o.note,o.live?.sid,o.gates,o.side&&[o.side.state,o.side.note,o.side.live?.sid]])));await tick();await sleep(15)}}
const say=(sid,text)=>{const s=here.S(sid);here.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});here.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}
const told=sid=>here.started.filter(x=>x[0]===sid).map(x=>x[1]),last=sid=>told(sid).at(-1)
const review=(points,musts=[])=>'Looked at it.\n'+F+'review\n'+JSON.stringify({findings:musts.map(title=>({severity:'must',title,where:'a.txt:1',why:'It breaks',detail:'Seen'})),points:points.map(([point,holds,files])=>({point,holds,files}))})+'\n'+F+'\n'+(musts.length?'CHANGES_NEEDED':'WORK_DONE')
const gate=async(sid,n,note='Look at a.txt')=>{const job=await app.reach(sid,n,note);await job.fill();return job.done()}
const roles=[{role:'Engineer',job:'Engineer',kind:'make',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',job:'Reviewer',kind:'check',mandate:'Check',scope:'workspace edits',selection:gpt},{role:'QA',job:'QA',kind:'test',mandate:'Test',scope:'workspace edits',selection:gpt}]
const begin=async(goal,gates=[1,3])=>{
  await act('plan',null,{goal,selection:claude});const o=()=>by(goal);await till(()=>o().live,'planner');const ask=last(o().live.sid)
  say(o().live.sid,JSON.stringify({team:'Trio',done:['Loads','Saves','Draws','All fits'],gates,tasks:['Build it','Check it','Test it']}));await till(()=>o().state==='staffing','plan')
  return {o,ask,go:async()=>{await act('approve',o().id,{items:o().items,preset:''});await till(()=>o().live?.role==='Engineer','engineer')}}
}
try{
  mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'.gitignore'),'build/\n*.log\n');writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  start();await app.action({op:'project',name:'Racer',cwd});await app.action({op:'savePreset',name:'Trio',roles});await app.action({op:'settings',limit:3})
  {const x=await begin('Off');assert.doesNotMatch(x.ask,/"gates"/);assert.equal(x.o().gates,undefined);await x.go();assert.doesNotMatch(last(x.o().live.sid),/gate_ready/);assert.equal(app.gated(x.o().live.sid),false);await assert.rejects(app.reach(x.o().live.sid,1,''),/not checked while it is built/);say(x.o().live.sid,'WORK_DONE');await till(()=>x.o().live?.role==='Reviewer','usual review');await act('cancel',x.o().id);await tick(2)}
  await assert.rejects(act('pairs',null,{on:1}),/on or off/);await act('pairs',null,{on:true})

  const {o,ask,go}=await begin('Boat');assert.match(ask,/checked while it is built[\s\S]*"gates":\[2,5\]/);assert.deepEqual(o().gates.cuts,[1,3])
  await assert.rejects(act('gates',o().id,{cuts:[4]}),/none after the last/);await act('gates',o().id,{cuts:[]});assert.equal(o().gates,undefined);await act('gates',o().id,{cuts:[1,3]});await go()
  const e=o().live.sid,tree=o().tree.cwd,copy=tree+'-check';assert.ok(app.gated(e));assert.match(last(e),/never take his screen, keyboard or mouse/);assert.match(last(e),/- Gate 1: point 1\n- Gate 2: points 2 to 3\n- End: point 4/)
  await assert.rejects(gate(e,3),/The end needs no call/);await assert.rejects(gate(e,1),/Nothing was changed/);assert.equal(o().side,undefined)
  writeFileSync(join(tree,'a.txt'),'one\n');mkdirSync(join(tree,'build','deep'),{recursive:true});writeFileSync(join(tree,'build','deep','game.exe'),'v1');writeFileSync(join(tree,'x.log'),'1');writeFileSync(join(tree,'.scratch','mine'),'trial');writeFileSync(join(tree,'.scratch','keep','n.txt'),'kept')
  rmSync(join(tree,'.scratch','.gitignore')) // A session cleared its scratch folder away, and what hides it from Git with it.
  assert.match(await gate(e,1),/Gate 1 is recorded as commit/);assert.equal(readFileSync(join(tree,'.scratch','mine'),'utf8'),'trial','what the session tries out stays');assert.equal(git(tree,'log','-1','--format=%s'),'Engineer: Gate 1: Loads'.replace('Engineer: ','Engineer: '))
  assert.deepEqual(['a.txt','build/deep/game.exe','x.log','.scratch/keep/n.txt'].map(f=>readFileSync(join(copy,f),'utf8').trim()),['one','v1','1','kept']);assert.ok(!existsSync(join(copy,'.scratch','mine')))
  await till(()=>o().side?.live,'the reviewer');const v=o().side.live.sid;assert.equal(o().live.sid,e,'the engineer goes on');assert.equal(here.S(v).cwd,copy);assert.deepEqual(app.find({id:v}),{tree:copy,worker:true})
  for(const x of [/has reached gate 1/,/Check only point 1 of what counts/,/run them instead of building/,/Look at a\.txt/,/"points":\[/])assert.match(last(v),x);assert.doesNotMatch(last(v),/You are the one who runs the full/)
  assert.deepEqual(facing(o()).lives.map(r=>r.role),['Engineer','Reviewer']);assert.deepEqual(facing(o()).runs.map(r=>r.role),['Orchestrator','Reviewer','Engineer'])
  assert.equal(git(tree,'ls-files','.scratch'),'','logs never become part of the work');git(tree,'add','-f','.scratch/keep/n.txt')
  // The next part is ready while the first is still checked: its files wait beside the copy.
  writeFileSync(join(tree,'a.txt'),'two\n');writeFileSync(join(tree,'b.txt'),'b\n');writeFileSync(join(tree,'build','deep','game.exe'),'version 2');await gate(e,2,'Now b.txt');assert.equal(git(tree,'ls-files','.scratch'),'','nor do they stay in it');assert.ok(existsSync(join(tree,'.scratch','keep','n.txt')));await tick(3)
  assert.equal(readFileSync(join(copy,'build','deep','game.exe'),'utf8'),'v1');assert.ok(!existsSync(join(copy,'b.txt')));assert.equal(o().side.live.gate,1);writeFileSync(join(tree,'build','deep','game.exe'),'half');writeFileSync(join(copy,'junk.txt'),'x')
  console.log('PASS a part is recorded and checked in a copy while the work goes on')

  say(v,review([[1,false,['a.txt']]],['Loads nothing']));await till(()=>/Loads nothing/.test(last(e)),'the finding reaches the engineer');assert.match(last(e),/^Message from Reviewer, who checks your work[\s\S]*Gate 1 was checked[\s\S]*a\.txt:1/);assert.equal(o().live.mail[0].by,'Reviewer');assert.ok(!o().decisions?.length)
  await till(()=>o().side.live&&o().side.live.gate===2,'gate 2');assert.equal(o().side.live.sid,v,'the same session');assert.match(last(v),/The next part is ready[\s\S]*Check only points 1, 2 and 3[\s\S]*Loads nothing/);assert.doesNotMatch(last(v),/Owner scope/)
  assert.equal(readFileSync(join(copy,'build','deep','game.exe'),'utf8'),'version 2','what was built for that part, not what came later');assert.ok(existsSync(join(copy,'b.txt'))&&!existsSync(join(copy,'junk.txt'))&&!existsSync(copy+'.next'))
  // A restart in the middle.
  {const saved=JSON.stringify(app.db.projects);app.close();start();assert.equal(JSON.stringify(app.db.projects),saved);await tick(2);assert.equal(o().side.live.sid,v);assert.equal(o().side.main,o());assert.ok(app.gated(e))}
  say(v,review([[1,true,['a.txt']],[2,true,['b.txt']],[3,true,['b.txt']]]));await till(()=>o().side.state==='done','done');assert.deepEqual(Object.keys(o().gates.held),['1','2','3']);assert.deepEqual(o().gates.list.map(g=>g.state),['findings','passed']);assert.equal(o().side.live,null);await tick(3);assert.equal(o().side.state,'done')
  // What changes afterwards is checked again, by the same session, on the finished work.
  writeFileSync(join(tree,'a.txt'),'three\n');writeFileSync(join(tree,'build','deep','game.exe'),'final');say(e,'All built.\nWORK_DONE');await till(()=>o().live?.role==='Reviewer','the final review')
  assert.equal(o().live.sid,v);assert.equal(o().side,undefined);assert.equal(o().live.target,o().tree.head);assert.equal(readFileSync(join(copy,'build','deep','game.exe'),'utf8'),'final');assert.equal(readFileSync(join(copy,'a.txt'),'utf8'),'three\n')
  for(const x of [/^The final review of this work begins/,/Points 2 and 3 held in an earlier version/,/Check points 1 and 4 now/,/Loads nothing/,/All built\./,/Owner scope/])assert.match(last(v),x)
  writeFileSync(join(copy,'notes.md'),'checked\n');writeFileSync(join(copy,'.scratch','keep','r.txt'),'by reviewer');say(v,'See '+join(copy,'notes.md')+'\n'+review([]));await till(()=>o().live?.role==='QA','QA')
  assert.equal(readFileSync(join(tree,'notes.md'),'utf8'),'checked\n');assert.equal(git(tree,'status','--porcelain'),'');assert.equal(git(tree,'log','-1','--format=%s'),'Reviewer: Check it');assert.equal(readFileSync(join(tree,'.scratch','keep','r.txt'),'utf8'),'by reviewer');assert.equal(o().runs.filter(r=>r.role==='Reviewer').length,1);assert.ok(o().runs.find(r=>r.sid===v).reply.includes(join(tree,'notes.md')))
  say(o().live.sid,'WORK_DONE');await till(()=>o().state==='verification','finished');await till(()=>!existsSync(copy)&&!o().gates.copy,'the copy is gone');assert.ok(!git(cwd,'worktree','list').includes('-check'))
  console.log('PASS the same session does the final review, and only what is open is checked again')

  // The engineer finishes while a part is still checked, and the final review sends the work back: then everything is as in any other work.
  const c=await begin('Car',[2]);await c.go();const e2=c.o().live.sid,t2=c.o().tree.cwd;writeFileSync(join(t2,'c.txt'),'c\n');await gate(e2,1);await till(()=>c.o().side?.live,'reviewer 2');const v2=c.o().side.live.sid
  say(e2,'Built.\nWORK_DONE');await till(()=>/finishes the check of gate 1 first/.test(c.o().note),'waits');await tick(3);assert.equal(c.o().live,null);say(v2,review([[1,false,[]]],['Too slow']));await till(()=>c.o().live?.sid===v2,'final review 2');assert.match(last(v2),/Too slow/)
  // What it wrote cannot be taken over, because something changed here meanwhile. It is kept.
  writeFileSync(join(t2,'stray.txt'),'s\n');writeFileSync(join(t2+'-check','judged.md'),'by reviewer\n');
  say(v2,review([],['Still slow']));await till(()=>c.o().live?.role==='Engineer','the fix round');
  {const name=/They are in (\S+\.patch), for git apply/.exec(c.o().runs.find(r=>r.sid===v2).reply)[1];assert.match(readFileSync(join(t2,name),'utf8'),/judged\.md[\s\S]*\+by reviewer/);assert.ok(!existsSync(join(t2,'judged.md')))}
  assert.notEqual(c.o().live.sid,e2);assert.equal(app.gated(c.o().live.sid),false);assert.doesNotMatch(last(c.o().live.sid),/gate_ready/);assert.match(last(c.o().live.sid),/Still slow/)
  writeFileSync(join(t2,'c.txt'),'cc\n');say(c.o().live.sid,'Fixed.\nWORK_DONE');await till(()=>c.o().live?.role==='Reviewer','review 2');assert.notEqual(c.o().live.sid,v2);assert.equal(here.S(c.o().live.sid).cwd,t2);assert.ok(!existsSync(t2+'-check'));say(c.o().live.sid,review([]));await till(()=>c.o().live?.role==='QA','QA 2');say(c.o().live.sid,'WORK_DONE');await till(()=>c.o().state==='verification','finished 2')
  console.log('PASS findings at the end start an ordinary round')

  // The reviewer is lost twice: the work goes on without it, and a new session reviews it at the end.
  const d=await begin('Dog');await d.go();const e3=d.o().live.sid,t3=d.o().tree.cwd;writeFileSync(join(t3,'d.txt'),'d\n');await gate(e3,1);await till(()=>d.o().side?.live,'reviewer 3')
  const lost=d.o().side.live.sid;here.sessions.delete(lost);await till(()=>d.o().side?.live&&d.o().side.live.sid!==lost,'a new session');assert.match(last(d.o().side.live.sid),/has reached gate 1/);assert.equal(d.o().live.sid,e3)
  // Paused, nobody starts. Stopped, both stop.
  say(d.o().side.live.sid,review([[1,true,['d.txt']]]));await till(()=>d.o().side.state==='done','done 3');await act('pause',d.o().id);writeFileSync(join(t3,'e.txt'),'e\n');await gate(e3,2);await tick(4);assert.equal(d.o().side.live,null);await act('unpause',d.o().id);await till(()=>d.o().side.live,'goes on')
  const both=d.o().side.live.sid;await act('cancel',d.o().id);await till(()=>!d.o().live&&!d.o().side,'both stop');assert.ok(here.cancelled.includes(e3)&&here.cancelled.includes(both));assert.equal(d.o().runs.at(-1).sid,e3)
  await act('resume',d.o().id,{selection:claude});await till(()=>d.o().live?.role==='Engineer','engineer again');assert.match(last(d.o().live.sid),/Reported so far: gate 1 passed, gate 2 could not be checked/)
  say(d.o().live.sid,'Done.\nWORK_DONE');await till(()=>d.o().live?.role==='Reviewer','final review 3');assert.match(last(d.o().live.sid),/Point 1 held in an earlier version[\s\S]*Check points 2, 3 and 4 now/)
  await act('cancel',d.o().id);await tick(2);await act('preview',d.o().id);await act('delete',d.o().id,{keep:false});assert.ok(!existsSync(t3)&&!existsSync(t3+'-check'))
  console.log('PASS a lost, paused or stopped reviewer never holds up the work')
}finally{Date.now=now;try{app?.close()}catch{}await sleep(200);rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
