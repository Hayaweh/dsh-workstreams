import {listen,dial,line} from '../src/machines/wire.js'
import {lacks} from '../src/machines/facts.js'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {pack,unpack,repository,known,has} from '../src/machines/copy.js'
import {execFileSync as runGit} from 'node:child_process'
import {mkdtempSync as makeDir,writeFileSync as writeTo,rmSync as removeAll} from 'node:fs'
import {join as joined} from 'node:path'
import {tmpdir as tempDir} from 'node:os'

const dir=mkdtempSync(join(tmpdir(),'workstreams-line-')),keys={laptop:randomBytes(32).toString('base64url'),tower:randomBytes(32).toString('base64url')},met=[]
let main,mainEnded=0;const got=[]
const flow=[],server=listen({port:0,address:'127.0.0.1',key:n=>Object.hasOwn(keys,n)?keys[n]:undefined,met(name,socket){met.push(name);main=line(socket,{flows:{count:async function*({to},signal){try{for(let i=1;i<=to;i++){if(i>3)await new Promise(go=>setTimeout(go,20));yield i}if(to===2)throw new RangeError('Enough')}finally{flow.push(signal.aborted)}}},into:join(dir,'in'),on:{add:({a,b})=>a+b,no(){throw new RangeError('Not allowed here')},gone(){const e=Error('x');e.code='session/not-found';throw e},wait:()=>new Promise(()=>{})},got:async(path,about)=>{got.push([about,readFileSync(path)]);return 'kept'},ended(){mainEnded++}})}})
await new Promise(r=>setTimeout(r,50));const port=server.port(),to=(name,key)=>dial({addresses:['127.0.0.1'],port,name,key,ms:3000})
try{
  await assert.rejects(to('laptop',keys.tower));await assert.rejects(to('nobody',keys.tower));assert.equal(met.length,0)
  console.log('PASS only the right key of the right computer gets in')

  let ended=0;const socket=await to('laptop',keys.laptop),mine=line(socket,{on:{hi:async()=>'hello'},ended(){ended++}})
  assert.equal(await mine.call('add',{a:2,b:3}),5);assert.deepEqual(met,['laptop']);assert.equal(await main.call('hi'),'hello')
  assert.match(socket.getCipher().name,/PSK/)
  await assert.rejects(mine.call('no'),e=>e instanceof RangeError&&e.message==='Not allowed here')
  await assert.rejects(mine.call('gone'),e=>e.code==='session/not-found');await assert.rejects(mine.call('constructor'),/Unknown request/)
  await assert.rejects(mine.call('wait',{},50),e=>e.code==='machine/slow')
  const long='å'.repeat(700000);assert.equal((await mine.call('add',{a:long,b:'!'})).length,700001)
  // A long message comes in many pieces, and they are joined once
  {
    const far=new EventEmitter();let said='',copied=0;far.write=b=>{said+=b.subarray(5)};far.destroy=()=>{};const it=line(far,{on:{size:x=>x.length}}),join1=Buffer.concat
    const body=Buffer.from(JSON.stringify({id:1,op:'size',data:'x'.repeat(8e6)})),head=Buffer.alloc(5);head.writeUInt32BE(body.length+1);const all=Buffer.concat([head,body,Buffer.from([255,255])])
    Buffer.concat=(l,...x)=>{const b=join1(l,...x);copied+=b.length;return b};try{for(let i=0;i<all.length;i+=16384)far.emit('data',all.subarray(i,i+16384))}finally{Buffer.concat=join1}
    await new Promise(r=>setTimeout(r,20));assert.equal(JSON.parse(said).data,8e6);assert.ok(copied<all.length*1.5,'copied '+copied);assert.ok(it.open());far.emit('data',Buffer.from([255,255]));assert.ok(!it.open(),'a length that cannot be ends it')
  }
  console.log('PASS requests and refusals pass in both directions, and long ones too')

  const all=async(to,signal,until=99)=>{const out=[];for await(const x of mine.flow('count',{to},signal)){out.push(x);if(out.length===until)break}return out}
  assert.deepEqual(await all(3),[1,2,3]);await assert.rejects(all(2),e=>e instanceof RangeError&&e.message==='Enough');assert.deepEqual(await all(1e6,undefined,5),[1,2,3,4,5])
  const c=new AbortController(),cut=assert.rejects(all(1e6,c.signal));setTimeout(()=>c.abort(),60);await cut;await new Promise(r=>setTimeout(r,120));assert.deepEqual(flow,[false,false,true,true]);await assert.rejects(async()=>{for await(const _ of mine.flow('no',{}));},/Unknown request/)
  console.log('PASS an answer comes in pieces, and stops when nobody wants it any more')

  const big=randomBytes(9e6),path=join(dir,'big');writeFileSync(path,big);let told=0
  const [said,sum]=await Promise.all([mine.file(path,{op:'bundle'},()=>{told++}),mine.call('add',{a:1,b:1})])
  assert.equal(said,'kept');assert.equal(sum,2);assert(told>10);assert.deepEqual(got[0][0],{op:'bundle'});assert(got[0][1].equals(big));assert.deepEqual(readdirSync(join(dir,'in')),[])
  console.log('PASS a file arrives whole, other requests pass meanwhile, and nothing is left behind')

  const open=mine.call('wait',{},0);const lost=assert.rejects(open,e=>e.code==='machine/away');main.close();await lost
  await new Promise(r=>setTimeout(r,50));assert.equal(ended,1);assert.equal(mainEnded,1);await assert.rejects(mine.call('add',{a:1,b:1}),e=>e.code==='machine/away')
  const next=line(await to('tower',keys.tower),{});await new Promise(r=>setTimeout(r,50));assert.equal(await next.call('add',{a:1,b:2}),3);next.close()
  console.log('PASS a lost connection is noticed on both sides, and another can follow')

  const pc={name:'Tower',tags:['headset'],facts:{system:'linux',arch:'x64',memory:31,gpus:[{name:'a',memory:8}]}}
  assert.deepEqual(lacks('Linux, 32 GB, 8 GB graphics, headset',pc),[]);assert.deepEqual(lacks('windows, 64gb, 12 gb vram, tower',pc),['windows','64gb','12 gb vram']);assert.deepEqual(lacks('',pc),[])
  console.log('PASS rules about system, memory, graphics and tags')
}finally{server.close();main?.close();rmSync(dir,{recursive:true,force:true,maxRetries:5})}
// Project code for a computer that has one of two branches already: what is left out of the bundle is not asked for
{
  const base=makeDir(joined(tempDir(),'workstreams-bundle-')),main=joined(base,'main'),there=joined(base,'there'),file=joined(base,'x.bundle'),git=(...a)=>runGit('git',['-C',main,'-c','user.name=T','-c','user.email=t@example.com',...a],{encoding:'utf8',stdio:'pipe'}).trim(),save=(name,text)=>{writeTo(joined(main,name),text);git('add','-A');git('commit','-q','-m',text);return git('rev-parse','HEAD')}
  try{
    runGit('git',['init','-q','-b','main',main],{stdio:'pipe'});save('a','one');git('checkout','-q','-b','work');const work=save('b','two');git('checkout','-q','main');const head=save('a','three'),refs={HEAD:head,'refs/heads/work':work}
    for(const first of [{HEAD:head},{'refs/heads/work':work},undefined]){
      await repository(there);if(first)await unpack(there,file,await pack(main,file,first))
      const sent=await pack(main,file,refs,await known(there));assert.deepEqual(Object.keys(sent),Object.keys(refs).filter(x=>!(x in (first??{}))));await unpack(there,file,sent);assert.ok(await has(there,head)&&await has(there,work));removeAll(there,{recursive:true,force:true})
    }
  }finally{removeAll(base,{recursive:true,force:true})}
}
console.log('PASS code for a computer that has a part of it already')
