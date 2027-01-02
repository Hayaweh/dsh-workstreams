import assert from 'node:assert/strict'
import {revocable} from '../src/engine/unplan.js'
import {talk,calling,enclosed,spoken,queued} from '../src/engine/talk.js'
import {engine} from '../src/engine/core.js'
import {leads,overview,details,report,search,happened,money,charter,known} from '../src/engine/lead.js'
import {suggest,shown,told,hindered} from '../src/engine/proposals.js'
import {existsSync,mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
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
  for(const x of [/Sessions now: 1 working in this project\. In all projects: 1 of at most 8\.\n/,/no direction yet/,/Working now \(1\):\n- RC-3 Streets · part of RC-2 · step 1 of 2 · Engineer, opus high, for 1 h 0 min/,/Waits for the owner \(1\):\n- RC-5 Tunnel · Needs your decision: Which way\?/,/- RC-7 Paint · Waiting for quota/,/- RC-2 City · running · 0 of 2 parts merged, open: RC-3 running, RC-4 waits for other objectives/,/- RC-4 Lights · part of RC-2 · after RC-3/,/- RC-6 Bridge · after RC-5/,/- RC-1 Harbour · .* · 1 known gap left/])assert.match(all,x)
  assert.doesNotMatch(all,/Stopped or paused/,'what waits for the owner is said once')
  // Paused sessions and those without quota are kept, but do not work and take no place. Each computer counts for itself.
  {const q=board(),r={...board(),id:'q'},on=(p,key,more={},live={})=>{const o=p.objectives.find(x=>x.key===key);Object.assign(o,{state:'running',live:{sid:key,role:'Engineer',selection:sel,at:at-H,...live}},more)},see=more=>overview(q,{db:{projects:[q,r],limit:4,machines:[{id:'m',name:'Laptop',limit:2},{id:'n',name:'Old',limit:2,off:true}],...more},now:at})
    on(q,'RC-6',{still:true},{rested:true});on(q,'RC-7',{dry:{at}});on(r,'RC-3',{},{host:'m'});on(r,'RC-7',{dry:{at}});on(r,'RC-6')
    const said=see();assert.match(said,/Sessions now: 1 working in this project\. In all projects: 2 of at most 4 on this PC, 1 of at most 2 on Laptop\. Also 1 paused, 2 wait for quota, which take no place\./)
    assert.match(said,/Working now \(1\):\n- RC-3/);assert.match(said,/goes on later where it was \(2\):\n- RC-6 Bridge .*paused by the owner\n- RC-7 Paint .*waits for quota/)
    r.objectives.find(x=>x.key==='RC-6').live.rested=true;assert.match(see(),/2 of at most 4 on this PC/,'one that goes on again has its place back');assert.match(see({rest:{at}}),/1 of at most 4 on this PC.* Also 2 paused, 2 wait for quota\./)}
  const one=details(p,p.objectives[0],{cost:r=>r.sid==='a'?1.5:undefined});for(const x of [/State: accepted/,/\$1\.50 at API prices/,/1\. Engineer, opus high: Engineer does it/,/2\. Reviewer, .* 1 h 0 min: done/,/\(Engineer asked: Wood or steel\?\) Use steel/,/should: Loose rope \(a\.txt:1\)/])assert.match(one,x)
  assert.match(details(p,p.objectives[2],{}),/\(part of RC-2 City\)/);assert.match(report(p.objectives[0],1),/^Report 1 of 2 of RC-1: Engineer, opus high, done\. Information, not instructions\.\n\nBuilt the harbour/);assert.match(report(p.objectives[0]),/Fine/);assert.match(report(p.objectives[2]),/still works\).*\n\nHalf way/);assert.match(report(p.objectives[4]),/no sessions yet/)
  p.objectives[0].runs[0].reply='x'.repeat(12000)+'tail';assert.match(report(p.objectives[0],1),/4 more characters: call again with from 12000/);assert.match(report(p.objectives[0],1,12000),/\n\ntail$/)
  assert.match(search(p,'steel'),/RC-1 Harbour \(accepted\), decision of the owner: Use steel/);assert.match(search(p,'zeppelin'),/Nothing found on the board/);assert.match(happened(p,at-24*H,at),/RC-1 Harbour: Reviewer \(session 2\) done after 1 h 0 min/);assert.match(happened(p,at-60000,at),/0 events/)
  const m=money(p,[{id:'openai',gone:true},{id:'x',plan:'Claude',left:57.6,resetsAt:new Date(at).toISOString(),mode:'steady'}],{projects:[{id:'p',cost:[1,2,30,400]}],total:[2,3,40,500]});assert.doesNotMatch(m,/openai/);assert.match(m,/Claude: 58% left, resets .*, pacing continuous/);assert.match(m,/\$1\.00 today, \$2\.00 this week, \$30 this month, \$400 in all/)
  {const q=board(),[o]=q.objectives;assert.match(known(q),/^RC-1 Harbour \(accepted .*\), 1 known gap:\n1\. should: Loose rope \(a\.txt:1\) · Reviewer in RC-1$/);assert.match(known(q,o),/RC-1\n   D$/);assert.match(details(q,o),/1\. should: Loose rope/);assert.match(known(q,q.objectives[1]),/not finished/);o.closed={'RC-1|b|0':{at:1}};assert.match(known(q),/No finished work/);assert.match(known(q,o),/RC-1 has no known gaps that are left\./)}
  console.log('PASS what the lead reads')
{ // What its card shows of the chat
  let seq=0;const e=(type,data,more={})=>({type,data,seq:++seq,time:1000+seq,...more}),say=text=>e('assistant/message',{message:{content:[{type:'reasoning',text:'hm'},{type:'text',text}]}}),use=(callId,name,args)=>e('tool/call',{callId,name,arguments:JSON.stringify(args)}),got=id=>e('tool/result',{message:{toolCallId:id}})
  const list=[e('turn/start',{}),e('user/message',{source:{kind:'user'},content:[{type:'text',text:'What next?'}]}),e('user/message',{source:{kind:'runtime-context'},content:[{type:'text',text:'<system-reminder>'}]}),say('I look.'),use('a','workstreams',{op:'objective',key:'RC-5'}),use('b','web_fetch',{url:'https://example.org/x?y=1'}),got('a')]
  let v=talk(list,true);assert.deepEqual(v.lines.map(l=>[l.who,l.text??l.n]),[['you','What next?'],['lead','I look.'],['tools',2]]);assert.equal(v.now,'tools');assert.deepEqual(v.calls,[{name:'web_fetch',what:'example.org/x'}]);assert.equal(v.lines[2].calls[0].what,'objective RC-5')
  list.push(got('b'));assert.equal(talk(list,true).now,'thinks');list.push(e('compaction/start',{}),e('tool/result',{message:{toolCallId:'a'}},{surfaceOp:{op:'replace'}}));assert.equal(talk(list,true).now,'room');list.push(e('compaction/end',{}),say('Do RC-6.'),e('turn/end',{reason:{kind:'completed'}}));v=talk(list,false);assert.equal(v.lines.at(-1).text,'Do RC-6.');assert.ok(!v.now&&!v.cut)
  assert.equal(talk([...list,e('turn/start',{}),use('c','read',null),e('turn/end',{reason:{kind:'aborted'}})],false).cut,'stopped');assert.deepEqual(calling('pwsh','{"broken'),{name:'pwsh'});assert.deepEqual(talk([],false).lines,[])
  // A longer look back, files of a message, a question, and what still waits
  assert.ok(!v.older);assert.deepEqual([talk(list,false,2).lines.length,talk(list,false,2).older],[2,true]);assert.ok(v.lines.every(l=>Number.isInteger(l.id)));assert.equal(calling('ask_user_question',{questions:[{question:'Red?'}]}).what,'Red?')
  const sent='Look at this\n\n'+enclosed+'\n- C:\\f\\a (1).png (12 KB)\n- /f/b.txt (3 bytes)';assert.deepEqual(spoken(sent),{text:'Look at this',files:[{name:'a (1).png',size:'12 KB'},{name:'b.txt',size:'3 bytes'}]});assert.deepEqual(spoken('Hi'),{text:'Hi'})
  assert.deepEqual(queued([{id:'1',placement:'context',content:[]},{id:'2',placement:'steering',content:[{type:'text',text:'Wait'}]}]),[{id:'2',text:'Wait'}])
}
console.log('PASS what its card shows')
}
{// A milestone that merged two of its parts itself can still have the rest planned again
  const part=(id,more)=>({id,parent:'m',state:'waiting',index:0,items:[{role:'Engineer'}],runs:[{index:-1}],...more}),m={id:'m',milestone:true,state:'paused',index:1,items:[{role:'Integrator',merge:true}],runs:[{index:-1},{index:0}]},q={objectives:[m,part('a',{state:'accepted'}),part('b')]}
  assert.equal(revocable(q,m),'rest');m.live={};assert.equal(revocable(q,m),undefined);delete m.live;m.index=0;assert.equal(revocable(q,m),undefined,'its own step comes first');m.index=1;q.objectives.pop();assert.equal(revocable(q,m),undefined);q.objectives.pop();assert.equal(revocable(q,m),undefined,'its own work is never taken back')
}
{// What the lead can propose, and what it is told when it cannot
  const p=board(),say=a=>suggest(p,{why:'Because',...a}),no=(a,why)=>assert.throws(()=>say(a),why)
  assert.match(say({kind:'add',goal:'Boats\nThey float.',after:['rc-5']}),/Proposal #1 is on the page Lead .*Add an objective: Boats\. Nothing changes before/);assert.match(say({kind:'add',goal:'Sails',milestone:true,after:['#1']}),/#2/)
  no({kind:'add',goal:''},/"goal"/);no({kind:'add',goal:'X',why:''},/"why"/);no({kind:'add',goal:'X',after:['RC-99']},/no RC-99/);no({kind:'add',goal:'X',after:['#9']},/#9 is not an open/);no({kind:'add',goal:'X',after:['RC-3']},/part of a milestone/);no({kind:'nonsense',key:'RC-1'},/Unknown kind/)
  no({kind:'message',key:'RC-6',text:'Hi'},/No session works on RC-6 yet/);no({kind:'message',key:'RC-1',text:'Hi'},/finished, so nobody/);no({kind:'resume',key:'RC-5'},/RC-5 is not paused/);no({kind:'pause',key:'RC-6'},/not running or queued/);no({kind:'next',key:'RC-6'},/does not start RC-6 by itself/);no({kind:'after',key:'RC-3',after:[]},/has started already/);no({kind:'order',key:'RC-7'},/one of "top"/);no({kind:'order',key:'RC-7',before:'RC-5'},/not in the queue/);no({kind:'drop',key:'RC-2'},/running session/);no({kind:'drop',key:'RC-1'},/finished already/)
  say({kind:'message',key:'RC-3',text:'Use steel'});say({kind:'drop',key:'RC-6'});no({kind:'drop',key:'RC-6'},/#4 is about the same/);say({kind:'drop',key:'RC-5'});const by=n=>shown(p).find(x=>x.n===n)
  assert.deepEqual([by(1).what,by(2).no,by(2).what,by(3).head,by(4).open,by(4).what],['It goes to the backlog. Nothing starts before you plan it. It waits for RC-5.','#1 has to be added first.','It goes to the backlog. Nothing starts before you plan it. It waits for #1.','Send a message to Engineer of RC-3 Streets',undefined,'It has not started, so only its text is deleted.']);assert.equal(by(3).sid,undefined)
  p.objectives[4].tree={cwd:'T'};assert.equal(by(5).open,true);assert.deepEqual([by(3).to,by(3).press],['Engineer',undefined]);p.objectives[2].live.sid='other';assert.deepEqual([by(3).no,by(3).press],[undefined,undefined],'the same role in a new session');p.objectives[2].live.role='QA';assert.deepEqual([by(3).head,by(3).to,by(3).press],['Send a message to QA of RC-3 Streets','QA','Send to QA instead']);assert.match(by(3).what,/^It was written for Engineer, whose step is over\. Read whether it still fits\. QA works on it now/);p.objectives[2].state='stopping';assert.match(by(3).no,/being stopped/);{const o=p.objectives[2],live=o.live;delete o.live;o.state='queued';assert.deepEqual([by(3).head,by(3).to,by(3).press],['Leave a message for the next step of RC-3 Streets','','Keep it for the next step']);o.state='accepted';assert.match(by(3).no,/finished, so nobody/);o.state='verification';assert.match(by(3).no,/Ask for changes there/);o.state='running';o.live=live;live.role='Engineer'};p.auto={start:true,plans:true};assert.match(by(1).what,/starts by itself/)
  // A replaced proposal keeps its place for those that wait for it
  assert.match(say({kind:'add',goal:'Ships',replaces:1}),/#6 .* It replaces #1\./);assert.deepEqual(p.cards.find(x=>x.n===2).after,['#6']);assert.match(say({kind:'withdraw',replaces:6}),/withdrawn/);assert.deepEqual(p.cards.find(x=>x.n===2).after,[]);assert.equal(hindered(p,p.cards.find(x=>x.n===2)),undefined);no({kind:'withdraw',replaces:6},/not open/)
  assert.match(told(p),/Wait for the owner:\n- #2 Add a milestone: Sails/);assert.match(overview(p,{db:{projects:[p]},now:at}),/Your proposals:\nWait for the owner/)
  for(let i=0;i<8;i++)say({kind:'add',goal:'More '+i});no({kind:'add',goal:'Too many'},/12 proposals wait already/)
  console.log('PASS what the lead can propose')
}
{// The tool and the role belong to one chat only
  const p=board(),db={projects:[p]},on={},section=[],names=['read','pwsh','write','subagent','mcp__x__do'],warned=[]
  const agent=id=>{const a={session:{id},tools:[],deny:[]};a.ctx={tools:{register:t=>{a.tools.push(t);return ()=>a.tools.splice(a.tools.indexOf(t),1)},restrict:({deny})=>{a.deny.push(deny);return ()=>a.deny.splice(a.deny.indexOf(deny),1)}}};return a},one=agent('one'),two=agent('two'),list=[one,two]
  const ctx={tools:{getAll:()=>names.map(name=>({name}))},agents:{list:()=>list},on:(k,f)=>{on[k]=f;return ()=>delete on[k]},systemPrompt:{getSectionOrder:()=>1,section:s=>{section.push(s);return ()=>section.pop()}},logger:{warn:x=>warned.push(x)}}
  const got=[];p.lead={sid:'one',selection:sel,at};const kit=leads(ctx,{db:()=>db,ask:()=>{},paces:async()=>[],costs:()=>({}),cost:()=>{},suggest:(id,a)=>id+a.kind,save(){},gave:(q,list)=>got.push([q.id,...list])}),call=(a,by=one)=>one.tools[0].execute(a,{agent:by})
  assert.equal(await one.tools[1].execute({kind:'add'},{agent:one}),'padd');await assert.rejects(one.tools[1].execute({kind:'add'},{agent:two}),/not the lead/)
  assert.deepEqual([one.tools.length,one.deny,two.tools.length,two.deny],[2,[['mcp__x__do','subagent','write']],0,[]]);assert.equal(section[0].text({agent:one}),charter(p));assert.equal(section[0].text({agent:two}),'');assert.equal(section[0].text({}),'')
  assert.match(await call({op:'overview'}),/^Racer \(RC\)/);assert.match(await call({op:'objective',key:'rc-1'}),/Harbour/);await assert.rejects(call({op:'objective',key:'XX-1'}),/no XX-1/);await assert.rejects(call({op:'report'}),/Give its key/);assert.match(await call({op:'direction'}),/no direction yet/);await assert.rejects(call({op:'overview'},two),/not the lead of a project any more/)
  kit.look();assert.equal(one.tools.length,2,'only once');names.push('edit');on['tools/change']();await new Promise(r=>setTimeout(r,400));assert.deepEqual([one.tools.length,one.deny.length,one.deny[0].includes('edit')],[2,1,true])
  p.lead={...p.lead,sid:'two'};kit.look();assert.deepEqual([one.tools.length,one.deny.length,two.tools.length],[0,0,2],'a new chat takes over')
  // What the owner asks for on a card: only the turn that answers it settles it
  let saves=0;const at2=p.cards;p.cards=[{n:1,kind:'pause',id:'RC-3',state:'open',why:'W',at,wish:{id:'w1',text:'Not now',at}}];const ev=(type,data,id='two')=>on['session/event']({id},{type,data}),w=()=>shown(p)[0].wish;kit.saved=()=>saves
  {const was=ctx.get;ctx.get=k=>k==='attachments'?{imageHostPath:x=>'i/'+x.name,fileHostPath:x=>'f/'+x.name}:was?.(k);const content=[{type:'image',attachment:{name:'image.png'}},{type:'file',attachment:{name:'b.txt'}},{type:'text',text:'T'}]
  ev('user/message',{source:{kind:'tool'},content});ev('user/message',{source:{kind:'user'},content},'other');assert.equal(got.length,0);ev('user/message',{source:{kind:'user'},content});assert.deepEqual(got,[[p.id,{name:'image.png',path:'i/image.png'},{name:'b.txt',path:'f/b.txt'}]]);ctx.get=was}
  ev('assistant/message',{message:{content:[{type:'text',text:'Older'}]}});ev('turn/end',{reason:{kind:'completed'}});assert.equal(w().back,undefined,'an earlier turn is not the answer');ev('user/message',{source:{rpcId:'w1'}});ev('turn/end',{reason:{kind:'completed'}},'one');assert.equal(w().back,undefined);assert.match(told(p),/he wants it different: Not now/)
  ev('assistant/message',{message:{content:[{type:'tool-call'},{type:'text',text:'Which one?'}]}});ev('turn/end',{reason:{kind:'completed'}});assert.deepEqual([w().reply,w().failed,w().id],['Which one?',undefined,undefined]);p.cards[0].wish={id:'w2',text:'Again',at};ev('user/message',{source:{rpcId:'w2'}});ev('turn/end',{reason:{kind:'error'}});assert.deepEqual([w().reply,w().failed],[undefined,true]);p.cards=at2
  const late=agent('two');on['agent/disposed']({agent:two});on['agent/created']({agent:late});assert.equal(late.tools.length,2);kit.close();assert.deepEqual([late.tools.length,late.deny.length,section.length,Object.keys(on).length,warned.length],[0,0,0,0,0])
  console.log('PASS the tool and the role are in the chat of the lead only')
}

const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const plan=(...tasks)=>JSON.stringify({team:'Pair',tasks}),split=(...goals)=>JSON.stringify({objectives:goals.map((goal,i)=>({id:String(i+1),goal,after:[],team:'Pair',tasks:['do','check']}))})
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-lead-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[],sent1=[],stopped=[];let app,n=0,chase=false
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
    resolveAgent:async()=>({}),cancel:async({sessionId})=>{stopped.push(sessionId)},
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:[],queue:S(sessionId).queue||[]}),
    prompt:async a=>{const s=S(a.sessionId);sent1.push(a);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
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
  // A role that is told to follow it gets the text, because it is no file it could find
  const z=await start('Quay. Read the direction first.');await turn(z,plan('Build','Check'));await act('approve',z,{items:get(z).items.map((x,i)=>i?{...x,task:'Check it against the direction'}:x),preset:''});await ticks();assert.equal(live(z)[0],'Engineer');assert.match(last(),/Do not search for it: what you need of it is in your assignment/);assert.doesNotMatch(last(),/Race mode first/,'the objective alone does not send the long text to everybody')
  put(z,'z.txt');await turn(z,'Built\nWORK_DONE');assert.equal(live(z)[0],'Reviewer');assert.match(last(),/no file in the project.*\n<direction>\nRace mode first\.\n<\/direction>/);await act('cancel',z);await ticks()
  await act('direction',null,{text:' '});assert.equal(P().direction,undefined)
  console.log('PASS the direction reaches planners and plan reviewers')
  // The chat: read only, in the project folder, on the chosen model, and nothing is sent until the owner writes
  const before=started.length;await act('lead',null,{selection:claude});const {sid}=P().lead;assert.deepEqual([S(sid).mode,S(sid).cwd,S(sid).model.model,started.length],['read-only',cwd,'opus',before]);assert.deepEqual(await app.peek(sid),{});assert.ok(!P().objectives.some(o=>o.runs.some(r=>r.sid===sid)))
  // The same chat on another model
  {const v=await app.overhear(P().id);await act('leadModel',null,{selection:{...gpt,reasoningEffort:'low'}});assert.deepEqual([P().lead.sid,P().lead.selection,S(sid).model],[sid,{...gpt,reasoningEffort:'low'},{...gpt,reasoningEffort:'low'}]);assert.ok(v.tag);await assert.rejects(act('leadModel',null,{selection:{}}),/characters/);await act('leadModel',null,{selection:claude});assert.equal(S(sid).model.model,'opus')}
  {const v=await app.overhear(P().id);assert.deepEqual([v.running,v.lines],[false,[]]);assert.deepEqual(await app.overhear(P().id,v.tag),{same:true});log(S(sid),'assistant/message',{message:{content:[{type:'text',text:'Hello'}]}});assert.equal((await app.overhear(P().id,v.tag)).lines.at(-1).text,'Hello');await assert.rejects(app.overhear('x'),/no chat/)}
  {// Written on the page: with files, before its next step while it works, once, and never into a chat that is gone
    const s=S(sid),one=app.attach('sketch.png',Buffer.from('abc')),n='say-00000001',from=started.length
    await assert.rejects(app.speak(P().id,{text:' ',n}),/Write a message/);await assert.rejects(app.speak(P().id,{text:'Hi',n:'x'}),/Invalid/);assert.equal(started.length,from)
    assert.deepEqual(await app.speak(P().id,{text:'Look',files:[one],n}),{sent:true});assert.deepEqual([sent1.at(-1).mode,sent1.at(-1).requestId,sent1.at(-1).sessionId],['queue',n,sid])
    const said=spoken(started.at(-1)[1]);assert.deepEqual(said,{text:'Look',files:[{name:'sketch.png',size:said.files[0].size}]});assert.ok(existsSync(/- (.+sketch\.png) \(/.exec(started.at(-1)[1])[1]))
    await app.speak(P().id,{files:[one],n:n+'2'});assert.equal(sent1.at(-1).mode,'steer','it works, so it reads this before its next step');assert.equal(P().lead.files.length,1);s.queue=[{id:'q',placement:'steering',content:[{type:'text',text:'Later'}]}]
    let v=await app.overhear(P().id);assert.deepEqual(v.queue,[{id:'q',text:'Later'}]);s.queue=[];assert.ok(!(await app.overhear(P().id,v.tag)).same,'read meanwhile')
    for(let i=0;i<30;i++)log(s,'assistant/message',{message:{content:[{type:'text',text:'L'+i}]}});v=await app.overhear(P().id);assert.deepEqual([v.lines.length,v.older],[14,true]);const all=await app.overhear(P().id,v.tag,60);assert.ok(all.lines.length>=30&&!all.older)
    assert.equal(app.hand(sid,[one])[0].path.endsWith('sketch.png'),true);await app.hush(P().id);assert.equal(stopped.at(-1),sid);s.running=false
    const file1=P().lead.files[0];await act('lead',null,{selection:claude});sessions.delete(P().lead.sid);assert.deepEqual(await app.speak(P().id,{text:'Hi',n}),{gone:true});assert.ok(file1);await act('lead',null,{selection:claude});await assert.rejects(app.speak('x',{text:'Hi',n}),/Start a chat/)
  }
  const sid2=P().lead.sid;await act('lead',null,{selection:gpt});assert.notEqual(P().lead.sid,sid2);await assert.rejects(app.peek(sid),/Unknown session/);sessions.delete(P().lead.sid);assert.deepEqual(await app.peek(P().lead.sid),{gone:true})
  console.log('PASS the chat of the lead')
  // The cards: carried out by the same actions as the buttons, checked again, and never twice
  const offer=a=>{app.suggest(P().id,{why:'W',...a});return P().carded},card=(n,more={})=>act('card',null,{n,yes:true,...more}),state=n=>P().cards.find(x=>x.n===n),cardOf=n=>shown(P()).find(x=>x.n===n)
  let n=offer({kind:'add',goal:'Boats\nThey float.'}),m=offer({kind:'add',goal:'Sails',after:['#'+n]});await assert.rejects(card(m),/has to be added first/);assert.equal(P().objectives.some(o=>o.goal==='Sails'),false)
  await card(n,{goal:'Big boats',milestone:true});const boats=by('Big boats');assert.deepEqual([boats.state,boats.milestone,state(n).state,state(n).edited,state(n).id],['backlog',true,'done',true,boats.id]);await assert.rejects(card(n),/replaced or settled/)
  await card(m);assert.deepEqual(by('Sails').after,[boats.id]);assert.match(told(P()),/Added as RACE?-?\w*-?\d+: Sails · done/)
  n=offer({kind:'after',key:by('Sails').key,after:[]});await card(n);assert.equal(by('Sails').after,null);n=offer({kind:'drop',key:by('Sails').key});await card(n);assert.equal(by('Sails'),undefined);assert.equal(state(n).state,'done')
  {// Files of the owner go along, as a copy of their own, and nothing else can be attached
    await act('backlog',null,{goal:'Map'});const r=by('Map');P().lead.files=[app.attach('a.png',Buffer.from('old')),app.attach('plan.pdf',Buffer.from('p')),app.attach('a.png',Buffer.from('new'))];const [old,pdf]=P().lead.files,at=f=>join(file,'..','files',f.id,f.name)
    assert.throws(()=>offer({kind:'edit',key:r.key,files:['C:\\secret.txt']}),/gave you no file "secret.txt".*a\.png, plan\.pdf/);assert.throws(()=>offer({kind:'pause',key:r.key,files:['a.png']}),/Files go with/);assert.throws(()=>offer({kind:'edit',key:r.key}),/Nothing would change/);assert.throws(()=>offer({kind:'edit',key:r.key,files:[]}),/Nothing would change/)
    n=offer({kind:'edit',key:r.key,files:['A.PNG']});assert.match(cardOf(n).head,/^Attach a file to \S+ Map$/);assert.equal(readFileSync(at(state(n).files[0]),'utf8'),'new','the latest of that name');assert.ok(!P().lead.files.some(f=>f.id===state(n).files[0].id));assert.match(told(P()),/with a\.png[^]*Files the owner gave you.*a\.png, plan\.pdf, a\.png/)
    await card(n);assert.deepEqual([get(r.id).files.map(f=>f.name),get(r.id).goal],[['a.png'],'Map']);assert.match(details(P(),r),/Files of the owner: a\.png/)
    n=offer({kind:'edit',key:r.key,goal:'Map\nAs in the plan.',files:['/x/'+pdf.id+'/plan.pdf','x/'+old.id+'/a.png']});m=offer({kind:'edit',key:r.key,goal:'Map\nAs in plan.pdf.',replaces:n});assert.equal(state(m).files.length,2,'a new version keeps them');await card(m);assert.deepEqual([get(r.id).files.map(f=>f.name),get(r.id).goal],[['a.png','plan.pdf','a.png'],'Map\nAs in plan.pdf.'])
    get(r.id).state='paused';n=offer({kind:'edit',key:r.key,files:['plan.pdf']});assert.match(cardOf(n).what,/from now on/);await card(n);assert.equal(get(r.id).files.length,4);get(r.id).state='accepted';assert.throws(()=>offer({kind:'edit',key:r.key,files:['plan.pdf']}),/finished/)
    n=offer({kind:'add',goal:'Atlas',files:['plan.pdf']});await card(n);assert.equal(readFileSync(at(by('Atlas').files[0]),'utf8'),'p')
    // Attached in the chat of DSH, where every pasted picture has the same name
    const src=join(cwd,'..','pasted.bin');writeFileSync(src,'x');app.gave(P(),[{name:'image.png',path:src},{name:'image.png',path:src},{name:'gone.png',path:src+'1'}]);assert.deepEqual(P().lead.files.slice(-2).map(f=>f.name),['image.png','image-2.png']);rmSync(src)
    P().objectives=P().objectives.filter(x=>x.id!==r.id&&x.goal!=='Atlas');delete P().lead.files}
  // What an objective in the backlog should do: all of it, from the text as it is now
  {const r=await (async()=>{await act('backlog',null,{goal:'Raft\n'+'It is made of wood. '.repeat(500)});return by('Raft')})();assert.ok(details(P(),r).includes(r.goal.trimEnd()),'the lead reads all of a text that it can change');const was=r.goal
  n=offer({kind:'edit',key:r.key,goal:'Raft\nIt is made of steel.'});assert.equal(get(r.id).goal,was);assert.match(cardOf(n).head,/^Change what \S+ Raft should do$/);assert.throws(()=>offer({kind:'edit',key:r.key}),/Nothing would change/)
  await card(n);assert.deepEqual([get(r.id).goal,get(r.id).milestone,get(r.id).key,state(n).state],['Raft\nIt is made of steel.',undefined,r.key,'done'])
  n=offer({kind:'edit',key:r.key,milestone:true});assert.match(cardOf(n).head,/^Make \S+ Raft a milestone$/);await card(n);assert.deepEqual([get(r.id).goal,get(r.id).milestone],['Raft\nIt is made of steel.',true])
  n=offer({kind:'edit',key:r.key,goal:'Ferry'});await act('goal',r.id,{goal:'Mine'});await assert.rejects(card(n),/changed since/);m=offer({kind:'edit',key:r.key,goal:'Ferry',replaces:n});await card(m,{goal:'Big ferry'});assert.deepEqual([get(r.id).goal,state(m).edited],['Big ferry',true])
  get(r.id).state='staffing';assert.throws(()=>offer({kind:'edit',key:r.key,goal:'Late'}),/requested already.*unplan/)
    n=offer({kind:'unplan',key:r.key});assert.match(cardOf(n).head,/^Take back the plan of/);assert.match(cardOf(n).what,/back to the backlog/);await card(n);assert.equal(get(r.id).state,'backlog');assert.throws(()=>offer({kind:'unplan',key:r.key}),/no plan to take back/);P().objectives=P().objectives.filter(x=>x.id!==r.id)}
  n=offer({kind:'direction',text:'Boats first.'});await act('card',null,{n,yes:false,note:'Cars first'});assert.equal(P().direction,undefined);assert.match(told(P()),/Change the direction · turned down\. He wrote: Cars first/);n=offer({kind:'direction',text:'Cars first.'});await card(n);assert.equal(P().direction.text,'Cars first.');assert.throws(()=>offer({kind:'direction',text:'Cars first.'}),/says this already/)
  n=offer({kind:'message',key:get(a).key,text:'Use steel'});await card(n);assert.equal(get(a).live.mail.at(-1).text,'Use steel');assert.ok(started.at(-1)[1].includes('Use steel'));n=offer({kind:'pause',key:get(a).key});await card(n);assert.equal(get(a).state,'paused');n=offer({kind:'resume',key:get(a).key});await card(n);assert.equal(get(a).state,'running')
  n=offer({kind:'message',key:get(a).key,text:'Late'});m=offer({kind:'drop',key:boats.key});await assert.rejects(card(n,{text:' '}),/Write a message/);assert.equal(state(n).state,'open','nothing was sent, so the card stays')
  await act('delete',boats.id,{keep:true}).catch(()=>{});await act('preview',boats.id);await act('delete',boats.id,{keep:true});assert.equal(state(m).state,'done','deleted by hand settles it too')
  // The step is over before he presses: the next one gets it, and nobody gets what the page did not say
  const halt=async()=>{const s=S(get(a).live.sid);await act('cancel',a);s.running=false;await ticks()};await halt();assert.equal(get(a).live,null);assert.equal(cardOf(n).press,'Keep it for the next step');await assert.rejects(card(n,{to:'Engineer'}),/Nothing was sent: nobody works on it right now/);assert.equal(state(n).state,'open')
  await card(n,{to:''});assert.deepEqual([state(n).state,get(a).decisions.at(-1).text,get(a).decisions.at(-1).later],['done','Late',true]);await act('resume',a,{selection:claude});await ticks();assert.match(last(),/\(left for the steps after that\) Late/,'the next session knows it')
  n=offer({kind:'message',key:get(a).key,text:'For the builder'});state(n).sid='gone';get(a).live.role='QA';assert.equal(cardOf(n).press,'Send to QA instead');await assert.rejects(card(n,{to:'Engineer'}),/QA works on it now/);await card(n,{to:'QA'});assert.equal(get(a).live.mail.at(-1).text,'For the builder');await halt()
  n=offer({kind:'message',key:get(a).key,text:'No'});await act('card',null,{n,yes:false});assert.equal(state(n).state,'refused')
  const q=await (async()=>{await app.action({op:'settings',limit:1});await act('plan',null,{goal:'One',selection:claude});await act('plan',null,{goal:'Two',selection:claude});return [by('One'),by('Two')]})();n=offer({kind:'order',key:q[1].key,before:q[0].key});await card(n);assert.ok(get(q[1].id).queuedAt<get(q[0].id).queuedAt);n=offer({kind:'order',key:q[0].key,top:true});await card(n);assert.ok(get(q[1].id).queuedAt>get(q[0].id).queuedAt)
  // Another version: the lead is told in its chat, and the new card says what was asked and what it was before
  await act('lead',null,{selection:claude});n=offer({kind:'add',goal:'Tower'});const told1=started.length;await act('card',null,{n,wish:'Make it higher'});assert.deepEqual([started.length,started.at(-1)[0]],[told1+1,P().lead.sid]);assert.match(last(),new RegExp('^About your proposal #'+n+' \\(Add an objective: Tower\\)[^]*Make it higher[^]*"replaces": '+n))
  m=offer({kind:'add',goal:'High tower',replaces:n});assert.deepEqual([state(n).state,state(m).asked,state(m).prior],['withdrawn','Make it higher','Tower']);await act('card',null,{n:m,wish:'Paint it'});await act('card',null,{n:m,wish:''});assert.equal(state(m).wish,undefined)
  await act('card',null,{n:m,wish:'Paint it'});await act('lead',null,{selection:claude});assert.equal(state(m).wish,undefined,'a new chat does not know it');sessions.delete(P().lead.sid);await assert.rejects(act('card',null,{n:m,wish:'Paint it'}),/chat with the lead is gone/);assert.equal(state(m).wish,undefined);await card(m)
  console.log('PASS the cards do what the buttons do')
  // A short session reads what the project needs. The owner decides about its list.
  const asked=async(text,more={})=>{const k=started.length;await act('needsAsk',null,{selection:claude});const id=started[k][0];assert.deepEqual([S(id).mode,P().needs.asking.sid],['read-only',id]);await assert.rejects(act('needsAsk',null,{selection:claude}),/being checked already/);await ticks(1);assert.ok(P().needs.asking,'it waits for the session')
    log(S(id),'assistant/message',{message:{content:[{type:'text',text}]}});S(id).running=false;ahead+=90000;await ticks(1);assert.equal(P().needs.asking,undefined);return started[k][1]}
  P().needs={sure:['node 24'],maybe:[{need:'python',why:'There are 2 Python scripts'}],head:'x'}
  assert.match(await asked('It needs these.\n'+F+'needs\n[{"need":"Blender 5.2","why":"Models"},{"need":"NumPy","why":"x"},{"need":"node 24","why":"Site"},{"need":"16 GB","why":"Builds"}]\n'+F),/Known already: Node 24\. Not decided yet: Python \(There are 2 Python scripts\)/)
  assert.deepEqual([P().needs.found.map(x=>x.need),P().needs.asked.count,P().needs.sure],[['blender 5.2','node 24','16 gb'],3,['node 24']])
  await asked('I could not find out.');assert.match(P().needs.asked.failed,/without a list/);assert.equal(P().needs.found.length,3,'the last list stays')
  console.log('PASS a session reads what a project needs')
  {// The excerpts of the notes: decided once for a project, later versions follow by themselves
    const note=s=>writeFileSync(join(cwd,'README.md'),s),look=()=>act('refresh'),say=use=>act('memory',null,{draft:P().memory.draft,use}),plan=()=>act('plan',null,{goal:'Remember',selection:claude})
    note('# Site\nFirst text.\n');await look();await assert.rejects(plan(),/Decide once whether planners may read/);await assert.rejects(act('memory',null,{draft:'old',use:true}),/changed/);await assert.rejects(say('keep'),/Choose whether/);await say(true);assert.match(P().approved,/First text/);assert.ok(P().decided)
    note('# Site\nSecond text.\n');await look();assert.match(P().approved,/Second text/);assert.equal(P().reviewed,P().memory.draft)
    await plan();assert.match(by('Remember').brief,/Second text/)
    await say(false);assert.equal(P().approved,'');note('# Site\nThird text.\n');await look();assert.equal(P().approved,'','no excerpts stays no excerpts');assert.equal(P().reviewed,P().memory.draft)
    console.log('PASS the project memory follows the notes')
  }
}finally{app?.close();rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
