import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,existsSync,renameSync,readFileSync,copyFileSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Worktrees of merged work are removed after a number of hours, and nothing else is.
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-cleanup-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const claude={provider:'anthropic',model:'opus'},sessions=new Map();let app
const plan=()=>({provider:'anthropic',measuredMinutesAgo:0,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan()]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archivedSessionIds:[],pinnedSessionIds:[],async archiveSession(id){if(sessions.get(id)?.again)throw Error('busy');if(!this.archivedSessionIds.includes(id))this.archivedSessionIds.push(id)},async unarchiveSession(id){this.archivedSessionIds=this.archivedSessionIds.filter(x=>x!==id)}},
  workingDirectory:{get:s=>sessions.get(s.id).cwd,set:async(a,path)=>{sessions.get(a.session.id).cwd=path}},
  agents:{get:id=>({session:{id,header:{cwd}},model:{select(){}}})},
  permissionPresets:{resolve:()=>({sandbox:'read-only',approval:'ask'}),current:s=>sessions.get(s.id).mode,set:(s,mode)=>{sessions.get(s.id).mode=mode}},
  sessionController:{
    create:async()=>{const sessionId='s'+sessions.size;sessions.set(sessionId,{cwd,busy:true,reply:'',mode:'workspace-write'});return {sessionId}},
    resolveAgent:async()=>{},cancel:async()=>{},prompt:async()=>{},state:async({sessionId})=>({cursor:1,pendingInput:[],running:!!sessions.get(sessionId).again}),
    events:async({address:{sessionId}})=>({cursor:1,hasMore:false,records:[{event:{seq:0,type:'sandbox/mode',data:{mode:sessions.get(sessionId).mode}}},{event:{seq:1,type:'approval/policy',data:{policy:'ask'}}}]}),
    projections:async({sessionId})=>({kind:'sequenced',asOfSeq:1,values:{workingDirectory:sessions.get(sessionId).cwd,permissions:{currentValue:sessions.get(sessionId).mode}}}),
    wait:async({sessionId})=>{const s=sessions.get(sessionId);return {state:{cursor:42,running:s.busy,pendingInput:[]},reason:s.busy?'timeout':'idle',output:{records:s.reply?[{event:{type:'assistant/message',seq:40,data:{message:{source:claude,content:[{type:'text',text:s.reply}]}}}}]:[]}}}
  }}
