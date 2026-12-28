import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {blend,isDoc,mergeArgs} from '../src/engine/blend.js'
import {picks,answered,choices,picked,pending,advises} from '../src/engine/choices.js'
import {firstSteps,stepsText} from '../src/engine/steps.js'

const dir=mkdtempSync(join(tmpdir(),'workstreams-blend-'))
const merge=async(...x)=>{const files=x.map((s,i)=>{const f=join(dir,String(i));writeFileSync(f,s);return f});const r=spawnSync('git',mergeArgs(files));assert.ok(r.status>=0&&r.status<128,String(r.stderr));return r.stdout.toString('utf8')}
const go=(a,o,c)=>blend(a,o,c,merge,['A-1','A-2'])
try{
  for(const f of ['a.md','docs/B x.MD','n.rst'])assert.ok(isDoc(f));for(const f of ['a.txt','CMakeLists.txt','a.cs','md'])assert.ok(!isDoc(f))
  const log='# Log\n\n- first\n'
  // Entries at the same place: both stay, what is already merged comes first
  assert.deepEqual(await go(log+'- mine\n',log,log+'- theirs\n'),{text:log+'- theirs\n- mine\n',left:0})
  assert.equal((await go('# Log\n\n- mine\n- first\n',log,'# Log\n\n- theirs\n- first\n')).text,'# Log\n\n- theirs\n- mine\n- first\n')
  assert.equal((await go(log+'- same\n',log,log+'- same\n')).text,log+'- same\n','the same entry once');assert.equal((await go(log+'- same\n- mine\n',log,log+'- same\n')).text,log+'- same\n- mine\n')
  assert.equal((await go('- a\n- mine','- a','- a\n- theirs')).text,'- a\n- theirs\n- mine\n','no line end at the end')
  assert.equal((await go('One.\n\nMine.\n','One.\n','One.\n\nTheirs.\n')).text,'One.\n\nTheirs.\n\nMine.\n','paragraphs stay apart')
  assert.equal((await go('a\n\n## New\n\n- mine\n','a\n','a\n\n## New\n\n- theirs\n')).text,'a\n\n## New\n\n- theirs\n- mine\n','the same new heading once')
  assert.equal((await go('- a\r\n- mine\r\n','- a\r\n','- a\r\n- theirs\r\n')).text,'- a\r\n- theirs\r\n- mine\r\n')
  // Different sentences or cells of one line
  assert.deepEqual(await go('One is red. Two is blue. Three.\n','One is new. Two is blue. Three.\n','One is new. Two is blue. Four.\n'),{text:'One is red. Two is blue. Four.\n',left:0})
  assert.equal((await go('| a | 2 | c | 7 |\n','| a | 1 | c | 7 |\n','| a | 1 | c | 8 |\n')).text,'| a | 2 | c | 8 |\n')
  // Both rewrote the same thing, or one removed what the other changed: that needs a decision
  const real=await go('x\n3 of 8 done\ny\n- mine\n','x\n2 of 8 done\ny\n','x\n4 of 8 done\ny\n- theirs\n');assert.equal(real.left,1);assert.match(real.text,/<<<<<<< A-1\n3 of 8 done\n\|{7} before both\n2 of 8 done\n={7}\n4 of 8 done\n>{7} A-2\n/);assert.match(real.text,/- theirs\n- mine\n/)
  assert.equal((await go('| speed | 3 |\n','| speed | 2 |\n','| speed | 4 |\n')).left,1);assert.equal((await go('a\n','a\nold\n','a\nold but new\n')).left,1)
  assert.equal(await go('a\0','a','b'),undefined)
  console.log('PASS combining documents')

  const one=choices('**Question:** Which look?\n- **A, Night Line:** dark.\n- **B, Livery:** loud\n  and bright.\n- **A mix:** B with a dial.\n\n**Recommendation:** B. It reads best.')
  assert.equal(one.length,1);assert.deepEqual(one[0].options.map(x=>x.label),['A: Night Line: dark.','B (recommended): Livery: loud and bright.']);assert.equal(one[0].options[1].value,'B: Livery: loud and bright.')
  const labels=t=>choices(t).map(x=>x.options.map(o=>o.label))
  assert.deepEqual(labels('Land it?\n- **A (recommended):** Accept.\n- **B:** Hold.'),[['A (recommended): Accept.','B: Hold.']]);assert.deepEqual(labels('Pick.\n- A: one\n- B: two\n\nI recommend B.'),[['A: one','B (recommended): two']])
  const two=choices('Two choices:\n\n1. **Books:** no use yet.\n   - **A:** leave out.\n   - **B:** keep.\n2. **Fire:** rare.\n   - **A:** first goal.\n   - **B:** later.');assert.equal(two.length,2);assert.match(two[1].question,/Fire/)
  assert.equal(picked(two,['A: leave out.','B: later.']),'1. Books: no use yet. → Option A: leave out.\n2. Fire: rare. → Option B: later.');assert.equal(picked(one,['B: Livery']),'Option B: Livery')
  assert.deepEqual(labels('**Options:**\n1. **Recommended:** let QA run it.\n2. Accept without it.'),[['1 (recommended): let QA run it.','2: Accept without it.']]);assert.deepEqual(labels('Options: (A) accept that; (B) grant these now. I recommend A.'),[['A (recommended): accept that;','B: grant these now.']])
  assert.deepEqual(labels('Is that fine?\n- **Accept half (recommended):** it is enough.\n- **Add a bar:** closer.'),[['(recommended) Accept half: it is enough.','Add a bar: closer.']])
  // Lists of facts, a single option and a further question are not something to pick from
  for(const t of ['Own task for the two bugs?\n1. The file is lost.\n2. The move is broken.\n\nI recommend yes.','- A: only one','- A: one\n- B: two\n\nAnd what about the lamps?','- **Lamps:** float\n- **Doors:** hang','',undefined])assert.deepEqual(choices(t),[],t)
  for(const x of choices('Q\n- A: '+'long words '.repeat(60)+'\n- B: b'))for(const o of x.options)assert.ok(o.label.length<=80)
  assert.ok(advises('I recommend yes.'));assert.ok(!advises('Yes?'))
  assert.equal(pending({state:'blocked',asks:{question:'Q?'}}),'Q?');for(const more of [{changes:true},{team:['QA']}])assert.equal(pending({state:'blocked',asks:{question:'Q?',...more}}),undefined);assert.equal(pending({state:'running',open:[{question:'O?'}]}),'O?')
  console.log('PASS options in a report')
}finally{rmSync(dir,{recursive:true,force:true})}
{
  // For the page: what can be picked, and the answer that is made of it
  const two='Two choices:\n\n1. **Books:** no use yet.\n   - **A:** leave out.\n   - **B:** keep.\n2. **Fire:** rare.\n   - **A (recommended):** first goal.\n   - **B:** later.\n\nThe rest is clear.',o={asks:{sid:'x',question:two},open:[{sid:'y',question:'What now?'}]},got=picks([{objectives:[o,{}]}])
  assert.deepEqual(Object.keys(got),['x']);assert.equal(got.x.rest,'The rest is clear.');assert.deepEqual(got.x.list[1].options.map(y=>[y.text,y.good]),[['A: first goal.',true],['B: later.',false]])
  assert.match(answered(two,[0,1]),/^1\. .*Option A: leave out\.\n2\. .*Option B: later\.$/);assert.match(answered(two,[null,0],' And hurry. '),/^2\. .*Option A: first goal\.\n\nAnd hurry\.$/)
  for(const bad of [[5,0],[0,0,0],['x',0],[undefined,0]])assert.equal(answered(two,bad),undefined);assert.equal(answered('What now?',[0]),undefined);assert.equal(answered(two,[null,null],'Mine'),'Mine')
  console.log('PASS options to pick on the page')
}
{
  // What the owner has to do first is shown with the question: marked by the session, or found in its report
  const ask='OWNER DECISION\nPlease do the 2 steps above. Does it work?\n- A: Yes.\n- B: No.\n\nBLOCKED',report='Ready.\n\n## Checks\n1. Built.\n2. Tested.\n\n## Your test, **10 minutes**\nIt changes nothing.\n\n1. Open [the page](<W:/x y/a.html>) and [help](https://e.x/).\n2. Press `P`.\n\nPress it again if it stays red.\n\n'+ask,q='Please do the 2 steps above. Does it work?\n- A: Yes.\n- B: No.'
  const got=firstSteps(report,q);assert.deepEqual([got.title,got.found],['Your test, 10 minutes',true]);assert.match(got.text,/^It changes nothing\.[^]*2\. Press `P`\.\n\nPress it again if it stays red\.$/)
  assert.deepEqual(firstSteps('Ready.\n\n**OWNER STEPS:**\n1. Open it.\n2. Look.\n\n'+ask,'Is it green?'),{title:'',text:'1. Open it.\n2. Look.'})
  // No steps when nothing asks for them, or when they are in the question already
  for(const x of ['Which colour?','The next step can start. Shall it?','Do these steps:\n1. Open it.\n2. Look.\nIs it green?'])assert.equal(firstSteps(report,x),undefined,x);assert.equal(firstSteps('No list here.\n\n'+ask,q),undefined);assert.equal(firstSteps(undefined,q),undefined)
  assert.equal(firstSteps('```\n# not a heading\n```\n1. One\n2. Two\n\n'+ask,q).title,'')
  const o={asks:{sid:'r',question:q},runs:[{sid:'r',role:'QA',reply:report}]},w=picks([{objectives:[o]}]).r;assert.equal(w.steps[0].title,'Your test, 10 minutes');assert.equal(w.list.length,1);assert.equal(w.look,undefined)
  assert.match(stepsText(o,o.asks),/^\*\*Do this first: Your test, 10 minutes\*\*\n[^]*Open the page and \[help\]\(https:\/\/e\.x\/\)/);assert.match(stepsText(o,o.asks,60),/The rest is in Workstreams/)
  // Without steps, a question that speaks of the report opens it
  o.runs[0].reply='Short.';assert.deepEqual([picks([{objectives:[o]}]).r.steps,picks([{objectives:[o]}]).r.look],[undefined,true])
  // Several sessions that ask at the end: each with its own steps
  const both={asks:{sid:'b',question:'**A:** x\n\n**B:** y'},runs:[{sid:'a',role:'QA',reply:report},{sid:'b',role:'Reviewer',reply:'OWNER STEPS\n1. Read.\n\nOWNER DECISION\nFine?\n\nWORK_DONE',over:[{sid:'a',role:'QA',question:q}]}]}
  assert.deepEqual(picks([{objectives:[both]}]).b.steps.map(x=>[x.role,x.title]),[['QA','Your test, 10 minutes'],['Reviewer','']])
  both.runs[1].reply=report.replace(/OWNER DECISION[^]*/,'WORK_DONE');assert.deepEqual(picks([{objectives:[both]}]).b.steps.map(x=>x.role),['QA'],'one that asks nothing itself')
  console.log('PASS what to do before answering')
}
