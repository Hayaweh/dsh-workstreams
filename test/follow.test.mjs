import assert from 'node:assert/strict'
import {asking,choices,marked,picks,unmarked} from '../src/engine/choices.js'
import {first,follow,outcomes,ways} from '../src/engine/follow.js'
import {buttons,hint,reply} from '../src/discord/replies.js'

// A session says what each of its options leads to, and picking one is enough.
{
  const q='Is 59 fine?\n- A (recommended): set 60, then I check again [then: fix]\n- B: leave it. [then: next]'
  assert.deepEqual(marked(q),[['fix','next']]);assert.equal(marked('Is it?\n- A: yes\n- B: no'),undefined)
  assert.deepEqual(choices(q).map(x=>x.options.map(y=>[y.key,y.label,y.value])),choices('Is 59 fine?\n- A (recommended): set 60, then I check again\n- B: leave it.').map(x=>x.options.map(y=>[y.key,y.label,y.value])),'the mark changes nothing else')
  // However a session places it, the option stays one and the mark is never shown
  for(const t of ['- A [then: fix]: red\n- B (recommended) [then: next]: blue','- **A** `[then: fix]`: red\n- **B:** blue [THEN: Next]','- A: red\n  and bright [then: fix]\n- B: blue\n  [then: next]','Options: (A) red [then: fix]; (B) blue [then: next]. I recommend A.','Options:\n1. red [then: fix]\n2. blue [then: next]']){
    assert.deepEqual(marked('Which?\n'+t),[['fix','next']],t);assert.doesNotMatch(JSON.stringify(asking('Which?\n'+t)).replace(/"then":"\w+"/g,''),/then/i,t)}
  assert.deepEqual(marked('Q?\n- A: a [then: fix]\n- B: b\n- C: c [then: sing]'),[['fix',null,null]]);assert.doesNotMatch(JSON.stringify(choices('Q?\n- A: a [then: sing]\n- B: b')),/sing/)
  assert.equal(unmarked('About `[then: fix]` in code.\n\nOWNER DECISION\nQ?\n- A: a [then: fix]\n- B: b [then: next].\n\nBLOCKED'),'About `[then: fix]` in code.\n\nOWNER DECISION\nQ?\n- A: a\n- B: b.\n\nBLOCKED');assert.equal(unmarked(undefined),undefined)
  assert.deepEqual([first(['next','fix']),first(['fix',null]),first(['retry','next']),first(['next','next']),first(['next',null]),first([])],['fix','fix','retry','next',undefined,undefined])
  console.log('PASS what an option leads to is read, and never shown')
}
const at=(more={},asks={})=>({id:'o',key:'X-1',state:'blocked',index:1,rev:1,items:[{role:'Tool Installer',task:'Install'},{role:'QA',task:'Check'},{role:'Tool Installer',task:'Delete the old tools. Then look.'}],runs:[{sid:'q',role:'QA'}],review:{sid:'q',role:'QA',fixer:'Tool Installer'},asks:{sid:'q',role:'QA',next:'Tool Installer',changes:false,question:'Is 59 fine?\n- A: set 60\n- B: leave it',then:[['fix','next']],...asks},...more})
{
  const o=at(),w=ways(o);assert.deepEqual([w.fix.label,w.retry.label,w.next.label],['Fix this','Check again','Next step: delete the old tools']);assert.match(w.fix.says,/^Tool Installer fixes it, then QA checks again$/);assert.match(w.next.says,/Tool Installer goes on with the next step: delete the old tools\. QA does not check again/)
  assert.deepEqual([follow(o,[0]),follow(o,[1]),follow(o,[null]),follow(o)],['fix','next',undefined,undefined])
  const page=picks([{objectives:[o]}]).q;assert.deepEqual(page.list[0].options.map(y=>y.then),['fix','next']);assert.deepEqual(Object.keys(page.ways),['fix','retry','next'])
  assert.equal(outcomes(o).split('\n').length,3);assert.match(outcomes(o),/- A: Tool Installer fixes it, then QA checks again\.\n- B: /)
  // Nobody who could fix it, or marks that do not fit the question: nothing is guessed
  assert.equal(follow(at({review:{fixer:null}}),[0]),undefined);assert.equal(follow(at({},{then:[['fix']]}),[0]),undefined);assert.equal(outcomes(at({},{then:undefined})),'')
  // Who makes things has one thing to do with an answer. It fixes it itself.
  const maker=at({review:undefined},{role:'Engineer'});assert.deepEqual([follow(maker,[0]),follow(maker,[1]),follow(maker),ways(maker).fix.label],['retry','next','retry',undefined]);assert.deepEqual(Object.keys(picks([{objectives:[maker]}]).q.ways),['retry','next'])
  assert.deepEqual([ways(at({},{team:['QA']})),ways({})],[{},{}]);assert.equal(ways(at({},{next:undefined})).next.label,'Finish the review')
  const two='1. Number?\n  - A: a\n  - B: b\n2. Name?\n  - A: a\n  - B: b',both=at({},{question:two,then:[['fix','next'],['retry','next']]});assert.deepEqual([[0,1],[1,1],[1,0]].map(x=>follow(both,x)),['fix','next','retry'])
  console.log('PASS the same rules for the page and Discord')
}
{
  const got=[],o=at(),say=(text,may=true,x=o)=>reply({text,may,post:{o:'o',key:'k',whole:true},board:()=>({projects:[{id:'p',objectives:[x]}]}),needs:()=>({key:'k'}),run:f=>f(),action:async a=>{got.push([a.then,a.text])}})
  assert.match(await say('answer A'),/Tool Installer fixes it, then QA checks again/);assert.match(await say('answer option b'),/QA does not check again/);assert.deepEqual(got.splice(0),[['fix','Option A: set 60'],['next','Option B: leave it']])
  assert.match(await say('answer B',false),/not approve/,'going on past a review is a decision');assert.match(await say('answer Make it 61'),/Nothing was sent yet[^]*answer fix: [^]*answer check: [^]*answer next: /);assert.deepEqual(got,[])
  await say('answer fix: Make it 61');await say('answer Check: again');assert.deepEqual(got.splice(0),[['fix','Make it 61'],['retry','again']]);assert.match(hint(o,true),/letter of an option[^]*answer fix: /)
  const names=done=>buttons(o,{},undefined,{may:true,done}).flatMap(x=>x.components).map(x=>x.label),open=Object.assign(['A: set 60'],{settled:true});assert.deepEqual(names(open),['Fix this','Check again','Next step: delete the old tools','Answer again']);assert.ok(names([]).includes('Next step: delete the old tools'))
  const hidden=buttons(o,{covered:'the question'},undefined,{may:true,done:open});assert.match(JSON.stringify(hidden),/Next step/);assert.doesNotMatch(JSON.stringify(hidden),/old tools/)
  await say('answer Blue',true,at({review:undefined},{role:'Engineer',then:undefined}));assert.deepEqual(got.splice(0),[['retry','Blue']],'who makes things goes on, as before')
  console.log('PASS answers from Discord in words')
}