const clock=Date.now;let shift=0;Date.now=()=>clock()+shift
try{
  const git=(...args)=>execFileSync('git',['-C',cwd,'-c','core.hooksPath=NUL',...args],{stdio:['ignore','pipe','pipe']}).toString().trim()
  mkdirSync(cwd);git('init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git('config',k,v)
  writeFileSync(join(cwd,'.gitignore'),'cache/\n');git('add','.');git('commit','-qm','base')
  app=engine(ctx,file,trees);await app.action({op:'project',name:'Racer',cwd})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),there=id=>existsSync(get(id).tree.cwd)
  const act=(op,id,data={})=>app.action({op,project:P().id,id,prev:P().rev||0,orev:id?get(id).rev||0:0,...data})
  const hours=async(n,ticks=2)=>{shift+=n*3600000;for(let i=0;i<ticks;i++){await app.tick();shift+=61000}}
  let n=0
  const work=async()=>{
    const name=`w${++n}.txt`;await act('backlog',null,{goal:'Job '+n});const o=P().objectives[0],id=o.id;Object.assign(o,{state:'staffing',index:0,brief:'',planner:claude})
    await act('approve',id,{items:[{role:'Engineer',mandate:'M',task:'T',scope:'workspace edits',selection:claude}]});await app.tick();assert.ok(get(id).live,get(id).note)
    const at=get(id).tree.cwd;writeFileSync(join(at,name),'x');mkdirSync(join(at,'cache'));writeFileSync(join(at,'cache','blob'),'x')
    const s=sessions.get(get(id).live.sid);s.reply='ok\nWORK_DONE';s.busy=false;await app.tick();assert.equal(get(id).state,'verification',get(id).note);return id
  }

  // On by default: a day after the merge, not before. The branch and the history stay.
  const a=await work();await act('accept',a,{merge:true});await hours(23);assert.ok(there(a))
  const said=get(a).history.length;await hours(1);assert.ok(!there(a));assert.ok(get(a).tree.removed&&get(a).tree.cleaned);assert.equal(get(a).history.length,said)
  assert.ok(git('rev-parse','--verify',get(a).tree.branch));assert.ok(!git('worktree','list').includes('RAC-1'));assert.ok(!existsSync(get(a).tree.cwd+'.removing'));assert.ok(existsSync(join(cwd,'w1.txt')))

  // Accepted without a merge, and work that waits for the owner: kept for good
  const b=await work();await act('accept',b);const open=await work();await hours(500);assert.ok(there(b)&&there(open));assert.equal(get(b).tree.kept,undefined)

  // Changes that are not committed: kept with the reason, and removed once they are gone
  await act('merge',b);writeFileSync(join(get(b).tree.cwd,'stray.txt'),'x');await hours(25);assert.ok(there(b));assert.match(get(b).tree.kept,/not committed/);assert.ok(!get(b).tree.removing)
  rmSync(join(get(b).tree.cwd,'stray.txt'));await hours(2);assert.ok(!there(b));assert.equal(get(b).tree.kept,undefined)
  console.log('PASS merged worktrees go after a day; unmerged and uncommitted work stays')

  // A session the owner went on with, and a program that has the folder open: nothing in it is touched
  const c=await work();await act('accept',c,{merge:true});const s=sessions.get(get(c).runs[0].sid);s.again=true;await hours(25);assert.ok(there(c));assert.match(get(c).tree.kept,/still busy/);s.again=false
  if(process.platform==='win32'){
    const holder=spawn(process.execPath,['-e','console.log(1);setInterval(()=>{},1000)'],{cwd:join(get(c).tree.cwd,'cache'),stdio:['ignore','pipe','ignore']})
    try{await once(holder.stdout,'data');await hours(2);assert.match(get(c).tree.kept,/A program is using/);assert.ok(!get(c).tree.removing);assert.equal(readFileSync(join(get(c).tree.cwd,'cache','blob'),'utf8'),'x');assert.ok(existsSync(join(get(c).tree.cwd,'w4.txt')))}finally{holder.kill();await once(holder,'exit')}
    // A program that was started from the folder but works elsewhere. Windows would still rename the folder.
    const own=join(get(c).tree.cwd,'cache','tool.exe');copyFileSync(process.execPath,own);const tool=spawn(own,['-e','console.log(1);setInterval(()=>{},1000)'],{cwd:temp,stdio:['ignore','pipe','ignore']})
    try{await once(tool.stdout,'data');await hours(2);assert.match(get(c).tree.kept,/A program is using/);assert.ok(!get(c).tree.removing);assert.ok(existsSync(own)&&existsSync(join(get(c).tree.cwd,'w4.txt')))}finally{tool.kill();await once(tool,'exit')}
  }

  // The setting: hours, off, and nonsense
  for(const cleanup of [-1,1.5,'5',8761])await assert.rejects(app.action({op:'settings',cleanup}),/hours/)
  await app.action({op:'settings',cleanup:0});await hours(100);assert.ok(there(c));await app.action({op:'settings',cleanup:2});await hours(0);assert.ok(!there(c))

  // Cut off halfway: the rest goes after a restart
  const d=await work();await act('accept',d,{merge:true});await app.action({op:'settings',cleanup:2});const at=get(d).tree.cwd;get(d).tree.removing=true;renameSync(at,at+'.removing');await app.action({op:'settings'})
  app.close();app=engine(ctx,file,trees);await hours(3);assert.ok(get(d).tree.removed);assert.ok(!existsSync(at+'.removing'));assert.ok(!git('worktree','list').includes('RAC-5'))

  // A part goes after it was merged into its milestone, while the milestone itself still runs and stays
  const m=await work(),part=await work();Object.assign(get(m),{milestone:true,state:'paused'});Object.assign(get(part),{parent:m,state:'accepted',acceptedAt:Date.now()});await hours(1);assert.ok(there(part));await hours(2);assert.ok(!there(part)&&there(m)&&there(open))

  // An archived session that is opened comes back, and is filed again an hour after it was last used
  {
    const w=ctx.workspaceRegistry,g=await work(),sid=get(g).runs[0].sid,away=()=>w.archivedSessionIds.includes(sid);await app.peek(sid);assert.equal(app.db.peeked,undefined,'nothing to do for an open one')
    await act('accept',g,{merge:true});assert.ok(away());await app.peek(sid);assert.ok(!away());await hours(.8,1);assert.ok(!away());app.used(sid);await hours(.8,1);assert.ok(!away(),'used in between')
    sessions.get(sid).again=true;await hours(1,1);assert.ok(!away(),'not while it works');sessions.get(sid).again=false;await hours(0,1);assert.ok(away());assert.deepEqual(app.db.peeked,{})
    await app.peek(sid);w.pinnedSessionIds=[sid];await hours(2,1);assert.ok(!away(),'a pinned one stays');assert.deepEqual(app.db.peeked,{});await assert.rejects(app.peek('foreign'),/Unknown session/);app.used('foreign')
    console.log('PASS archived sessions come back for a while')
  }

  // One at a time, so that the page stays quick
  const e=await work(),f=await work();for(const id of [e,f])await act('accept',id,{merge:true});await hours(3,1);assert.equal([e,f].filter(there).length,1);await hours(0,1);assert.equal([e,f].filter(there).length,0)
  console.log('PASS open folders and busy sessions, the setting, interrupted removal, parts and one at a time')
}finally{Date.now=clock;app?.close();rmSync(temp,{recursive:true,force:true})}
