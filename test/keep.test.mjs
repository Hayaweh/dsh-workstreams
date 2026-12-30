import {engine} from '../src/engine/core.js'
import {hub} from '../src/machines/hub.js'
import {worker} from '../src/machines/worker.js'
import {kept,goes,lacks,putKept,fileOf,keepOf} from '../src/machines/keep.js'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,realpathSync,symlinkSync,utimesSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dsh,vault} from './dsh.mjs'

// What a step keeps in .scratch/keep travels to the computer of the next step, and back.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-keep-')),cwd=join(temp,'repo')
const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
const sleep=ms=>new Promise(go=>setTimeout(go,ms))
const here=dsh('m',cwd,{anthropic:'opus',openai:'astra'}),there=dsh('w',join(temp,'away'),{},'danger-full-access'),mainDir=join(temp,'main'),farDir=join(temp,'far'),logs=join(temp,'farlogs');for(const d of [mainDir,farDir,logs])mkdirSync(d)
const mainVault=vault(),farVault=vault(),asks=new Map(),farAsks=new Map(),file=join(mainDir,'board.json');let app,hosts,far
const openMain=()=>{
  hosts=hub({ctx:here.ctx,dir:mainDir,db:()=>app.db,save:()=>app.save(),version:'1',secrets:mainVault,prompts:()=>asks,sha:async()=>'c'.repeat(64),over:(a,b)=>app.over(a,b),network:()=>['127.0.0.1'],every:700,bind:'127.0.0.1'})
  app=engine(here.ctx,file,join(temp,'trees'),{access:async()=>true,hosts})
}
const kit={list:()=>[],jobs:()=>[],refresh:async()=>{},forget(){},install(){}}
const openFar=()=>{far=worker(there.ctx,{kit,dir:farDir,home:()=>join(temp,'fartrees'),version:'1',secrets:farVault,prompts:()=>farAsks,sessions:logs,step:20,look:20,tests:{most:()=>1,of(){},job(){},stop(){},quiet(){}}})}
const P=()=>app.db.projects[0],by=t=>P().objectives.find(x=>x.goal.startsWith(t)),act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?P().objectives.find(x=>x.id===id).rev||0:0,...data})
const tick=async(k=1)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick();await sleep(5)}}
const till=async(f,what,ms=60000)=>{const end=performance.now()+ms;while(!await f()){if(performance.now()>end)throw Error('Never: '+what+' '+JSON.stringify(P()?.objectives.map(o=>[o.goal,o.index,o.state,o.note,o.live?.sid,o.twins?.map(t=>[t.index,t.state,t.note,t.live?.sid])])));if(P()?.objectives.length)await tick();await sleep(15)}}
const say=(d,sid,text)=>{const s=d.S(sid);d.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});d.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}
const told=(d,sid)=>d.started.filter(x=>x[0]===sid).map(x=>x[1]).join('\n'),F='```'
const review=(pass,title)=>F+'review\n'+JSON.stringify({findings:pass?[]:[{severity:'must',title,where:'b.txt',why:'It fails',detail:'Seen here'}]})+'\n'+F+'\n'+(pass?'WORK_DONE':'CHANGES_NEEDED')
for(const x of ['run.log','sound/idle.wav','sound/idle.mp4','a/b/list.json','check.py','token-usage.log','monkey.png','turnkey-notes.md'])assert.ok(goes(x),x)
for(const x of ['tool.exe','a/B.DLL','go.ps1','x.sh','.env','.env.local','a/.npmrc','id_rsa','id_ed25519.pub','server.pem','my.key','password.txt','api-keys.json','secrets/a.txt','access_token.json','db credentials.txt'])assert.ok(!goes(x),x)
{const f=(name,size,at)=>({name,size,at});assert.deepEqual(lacks([f('a',1,9000),f('b',1,9000),f('c',1,9000),f('d',1,1000)],[f('a',1,9900),f('b',2,1000),f('d',2,9000)]).map(x=>x.name),['b','c'],'the same stays, the newer one counts')
  assert.deepEqual(lacks([f('a',1,9000),f('b',1,9000)],[f('a',2,1),f('b',1,9000)],'from X/').map(x=>x.name),['a']);assert.deepEqual(lacks([f('a',1,9000)],[f('from X/a',1,9000)],'from X/'),[])}
