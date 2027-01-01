import assert from 'node:assert/strict'
import {joined,lately,looksAgain,parted,selfCheck} from '../src/engine/selfcheck.js'

const E={role:'Engineer',job:'Engineer',scope:'workspace edits',task:'Build'},R={role:'Reviewer',job:'Reviewer',scope:'read only',task:'Check'},Q={role:'QA',job:'QA',scope:'workspace edits',task:'Test'}
const o=(items,index=0,more={})=>({items,index,runs:[],...more})
// When: a step that changes something, with a review or a test behind it
assert.ok(looksAgain({},o([E,R])));assert.ok(looksAgain({},o([{...E,round:2},Q])));assert.ok(!looksAgain({},o([E])));assert.ok(!looksAgain({},o([E,E,R])));assert.ok(!looksAgain({},o([R,Q])));assert.ok(looksAgain({},o([E,E,R],1)))
assert.ok(!looksAgain({selfcheck:false},o([E,R])));assert.ok(!looksAgain({},o([{...E,merge:true},R])));assert.ok(!looksAgain({},o([{...E,mend:{}},R])));assert.ok(!looksAgain({},o([E,R],0,{pair:true})))
// What reviews of the same role lately found elsewhere
const now=Date.now(),must=title=>({severity:'must',title}),back=(at,findings,more={})=>({index:1,at,returned:true,review:{findings},...more})
const own=o([E,R],0,{runs:[back(now,[must('Own')])]}),p={objectives:[own,o([E,R],2,{runs:[back(now-5,[must('One'),{severity:'idea',title:'No'},must('Two'),must('Three')])]}),o([E,R],2,{runs:[back(now-1,[must('New')]),back(now-3,[must('Void')],{void:true}),back(now-40*864e5,[must('Old')])]}),o([{...E,role:'Designer'},R],2,{runs:[back(now,[must('Colours')])]})]}
assert.deepEqual(lately(p,own,'engineer'),['New','One','Two'])
// The message
own.checklist={list:['The door opens. Check: npm test door']};own.decisions=[{text:'Use blue,\nnot red'},{team:true,text:'Team'}]
const text=selfCheck(p,own);assert.match(text,/^Before a review[^]*A\. Compare[^]*1\. The door opens\. Check: npm test door[^]*B\. Look at your whole change[^]*C\. Reviews of other work[^]*- New\n[^]*- Use blue, not red\n/);assert.doesNotMatch(text,/Team|this round/)
assert.match(selfCheck({objectives:[]},o([{...E,round:3},R])),/every requirement[^]*findings of this round/);assert.doesNotMatch(selfCheck({objectives:[]},o([E,R])),/Reviews of other work|Decisions/)
// One report from both answers, and the question to the owner stays at its end
assert.deepEqual(parted('Built it.\n\nWORK_DONE'),{said:'Built it.'});const two=parted('Built it.\n\nOWNER DECISION\nRed or blue?\n- A: red\nWORK_DONE');assert.deepEqual(two,{said:'Built it.',held:'OWNER DECISION\nRed or blue?\n- A: red'})
assert.equal(joined('Built it.','All fine.\nWORK_DONE'),'Built it.\n\nAll fine.\nWORK_DONE');assert.equal(joined('Built it.','All fine.\n**WORK_DONE**',two.held),'Built it.\n\nAll fine.\n\n'+two.held+'\n**WORK_DONE**')
assert.equal(joined('Built it.','OWNER DECISION\nGreen?\nWORK_DONE',two.held),'Built it.\n\nOWNER DECISION\nGreen?\nWORK_DONE','a newer question replaces it')
console.log('PASS checking their own work')
