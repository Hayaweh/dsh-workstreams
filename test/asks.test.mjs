import assert from 'node:assert/strict'
import {action,asks} from '../src/engine/asks.js'
import {scratch} from '../src/engine/isolation.js'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync,utimesSync,symlinkSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const open=new Map(),a=asks({open,live:sid=>sid==='s1'?{role:'QA'}:undefined}),agent={id:'s1'},later=()=>new Promise(r=>setTimeout(r))
// next stands for DSH's own card: it closes when its signal ends.
const ask=(kind,request)=>{const own=new AbortController(),r={agent,signal:own.signal,...request};let card;const got=a[kind](r,()=>new Promise((res,rej)=>{card={answer:res,signal:r.signal};r.signal.addEventListener('abort',()=>rej(r.signal.reason))}));return {got,own,get card(){return card},id:[...open.keys()].at(-1)}}
const questions=[{id:'a',question:'Which?',options:[{label:'Red',description:'warm'},{label:'Blue'}]},{id:'b',question:'Sizes?',multiSelect:true,options:[{label:'S'},{label:'M'}]},{id:'c',question:'Why?'}]

// --- A question
let q=ask('question',{questions});assert.equal(q.card.signal.aborted,false);const [shown]=a.list();assert.deepEqual([shown.sid,shown.role,shown.questions,'answer' in shown],['s1','QA',questions,false]);JSON.stringify(shown)
const say=answers=>a.settle({prompt:q.id,answers});for(const bad of [undefined,[],[{id:'a',selected:['Green']},{id:'b',selected:['S']},{id:'c',custom:'x'}],[{id:'a',selected:['Red','Blue']},{id:'b',selected:['S']},{id:'c',custom:'x'}],[{id:'a',selected:['Red']},{id:'b',selected:['S']},{id:'c',custom:' '}]])assert.throws(()=>say(bad),RangeError)
assert.equal(open.size,1,'nothing was answered yet');say([{id:'a',selected:['Red'],custom:'Green'},{id:'b',selected:['S','M'],custom:'XL'},{id:'c',custom:' because '}])
assert.deepEqual(await q.got,{answers:[{id:'a',selected:[],custom:'Green'},{id:'b',selected:['S','M'],custom:'XL'},{id:'c',selected:[],custom:'because'}]});assert.equal(q.card.signal.aborted,true,'the card in the session closes');assert.throws(()=>say([]),/already answered/)
// Answered in the session, stopped, and a session that is none of ours
q=ask('question',{questions});q.card.answer('there');assert.equal(await q.got,'there');assert.equal(open.size,0);q=ask('question',{questions});q.own.abort(Error('stopped'));await assert.rejects(q.got,/stopped/);assert.equal(open.size,0)
const passed={};assert.equal(a.question({agent:{id:'other'},questions},()=>passed),passed);assert.equal(a.permission({toolName:'x'},()=>passed),passed);assert.equal(open.size,0)
// Asked with an intent: only its own options count
q=ask('question',{questions:[{id:'p',question:'Use it?',detail:'All of it',intent:{kind:'approval'},options:[{label:'Yes'},{label:'No'}]}]});assert.equal(a.list()[0].guarded,true);assert.throws(()=>a.settle({prompt:q.id,answers:[{id:'p',custom:'sure'}]}),RangeError);a.settle({prompt:q.id,answers:[{id:'p',selected:['No']}]});assert.deepEqual((await q.got).answers[0].selected,['No'])
// Files go along as paths, because an answer can only be text
{
  const handed=[],b=asks({open,live:()=>({role:'QA'}),hand:(sid,list)=>{if(list[0].id==='gone')throw new RangeError('Attach it again');handed.push([sid,...list.map(x=>x.id)]);return list.map(x=>({path:'D:/f/'+x.id+'/a.png',size:'4 KB'}))}}),f=id=>[{id}]
  let own=new AbortController(),got=b.question({agent,signal:own.signal,questions},()=>new Promise(()=>{})),id=[...open.keys()].at(-1)
  assert.throws(()=>b.settle({prompt:id,answers:[{id:'a',selected:['Red'],files:f('gone')},{id:'b',selected:['S']},{id:'c',custom:'x'}]}),/Attach it again/);assert.equal(open.size,1,'a missing file does not answer it')
  b.settle({prompt:id,answers:[{id:'a',selected:['Red'],files:f('1')},{id:'b',selected:['S','M'],files:f('2')},{id:'c',files:f('3')}]});const {answers}=await got
  assert.deepEqual(answers.map(x=>Object.keys(x).join()),Array(3).fill('id,selected,custom'));assert.match(answers[0].custom,/^Red\n\nFiles from the owner[^]*\n- D:\/f\/1\/a\.png \(4 KB\)$/);assert.deepEqual(answers[0].selected,[]);assert.deepEqual(answers[1].selected,['S','M']);assert.match(answers[1].custom,/^Files from the owner/);assert.match(answers[2].custom,/^See the attached files\./);assert.deepEqual(handed,[['s1','1'],['s1','2'],['s1','3']])
  got=b.question({agent,signal:own.signal,questions:[{id:'p',question:'Go?',intent:{kind:'approval'},options:[{label:'Yes'}]}]},()=>new Promise(()=>{}));id=[...open.keys()].at(-1);assert.throws(()=>b.settle({prompt:id,answers:[{id:'p',selected:['Yes'],files:f('1')}]}),/takes no files/);b.settle({prompt:id,answers:[{id:'p',selected:['Yes']}]});await got
}
console.log('PASS questions of a session')

