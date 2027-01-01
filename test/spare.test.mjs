import assert from 'node:assert/strict'
import {spared,trimmer} from '../src/guards/spare.js'

// Sessions of objectives start without the tools that they may not use. Others, and those that run already, keep theirs.
const denied=[],agent=id=>({session:{id},ctx:{tools:{restrict:x=>{denied.push([id,...x.deny]);return ()=>denied.push('back')}}}}),list=['a','b','old'].map(agent),on={},work=new Set(['a','old'])
const ctx={on:(n,f)=>{on[n]=f;return ()=>{delete on[n]}},tools:{getAll:()=>['subagent','pwsh','read','plugin_manager'].map(name=>({name}))},agents:{get:id=>list.find(x=>x.session.id===id)}},t=trimmer(ctx,{of:id=>work.has(id)})
assert.deepEqual(denied,[],'an open session keeps its list');t.start('a');t.start('a');t.start('b');t.start('gone');assert.deepEqual(denied,[['a','subagent','plugin_manager']])
on['agent/created']({agent:list[2]});assert.equal(denied.length,2,'opened again after a restart');t.close();assert.equal(denied.length,2,'nothing is given back during an update');assert.deepEqual(on,{})
const next=trimmer(ctx,{of:()=>true});next.start('a');assert.equal(denied.length,2,'the next copy of the plugin knows it');next.close()
for(const x of ['pwsh','read','edit','grep','skill','job_output','wait_agent','ask_user_question','test_slot','gate_ready','timeline_tasks'])assert.ok(!spared.includes(x),x)
console.log('PASS sessions start without tools that they may not use')
