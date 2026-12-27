// Which reviews run again after a round of changes or a merge, and on which model.
import assert from 'node:assert/strict'
import {again} from '../src/engine/core.js'
const deaf={provider:'one',model:'deaf'},hears={provider:'two',model:'hears'},step=(role,selection,task,more={})=>({role,mandate:'',scope:'read only',tools:'',task,selection,instance:1,instances:1,...more})
const build=(more={})=>step('Designer',deaf,'Build',{scope:'workspace edits',...more}),merge=(more={})=>step('Integrator',deaf,'Merge',{scope:'workspace edits',merge:{id:'m'},...more})
const said=(list,...rest)=>again(list,...rest).map(x=>`${x.role} ${x.selection.model} ${x.task}`),asked={result:'regrouped'}
assert.deepEqual(said([step('Listener',hears,'Full'),step('Reviewer',deaf,'Code')],2),['Listener hears Full','Reviewer deaf Code'],'as before without another team')
// A round of changes: the step that could not do it does not come back
assert.deepEqual(said([step('Listener',deaf,'Full',asked),step('Listener',hears,'Full, with ears'),step('Reviewer',deaf,'Code')],3),['Listener hears Full, with ears','Reviewer deaf Code'])
assert.equal(again([step('Listener',deaf,'Full',asked),step('Listener',hears,'New',{result:'returned'})],3)[0].result,undefined);assert.equal(again([step('Listener',hears,'New')],3)[0].round,3)
// After a merge: the wording from before the new team does not come back either, nor its model
const work=[build(),step('Listener',hears,'First',{result:'returned'}),build({round:2}),step('Listener',deaf,'First',{round:2,...asked}),build(),step('Listener',hears,'Second'),step('Reviewer',deaf,'Code')]
assert.deepEqual(said(work,undefined,true),['Listener hears Second','Reviewer deaf Code'])
assert.deepEqual(said([...work,merge(),step('Listener',deaf,'First',{recheck:true,...asked}),step('Listener',hears,'Short'),step('Reviewer',deaf,'Short code')],undefined,true),['Listener hears Second','Reviewer deaf Code'],'nor a copy that came back before')
// A new team that only has a fix looked at does not replace the full reviews
assert.deepEqual(said([build(),step('Reviewer',deaf,'Code'),step('QA',deaf,'Test',asked),step('Smoke tester',deaf,'Smoke')],undefined,true),['Reviewer deaf Code','QA deaf Test','Smoke tester deaf Smoke'])
// A team for one merge only: next time the usual reviews again, but on the model that worked
const once=[build(),step('Listener',deaf,'Full'),step('Reviewer',deaf,'Code'),merge(),step('Listener',deaf,'Full',{recheck:true,...asked}),step('Listener',hears,'Short, after the merge with A-1'),step('Reviewer',deaf,'Short code')]
assert.deepEqual(said(once,undefined,true),['Listener hears Full','Reviewer deaf Code'])
assert.deepEqual(said([...once,merge(),step('Listener',hears,'Full',{recheck:true})],undefined,true),['Listener hears Full','Reviewer deaf Code'],'and the time after that')
// Changes after such a check: its own reviews run again
assert.deepEqual(said(once.slice(4),2),['Listener hears Short, after the merge with A-1','Reviewer deaf Short code'])
assert.deepEqual(said([...once,merge({round:2}),step('Listener',hears,'Short, after the merge with A-1',{round:2})],undefined,true),['Listener hears Full','Reviewer deaf Code'],'and still count for that merge only')
assert.deepEqual(said([build(),step('QA',deaf,'All',asked),build(),step('QA',deaf,'Only the fix')],undefined,true),['QA deaf All','QA deaf Only the fix'])
// Two of one role stay two, and only the one that could not do it moves
assert.deepEqual(said([build(),step('Listener',deaf,'A'),step('Listener',hears,'B'),merge(),step('Listener',deaf,'A',{recheck:true,...asked}),step('Listener',hears,'Short')],undefined,true),['Listener hears A','Listener hears B'])
assert.deepEqual(said([build(),step('Listener',{provider:'three',model:'other'},'C'),...once.slice(1)],undefined,true),['Listener other C','Listener hears Full','Reviewer deaf Code'])
console.log('ok')