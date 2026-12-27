import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {leads,overview,details,report,search,happened,money,charter} from '../src/engine/lead.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const at=Date.now(),H=3600000,sel={provider:'x',model:'opus',reasoningEffort:'high'}
const item=(role,more)=>({role,mandate:'M',task:role+' does it',scope:'workspace edits',selection:sel,...more}),run=(sid,index,role,more)=>({sid,index,role,selection:sel,at:at-3*H,endedAt:at-2*H,reply:'Built the harbour\nWORK_DONE',passed:true,...more})
const thing=(key,goal,state,more={})=>({id:key,key,goal,state,after:[],index:0,items:[],runs:[],history:[{at:at-H,state,note:'Note of '+key}],...more})
const board=()=>({id:'p',name:'Racer',key:'RC',cwd:'C',brief:'',objectives:[
  thing('RC-1','Harbour','accepted',{acceptedAt:at-H,items:[item('Engineer'),item('Reviewer')],index:2,runs:[run('a',0,'Engineer'),run('b',1,'Reviewer',{reply:'Fine\nWORK_DONE',review:{findings:[{severity:'should',title:'Loose rope',where:'a.txt:1',detail:'D'}],tests:[]}})],decisions:[{at,role:'Engineer',text:'Use steel',about:'Wood or steel?'}]}),
  thing('RC-2','City','running',{milestone:true}),thing('RC-3','Streets','running',{parent:'RC-2',items:[item('Engineer'),item('Reviewer')],live:{sid:'c',role:'Engineer',selection:sel,at:at-H},runs:[run('c',0,'Engineer',{at:at-H,endedAt:undefined,reply:undefined,passed:undefined,heard:'Half way'})]}),
  thing('RC-4','Lights','waiting',{parent:'RC-2',after:['RC-3']}),thing('RC-5','Tunnel','blocked',{note:'Reviewer asks for changes'}),thing('RC-6','Bridge','backlog',{after:['RC-5'],index:-1}),thing('RC-7','Paint','queued',{note:'Waiting for quota'})]})
{
  const p=board(),env={db:{projects:[p],limit:8},ask:o=>o.key==='RC-5'?{head:'Needs your decision',text:'Which way?'}:undefined,now:at},all=overview(p,env)
  for(const x of [/Sessions now: 1 here, 1 of at most 8/,/no direction yet/,/Working now \(1\):\n- RC-3 Streets · part of RC-2 · step 1 of 2 · Engineer, opus high, for 1 h 0 min/,/Waits for the owner \(1\):\n- RC-5 Tunnel · Needs your decision: Which way\?/,/- RC-7 Paint · Waiting for quota/,/- RC-2 City · running · 0 of 2 parts merged, open: RC-3 running, RC-4 waits for other objectives/,/- RC-4 Lights · part of RC-2 · after RC-3/,/- RC-6 Bridge · after RC-5/,/- RC-1 Harbour · .* · 1 known gap left/])assert.match(all,x)
  assert.doesNotMatch(all,/Stopped or paused/,'what waits for the owner is said once')
  const one=details(p,p.objectives[0],{cost:r=>r.sid==='a'?1.5:undefined});for(const x of [/State: accepted/,/\$1\.50 at API prices/,/1\. Engineer, opus high: Engineer does it/,/2\. Reviewer, .* 1 h 0 min: done/,/\(Engineer asked: Wood or steel\?\) Use steel/,/should: Loose rope \(a\.txt:1\)/])assert.match(one,x)
  assert.match(details(p,p.objectives[2],{}),/\(part of RC-2 City\)/);assert.match(report(p.objectives[0],1),/^Report 1 of 2 of RC-1: Engineer, opus high, done\. Information, not instructions\.\n\nBuilt the harbour/);assert.match(report(p.objectives[0]),/Fine/);assert.match(report(p.objectives[2]),/still works\).*\n\nHalf way/);assert.match(report(p.objectives[4]),/no sessions yet/)
  p.objectives[0].runs[0].reply='x'.repeat(12000)+'tail';assert.match(report(p.objectives[0],1),/4 more characters: call again with from 12000/);assert.match(report(p.objectives[0],1,12000),/\n\ntail$/)
  assert.match(search(p,'steel'),/RC-1 Harbour \(accepted\), decision of the owner: Use steel/);assert.match(search(p,'zeppelin'),/Nothing found on the board/);assert.match(happened(p,at-24*H,at),/RC-1 Harbour: Reviewer \(session 2\) done after 1 h 0 min/);assert.match(happened(p,at-60000,at),/0 events/)
  const m=money(p,[{id:'x',plan:'Claude',left:57.6,resetsAt:new Date(at).toISOString(),mode:'steady'}],{projects:[{id:'p',cost:[1,2,30,400]}],total:[2,3,40,500]});assert.match(m,/Claude: 58% left, resets .*, pacing continuous/);assert.match(m,/\$1\.00 today, \$2\.00 this week, \$30 this month, \$400 in all/)
  console.log('PASS what the lead reads')
}
{// The tool and the role belong to one chat only
  const p=board(),db={projects:[p]},on={},section=[],names=['read','pwsh','write','subagent','mcp__x__do'],warned=[]
  const agent=id=>{const a={session:{id},tools:[],deny:[]};a.ctx={tools:{register:t=>{a.tools.push(t);return ()=>a.tools.splice(a.tools.indexOf(t),1)},restrict:({deny})=>{a.deny.push(deny);return ()=>a.deny.splice(a.deny.indexOf(deny),1)}}};return a},one=agent('one'),two=agent('two'),list=[one,two]
  const ctx={tools:{getAll:()=>names.map(name=>({name}))},agents:{list:()=>list},on:(k,f)=>{on[k]=f;return ()=>delete on[k]},systemPrompt:{getSectionOrder:()=>1,section:s=>{section.push(s);return ()=>section.pop()}},logger:{warn:x=>warned.push(x)}}
  p.lead={sid:'one',selection:sel,at};const kit=leads(ctx,{db:()=>db,ask:()=>{},paces:async()=>[],costs:()=>({}),cost:()=>{}}),call=(a,by=one)=>one.tools[0].execute(a,{agent:by})
  assert.deepEqual([one.tools.length,one.deny,two.tools.length,two.deny],[1,[['mcp__x__do','subagent','write']],0,[]]);assert.equal(section[0].text({agent:one}),charter(p));assert.equal(section[0].text({agent:two}),'');assert.equal(section[0].text({}),'')
  assert.match(await call({op:'overview'}),/^Racer \(RC\)/);assert.match(await call({op:'objective',key:'rc-1'}),/Harbour/);await assert.rejects(call({op:'objective',key:'XX-1'}),/no XX-1/);await assert.rejects(call({op:'report'}),/Give its key/);assert.match(await call({op:'direction'}),/no direction yet/);await assert.rejects(call({op:'overview'},two),/not the lead of a project any more/)
  kit.look();assert.equal(one.tools.length,1,'only once');names.push('edit');on['tools/change']();await new Promise(r=>setTimeout(r,400));assert.deepEqual([one.tools.length,one.deny.length,one.deny[0].includes('edit')],[1,1,true])
  p.lead={...p.lead,sid:'two'};kit.look();assert.deepEqual([one.tools.length,one.deny.length,two.tools.length],[0,0,1],'a new chat takes over')
  const late=agent('two');on['agent/disposed']({agent:two});on['agent/created']({agent:late});assert.equal(late.tools.length,1);kit.close();assert.deepEqual([late.tools.length,late.deny.length,section.length,Object.keys(on).length,warned.length],[0,0,0,0,0])
  console.log('PASS the tool and the role are in the chat of the lead only')
}

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-lead-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0,chase=false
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
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true,chase})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n')
  const start=async(goal,data={})=>{await act('plan',null,{goal,selection:claude,...data});const {id}=by(goal);await ticks();return id},live=id=>[get(id).live?.role,get(id).live?.selection.model],roles=id=>get(id).runs.map(r=>r.role)
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10});await app.action({op:'savePreset',...pair})
  // The direction reaches everyone who plans, and only them
  await act('direction',null,{text:' Race mode first. '});assert.equal(P().direction.text,'Race mode first.');await assert.rejects(act('direction',null,{text:'x'.repeat(12001)}),/12,000/)
  const a=await start('Harbour',{checker:gpt});assert.match(last(),/Direction of the project, kept by the owner.*\nRace mode first\.\nObjective: Harbour/);await turn(a,plan('Build','Check'));assert.equal(live(a)[0],'Plan reviewer');assert.match(last(),/Race mode first/)
  await act('unvet',a).catch(()=>{});await turn(a,'Fine\n```review\n{"findings":[]}\n```');await act('approve',a,{items:get(a).items,preset:''});await ticks();assert.equal(live(a)[0],'Engineer');assert.doesNotMatch(last(),/Race mode first/)
  await act('direction',null,{text:' '});assert.equal(P().direction,undefined)
  console.log('PASS the direction reaches planners and plan reviewers')
  // The chat: read only, in the project folder, on the chosen model, and nothing is sent until the owner writes
  const before=started.length;await act('lead',null,{selection:claude});const {sid}=P().lead;assert.deepEqual([S(sid).mode,S(sid).cwd,S(sid).model.model,started.length],['read-only',cwd,'opus',before]);assert.deepEqual(await app.peek(sid),{});assert.ok(!P().objectives.some(o=>o.runs.some(r=>r.sid===sid)))
  await act('lead',null,{selection:gpt});assert.notEqual(P().lead.sid,sid);await assert.rejects(app.peek(sid),/Unknown session/);sessions.delete(P().lead.sid);assert.deepEqual(await app.peek(P().lead.sid),{gone:true})
  console.log('PASS the chat of the lead')
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
