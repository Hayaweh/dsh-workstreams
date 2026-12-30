import {engine} from '../src/engine/core.js'
import {hub} from '../src/machines/hub.js'
import {worker} from '../src/machines/worker.js'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,realpathSync,statSync,existsSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {dsh,vault} from './dsh.mjs'

// A session on another computer opens a recording: the file goes to the main computer, whose plugin gives the sound to the model.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'}
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-clips-')),cwd=join(temp,'repo')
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
const opened=[];let tool={name:'video_read',description:'Frames and audio of a clip.',parameters:{type:'object',properties:{path:{type:'string'}}},away:{files:['mp4'],most:2097152,async open(a,x){
  opened.push({a,...x,data:String(x.data)});if(String(x.data)==='broken')throw Error('Video sampling failed.');return [{type:'text',text:'1 frame'},{type:'image',data:Buffer.from('pixels').toString('base64'),mediaType:'image/jpeg',name:'f.jpg'},{type:'text',text:'Video audio: code1'}]}}}
here.ctx.tools.getAll=()=>tool?[tool]:[]
// The other computer's DSH: a tool can be given to one session.
const agents=new Map(),events={},given=new Map(),agentOf=id=>{if(!there.sessions.has(id)&&id!=='own')return;if(!agents.has(id)){const mine=new Map(),old=there0(id);given.set(id,mine);agents.set(id,{...old,session:old?.session??{id},ctx:{tools:{register(t){assert.ok(!mine.has(t.name));mine.set(t.name,t);return ()=>mine.delete(t.name)}}}})}return agents.get(id)},there0=there.ctx.agents.get
there.ctx.agents={get:agentOf,list:()=>[...agents.values()]};there.ctx.on=(k,f)=>{(events[k]??=new Set()).add(f);return ()=>events[k].delete(f)}
there.ctx.workingDirectory.ensure=async a=>there.S(a.session.id).cwd
const baseGet=there.ctx.get,pic=join(temp,'frame.jpg'),saved=[];there.ctx.get=k=>k==='fs'?{resolve:async(p,{cwd})=>resolve(cwd,p),stat:async p=>existsSync(p)?{type:statSync(p).isFile()?'file':'directory',size:statSync(p).size}:undefined,readBytes:async p=>readFileSync(p)}:k==='attachments'?{saveImage:async x=>{saved.push(x);writeFileSync(pic,x.data);return {attachmentId:'f1',mediaType:x.mediaType,name:x.name,file:pic}},imageHostPath:x=>x.file}:baseGet(k)
const roles=[{role:'Audio Designer',job:'Audio Designer',kind:'make',mandate:'Make the sound and listen to the clips',scope:'workspace edits',selection:gpt},{role:'QA',job:'QA',kind:'test',mandate:'Test',scope:'workspace edits',selection:claude}]
try{
  mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  openMain();await hosts.begun;openFar();app.db.network={port:0}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'savePreset',name:'Trio',roles});await app.action({op:'settings',limit:2})
  await hosts.action({op:'machineAdd'});await far.join(hosts.view().pair.code);app.db.network.port=hosts.port();await till(()=>hosts.view().list[0]?.on,'connected');const m=app.db.machines[0];await hosts.action({op:'machineEdit',id:m.id,name:'Laptop',projects:null})
  app.hear(['astra']);agentOf('own');await act('plan',null,{goal:'Horn sound',selection:claude});const o=()=>by('Horn');await till(()=>o().live,'planner');say(o().live.host?there:here,o().live.sid,JSON.stringify({team:'Trio',tasks:['Make it and listen to the clips','Test']}));await till(()=>o().state==='staffing','plan')
  await act('approve',o().id,{items:o().items.map((x,i)=>({...x,on:i?'':m.id})),preset:''});await till(()=>o().live?.role==='Audio Designer','designer');const r=()=>o().live,sid=r().sid;assert.equal(r().host,m.id);await till(()=>told(there,sid),'told')
  assert.match(told(there,sid),/You can hear: video_read plays/);assert.doesNotMatch(told(there,sid),/only on the main computer/)
  const t=given.get(sid).get('video_read');assert.ok(t);assert.match(t.description,/^Frames and audio of a clip\. .*2 MB at most/);assert.equal(given.get('own').size,0,'chats of the owner there do not get it')
  const open=(path,more={})=>t.execute({path,...more},{agent:agentOf(sid)}).then(JSON.parse);mkdirSync(join(r().cwd,'out'));writeFileSync(join(r().cwd,'out','horn.mp4'),'sound')
  const got=await open('out/horn.mp4',{end:3});assert.deepEqual(got.map(b=>b.type),['text','image','text']);assert.equal(got[1].attachment.attachmentId,'f1');assert.equal(String(saved[0].data),'pixels');assert.equal(t.output.render({},JSON.stringify(got)).length,3)
  assert.deepEqual(opened,[{a:{path:'horn.mp4',end:3},data:'sound',name:'horn.mp4',sessionId:sid,provider:'openai',model:'astra'}])
  // What the plugin needs to find the sound again reaches it with the next request.
  const ad=there.lent.get('workstreams-openai');for await(const _ of ad.stream({provider:'workstreams-openai',model:'astra',sessionId:sid,messages:[{role:'tool',source:{callId:'c1'},content:got}]}));const asked=here.asked.at(-1);assert.equal(asked.sessionId,sid);assert.equal(asked.messages[0].content[2].text,'Video audio: code1');assert.equal(asked.messages[0].source.callId,'c1')
  console.log('PASS a session on another computer opens a recording through the main one')
  for(const [path,why] of [['attachment:1',/Attachments/],['a.txt',/only these files: mp4/],['//pc/a.mp4',/on this computer/],['http://x/a.mp4',/on this computer/],['none.mp4',/no such file/]])await assert.rejects(open(path),why)
  writeFileSync(join(r().cwd,'big.mp4'),Buffer.alloc(2097153));await assert.rejects(open('big.mp4'),/too large/);writeFileSync(join(r().cwd,'bad.mp4'),'broken');await assert.rejects(open('bad.mp4'),/Video sampling failed/);assert.equal(opened.length,2)
  {const c=new AbortController();c.abort(Error('Stopped'));await assert.rejects(t.execute({path:'out/horn.mp4'},{agent:agentOf(sid),signal:c.signal}),/Stopped/)}
  await assert.rejects(t.execute({path:'out/horn.mp4'},{agent:agentOf('own')}),/Only sessions of Workstreams/);assert.deepEqual(readdirSync(farDir).filter(x=>/clip$/.test(x)),[]);assert.deepEqual(readdirSync(join(mainDir,'machine-in')),[],'no copies stay')
  // The other computer starts again, and its session has the tool again. Without the plugin here it goes.
  far.close();assert.equal(given.get(sid).size,0);openFar();for(const f of events['agent/created'])f({agent:agentOf(sid)});assert.ok(given.get(sid).get('video_read'));await till(()=>hosts.view().list[0]?.on,'back')
  assert.equal(hosts.sounds(m.id),true);const kept=tool;tool=undefined;assert.equal(hosts.sounds(m.id),false);await till(()=>!given.get(sid).size,'the tool goes');tool=kept;await till(()=>given.get(sid).size,'and comes back')
  console.log('PASS only what it may open, and only while the main computer can')
}finally{app?.close();hosts?.close();far?.close();Date.now=now;await sleep(300);try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{ /* Windows may still hold a file. */ }}
process.exit(process.exitCode??0)
