import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {take} from '../src/engine/import.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// Unattended work: 1 starts approved plans, 2 also approves plans, 3 also accepts results.
const upTo=n=>({start:n>0,plans:n>1,teams:false,results:n>2})
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-import-')),cwd=join(temp,'repo'),started=[]
const ctx={tools:{get:()=>undefined},get:()=>undefined,llm:{listProviders:()=>[{id:'a'}],listModels:async()=>[{id:'m'}],resolveModelInfo:async()=>({})},workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  sessionController:{create:async()=>{started.push(1);throw Error('nothing may start')}},agents:{get:()=>undefined}}
let app
try{
  mkdirSync(cwd);const git=(...a)=>execFileSync('git',['-c','core.hooksPath=NUL',...a],{cwd,stdio:['ignore','pipe','pipe']}).toString().trim()
  git('init','-q','-b','main');git('config','user.name','T');git('config','user.email','t@example.invalid');git('config','commit.gpgSign','false')
  writeFileSync(join(cwd,'a.txt'),'a');git('add','-A');git('commit','-qm','a');git('checkout','-qb','ABC-1');writeFileSync(join(cwd,'b.txt'),'b');git('add','-A');git('commit','-qm','b');git('checkout','-q','main')
  app=engine(ctx,join(temp,'board.json'),join(temp,'trees'))
  await app.action({op:'project',name:'Racer',key:'RA',cwd});const p=app.db.projects[0]
  await app.action({op:'backlog',project:p.id,prev:p.rev||0,goal:'Old one',after:null});const old=p.objectives[0]
  await app.action({op:'hold',on:true,project:p.id,id:old.id,orev:old.rev});await app.action({op:'auto',project:p.id,prev:p.rev,...upTo(3),at:3})
  const put=x=>writeFileSync(join(temp,'import.json'),typeof x==='string'?x:JSON.stringify(x)),result=()=>JSON.parse(readFileSync(join(temp,'import-result.json')))
  await take(app,temp);assert.ok(!existsSync(join(temp,'import-result.json')),'no list, nothing happens')
  put('\uFEFF'+JSON.stringify([{project:'RA',ref:'x',goal:'First\nmore',milestone:true,hold:true,branch:'ABC-1'},{project:'RA',ref:'y',goal:'Second',after:['x',old.key]}]))
  await take(app,temp);assert.equal(result().ok,true,result().error);assert.equal(p.objectives.length,3)
  const [y,x]=p.objectives;assert.equal(x.goal,'First\nmore');assert.ok(x.milestone&&x.hold&&!y.hold&&x.history[0].at<y.history[0].at&&!y.milestone);assert.match(x.branch,/ABC-1$/);assert.deepEqual(y.after,[x.id,old.id]);assert.deepEqual(result().made.map(m=>m.key),[x.key,y.key])
  for(let i=0;i<4;i++)await app.tick();assert.ok(p.objectives.every(o=>o.state==='backlog'));assert.equal(started.length,0,'on hold or waiting: nothing starts at level 3')
  await take(app,temp);assert.equal(p.objectives.length,3,'taken once')
  for(const [bad,why] of [[[{project:'RA',ref:'z',goal:'Second'}],/on the board already/],[[{project:'NO',ref:'z',goal:'Z'}],/no project NO/],[[{project:'RA',ref:'z',goal:'Z'},{project:'RA',ref:'w',goal:'W',after:['nope']}],/waits for nope/],[[{project:'RA',ref:'z',goal:'Z'},{project:'RA',ref:'z',goal:'W'}],/used twice/],[[{project:'RA',ref:'z',goal:' '}],/goal needs/],['{',/JSON|Expected/]]){
    put(bad);await take(app,temp);assert.equal(result().ok,false);assert.match(result().error,why);assert.equal(p.objectives.length,3,'a bad list adds nothing')}
  // Corrects one that nobody planned yet, and keeps the rest of it.
  put([{project:'RA',edit:old.key,goal:'Old one, corrected',after:[x.key]}]);await take(app,temp);assert.equal(result().ok,true,result().error);assert.deepEqual([old.goal,old.after,old.hold,p.objectives.length],['Old one, corrected',[x.id],true,3])
  put([{project:'RA',edit:'RA-99',goal:'Z'}]);await take(app,temp);assert.match(result().error,/not in the backlog/)
  console.log('PASS: a prepared list enters the backlog once, on hold, with branches and prerequisites; a bad list adds nothing')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}