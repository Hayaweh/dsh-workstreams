import assert from 'node:assert/strict'
import {zstdCompressSync} from 'node:zlib'
import {mkdtempSync,mkdirSync,writeFileSync,appendFileSync,rmSync,readFileSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {scan,claim} from '../src/quota/usage-scan.mjs'
import {summarize,cost} from '../src/quota/budget.js'
import {note,tested,isTest} from '../src/quota/test-time.mjs'

const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-usage-')),file=join(temp,'usage.json'),dir=join(temp,'sessions')
const now=new Date(2026,11,24,12).getTime(),D=86400000 // a Thursday
const frame=(...events)=>zstdCompressSync(Buffer.from(events.map(x=>JSON.stringify(x)+'\n').join('')))
const head=(id,cwd,createdAt,extra)=>({type:'session',version:4,id,createdAt,cwd,...extra})
const call=(time,model,usage,id)=>({type:'assistant/message',time,data:{message:{id,source:{provider:'anthropic',model}},usage}})
const log=(id,...frames)=>{const f=join(dir,'g',id,'session.v4.jsonl.zstd');mkdirSync(dirname(f),{recursive:true});writeFileSync(f,Buffer.concat(frames));return f}
const M=n=>({inputTokens:n*1e6})
const game='W:\\Fake\\Game',pc='C:\\x\\hub\\workspace',shared=['hub']
const projects=[{cwd:game,trees:['W:\\Fake\\Game-pc\\a','W:\\Fake\\Game-pc\\b','W:\\Fake\\Game-pc\\c']},{cwd:'W:\\Fake\\Other\\Other',trees:[]}]
const list=[{id:'g',name:'Game',cwd:game},{id:'o',name:'Other',cwd:projects[1].cwd}]
const read=()=>JSON.parse(readFileSync(file,'utf8'))
const perDay=x=>{assert.equal(x.days.length,30);const sum=x.days.reduce((n,d)=>n+d.other+Object.values(d.own).reduce((a,b)=>a+b,0),0);assert.ok(sum>0&&sum<=x.total[3]+1e-9);const t=x.days.at(-1);assert.ok(Math.abs(t.other+Object.values(t.own).reduce((a,b)=>a+b,0)-x.total[0])<1e-9)}
const priced=()=>{const db=read();db.prices={'anthropic/m':{rate:[1,0,0,0],tiers:[],source:'test'}};return summarize(db,list,now,shared)}
try{
  const f=log('parent',frame(head('parent',game,now-40*D),call(now-40*D,'m',M(1),'1')),frame(call(now-10*D,'m',M(2),'2'),call(now-2*D,'m',M(4),'3')),frame(call(now,'m',M(8),'4')))
  // A fork repeats its parent's messages with their original times.
  log('fork',frame(head('fork',game,now-1000,{isSeeded:true,parentSession:'parent'}),call(now-2*D,'m',M(4),'3'),call(now,'m',M(16),'5')))
  // A session that moves into a worktree that no longer exists.
  log('moved',frame(head('moved','C:\\elsewhere',now-D),call(now,'m',M(32),'6'),{type:'working-directory/change',time:now,data:{cwd:'W:\\Fake\\Game-pc\\deleted'}},call(now,'m',M(64),'7')))
  const tool=path=>({type:'tool/call',time:now,data:{arguments:JSON.stringify({path})}})
  log('guess',frame(head('guess',pc,now-D),tool('W:\\Fake\\Other\\Other\\a.cs'),tool('W:/Fake/Other/Other/b.cs'),tool('C:\\Users\\me\\x\\y'),call(now,'m',M(128),'8')))
  log('unsure',frame(head('unsure',pc,now-D),tool('W:\\Fake\\Other\\Other\\a.cs'),tool('W:\\Fake\\Game\\b.cs'),call(now,'m',M(256),'9')))
  log('renamed',frame(head('renamed','C:\\elsewhere',now-D),{type:'workspace-root/change',time:now,data:{cwd:'W:\\Fake\\Unowned'}},call(now,'mystery',M(1),'12')))
  log('unknown',frame(head('unknown','C:\\elsewhere',now-D),call(now,'mystery',M(1),'10')))
  assert.equal(await scan(dir,file,projects,{web:false,shared}),7)
  let s=priced();perDay(s)
  assert.deepEqual(s.projects.find(p=>p.id==='g').cost,[88,92,94,95]) // today, week from Monday, December, all
  assert.deepEqual(s.projects.find(p=>p.id==='o').cost,[128,128,128,128]);assert.equal(s.projects.find(p=>p.id==='o').guessed,128)
  assert.equal(s.other.cost[3],288);assert.equal(s.total[3],511);assert.deepEqual(s.unpriced,[{name:'anthropic/mystery',calls:2}])
  // Only new frames are read; an unfinished frame waits for the rest.
  assert.equal(await scan(dir,file,projects,{web:false,shared}),0)
  const next=frame(call(now,'m',M(1000),'11'));appendFileSync(f,next.subarray(0,next.length-5));await scan(dir,file,projects,{web:false,shared});assert.equal(priced().total[3],511)
  appendFileSync(f,next.subarray(next.length-5));await scan(dir,file,projects,{web:false,shared});assert.equal(priced().total[3],1511)
  // A rewritten log replaces its totals; a deleted one keeps them.
  log('fork',frame(head('fork',game,now),call(now,'m',M(1),'x')));await scan(dir,file,projects,{web:false,shared});assert.equal(priced().total[3],1496)
  rmSync(join(dir,'g','moved'),{recursive:true});await scan(dir,file,projects,{web:false,shared});assert.equal(priced().total[3],1496)
  {
    const db=JSON.parse(readFileSync(file,'utf8')),old=db.files['g/renamed'];assert.match(Object.keys(old.rows)[0],/Unowned$/)
    // An index from before the rename is read again. Deleted logs keep their totals.
    db.version=1;old.rows={wrong:[0,0,0,0,0]};writeFileSync(file,JSON.stringify(db));assert.ok(await scan(dir,file,projects,{web:false,shared})>1)
    const now2=JSON.parse(readFileSync(file,'utf8'));assert.equal(now2.version,4);assert.match(Object.keys(now2.files['g/renamed'].rows)[0],/Unowned$/);assert.equal(priced().total[3],1496);assert.ok(now2.files['g/moved'])
    assert.equal(await scan(dir,file,projects,{web:false,shared}),0)
  }
  // The last weeks are also kept in quarters of an hour, for the daily report. An index from before that reads the last days again
  {
    const T=Math.floor(Date.now()/900000)*900000-3600000,fine=()=>Object.entries(read().files['g/recent'].fine).map(([k,n])=>[Number(k.split('|')[0])*900000-T,n[0]/1e6]),f=log('recent',frame(head('recent',game,T-50*D),call(T-40*D,'m',M(1),'a'),call(T,'m',M(2),'b'),call(T+899999,'m',M(3),'c'),call(T+900000,'m',M(4),'d')))
    await scan(dir,file,projects,{web:false,shared});assert.deepEqual(fine(),[[0,5],[900000,4]]);const db=read();db.version=3;for(const s of Object.values(db.files))delete s.fine;writeFileSync(file,JSON.stringify(db));await scan(dir,file,projects,{web:false,shared});assert.deepEqual(fine(),[[0,5],[900000,4]]);assert.ok(read().fine>Date.now()-3*D)
    const aged=read();aged.files['g/recent'].fine={['1|anthropic/m|0|'+game]:[1,0,0,0,1]};writeFileSync(file,JSON.stringify(aged));appendFileSync(f,frame(call(T,'m',M(1),'e')));await scan(dir,file,projects,{web:false,shared});assert.deepEqual(fine(),[[0,1]],'old ones are dropped');rmSync(dirname(f),{recursive:true})
    const less=read();delete less.files['g/recent'];writeFileSync(file,JSON.stringify(less))
  }
  // When a session tested, and when it waited for its turn
  {
    for(const x of ['npm test','dotnet test a.csproj','powershell -File ci.ps1 -unit > logs/u.txt','python -m pytest -q','cd x; ./run-smoke.sh','foreach($p in "Core.Tests"){ ./go.ps1 $p }','bin/UnitTestRunner.exe all'])assert.ok(isTest(x),x)
    for(const x of ['git diff -- tests/a.cs','Get-Content logs/test.log -Tail 5','dotnet build tests/a.csproj','rg latest src','$d="C:/x/tests"; ls $d',"@'\nrun the tests\n'@ | Set-Content a.txt",'npm ci','contest.exe'])assert.ok(!isTest(x),x)
    assert.ok(isTest('./all.ps1','Run the full suite'));assert.ok(!isTest('./all.ps1','Read the test plan'))
    const s={created:0},T=60000,say=(type,min,data)=>note(JSON.stringify({type,seq:1,time:min*T,data}),s),tool=(min,id,name,a)=>say('tool/call',min,{callId:id,name,arguments:JSON.stringify(a)}),result=(min,id,text)=>say('tool/result',min,{message:{toolCallId:id,content:[{type:'text',text}]}})
    const job=(from,to,id,call,label)=>{const d={jobId:id,kind:'pwsh',label,startedAt:from*T,toolCall:{callId:call}};say('job/registered',from,d);if(to)say('job/settled',to,{...d,finishedAt:to*T})},rows=()=>tested(s).map(([a,b,...x])=>[a/T,b===null?null:b/T,...x])
    tool(1,'a','pwsh',{command:'x',description:'Run unit tests'});job(1,3,'j1','a','./x.ps1');tool(4,'b','pwsh',{description:'Look'});job(4,4.5,'j2','b','git log');tool(5,'c','pwsh',{description:'Compile'});job(5,8,'j3','c','dotnet build')
    assert.deepEqual(rows(),[[1,3,0,'Run unit tests'],[5,8,2,'Compile']],'short commands are only work')
    // In line: the wait counts from the end of the turn, because until then the session did other work
    tool(10,'d','test_slot',{op:'run',description:'Full suite'});result(10,'d','In line: X has had it for 5 min');say('turn/end',12,{});say('turn/start',15,{});say('turn/end',16,{});assert.deepEqual(rows().slice(2),[[12,15,1],[16,null,1]]);job(20,0,'j4','test-slot-1','node all.mjs');assert.deepEqual(rows().slice(2),[[12,15,1],[16,20,1],[20,null,0,'Full suite']]);say('job/settled',30,{jobId:'j4',kind:'pwsh',finishedAt:30*T});assert.deepEqual(rows().at(-1),[20,30,0,'Full suite']);assert.ok(!s.going&&!s.slot)
    // Taken by hand: each call waits, and a longer command is the test
    tool(31,'e','test_slot',{op:'take'});result(35,'e','Not free yet: X');tool(36,'f','test_slot',{op:'take'});result(37,'f','The test slot is yours for 60 minutes');job(37,37.1,'j5','','a.exe');job(38,40,'j6','','a.exe');tool(40,'g','test_slot',{op:'done'});job(41,43,'j7','','a.exe');assert.deepEqual(rows().slice(-4),[[31,35,1],[36,37,1],[38,40,0],[41,43,2]])
    tool(50,'h','mcp__editor__test_run',{});result(52,'h','ok');assert.deepEqual(rows().at(-1),[50,52,0,'editor test_run']);const n=rows().length;s.created=1e12;tool(60,'i','pwsh',{});job(60,70,'j8','i','npm test');assert.equal(rows().length,n,'a fork repeats older events')
    // The scan keeps them, also when a command is still running between two reads
    const j=(type,at,more)=>({type,time:now+at,data:{jobId:'j',kind:'pwsh',label:'npm test',startedAt:now,toolCall:{callId:'z'},...more}}),f=log('tests',frame(head('tests',game,now-D),j('job/registered',0)));await scan(dir,file,projects,{web:false,shared});assert.deepEqual(tested(read().files['g/tests']),[[now,null,0]])
    appendFileSync(f,frame(j('job/settled',5*T,{finishedAt:now+5*T})));await scan(dir,file,projects,{web:false,shared});assert.deepEqual(tested(read().files['g/tests']),[[now,now+5*T,0]])
  }
  // Long prompts use the higher price step.
  const tiered={rate:[1,1,1,1],tiers:[[272000,2,2,2,2]]};assert.equal(cost(tiered,1,[1e6,0,0,0]),1);assert.equal(cost(tiered,2,[1e6,0,0,0]),2)
  // A folder shared by two projects belongs to neither.
  const db={};claim(db,[{cwd:'W:\\a\\one',trees:['W:\\s\\1','W:\\s\\2','W:\\s\\3']},{cwd:'W:\\a\\two',trees:['W:\\s\\4']}],()=>[])
  const mix={};claim(mix,[{cwd:'W:\\a\\one',trees:['W:\\s\\1','W:\\s\\2','W:\\s\\3'],shared:['W:\\S']}],()=>[]);assert.ok(!mix.roots['w:\\a\\one'].includes('w:\\s')) // the shared folder is nobody's
  assert.equal(db.roots['w:\\a\\one'].length,3);assert.ok(!db.roots['w:\\a\\one'].includes('w:\\s'))
  console.log('PASS usage periods, forks, moved and deleted worktrees, matching, incremental reads and prices')
  // A session on another computer: its log was sent here, and it counts for the worktree of its objective.
  const away=join(temp,'machines','m1','far');mkdirSync(away,{recursive:true});writeFileSync(join(away,'cwd.txt'),game);writeFileSync(join(away,'session.v4.jsonl.zstd'),frame(head('far','/home/x/copy',now-D),call(now,'m',M(128),'f1'),{type:'working-directory/change',time:now,data:{cwd:'/home/x/copy/w'}},call(now,'m',M(256),'f2')))
  await scan(dir,file,projects,{web:false});const far=Object.entries(read().files).find(([k])=>k.endsWith('/far'))[1];assert.ok(Object.keys(far.rows).length&&Object.keys(far.rows).every(k=>k.includes(game)),JSON.stringify(far.rows))
}finally{assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-usage-/);rmSync(temp,{recursive:true})}