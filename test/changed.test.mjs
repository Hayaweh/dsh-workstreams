import assert from 'node:assert/strict'
import {changes,writer} from '../src/changed.js'

// The save and the page share one text per objective.
const o=(id,more={})=>({id,goal:'Goal "'+id+'"\n\u2028 åäö',runs:[{sid:'s'+id,reply:'x'.repeat(50)}],...more}),db={rev:1,projects:[{id:'p',objectives:[o('a'),o('b')],name:'After'},{id:'q',objectives:[]}],limit:4,gone:undefined}
const w=writer();assert.equal(w.of(db.projects[0].objectives[0]),undefined)
assert.deepEqual(JSON.parse(w.all(db)),JSON.parse(JSON.stringify(db)));assert.match(w.all(db),/^\{"rev":1/,'rev stays in front');assert.deepEqual(JSON.parse(w.all({rev:1,projects:[]})),{rev:1,projects:[]})
const [a,b]=db.projects[0].objectives;assert.equal(w.of(a),JSON.stringify(a))
console.log('PASS a board is saved whole')

let asked=0;const since=changes(x=>{asked++;return w.of(x)}),get=(have,calm)=>JSON.parse(since(db,have,calm))
let r=get();assert.deepEqual(Object.keys(r.changed.objectives),['a','b']);assert.deepEqual(r.changed.objectives.a,a);assert.equal(asked,2);assert.deepEqual(r.projects[0].objectives,['a','b'])
assert.deepEqual(get(r.tag,true),{same:true})
b.goal='New';db.rev++;w.all(db);r=get(r.tag,true);assert.deepEqual(Object.keys(r.changed.objectives),['b']);assert.equal(r.changed.objectives.b.goal,'New')
// What a session does right now is not saved each time, and still seen
a.live={sid:'s'};db.rev++;w.all(db);r=get(r.tag,true);assert.deepEqual(Object.keys(r.changed.objectives),['a']);a.live.step=2;r=get(r.tag,true);assert.equal(r.changed.objectives.a.live.step,2);assert.deepEqual(get(r.tag,true),{same:true})
delete a.live;r=get(r.tag,true);assert.equal(r.changed.objectives.a.live,undefined,'not the text from before')
assert.equal(get('other.1').changed.since,0);db.projects[0].objectives.pop();db.rev++;w.all(db);r=get(r.tag,true);assert.deepEqual([r.projects[0].objectives,Object.keys(r.changed.objectives)],[['a'],[]])
// Without saved texts, as right after a start
const plain=changes();assert.deepEqual(JSON.parse(plain(db)).changed.objectives.a,a)
console.log('PASS the page gets what changed')
