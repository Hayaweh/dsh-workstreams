import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Who goes on first when there is quota again: what waited for it, in the order in which the work began.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-order-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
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
  // A step is half a minute. While a session waits for quota it is made of short looks: after a long gap, every one would be due at once
  const ticks=async(k=5)=>{for(let i=0;i<k;i++)for(let n=P().objectives.some(o=>o.dry)?10:1,j=n;j--;){ahead+=31000/n;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const roles=o=>get(o).items.map(x=>x.role+(x.round>1?x.round:'')),auto=x=>act('auto',null,{start:false,plans:false,teams:false,results:false,gaps:false,at:3,...x}),minute=async()=>{for(let i=0;i<3;i++){ahead+=31000;await app.tick()}},pass=async(o,f)=>{if(f)put(o,f);await turn(o,'Built\nWORK_DONE');await turn(o,'Good\nWORK_DONE')}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair})
  const sid=o=>get(o).live?.sid,limit=n=>app.action({op:'settings',limit:n}),since=k=>started.slice(k).map(x=>x[0])
  const cut=async o=>{const s=S(sid(o));log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text:'Step'},{type:'tool-call',id:'c'}]}});log(s,'turn/end',{reason:{kind:'error',error:{message:'Too much',code:'QUOTA'}}});s.running=false;await ticks()}
  const line=()=>P().objectives.filter(o=>o.state==='queued'&&!o.live).sort((x,y)=>x.queuedAt-y.queuedAt).map(o=>o.goal),steps=(...models)=>models.map((m,i)=>make('Engineer','workspace edits',m,{task:'step '+i}))
  const ready=async(goal,items)=>{await act('plan',null,{goal,selection:gpt});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items,preset:''});await ticks();return id}

  // Three sessions are cut off, the newest first. The board lists the newest first too
  const a=await begin('Alpha'),b=await begin('Beta'),c=await begin('Gamma'),[sa,sb,sc]=[a,b,c].map(sid);left.anthropic=3
  for(const o of [c,a,b])await cut(o);assert.ok([a,b,c].every(o=>get(o).dry?.low));const d=await ready('Delta',steps(claude));assert.equal(get(d).state,'queued');assert.match(get(d).note,/Waiting for quota/)
  let k=started.length;await ticks(3);assert.equal(started.length,k,'no quota, nothing starts');left.anthropic=90;await ticks(4);assert.deepEqual(since(k).slice(0,3),[sa,sb,sc],'who began first goes first');assert.equal(since(k).length,4,'then the new one');assert.equal(sid(d),since(k)[3])
  // The same with one place at a time
  left.anthropic=3;for(const o of [d,c,b,a])await cut(o);const sd=sid(d);await limit(1);k=started.length;left.anthropic=90;await ticks(4);assert.deepEqual(since(k),[sa]);assert.ok(get(b).dry.ready&&get(d).dry.ready)
  put(a,'a1.txt');await turn(a,'Built\nWORK_DONE');await ticks(2);assert.deepEqual(since(k),[sa,sb],'before the next step of the one that went on');assert.equal(get(a).state,'queued')
  put(b,'b1.txt');await turn(b,'Built\nWORK_DONE');await ticks(1);put(c,'c1.txt');await turn(c,'Built\nWORK_DONE');await ticks(2);assert.deepEqual(since(k),[sa,sb,sc,sd])
  await limit(10);await ticks();for(const o of [a,b,c,d])while(get(o).live){if(o===d)put(d,'d1.txt');await turn(o,'Good\nWORK_DONE')}
  console.log('PASS sessions go on in the order in which their work began')

  // Refused although the reading shows quota: a pause. A reset ends the pause at once
  const e=await begin('Epsilon'),se=sid(e);left.anthropic=40;for(let i=0;i<3;i++){await cut(e);while(get(e).dry)await ticks(1)}
  await cut(e);assert.ok(get(e).dry.next>Date.now()+1500000);k=started.length;await ticks(3);assert.equal(started.length,k);left.anthropic=100;const f=await ready('Zeta',steps(claude));k=started.findIndex((x,i)=>i>=k&&x[0]===se);assert.ok(k>0,'it goes on without the rest of the pause');assert.ok(started.findIndex(x=>x[0]===sid(f))>k,'and before new work')
  put(e,'e.txt');await turn(e,'Built\nWORK_DONE');await turn(e,'Good\nWORK_DONE');put(f,'f.txt');await turn(f,'Built\nWORK_DONE')
  console.log('PASS a reset is noticed during a pause')

  // The queue: what waits for quota moves to the top, the work that began first at the very top
  const w=await ready('Old work',steps(gpt,claude)),m=await ready('Other model',steps(gpt,gpt));left.anthropic=3
  const n1=await ready('New one',steps(claude)),n2=await ready('New two',steps(claude));put(m,'m.txt');await limit(2);await ticks();assert.equal(app.db.projects[0].objectives.filter(o=>o.live).length,2);assert.match(get(n1).note,/^Waiting for quota: Claude has 3% left/,'said also while all places are taken');put(w,'w.txt');await limit(3);await turn(w,'Built\nWORK_DONE');assert.deepEqual(line(),['Old work','New one','New two'])
  // The owner can still change that
  await act('queue',n2,{before:n1});await ticks(3);assert.deepEqual(line(),['Old work','New two','New one'])
  await limit(1);left.anthropic=90;await ticks(3);assert.equal(get(n1).note,'Waiting for a free session.');k=started.length;await turn(m,'Built\nWORK_DONE');assert.deepEqual(line(),['New two','New one','Other model'],'before the next step of work that had quota');assert.equal(sid(w),since(k)[0]);assert.equal(get(w).thirst,undefined)
  put(w,'w2.txt');await turn(w,'Built\nWORK_DONE');assert.ok(get(n2).live);app.close();open();put(n2,'n2.txt');await ticks();await turn(n2,'Built\nWORK_DONE');await ticks();assert.ok(get(n1).live,'kept over a restart')
  console.log('PASS the queue puts what waits for quota first')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}