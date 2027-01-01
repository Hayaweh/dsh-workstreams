import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {warmer} from '../src/quota/warm.js'

const temp=mkdtempSync(join(tmpdir(),'workstreams-warm-')),file=join(temp,'warm.json');let time=Date.UTC(2027,0,1,12)
const on={},sent=[],most=new Map([['a',14],['b',14]]);let answer=()=>({cacheReadTokens:100000,outputTokens:1})
const ctx={on(n,f){(on[n]??=[]).push(f);return ()=>{on[n]=on[n].filter(x=>x!==f)}},llm:{async* stream(o){for(const f of on['llm/stream'])f(o,()=>{});sent.push(o);const u=answer();if(u)yield {type:'usage',usage:u};yield {type:'finish',reason:{kind:u?'max-tokens':'error'}}}}}
const start=()=>warmer(ctx,{of:sid=>most.get(sid),file,now:()=>time,every:1e9});let w=start()
const ask=(sessionId,more={})=>{let went=0;for(const f of on['llm/stream'])f(Object.freeze({provider:'anthropic',model:'opus',messages:['m'],sessionId,maxTokens:9,...more}),()=>{went++});assert.equal(went,1)},tell=(id,type,data)=>{for(const f of on['session/event'])f({id},{type,data})}
const reply=(id,usage={cacheReadTokens:60000,cacheWriteTokens:40000})=>tell(id,'assistant/message',{usage}),after=async s=>{time+=s*1000;await w.look()}
try{
  // Renewed after four minutes, with the same request and one token
  ask('a');await after(250);assert.equal(sent.length,0,'it is still answering');ask('a');reply('a');await after(200);assert.equal(sent.length,0);await after(45);assert.equal(sent.length,1);assert.deepEqual([sent[0].maxTokens,sent[0].messages,sent[0].sessionId],[1,['m'],'a']);assert.ok(sent[0].signal)
  await after(100);assert.equal(sent.length,1);await after(145);assert.equal(sent.length,2)
  // The next step found everything: that is what it saved
  ask('a');reply('a',{cacheReadTokens:100000,cacheWriteTokens:500});const prices={'anthropic/opus':{rate:[4,20,.2,5]}},s=w.sums(prices);assert.equal(s.waits,1);assert.ok(Math.abs(s.saved-.48)<1e-9);assert.ok(Math.abs(s.cost-.04004)<1e-9);assert.equal(w.sums({}).waits,0,'without a price')
  ask('a');reply('a');assert.equal(w.sums(prices).waits,1,'no wait, no saving')
  // Not after the memory is gone, not for others, not while it may not
  await after(300);assert.equal(sent.length,2);ask('x');reply('x');await after(250);assert.equal(sent.length,2);ask('a');reply('a');most.set('a',0);await after(250);assert.equal(sent.length,2);most.set('a',14)
  // Small ones, other kinds of request and providers that count no writing are left alone. A summary changes everything
  ask('a');reply('a',{cacheWriteTokens:20000});await after(250);ask('b',{purpose:'compaction'});reply('b');await after(250);ask('b');reply('b',{inputTokens:90000});await after(250);ask('b');reply('b');tell('b','compaction/prune',{});await after(250);assert.equal(sent.length,2)
  // An end: the allowed number, and an answer that did not come from memory
  most.set('b',2);ask('b');reply('b');for(let i=0;i<4;i++)await after(245);assert.equal(sent.length,4);most.set('b',14)
  answer=()=>({cacheWriteTokens:100000,outputTokens:1});ask('b');reply('b');await after(245);await after(245);assert.equal(sent.length,5);answer=()=>undefined;ask('b');reply('b');await after(245);await after(245);assert.equal(sent.length,6)
  // Forgotten all the same
  answer=()=>({cacheReadTokens:100000,outputTokens:1});ask('b');reply('b');await after(245);ask('b');reply('b',{cacheWriteTokens:100000});assert.equal(w.sums(prices).missed,1)
  w.close();assert.ok(Object.values(on).every(x=>!x.length));assert.ok(JSON.parse(readFileSync(file,'utf8')).days['2027-01-01']);w=start();assert.equal(w.sums(prices).waits,1);time+=8*864e5;assert.equal(w.sums(prices).waits,0);w.close()
  console.log('PASS waiting sessions stay ready')
}finally{rmSync(temp,{recursive:true,force:true})}
