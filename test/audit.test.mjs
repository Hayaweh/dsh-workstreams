import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {zstdCompressSync} from 'node:zlib'
import {look,merge,gitFacts,auditor,recent,checks,trusted} from '../src/engine/audit.js'
import {seen,unpack} from '../src/engine/audit-scan.mjs'

const opus={provider:'anthropic',model:'opus',reasoningEffort:'high'},low={...opus,reasoningEffort:'low'},now=Date.now()
const run=(index,role,more={})=>({sid:'s'+index+role,index,role,at:now-9e5,endedAt:now-8e5,selection:opus,access:{sandbox:'workspace-write'},passed:true,reply:'WORK_DONE',saw:{at:now,models:['anthropic|opus|high'],access:['workspace-write']},...more})
const items=[{role:'Engineer',kind:'make',scope:'workspace edits',selection:opus},{role:'Reviewer',kind:'check',scope:'workspace edits',selection:opus}]
const goal=(more={})=>({id:'o1',key:'RC-1',goal:'Boat',state:'running',index:1,items,runs:[run(-1,'Orchestrator',{access:{sandbox:'read-only'},saw:{at:now,models:['anthropic|opus|high'],access:['read-only']}}),run(0,'Engineer')],history:[{at:now,state:'running'}],...more})
const p={id:'p',name:'Racer',pairs:true,objectives:[]},of=(o,git,q=p)=>look(q,o,git),texts=x=>x.facts.map(f=>f.state+' '+f.text)