// --- Permission for one action, shown in full
const args={command:'git push',description:'Push it',justification:'It has to go out',sandbox_permissions:'danger-full-access',workdir:'C:/x'};a.saw({agent,callId:'c1',name:'pwsh',arguments:args});a.saw({agent:{id:'other'},callId:'c2',name:'pwsh',arguments:args})
q=ask('permission',{toolName:'pwsh',callId:'c1',reason:'escalate'});let p=a.list()[0];assert.equal(p.guarded,true);assert.deepEqual(p.permission,{reason:'escalate',tool:'pwsh',command:{text:'git push'},details:{text:'workdir: C:/x'},about:'Push it',why:'It has to go out',rights:'danger-full-access'})
assert.throws(()=>a.settle({prompt:q.id}),RangeError);assert.throws(()=>a.settle({prompt:q.id,allow:'yes'}),RangeError);a.settle({prompt:q.id,allow:true});assert.equal(await q.got,'allowed-once');assert.equal(q.card.signal.aborted,true)
q=ask('permission',{toolName:'pwsh',callId:'c1'});a.settle({prompt:q.id,allow:false});assert.equal(await q.got,'rejected')
q=ask('permission',{toolName:'pwsh',callId:'c2'});assert.ok(!a.list()[0].permission.command,'unknown, and the page says so');q.card.answer('rejected');await q.got
{
  const dir=mkdtempSync(join(tmpdir(),'workstreams-scratch-')),git=(...x)=>execFileSync('git',['-C',dir,...x],{encoding:'utf8'}).trim(),at=join(dir,'.scratch')
  try{
    git('init','-q');assert.equal(await scratch(join(dir,'gone')),false);assert.equal(await scratch(dir),true);assert.equal(git('status','--porcelain','--untracked-files=all'),'')
    mkdirSync(join(at,'copy','target'),{recursive:true});writeFileSync(join(at,'copy','target','a.o'),'x');rmSync(join(at,'.gitignore'));assert.equal(await scratch(dir),true);assert.ok(!existsSync(join(at,'copy')));assert.equal(git('status','--porcelain','--untracked-files=all'),'','hidden again')
    for(let i=0;i<100&&readdirSync(at).length>1;i++)await new Promise(r=>setTimeout(r,20));assert.deepEqual(readdirSync(at),['.gitignore','keep'])
    // What later steps need stays, up to a limit: then the oldest files go
    const keep=join(at,'keep');mkdirSync(join(keep,'run'));writeFileSync(join(keep,'run','new.log'),'12345');writeFileSync(join(keep,'old.log'),'12345');utimesSync(join(keep,'old.log'),1,1);writeFileSync(join(at,'gone.log'),'x')
    assert.equal(await scratch(dir),true);assert.ok(!existsSync(join(at,'gone.log')));assert.deepEqual(readdirSync(keep).sort(),['old.log','run']);assert.equal(readFileSync(join(keep,'run','new.log'),'utf8'),'12345');assert.equal(git('status','--porcelain','--untracked-files=all'),'')
    assert.equal(await scratch(dir,7),true);assert.deepEqual(readdirSync(keep),['run'])
    // A link in its place is cleared, and what it points to is left alone
    {const far=join(dir,'far');mkdirSync(far);writeFileSync(join(far,'a.txt'),'a');rmSync(keep,{recursive:true});symlinkSync(far,keep,'junction');assert.equal(await scratch(dir,0),true);assert.ok(lstatSync(keep).isDirectory()&&!readdirSync(keep).length);await new Promise(r=>setTimeout(r,200));assert.equal(readFileSync(join(far,'a.txt'),'utf8'),'a');rmSync(far,{recursive:true})}
    rmSync(join(at,'.gitignore'));writeFileSync(join(at,'mine.txt'),'x');git('add','-f','.scratch/mine.txt');assert.equal(await scratch(dir),false);assert.equal(readFileSync(join(at,'mine.txt'),'utf8'),'x');assert.ok(!existsSync(join(at,'.gitignore')))
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
}
// A read-only role may build and test in its own worktree without a question. Nothing else
{
  const open=new Map(),steps={r:{role:'Reviewer',access:{sandbox:'read-only'}},q:{role:'QA',access:{sandbox:'workspace-write'}},l:{role:'Lead'}},a=asks({open,live:s=>steps[s]});let n=0
  const go=(s,rights,reason)=>{const agent={id:s},callId='h'+ ++n;a.saw({agent,callId,name:'pwsh',arguments:{command:'cargo test',justification:'To test',sandbox_permissions:rights}});const own=new AbortController();return a.permission({agent,toolName:'pwsh',callId,reason:reason??'escalate sandbox to '+rights+': To test',signal:own.signal},()=>new Promise(()=>{}))}
  assert.equal(await go('r','workspace-write'),'allowed-once');assert.equal(open.size,0)
  for(const x of [['r','danger-full-access'],['r','workspace-write','escalate sandbox to danger-full-access: To test'],['r','workspace-write','escalate sandbox to workspace-write on Server in /x: To test'],['r','workspace-write','Push it?'],['q','workspace-write'],['l','workspace-write']]){go(...x);assert.equal(open.size,1,x.join());open.clear()}
}
// A long one comes in two steps: the start with the board, and all of it when the page asks
a.saw({agent,callId:'c3',name:'pwsh',arguments:{command:'x'.repeat(300000)}});q=ask('permission',{toolName:'pwsh',callId:'c3'});p=a.list()[0].permission;assert.equal(p.command.cut,true);assert.equal(p.command.text.length,20000);assert.equal(a.text(q.id).command.length,300000);a.settle({prompt:q.id,allow:false});await q.got;assert.throws(()=>a.text(q.id),/already answered/)
assert.equal(action('Write',{file_path:'a',content:'b'}).details,'file_path: a\ncontent: b')
// It survives a reload of the plugin
const one=asks({live:()=>({role:'QA'})}),r={agent,questions:[questions[2]]},got=one.question(r,()=>new Promise((_,no)=>r.signal.addEventListener('abort',()=>no(Error('closed')))));const two=asks({live:()=>({role:'QA'})});assert.equal(two.list().length,1);two.settle({prompt:two.list()[0].id,answers:[{id:'c',custom:'yes'}]});assert.equal((await got).answers[0].custom,'yes');await later();assert.equal(two.list().length,0)
console.log('PASS permission requests, and a reload in between')
// --- Over a restart: saved in short, offered again with the same ID, and answered to the engine. Only an answer counts as one
{
  const open=new Map(),over=[],a=asks({open,live:()=>({role:'QA'}),over:(...x)=>over.push(x)}),ask1=(kind,request)=>{const own=new AbortController();let card;const got=a[kind]({agent,signal:own.signal,...request},()=>new Promise((res,rej)=>{card=res;own.signal.addEventListener('abort',()=>rej(own.signal.reason))}));return {got,own,answer:v=>card(v),id:[...open.keys()].at(-1)}}
  let q=ask1('question',{questions}),p=ask1('permission',{toolName:'pwsh',reason:'x'.repeat(900)});assert.deepEqual(a.of('s1').map(({at,...x})=>x),[{id:q.id,questions},{id:p.id,guarded:true,permission:{tool:'pwsh'}}]);assert.deepEqual(a.of('s2'),[]);JSON.stringify(a.of('s1'))
  const none=ask1('question',{questions});none.answer(undefined);await none.got;assert.deepEqual(over,[],'closed without an answer')
  q.answer({answers:[]});await q.got;p.own.abort(Error('DSH stops'));await assert.rejects(p.got);assert.deepEqual(over,[['s1',q.id]]);q=ask1('question',{questions:[questions[2]]});a.settle({prompt:q.id,answers:[{id:'c',custom:'x'}]});await q.got;assert.equal(over.length,2)
  const done=[],x={id:'old',at:1,questions:[questions[0]]};a.restore('s1','QA',x,v=>done.push(v));a.restore('s1','QA',x,()=>assert.fail());assert.equal(a.list()[0].kept,true);assert.deepEqual(a.of('s1'),[],'it is saved already')
  const b=asks({open,live:()=>undefined});assert.equal(open.size,0,'the next copy of the plugin brings it back itself');b.restore('s1','QA',x,v=>done.push(v));assert.throws(()=>b.settle({prompt:'old',answers:[{id:'a',selected:['Green']}]}),RangeError);b.settle({prompt:'old',answers:[{id:'a',selected:['Red']}]});assert.deepEqual(done,[{answers:[{id:'a',selected:['Red']}]}]);assert.equal(open.size,0);b.restore('s1','QA',x,()=>{});b.drop('old');assert.equal(open.size,0)
}
console.log('PASS questions over a restart')