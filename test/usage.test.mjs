import assert from 'node:assert/strict'
import {zstdCompressSync} from 'node:zlib'
import {mkdtempSync,mkdirSync,writeFileSync,appendFileSync,rmSync,readFileSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {scan,claim} from '../src/quota/usage-scan.mjs'
import {summarize,cost} from '../src/quota/budget.js'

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
    const now2=JSON.parse(readFileSync(file,'utf8'));assert.equal(now2.version,2);assert.match(Object.keys(now2.files['g/renamed'].rows)[0],/Unowned$/);assert.equal(priced().total[3],1496);assert.ok(now2.files['g/moved'])
    assert.equal(await scan(dir,file,projects,{web:false,shared}),0)
  }
  // Long prompts use the higher price step.
  const tiered={rate:[1,1,1,1],tiers:[[272000,2,2,2,2]]};assert.equal(cost(tiered,1,[1e6,0,0,0]),1);assert.equal(cost(tiered,2,[1e6,0,0,0]),2)
  // A folder shared by two projects belongs to neither.
  const db={};claim(db,[{cwd:'W:\\a\\one',trees:['W:\\s\\1','W:\\s\\2','W:\\s\\3']},{cwd:'W:\\a\\two',trees:['W:\\s\\4']}],()=>[])
  const mix={};claim(mix,[{cwd:'W:\\a\\one',trees:['W:\\s\\1','W:\\s\\2','W:\\s\\3'],shared:['W:\\S']}],()=>[]);assert.ok(!mix.roots['w:\\a\\one'].includes('w:\\s')) // the shared folder is nobody's
  assert.equal(db.roots['w:\\a\\one'].length,3);assert.ok(!db.roots['w:\\a\\one'].includes('w:\\s'))
  console.log('PASS usage periods, forks, moved and deleted worktrees, matching, incremental reads and prices')
}finally{assert.equal(dirname(realpathSync(temp)),root);assert.match(basename(temp),/^workstreams-usage-/);rmSync(temp,{recursive:true})}