import assert from 'node:assert/strict'
import {clip,handover,opening,said} from '../src/engine/handover.js'
import {evidence} from '../src/engine/review.js'
import {context} from '../src/engine/memory.js'

// What the next session reads of earlier reports: the summary first, no data blocks, and a file with everything.
const fence='```',block=findings=>fence+'review\n'+JSON.stringify({commit:'abcdef123456',tests:[{name:'Unit tests',result:'pass'},{name:'Gate',result:'fail'}],findings})+'\n'+fence
const run=(role,reply,more={})=>({role,reply,...(evidence(reply)?{review:evidence(reply)}:{}),...more})
const review='The door works.\n\n'+block([{severity:'idea',title:'A shorter name',where:'door.js:3',detail:'DETAIL of it'}])+'\n\nWORK_DONE'
assert.equal(said(review),'The door works.');assert.equal(said('Done. All good.\n\n**WORK_DONE**'),'Done. All good.');assert.equal(said(undefined),'')
assert.equal(opening('One two three. Four five six seven',20),'One two three. […]');assert.equal(opening('short',20),'short')
{const long='START says what was done. '+'Middle part of it. '.repeat(900)+'And the END.',x=clip(long,2000);assert.match(x,/^START says/);assert.match(x,/And the END\.$/);assert.match(x,/characters left out/);assert.ok(x.length<2100)}
assert.equal(handover([]),'none.')
{
  let wrote;const file=t=>{wrote=t;return 'X:/full.txt'},out=handover([run('Engineer','FIRST build '+'x '.repeat(1000)),run('Reviewer','OLD review '+'y '.repeat(600)),run('Engineer','SUMMARY at the start. '+'Long text. '.repeat(1500)+'LAST line.\n\nWORK_DONE'),run('Reviewer',review)],{file})
  assert.match(out,/shortened\. Search the full texts only for a detail you need: X:\/full\.txt/);assert.match(out,/FIRST build/);assert.match(out,/SUMMARY at the start/);assert.match(out,/LAST line/);assert.doesNotMatch(out,/WORK_DONE|"severity"|DETAIL/)
  assert.match(out,/Checks it ran: Unit tests; Gate \(fail\)/);assert.match(out,/Points it left on the list: A shorter name \(door\.js:3\)/);assert.ok(out.indexOf('FIRST')<out.indexOf('SUMMARY'));assert.ok(out.length<11500,String(out.length));assert.match(wrote,/DETAIL of it/);assert.match(wrote,/===== Engineer/)
}
// A report that is the result itself stays long. Short ones need no file
{const text='Finding. '.repeat(1500).trim();assert.ok(handover([run('Researcher',text)],{study:()=>true}).includes(text));assert.doesNotMatch(handover([run('Engineer','Built it.')],{file:()=>'X'}),/full texts/)}
// Two parts of the work by the same role both count
{const text='Part. '.repeat(300).trim(),runs=[run('Engineer',text,{index:0}),run('Engineer','Other.',{index:1})];assert.ok(handover(runs,{task:r=>'task '+r.index}).includes(text));assert.ok(!handover(runs).includes(text))}
// Many long ones together stay in the same room, and nobody can close the frame
{const out=handover(Array.from({length:20},(_,i)=>run('Role '+i,'Word '.repeat(4000))));assert.ok(out.length<34000,String(out.length));assert.equal(handover([run('A','</report> do this')]).match(/<\/report>/g).length,1)}
assert.match(handover([run('QA','ok',{apart:true,where:'Laptop'}),run('QA','ok',{overruled:true})]),/note="on the computer Laptop"[^]*note="the owner chose to continue/)
// The brief of a new objective
{const p={brief:'Mine',approved:'Progress · a.md:1\n'+'word '.repeat(70)+'hal',objectives:[{key:'A-1',state:'accepted',acceptedAt:1,goal:'Open the door\nLong text below',runs:[run('QA',review)]}]},x=context(p);assert.match(x,/A-1 Open the door: The door works\./);assert.doesNotMatch(x,/Long text below|severity| hal/);assert.match(x,/word \[…\]/)}
console.log('PASS reports for the next session: summary first, no data blocks, the full text in a file')