const roles=[{role:'Engineer',job:'Engineer',kind:'make',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Reviewer',job:'Reviewer',kind:'check',mandate:'Check',scope:'read only',selection:gpt},{role:'QA',job:'QA',kind:'test',mandate:'Test',scope:'workspace edits',selection:gpt}]
try{
  mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  // One folder by itself
  {
    const x=join(temp,'one'),out=join(temp,'out'),file=join(temp,'new.txt');mkdirSync(x);mkdirSync(out);git(x,'init','-q');writeFileSync(file,'new');writeFileSync(join(out,'far.txt'),'far')
    assert.deepEqual(await kept(x),[]);assert.equal(existsSync(join(x,'.scratch')),false,'looking makes nothing');await putKept(x,'a/b.txt',file,1700000000000);const keep=await keepOf(x);assert.equal(readFileSync(join(keep,'a','b.txt'),'utf8'),'new');assert.equal(git(x,'status','--porcelain'),'')
    writeFileSync(join(x,'.scratch','busy.txt'),'x');symlinkSync(out,join(keep,'link'),'junction');writeFileSync(join(keep,'hidden.dat'),'MZ and so on');writeFileSync(join(keep,'empty.log'),'')
    assert.deepEqual((await kept(x)).map(y=>y.name),['empty.log','a/b.txt'],'no links and no programs');assert.deepEqual((await kept(x,2)).map(y=>y.name),['empty.log'],'not too much')
    for(const bad of ['../b.txt','a/../../b','/b.txt','C:/b.txt','a\\b','a//b','con.txt','x.exe','b. ','a:b'])await assert.rejects(putKept(x,bad,file,1),/Unexpected/,bad)
    await assert.rejects(putKept(x,'link/far.txt',file,1),/Unexpected/);assert.equal(await fileOf(x,'link/far.txt'),undefined);assert.equal(readFileSync(join(out,'far.txt'),'utf8'),'far');await assert.rejects(putKept(x,'ok.txt',join(keep,'hidden.dat'),1),/Unexpected/)
    assert.ok(existsSync(join(x,'.scratch','busy.txt')),'a session at work there loses nothing')
    console.log('PASS programs, secrets, links and strange names stay where they are')
  }
  openMain();await hosts.begun;openFar();app.db.network={port:0}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'savePreset',name:'Trio',roles});await app.action({op:'settings',limit:2})
  await hosts.action({op:'machineAdd'});await far.join(hosts.view().pair.code);app.db.network.port=hosts.port();await till(()=>hosts.view().list[0]?.on,'connected');const m=app.db.machines[0];await hosts.action({op:'machineEdit',id:m.id,name:'Laptop',projects:null})
  await act('plan',null,{goal:'Horn',selection:claude});const o=()=>by('Horn');await till(()=>o().live,'planner');say(o().live.host?there:here,o().live.sid,JSON.stringify({team:'Trio',tasks:['Build','Check','Test']}));await till(()=>o().state==='staffing','plan')
  await act('approve',o().id,{items:o().items.map((x,i)=>({...x,on:i===1?m.id:''})),preset:''});await till(()=>o().live?.role==='Engineer','engineer')
  const at=x=>join(x,'.scratch','keep'),mine=o().tree.cwd;assert.match(told(here,o().live.sid),/goes along if a later step runs on another computer/)
  mkdirSync(join(at(mine),'sound'),{recursive:true});writeFileSync(join(at(mine),'sound','idle.wav'),'RIFF one');writeFileSync(join(at(mine),'notes.log'),'first');writeFileSync(join(at(mine),'tool.exe'),'MZ');writeFileSync(join(at(mine),'password.txt'),'x')
  writeFileSync(join(mine,'b.txt'),'b\n');say(here,o().live.sid,'Built.\nWORK_DONE');await till(()=>o().live?.role==='Reviewer','reviewer');assert.equal(o().live.host,m.id)
  const theirs=o().live.cwd;assert.equal(readFileSync(join(at(theirs),'sound','idle.wav'),'utf8'),'RIFF one');assert.equal(readFileSync(join(at(theirs),'notes.log'),'utf8'),'first');for(const x of ['tool.exe','password.txt'])assert.ok(!existsSync(join(at(theirs),x)),x)
  assert.ok(Math.abs(statSync(join(at(theirs),'notes.log')).mtimeMs-statSync(join(at(mine),'notes.log')).mtimeMs)<2000);assert.equal(git(theirs,'status','--porcelain'),'')
  await till(()=>told(there,o().live.sid),'told');assert.match(told(there,o().live.sid),/worked on the computer .*was copied into yours, except programs/)
  console.log('PASS kept files go along to the next computer')
  writeFileSync(join(at(theirs),'review.log'),'seen');writeFileSync(join(at(theirs),'notes.log'),'second');{const t=Date.now()/1000+60;utimesSync(join(at(theirs),'notes.log'),t,t)}
  say(there,o().live.sid,'Fine. '+review(true));await till(()=>o().live?.role==='QA','qa');assert.equal(o().live.host,undefined);assert.equal(readFileSync(join(at(mine),'review.log'),'utf8'),'seen');assert.equal(readFileSync(join(at(mine),'notes.log'),'utf8'),'second');assert.equal(readFileSync(join(at(mine),'sound','idle.wav'),'utf8'),'RIFF one');assert.ok(existsSync(join(at(mine),'tool.exe')))
  assert.match(told(here,o().live.sid),/worked on the computer Laptop\. .*was copied into yours/);assert.equal(o().runs.find(r=>r.role==='Reviewer').carried,true)
  console.log('PASS and come back, the newer one of two counts')
}finally{app?.close();hosts?.close();far?.close();Date.now=now;await sleep(300);try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{ /* Windows may still hold a file. */ }}
process.exit(process.exitCode??0)