{// What a log says: rights count from the first message on, and a tool that talks about a model is no proof
  const line=(type,data)=>JSON.stringify({type,seq:1,time:1,data}),head=c=>line('request/header',{header:{config:c,tools:[{name:'x',description:'{"config":{"model":"fake"}}'}]}})
  const log=[line('permission/preset',{preset:'workspace-write'}),line('permission/preset',{preset:'read-only'}),line('turn/start',{}),head({...low,provider:'workstreams-anthropic',maxTokens:5}),line('assistant/message',{text:'"type":"request/header" W:\\t\\tools\\nobody\\x'}),head(opus)].join('\n')+'\n'
  assert.deepEqual(seen(log),{models:['anthropic|opus|low','anthropic|opus|high'],access:['read-only']});assert.deepEqual(seen(log+line('permission/preset',{preset:'danger-full-access'})).access,['read-only','danger-full-access'])
  assert.deepEqual(seen(log+line('tool/call',{arguments:JSON.stringify({command:'& W:\\t\\tools\\comfyui\\start.cmd; & "$env:WORKSTREAMS_TOOLS\\blender-5.3.1\\blender.exe"; gci W:/t/tools/ffmpeg/bin'})})).tools.sort(),['blender-5.3.1','comfyui','ffmpeg'],'tools that a command names')
  const a=zstdCompressSync(Buffer.from(log)),b=zstdCompressSync(Buffer.from('more'));assert.equal(unpack(Buffer.concat([a,b])),log+'more');assert.equal(unpack(Buffer.concat([a,b.subarray(0,b.length-3)])),log,'the end is still being written')
}
{// Everything as set, and the reasons that are no findings
  let x=of(goal());assert.deepEqual(x.found,[]);assert.ok(texts(x).includes('ok Models as set, confirmed in both logs'));assert.ok(texts(x).includes('ok Rights as set'));assert.ok(!x.done.has('work'),'Git was not asked yet')
  x=of(goal({runs:[run(0,'Engineer',{instead:{...opus,model:'astra'}})]}));assert.deepEqual(x.found,[]);assert.ok(texts(x).includes('note Engineer ran on opus high, its fallback, because astra high could not start'))
  assert.ok(texts(of(goal(),undefined,{...p,pairs:false})).includes('note Not checked while building: switched off for this project'))
  x=of(goal({gates:{cuts:[1],off:'The reviewer could not go on.'}}));assert.deepEqual(x.found,[]);assert.ok(texts(x).some(t=>t.startsWith('note Checked while building until')))
  x=of(goal({gates:{cuts:[1,2],list:[{n:1,state:'findings'},{n:1,state:'passed'},{n:2,state:'passed'}]}}));assert.ok(texts(x).includes('ok Checked while building 3 times, once with something to fix'))
  assert.deepEqual(of(goal({runs:[run(0,'Engineer',{saw:undefined})]})).found,[],'no log, no finding');assert.deepEqual(of(goal({runs:[run(0,'Engineer',{void:true,access:{sandbox:'danger-full-access'}})]})).found,[])
}
{// Each kind of fault
  const one=(o,check,re)=>{const x=of(goal(o)).found;assert.equal(x.length,1,JSON.stringify(x));assert.equal(x[0].check,check);assert.match(x[0].expected+' | '+x[0].happened,re)}
  one({runs:[run(0,'Engineer',{selection:low,saw:{at:now,models:['anthropic|opus|low','anthropic|opus|high'],access:[]}})]},'models',/Engineer on opus low \| It was changed to opus high/)
  one({runs:[run(0,'Engineer',{saw:{at:now,models:[],access:['workspace-write','danger-full-access']}})]},'rights',/changes in its worktree \| Its session had full access/)
  {// The owner gives the role full access, and the plan is older: meant so. Another role, and a planner, are still told.
    const open=trusted({presets:[{roles:[{role:'QA ',scope:'full access'},{role:'Reviewer',scope:'read only'}]}],roles:[{role:'Helper',scope:'full access'}]}),qa={role:'QA',kind:'test',scope:'workspace edits',selection:opus},wide={access:{sandbox:'danger-full-access'},saw:{at:now,models:['anthropic|opus|high'],access:['danger-full-access']}};assert.deepEqual([...open],['qa','helper'])
    const g=goal({items:[items[0],qa],index:2,runs:[run(0,'Engineer'),run(1,'QA',{...wide,set:{scope:'workspace edits'}})]});assert.equal(look(p,g).found.length,1);const x=look(p,g,undefined,open);assert.deepEqual(x.found,[]);assert.ok(texts(x).some(t=>/^note QA had more rights than in the plan, as you set/.test(t)));g.runs.push(run(0,'Engineer',{...wide,sid:'e'}),run(-1,'Orchestrator',{...wide,sid:'o'}));assert.equal(look(p,g,undefined,open).found.length,2)}
  one({runs:[run(-1,'Orchestrator')]},'rights',/reading only/)
  one({checker:low},'reviews',/checked by opus low.*No plan reviewer ran/)
  one({gates:{cuts:[1,2]},runs:[run(0,'Engineer',{gates:true})]},'reviews',/2 parts checked while the work goes on.*without reporting a part/)
  one({runs:[run(0,'Engineer',{set:{scope:'workspace edits',self:true}})]},'reviews',/checks its own work/);assert.deepEqual(of(goal({runs:[run(0,'Engineer',{set:{scope:'workspace edits',self:true},nudges:[{at:1,why:'self'}]})]})).found,[])
  {const x=of(goal({runs:[run(0,'Engineer',{set:{scope:'workspace edits',self:true},regrouped:true})]}));assert.deepEqual(x.found,[],'another team took over');assert.ok(x.facts.some(f=>f.state==='note'&&/the team was changed/.test(f.text)))}
  {const x=of(goal({runs:[run(0,'Engineer',{set:{scope:'workspace edits',self:true},overruled:true})]}));assert.deepEqual(x.found,[],'the owner went on without the rest');assert.ok(x.facts.some(f=>f.state==='note'&&/you went on with the next role/.test(f.text)))}
  one({runs:[run(0,'Engineer',{set:{scope:'workspace edits',shelf:{at:'X:\\t\\tools',off:[{want:'Blender 5.3.1',has:'5.2'}]}}})]},'tools',/Blender 5\.3\.1 from the folder.*Engineer had 5\.2 on this PC/)
  assert.deepEqual(of(goal({runs:[run(0,'Engineer',{set:{scope:'workspace edits',shelf:{at:'X:\\t\\tools',off:[{want:'B',has:''}]}}}),run(0,'Engineer',{sid:'later',set:{scope:'workspace edits',shelf:{at:'X:\\t\\tools'}}})]})).found,[],'installed meanwhile')
  // The role can be changed in the team afterwards. What held when the session started counts.
  assert.deepEqual(of(goal({items:[{...items[0],scope:'read only'},items[1]],runs:[run(0,'Engineer',{set:{scope:'workspace edits'}})]})).found,[])
  const lost=r=>of(goal({runs:[run(0,'Engineer',{reply:r})]})).found[0];assert.equal(lost('[Files that this review wrote could not be taken over into the work]\n\nX').lost,'maybe');assert.deepEqual([lost('[Files that this review wrote could not be taken over into the work. They are in .scratch/keep/review-1.patch, for git apply.]\n\nX')].map(x=>[x.lost,/review-1\.patch/.test(x.happened)]),[['kept',true]])
}
{// Findings are kept, solved, seen, and come back
  const kept=[],o={id:'o1'},x=(happened='2 files',more)=>({found:[{id:'clean:o1:waste',check:'clean',expected:'E',happened,...more}],done:new Set(['clean'])}),none={found:[],done:new Set(['clean'])},at={p,o}
  assert.equal(merge(kept,at,x(),5),true);assert.equal(merge(kept,at,x(),6),false);assert.deepEqual([kept.length,kept[0].found,kept[0].project],[1,5,'p']);kept[0].seen=7
  merge(kept,at,x('1 file'));assert.equal(kept[0].seen,7,'less of it is no news');merge(kept,at,x('9 files'));assert.equal(kept[0].seen,undefined,'more of it is')
  assert.equal(merge(kept,at,{found:[],done:new Set()}),false,'not looked at is not solved');merge(kept,at,none,8);assert.equal(kept[0].gone,8);kept[0].seen=9;merge(kept,at,x('9 files'));assert.deepEqual([kept[0].gone,kept[0].seen],[undefined,undefined])
  merge(kept,{p,o:{id:'o2'}},none);assert.equal(kept[0].gone,undefined)
}
const root=realpathSync(mkdtempSync(join(realpathSync(tmpdir()),'workstreams-audit-'))),git=(...args)=>execFileSync('git',['-c','core.hooksPath=NUL','-c','core.autocrlf=false',...args],{cwd:root,stdio:['ignore','pipe','pipe']}).toString().trim()
try{
  git('init','-q','-b','main');for(const [k,v] of [['user.name','T'],['user.email','t@example.invalid'],['commit.gpgSign','false']])git('config',k,v)
  const put=(f,t)=>{mkdirSync(join(root,f,'..'),{recursive:true});writeFileSync(join(root,f),t)},save=m=>{git('add','-A','-f');git('commit','-qm',m);return git('rev-parse','HEAD')}
  put('node_modules/own.js','x');put('a.txt','a');const base=save('a');git('checkout','-qb','workstreams/RC-1');put('a.txt','b');const c1=save('b');put('.scratch/keep/x.log','l');put('node_modules/own.js','y');put('big.bin',Buffer.alloc(21*1024*1024,1));const c2=save('c')
  const q={...p,cwd:root},o=goal({tree:{base,head:c2,branch:'workstreams/RC-1'},runs:[run(0,'Engineer',{commit:c1}),run(1,'Reviewer',{commit:c2})]});q.objectives=[o]
  let g=await gitFacts(q,o);assert.deepEqual([g.commits,g.where,g.gone,g.waste,g.big.map(x=>x.file)],[2,'its branch',[],['.scratch/keep/x.log'],['big.bin']],'what the project had before is its own')
  let x=look(q,o,g);assert.deepEqual(x.found.map(y=>[y.check,y.lost]),[['clean','no'],['clean','no']]);assert.ok(texts(x).includes('ok Both commits are in its branch'))
  // A commit that fell out of the branch, and accepted work that the project does not have.
  git('reset','-q','--hard',c1);g=await gitFacts(q,o);assert.equal(g.gone.length,1);assert.match(g.gone[0].happened,/Git still has it/);git('reset','-q','--hard',c2)
  Object.assign(o,{state:'accepted',acceptedAt:now,merged:{into:'main',at:now}});g=await gitFacts(q,o);assert.match(g.gone[0].happened,/main does not contain it\. Its branch still has it/)
  git('checkout','-q','main');git('merge','-q','--no-ff','-m','m','workstreams/RC-1');git('branch','-q','-D','workstreams/RC-1');g=await gitFacts(q,o);assert.deepEqual([g.gone,g.where],[[],'main'],'a branch that was tidied away is no loss')
  if(process.platform==='win32'){// A new folder somewhere else, named in the report. What was there before is no finding.
    const spot=join(process.env.PUBLIC??'C:\\Users\\Public','workstreams-audit-'+process.pid);let may=true;try{mkdirSync(spot)}catch{may=false}
    if(may)try{const r=run(0,'Installer',{at:Date.now()-5000,endedAt:Date.now(),reply:`Put it into ${spot}\\x and C:\\Windows\\System32.\nWORK_DONE`,set:{scope:'full access',shelf:{at:'X:\\t\\tools'}}}),got=look(p,goal({runs:[r]})).found.filter(x=>x.check==='tools');assert.deepEqual(got.map(x=>[x.expected,x.happened]),[['New tools go into X:\\t\\tools',`Installer put something into ${spot}.`]]);const qa={...r,role:'QA'};assert.deepEqual(look(p,goal({items:[{role:'QA',kind:'test',scope:'full access',selection:opus}],runs:[qa]})).found.filter(x=>x.check==='tools'),[],'results of a test are no tools')}finally{rmSync(spot,{recursive:true,force:true})}
  }
  // It looks by itself: logs in groups, Git once per state, and the board is saved only for news.
  let saves=0,asked=[],db={projects:[q]};for(const r of o.runs)delete r.saw;const a=auditor({db:()=>db,save:()=>saves++,version:'1',scan:async l=>{asked.push(l);return {[l[0]]:{models:['anthropic|opus|high'],access:['workspace-write']}}}})
  await a.tick();assert.deepEqual([asked[0].length,saves,db.audit.found.length],[2,1,2]);assert.equal(o.runs.filter(r=>r.saw).length,1);await a.tick();assert.deepEqual([asked.length,saves],[1,1])
  let v=a.view();assert.deepEqual([v.rows.length,v.rows[0].objective,v.ran.looked],[1,'o1',1]);assert.equal(v.checks.length,checks.length);assert.equal(v.checks.find(c=>c.id==='clean').open,2)
  a.seen(db.audit.found.map(x=>x.id));assert.equal(a.view().checks.find(c=>c.id==='clean').open,0);a.seen([db.audit.found[0].id],false);assert.equal(db.audit.found.filter(x=>x.seen).length,1)
  assert.equal(recent(q,{...o,acceptedAt:now-8*864e5}),false);q.objectives=[];await a.tick();assert.deepEqual(db.audit.found,[],'deleted work leaves nothing behind');a.close();asked=[];q.objectives=[goal({runs:[run(0,'Engineer',{saw:undefined})]})];await a.tick();assert.equal(asked.length,0)
}finally{rmSync(root,{recursive:true,force:true})}
console.log('PASS the audit')
