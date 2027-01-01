import assert from 'node:assert/strict'
import {engine,spares,roster} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// A role goes on with its first fallback model that has quota, and waits only when none has.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-fallback-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90,kimi:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'kimi'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',kimi:'k3',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,mode:'workspace-write',log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:'ask'});return {sessionId}},
    resolveAgent:async()=>({}),cancel:async()=>{},
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:[],queue:[]}),
    prompt:async a=>{const s=S(a.sessionId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
    events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:[]},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
  }}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd);const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const roles=o=>get(o).items.map(x=>x.role+(x.round>1?x.round:'')),auto=x=>act('auto',null,{start:false,plans:false,teams:false,results:false,gaps:false,at:3,...x}),minute=async()=>{for(let i=0;i<3;i++){ahead+=31000;await app.tick()}},pass=async(o,f)=>{if(f)put(o,f);await turn(o,'Built\nWORK_DONE');await turn(o,'Good\nWORK_DONE')}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair})
  const kimi={provider:'kimi',model:'k3'},on=o=>get(o).live?.selection.model,role=(name,scope,selection,...fallbacks)=>({...make(name,scope,selection,{task:name}),...(fallbacks.length?{fallbacks}:{})})
  const ready=async(goal,items,preset='')=>{await act('plan',null,{goal,selection:gpt});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items,preset});await ticks();return id}
  // The list: without the role's own model, each model once, and nothing that is no model
  assert.deepEqual(spares([claude,gpt,{...gpt,reasoningEffort:'high'},kimi],claude),[gpt,kimi]);assert.deepEqual(spares(undefined,claude),[]);assert.throws(()=>spares('x'),/fallback/);assert.throws(()=>spares([{model:'x'}]),/Enter/)
  assert.deepEqual(roster([{role:'A',mandate:'B',selection:claude,fallbacks:[]}])[0].fallbacks,undefined);assert.equal(spares(Array.from({length:40},(_,i)=>({provider:'p',model:'m'+i})),claude).length,40)

  // Its own model while that has quota, the first fallback that has some, and its own again afterwards
  const both=[role('Engineer','workspace edits',claude,gpt,kimi),role('Reviewer','read only',claude,gpt,kimi),role('QA','read only',claude,gpt,kimi)],a=await ready('Alpha',both,'Spare team');assert.equal(on(a),'opus');assert.equal(get(a).live.instead,undefined)
  assert.deepEqual(app.db.presets.find(x=>x.name==='Spare team').roles[0].fallbacks,[gpt,kimi],'saved with the team')
  left.anthropic=5;left.openai=3;put(a,'a.txt');await turn(a,'Built\nWORK_DONE');assert.deepEqual([get(a).live.role,on(a),get(a).live.instead],['Reviewer','k3',claude]);assert.equal(S(get(a).live.sid).model.model,'k3');assert.deepEqual(get(a).items[1].selection,claude,'the role keeps its own model')
  left.anthropic=90;await turn(a,'Good\nWORK_DONE');assert.deepEqual([get(a).live.role,on(a),get(a).live.instead],['QA','opus',undefined]);await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'verification')
  console.log('PASS the first fallback model with quota takes over, for one session')

  // None has quota: it waits, and starts with whichever has some first
  left.anthropic=left.openai=left.kimi=3;left.openai=90;const items=[role('Engineer','workspace edits',claude,kimi)],b=await ready('Beta',items);assert.equal(get(b).state,'queued');assert.match(get(b).note,/^Waiting for quota: .*Its fallback model cannot start either\.$/);assert.ok(get(b).thirst)
  // Another model while it waits: only what is new needs quota
  await act('remodel',b,{steps:[{id:b,index:0,role:'Engineer',selection:claude,fallbacks:[kimi,gpt]}]});assert.deepEqual(get(b).items[0].fallbacks,[kimi,gpt]);assert.match(get(b).history.at(-1).note,/Engineer uses opus, then k3, then astra/);await ticks();assert.equal(on(b),'astra')
  await assert.rejects(act('remodel',b,{steps:[{id:b,index:0,role:'Engineer',selection:claude}]}),/./);put(b,'b.txt');await turn(b,'Built\nWORK_DONE');assert.equal(get(b).state,'verification')
  // What is kept for reviews counts too: builders move on, reviewers do not
  Object.assign(left,{anthropic:30,openai:90,kimi:90});await app.action({op:'settings',reserve:{key:'anthropic',keep:40}});const c=await ready('Gamma',both);assert.equal(on(c),'astra');put(c,'c.txt');await turn(c,'Built\nWORK_DONE');assert.equal(on(c),'opus');await app.action({op:'settings',reserve:{key:'anthropic',keep:0}})
  // Cut off in the middle: the same session waits, because only it knows what it did
  left.anthropic=3;{const s=S(get(c).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text:'Step'},{type:'tool-call',id:'c'}]}});log(s,'turn/end',{reason:{kind:'error',error:{message:'Too much',code:'QUOTA'}}});s.running=false}
  await ticks();assert.ok(get(c).dry);assert.equal(on(c),'opus');await act('cancel',c);assert.equal(get(c).state,'blocked')
  // Continue works with its own model out, and does not change the role
  await act('resume',c,{selection:claude});await ticks();assert.equal(on(c),'astra');assert.deepEqual(get(c).items[1].selection,claude);await act('cancel',c);await ticks();if(get(c).live){S(get(c).live.sid).running=false;log(S(get(c).live.sid),'turn/end',{reason:{kind:'aborted',reason:{kind:'user'}}});await ticks()}
  await act('resume',c,{selection:gpt});await ticks();assert.deepEqual(get(c).items[1].selection,claude,'the fallback that would start anyway');left.anthropic=90;await turn(c,'Good\nWORK_DONE');assert.equal(on(c),'opus')
  // No model of a step can come back by itself: that is for the owner, not a wait for quota. It goes on with another model, or once the provider is on again
  const wants=async(goal,item)=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:[item],preset:''});await ticks();return id}
  await app.action({op:'settings',providers:null});left.anthropic=90;left.openai=left.kimi=3
  const g1=await wants('No way',role('Engineer','workspace edits',gpt,kimi)),g2=await wants('Another way',role('Engineer','workspace edits',gpt));assert.ok(get(g1).thirst);assert.ok(!get(g1).lacks)
  await app.action({op:'settings',providers:['anthropic']});left.openai=left.kimi=90;ahead+=60000;await ticks()
  for(const id of [g1,g2]){assert.equal(get(id).state,'queued');assert.match(get(id).note,/astra cannot be used, because its provider is switched off/);assert.ok(get(id).lacks);assert.ok(!get(id).thirst)}
  await act('remodel',g2,{steps:[{id:g2,index:0,role:'Engineer',selection:claude,fallbacks:[]}]});await ticks();assert.equal(get(g2).state,'running');assert.ok(!get(g2).lacks);await turn(g2,'Done\nWORK_DONE')
  await app.action({op:'settings',providers:null});ahead+=60000;await ticks();assert.ok(!get(g1).lacks);assert.equal(get(g1).state,'running')
  console.log('PASS waiting, reserves, sessions that were cut off and continuing')

  // A reading that is missing for a moment changes nothing. After five minutes it does
  delete left.anthropic;await app.action({op:'savePreset',name:'Trio',roles:both.map(({task,...x})=>x)});await act('approve',(await (async()=>{await act('plan',null,{goal:'Delta',selection:gpt});const {id}=by('Delta');await ticks();await turn(id,JSON.stringify({team:'Trio',tasks:['build','check','test']}));return get(id)})()).id,{items:by('Delta').items,preset:''})
  assert.throws(()=>roster([{role:'A',mandate:'B',selection:claude}],[{...gpt,efforts:[]}]),/eligible/);assert.throws(()=>roster([{role:'A',mandate:'B',selection:claude,fallbacks:[kimi]}],[{...gpt,efforts:[]}]),/eligible/)
  const d=by('Delta').id;assert.deepEqual(get(d).items[0].fallbacks,[gpt,kimi],'a plan takes them from the library');await ticks(2);assert.equal(get(d).state,'queued');await ticks(10);assert.equal(on(d),'astra')
  app.close();open();await ticks();assert.equal(on(d),'astra','kept over a restart')
  console.log('PASS missing readings, the library and a restart')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}