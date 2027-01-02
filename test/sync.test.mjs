import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// Unattended work: 1 starts approved plans, 2 also approves plans, 3 also accepts results.
const upTo=n=>({start:n>0,plans:n>1,teams:false,results:n>2})

// Pulling and pushing against a real remote on disk, with a second clone playing another computer.
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-sync-')),cwd=join(temp,'repo'),origin=join(temp,'origin.git'),away=join(temp,'away'),file=join(temp,'board.json'),trees=join(temp,'trees')
const plan=provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:new Date(Date.now()+3600000).toISOString()}]})
const claude={provider:'anthropic',model:'opus'}
const sessions=new Map(),prompts=new Map(),archived=new Set();let app
const ctx={
  tools:{get:()=>({execute:()=>JSON.stringify({providers:[plan('anthropic')]})})},
  llm:{listProviders:()=>[{id:'anthropic'}],listModels:async()=>[{id:'opus'}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async sid=>archived.add(sid)},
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
  const git=(at,...args)=>execFileSync('git',['-C',at,'-c','core.hooksPath=NUL',...args],{stdio:['ignore','pipe','pipe']}).toString().trim()
  const setup=at=>{for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(at,'config',k,v)}
  const put=(at,name,text)=>writeFileSync(join(at,name),text),save=(at,name,text)=>{put(at,name,text);git(at,'add',name);git(at,'commit','-qm',name);return git(at,'rev-parse','HEAD')}
  execFileSync('git',['init','-q','--bare','-b','main',origin]);mkdirSync(cwd);git(cwd,'init','-q','-b','main');setup(cwd);save(cwd,'a.txt','1\n');save(cwd,'mine.txt','old\n')
  app=engine(ctx,file,trees,{access:async()=>true})
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),online=()=>git(origin,'rev-parse','main'),here=()=>git(cwd,'rev-parse','HEAD')
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const until=async(ok,what)=>{for(let i=0;i<1200;i++){await app.tick();if(ok())return;await new Promise(r=>setTimeout(r,50))}assert.fail(what+' '+JSON.stringify([P().sync,P().push]))}
  // Another computer pushes something.
  const other=(name,text)=>{git(away,'pull','-q');const at=save(away,name,text);git(away,'push','-q');return at}
  // One finished objective that changes a file, ready to accept.
  let n=0
  const work=async(name,text)=>{
    await act('backlog',null,{goal:'Job '+ ++n});const o=P().objectives[0],id=o.id;Object.assign(o,{state:'staffing',index:0,brief:'',planner:claude})
    await act('approve',id,{items:[{role:'Engineer',mandate:'M',task:'T',scope:'workspace edits',selection:claude}]});await app.tick();assert.ok(get(id).live,get(id).note)
    const base=get(id).tree.base;put(get(id).tree.cwd,name,text);const s=sessions.get(get(id).live.sid);s.reply='ok\nWORK_DONE';s.busy=false;await app.tick();assert.equal(get(id).state,'verification',get(id).note);return [id,base]
  }

  // No remote, and a remote without this branch: nothing is sent
  await app.action({op:'project',name:'Racer',cwd});let [id]=await work('w0.txt','x');await act('accept',id,{merge:true});assert.equal(get(id).merged.push,undefined);assert.equal(P().sync,undefined)
  git(cwd,'remote','add','origin',origin);[id]=await work('w1.txt','x');await act('accept',id,{merge:true});assert.equal(P().sync.known,false);assert.equal(P().push,undefined);assert.throws(online)

  // New work starts from the newest version online, and local edits stay
  git(cwd,'push','-q','-u','origin','main');execFileSync('git',['clone','-q',origin,away]);setup(away)
  put(cwd,'mine.txt','edited');let theirs=other('b.txt','theirs\n'),base;[id,base]=await work('w2.txt','x')
  assert.equal(base,theirs,'the worktree has the pulled commit');assert.equal(here(),theirs);assert.equal(readFileSync(join(cwd,'mine.txt'),'utf8'),'edited')
  assert.match([...prompts.values()].at(-1),/Do not run git add, commit, fetch, pull or push/)
  // Accepting pulls again, merges, runs the owner's push hook (Git LFS needs it) and pushes only the project branch
  put(join(cwd,'.git','hooks'),'pre-push','#!/bin/sh\necho "$1" >> pushed.log\n');put(join(cwd,'.git','info'),'exclude','pushed.log\n')
  theirs=other('c.txt','theirs\n');await act('accept',id,{merge:true});assert.equal(get(id).merged.push,'pending');assert.ok(existsSync(join(cwd,'c.txt')))
  await until(()=>get(id).merged.push>1,'pushed');assert.equal(online(),here());assert.equal(P().push,undefined);assert.equal(P().sync.ahead,0);assert.equal(P().sync.problem,undefined);assert.equal(readFileSync(join(cwd,'pushed.log'),'utf8').trim(),'origin')
  assert.deepEqual(git(origin,'for-each-ref','--format=%(refname)').split('\n'),['refs/heads/main']);assert.equal(readFileSync(join(cwd,'mine.txt'),'utf8'),'edited')
  console.log('PASS pull before work and before merging, push with hooks, project branch only')

  // Someone pushes between our merge and our push: their commit is taken in, never overwritten
  ;[id]=await work('w3.txt','x');await act('accept',id,{merge:true});theirs=other('d.txt','late\n');await until(()=>get(id).merged.push>1,'second push');assert.equal(online(),here());git(origin,'merge-base','--is-ancestor',theirs,'main')

  // Offline: work goes on, the merge stays local, and it is sent later, also after a restart
  renameSync(origin,origin+'-off');[id]=await work('w4.txt','x');await act('accept',id,{merge:true});await until(()=>P().push?.next,'offline');assert.equal(get(id).merged.push,'pending');assert.match(P().sync.problem,/Could not reach origin/);assert.equal(get(id).state,'accepted')
  // The warning stays while the remote is away, even with nothing to push, and goes when it is back
  const job=P().push,clock=Date.now;delete P().push;git(cwd,'update-ref','refs/remotes/origin/main','HEAD');const later=ms=>{const now=Date.now();Date.now=()=>now+ms}
  try{later(61000);await app.tick();assert.equal(P().sync.ahead,0);assert.ok(P().sync.offline);assert.match(P().sync.problem,/Could not reach origin/);renameSync(origin+'-off',origin);later(301000);await app.tick();assert.equal(P().sync.problem,undefined);assert.equal(P().sync.offline,undefined);assert.ok(P().sync.ahead>0)}finally{Date.now=clock}
  renameSync(origin,origin+'-off');P().push=job;await act('autosync',null,{on:true})
  renameSync(origin+'-off',origin);app.close();app=engine(ctx,file,trees,{access:async()=>true});assert.notEqual(online(),here());P().push.next=0;await until(()=>get(id).merged.push>1,'sent after restart');assert.equal(online(),here());assert.equal(P().sync.problem,undefined)

  // Edits in the way: nothing changes, the owner is told, and accepting waits
  ;[id]=await work('w5.txt','x');other('mine.txt','online\n');let was=here();await assert.rejects(act('accept',id,{merge:true}),/local edits in the project folder are in the way/)
  assert.equal(get(id).state,'verification');assert.equal(here(),was);assert.equal(readFileSync(join(cwd,'mine.txt'),'utf8'),'edited');assert.match(P().sync.problem,/in the way/)
  git(cwd,'checkout','-q','--','mine.txt');await act('accept',id,{merge:true});await until(()=>get(id).merged.push>1,'after clearing edits');assert.equal(readFileSync(join(cwd,'mine.txt'),'utf8'),'online\n')

  // Commits of the owner that conflict: refused without leaving a merge behind
  other('a.txt','online\n');const own=save(cwd,'a.txt','local\n');await assert.rejects(act('sync'),/conflict with newer ones on origin\/main/);assert.equal(here(),own);assert.ok(!existsSync(join(cwd,'.git','MERGE_HEAD')));assert.equal(git(cwd,'status','--porcelain'),'')
  // Fixed by hand, then Sync now sends it
  assert.throws(()=>git(cwd,'merge','-q','origin/main'));put(cwd,'a.txt','both\n');git(cwd,'commit','-qam','fixed');await act('sync');await until(()=>online()===here()&&!P().push,'sync now')
  console.log('PASS races, offline and restart, local edits, conflicts and Sync now')

  // Refused by the remote: said once, not repeated. A push by hand clears it.
  put(join(origin,'hooks'),'update','#!/bin/sh\nexit 1\n');[id]=await work('w6.txt','x');await act('accept',id,{merge:true});await until(()=>P().push?.hold,'refused');assert.match(P().sync.problem,/did not accept the push: hook declined/)
  rmSync(join(origin,'hooks','update'));git(cwd,'push','-q');app.close();app=engine(ctx,file,trees,{access:async()=>true});await app.tick();assert.equal(P().push,undefined);assert.ok(get(id).merged.push>1);assert.equal(P().sync.problem,undefined)
  // A push hook that fails stops the push
  put(join(cwd,'.git','hooks'),'pre-push','#!/bin/sh\nexit 1\n');save(cwd,'e.txt','e');await act('sync');await until(()=>P().push?.hold,'hook');assert.match(P().sync.problem,/hook may have stopped it/);rmSync(join(cwd,'.git','hooks','pre-push'));await act('sync');await until(()=>online()===here(),'after hook')
  // Another branch opened in the project folder is left alone
  ;[id]=await work('w7.txt','x');await act('accept',id,{merge:true});git(cwd,'switch','-q','-c','side');other('f.txt','f\n');was=here();await until(()=>P().push?.hold||P().push?.behind||!P().push,'side');await until(()=>P().push?.hold,'held');assert.match(P().sync.problem,/another branch is open/);assert.equal(here(),was);git(cwd,'switch','-q','main');await act('sync');await until(()=>online()===here()&&!P().push,'back on main')
  // A main branch of its own: work starts from it and goes back to it, while another one with open edits is in the folder
  git(cwd,'switch','-q','side');put(cwd,'mine.txt','side edit');const main=()=>git(cwd,'rev-parse','main'),side=here(),calm=()=>{assert.equal(here(),side);assert.equal(readFileSync(join(cwd,'mine.txt'),'utf8'),'side edit')}
  assert.equal((await app.mains(P().id)).open,'side');assert.ok((await app.mains(P().id)).list.includes('main'));await assert.rejects(act('trunk',null,{branch:'nope'}),/no such branch/);await act('trunk',null,{branch:'main'});assert.equal(P().sync.branch,'main')
  theirs=other('t.txt','t\n');[id,base]=await work('t1.txt','x');assert.equal(base,theirs,'pulled into the branch that is not open');assert.equal(main(),theirs);assert.equal(get(id).tree.trunk,'main');calm()
  // Someone pushes before the merge, and the work still joins both
  theirs=other('t2.txt','t\n');await act('accept',id,{merge:true});assert.equal(get(id).merged.into,'main');calm();assert.ok(!existsSync(join(cwd,'t1.txt')));assert.equal(git(cwd,'show','main:t1.txt'),'x');git(cwd,'merge-base','--is-ancestor',theirs,'main');await until(()=>get(id).merged.push>1,'pushed from a closed branch');assert.equal(online(),main());calm()
  // Commits of both sides are joined as well
  git(cwd,'switch','-q','-m','main');save(cwd,'own.txt','o');git(cwd,'switch','-q','-m','side');theirs=other('t3.txt','t\n');await act('sync');await until(()=>online()===main()&&!P().push,'both sides');git(cwd,'merge-base','--is-ancestor',theirs,'main');git(cwd,'show','main:own.txt');calm()
  // Another choice counts for new work only, and a conflict is never forced
  ;[id]=await work('t4.txt','x');const [late]=await work('a.txt','work\n');await act('trunk',null,{branch:'side'});[base]=[get(id).tree.base];was=side;await act('accept',id,{merge:true});assert.equal(get(id).merged.into,'main');calm();git(cwd,'show','main:t4.txt')
  // The main branch is open in another folder: that one gets the files
  const desk=join(temp,'desk');git(cwd,'worktree','add','-q',desk,'main');await act('accept',late,{merge:true});assert.equal(get(late).merged.into,'main');assert.equal(readFileSync(join(desk,'a.txt'),'utf8'),'work\n');calm();git(cwd,'worktree','remove',desk)
  P().trunk='gone';await act('backlog',null,{goal:'Lost'});id=P().objectives[0].id;Object.assign(get(id),{state:'staffing',index:0,brief:'',planner:claude});await act('approve',id,{items:[{role:'Engineer',mandate:'M',task:'T',scope:'workspace edits',selection:claude}]});await app.tick();assert.match(get(id).note,/main branch gone is not there any more/);P().objectives.shift()
  await act('trunk',null,{branch:null});assert.equal(P().trunk,undefined);git(cwd,'checkout','-q','--','mine.txt');git(cwd,'switch','-q','main');await act('sync');await until(()=>online()===here()&&!P().push,'main again');console.log('PASS a main branch that is not the open one')
  // The text of saved work can be changed until a plan is requested
  await act('backlog',null,{goal:'Old words'});id=P().objectives[0].id;await assert.rejects(act('goal',id,{goal:'Lost words',milestone:true,files:[{id:'00000000-0000-4000-8000-000000000000'}]}),/is gone/);assert.deepEqual([get(id).goal,get(id).milestone],['Old words',undefined],'not changed halfway');await act('goal',id,{goal:'New words',milestone:true});assert.deepEqual([get(id).goal,get(id).milestone],['New words',true]);await act('goal',id,{goal:'New words',milestone:false,files:[]});assert.equal(get(id).milestone,undefined);await assert.rejects(act('goal',id,{goal:' '}))
  get(id).state='staffing';await assert.rejects(act('goal',id,{goal:'Late'}),/requested already/);P().objectives.shift();console.log('PASS the text of saved work')
  // Off means off
  await act('autosync',null,{on:false});theirs=other('g.txt','g\n');git(cwd,'fetch','-q');[id,base]=await work('w8.txt','x');assert.notEqual(base,theirs);await act('accept',id,{merge:true});await app.tick();assert.equal(get(id).merged.push,undefined);assert.equal(online(),theirs);await assert.rejects(act('sync'),/Turn syncing on/)
  await act('autosync',null,{on:true});await act('sync');await until(()=>online()===here(),'on again')
  // Work that changes a script a hook runs is never merged by itself, and the approval counts for that version only
  put(join(cwd,'.git','hooks'),'post-merge','#!/bin/sh\nsh check.sh\n');save(cwd,'check.sh','echo old >> ran.log\n');put(join(cwd,'.git','info'),'exclude','pushed.log\nran.log\n')
  ;[id]=await work('check.sh','echo new >> ran.log\n');was=here();await act('auto',null,{...upTo(3),at:1});await until(()=>get(id).scripts,'asks');await app.tick();assert.equal(get(id).state,'verification');assert.equal(here(),was)
  assert.match(get(id).note,/Not done automatically: This changes files that Git hooks run.*check\.sh/);assert.deepEqual(get(id).scripts.files,['check.sh']);assert.ok(!existsSync(join(cwd,'ran.log')))
  await assert.rejects(act('accept',id,{merge:true}),/check\.sh/);await assert.rejects(act('accept',id,{merge:true,scripts:was}),/check\.sh/);assert.equal(here(),was)
  await act('accept',id,{merge:true,scripts:get(id).scripts.at});assert.equal(get(id).state,'accepted');assert.equal(get(id).scripts,undefined);assert.equal(readFileSync(join(cwd,'ran.log'),'utf8'),'new\n')
  await act('auto',null,{...upTo(0),at:1});[id]=await work('w9.txt','x');await act('auto',null,{...upTo(3),at:1});await until(()=>get(id).state==='accepted','other work still merges by itself');rmSync(join(cwd,'.git','hooks','post-merge'));await act('auto',null,{...upTo(0),at:1});await until(()=>online()===here(),'pushed');console.log('PASS changed hook scripts wait for the owner')
  // Passwords in the address are never shown, and a fork setup is left to the owner
  git(cwd,'remote','set-url','origin','https://me:secret@example.invalid/x.git');app.close();app=engine(ctx,file,trees,{access:async()=>true});await app.tick();assert.equal(P().sync.url,'https://example.invalid/x.git');assert.ok(!readFileSync(file,'utf8').includes('secret'))
  git(cwd,'config','remote.pushDefault','fork');app.close();app=engine(ctx,file,trees,{access:async()=>true});await app.tick();assert.equal(P().sync,undefined)
  console.log('PASS refused pushes, hooks, other branches, switched off and hidden passwords')
}finally{app?.close();await new Promise(r=>setTimeout(r,300));rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
