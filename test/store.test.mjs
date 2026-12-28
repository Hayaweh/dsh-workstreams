import assert from 'node:assert/strict'
import {closeSync,existsSync,mkdirSync,mkdtempSync,openSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {engine} from '../src/engine/core.js'
import {put,store} from '../src/store.js'

const dir=mkdtempSync(join(tmpdir(),'workstreams-store-')),win=process.platform==='win32',at=n=>join(dir,n),read=f=>JSON.parse(readFileSync(f,'utf8')),beside=f=>readdirSync(dir).filter(n=>n.startsWith(f+'.'))
try{
  const f=at('a.json'),s=store(f);assert.equal(s.load(),undefined);assert.equal(s.save('{"rev":1}'),true);assert.deepEqual(read(f),{rev:1});assert.deepEqual(beside('a.json'),[])
  // Another program reads the file all the time: nothing stops, and nothing is lost.
  if(win){
    const fd=openSync(f,'r');assert.equal(s.save('{"rev":2}'),false);assert.equal(s.save('{"rev":3}'),false);assert.deepEqual(read(f),{rev:1});assert.equal(beside('a.json').length,1);assert.equal(s.flush(),false)
    assert.deepEqual(store(f).load(),{rev:3});closeSync(fd);assert.equal(s.flush(),true);assert.deepEqual(read(f),{rev:3});assert.deepEqual(beside('a.json'),[]);assert.equal(s.flush(),true)
    // One that lets go after a moment is not even noticed.
    const c=spawn(process.execPath,['-e',`require('fs').openSync(${JSON.stringify(f)},'r');console.log('x');setTimeout(()=>{},60)`],{stdio:['ignore','pipe','inherit']});await new Promise(r=>c.stdout.once('data',r));assert.equal(s.save('{"rev":4}'),true);put(f,'{"rev":5}');assert.deepEqual(read(f),{rev:5})
  }else assert.equal(s.save('{"rev":5}'),true)
  console.log('PASS a program that has the file open')

  // After a restart the newest whole version counts. Older and broken ones go, other files stay.
  const [older,newer,broken]=[1,2,3].map(()=>'a.json.'+randomUUID());writeFileSync(at(older),'{"rev":2}');writeFileSync(at(newer),'{"rev":9}');writeFileSync(at(broken),'{"rev":12,');writeFileSync(at('a.json.mine'),'x')
  assert.deepEqual(store(f).load(),{rev:9});assert.deepEqual(read(f),{rev:9});assert.deepEqual(beside('a.json'),['a.json.mine']);assert.deepEqual(store(f).load(),{rev:9})
  writeFileSync(f,'{');assert.throws(()=>store(f).load(),SyntaxError)
  console.log('PASS the newest version after a restart')

  // The board goes on while it is read, and says so when it cannot be written at all.
  const ctx={agents:{get(){},list:()=>[]},sessionController:{},llm:{listModels:async()=>[]},get(){},on(){}},home=at('trees'),b=at('board.json');mkdirSync(home)
  let app=engine(ctx,b,home);await app.action({op:'settings',limit:3});assert.equal(read(b).limit,3)
  if(win){
    const fd=openSync(b,'r');await app.action({op:'settings',limit:4});await app.action({op:'settings',limit:5});assert.equal(read(b).limit,3);app.close()
    app=engine(ctx,b,home);assert.equal(app.db.limit,5);closeSync(fd);await app.tick();assert.equal(read(b).limit,5)
  }
  app.close();app=engine(ctx,b,home);rmSync(dir,{recursive:true,force:true});await assert.rejects(app.action({op:'settings',limit:6}));assert.equal(app.db.stopped.code,'ENOENT');await assert.rejects(app.action({op:'settings',limit:7}),/Workstreams stopped/);assert.equal(existsSync(b),false)
  console.log('PASS the board while another program reads it')
}finally{rmSync(dir,{recursive:true,force:true})}