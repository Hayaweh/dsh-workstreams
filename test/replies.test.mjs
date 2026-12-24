import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {engine} from '../src/engine/core.js'
import {notifier,ref} from '../src/discord/notify.js'
import {gateway} from '../src/discord/gateway.js'
import {answers,nextStep,hint,buttons,reply} from '../src/discord/replies.js'
import {asks} from '../src/engine/asks.js'

const dir=mkdtempSync(join(tmpdir(),'workstreams-replies-')),token='t'.repeat(60),s={provider:'openai',model:'m'}
let time=Date.parse('2026-12-22T15:00:00Z'),id=1000n,rooms={11111:[],22222:[]},sent=[],reads=0;const calls=[]
const answer=(body,status=200)=>({ok:status<300,status,headers:new Headers(),json:async()=>body})
async function fetch(url,init){
  const u=new URL(url),path=u.pathname.replace('/api/v10','')
  if(/^\/(interactions|webhooks)\//.test(path)||init.method==='PATCH'){calls.push([init.method,path,JSON.parse(init.body)]);return {ok:true,status:204,headers:new Headers(),json:async()=>{throw Error('empty')}}}
  if(path==='/users/@me')return answer({id:'900000'})
  if(path==='/applications/@me')return answer({id:'900000',name:'Bot',owner:{id:'100001',username:'robin',global_name:'Robin'}})
  if(path==='/users/@me/guilds')return answer([{id:'1',name:'Home'}])
  if(path==='/guilds/1/channels')return answer([])
  if(path==='/guilds/1/members/search')return answer(u.searchParams.get('query')==='li'?[{nick:null,user:{id:'100002',username:'lisa'}},{user:{id:'5',username:'librarian',bot:true}}]:[])
  const c=path.match(/^\/channels\/(\d+)\/messages$/)[1]
  if(init.method==='GET'){reads++;const after=u.searchParams.get('after'),all=rooms[c].filter(m=>!after||BigInt(m.id)>BigInt(after)).reverse();return answer(all.slice(0,Number(u.searchParams.get('limit'))))}
  const m={id:String(++id),type:0,author:{id:'900000',bot:true},timestamp:new Date(time).toISOString(),c,...JSON.parse(init.body)};rooms[c].push(m);sent.push(m);return answer(m)
}
const write=(content,{to,from='100001',mention=!!to,at=time,room='11111',...more}={})=>{rooms[room].push({id:String(++id),type:to?19:0,author:{id:from},content,timestamp:new Date(at).toISOString(),mentions:mention?[{id:'900000'}]:[],...(to?{message_reference:{message_id:to},referenced_message:{author:{id:'900000'}}}:{}),...more})}
const item=(role,more={})=>({role,task:'x',mandate:'y',scope:'inherit',tools:'',selection:s,instance:1,instances:1,...more})
const part=(n,state,more={})=>({id:'o'+n,key:'SX-'+n,goal:'Goal '+n,state,note:'',history:[{at:1}],runs:[],items:[item('Engineer')],index:0,planner:s,brief:'',rev:0,...more})
const objectives=[
  part(1,'blocked',{note:'Engineer is blocked. Read its report.'}),
  part(2,'staffing',{milestone:true,index:-1,items:[],proposal:{objectives:[]}}),
  part(3,'blocked',{note:'Reviewer asks for changes.',items:[item('Engineer',{result:'done'}),item('Reviewer',{scope:'read only'})],index:1,runs:[{sid:'x',index:0,role:'Engineer',passed:true,reply:'a',commit:'c'},{sid:'y',index:1,role:'Reviewer',reply:'CHANGES_NEEDED'}]}),
  part(4,'verification',{index:1}),part(5,'staffing',{index:-1,items:[]}),part(7,'blocked',{note:'Reviewer could not pass this.',items:[item('Engineer',{result:'done'}),item('Reviewer',{scope:'read only'})],index:1,runs:[{sid:'x7',index:0,role:'Engineer',passed:true,reply:'a',commit:'c'},{sid:'y7',index:1,role:'Reviewer',reply:'Secret detail\nOWNER DECISION\nRed or blue? I recommend blue.\nBLOCKED'}]}),part(6,'backlog')]
const file=join(dir,'board.json');writeFileSync(file,JSON.stringify({rev:1,projects:[{id:'p',name:'Sand',key:'SX',last:6,cwd:dir,objectives,brief:'',memory:{}}],presets:[]}))
const plans={providers:[{provider:'openai',measuredMinutesAgo:0,windows:[{window:'w',leftPct:80,resetsAt:new Date(Date.now()+9e6).toISOString()}]}]}
const ctx={get:()=>undefined,agents:{get:()=>undefined},sessionController:{},workspaceRegistry:{archiveSession:async()=>{}},tools:{get:()=>({execute:async()=>JSON.stringify(plans)})},llm:{listProviders:()=>[{id:'openai'}],listModels:async()=>[{id:'m'}],resolveModelInfo:async()=>({})}}
const app=engine(ctx,file,dir),get=n=>app.db.projects[0].objectives.find(o=>o.key==='SX-'+n),vault={}
const held=asks({open:new Map(),live:sid=>app.db.projects.flatMap(p=>p.objectives).find(o=>o.live?.sid===sid)?.live})
const cfg=join(dir,'discord.json'),make=()=>notifier({asked:held.open,file:cfg,board:()=>app.db,credentials:()=>({resolve:async r=>vault[r]&&{value:vault[r]},set:async(r,v)=>{vault[r]=v},unset:async r=>{delete vault[r]}}),action:a=>app.action(a),fetch,connect:o=>{if(buttonsOn===null)o.problem('No connection');return {ready:buttonsOn,close(){}}},hold:0,now:()=>time})
let buttonsOn=null,n
// null: the live connection failed. false: it is not up yet.
n=make();const last=()=>sent.at(-1).content,says=async(re,...a)=>{const k=sent.length;write(...a);await n.tick();assert.equal(sent.length,k+1,'one answer to '+a[0]);assert.match(last(),re)},quiet=async(...a)=>{const k=sent.length;write(...a);await n.tick();assert.equal(sent.length,k,'no answer to '+a[0])}
const about=n=>sent.findLast(m=>m.embeds?.[0].title.startsWith(`SX-${n} `))
try{
  await n.action({op:'discordToken',token});await n.action({op:'discordChannels',attention:'11111',progress:'22222'})
  // People: tagging and replying are separate choices
  let st=await n.action({op:'discordFind',query:'li'});assert.deepEqual(st.found,[{id:'100002',name:'lisa',user:'lisa'}]);assert.deepEqual(st.owner,{id:'100001',name:'Robin'})
  await assert.rejects(n.action({op:'discordFind',query:'zz'}),/Nobody/);await assert.rejects(n.action({op:'discordPerson',id:'<@1>'}),/from the list/)
  await n.action({op:'discordPerson',...st.owner});st=await n.action({op:'discordPerson',id:'100002',name:'lisa'});assert.deepEqual(st.people.map(x=>[x.tag,x.reply]),[[true,false],[true,false]])
  await n.action({op:'discordPerson',id:'100002',tag:false})
  write('<@900000> pause SX-1',{mention:true});reads=0;await n.tick();assert.equal(reads,0,'reads nothing until somebody may reply')
  const first=about(1);assert.equal(first.content,'<@100001>');assert.deepEqual(first.allowed_mentions,{parse:[],users:['100001']});assert.ok(!/Reply/.test(first.embeds[0].description))
  await n.action({op:'discordPerson',id:'100001',reply:true});await n.tick();const k=sent.length;await n.tick();assert.equal(sent.length,k,'messages from before are not carried out')
  // Only people who may reply, only when addressed, never bots
  await quiet('continue SX-1');await quiet('continue',{to:first.id,from:'7',author:{id:'100001',bot:true}});await quiet('continue',{to:first.id,webhook_id:'8'})
  await says(/Only people allowed/,'continue',{to:first.id,from:'100002'});assert.deepEqual(sent.at(-1).allowed_mentions,{parse:[]});await quiet('continue',{to:first.id,from:'100002'})
  await says(/I got no text/,'',{to:first.id,mention:false});await says(/nothing was done/,'continue',{to:first.id,at:time-700000});assert.equal(get(1).state,'blocked')
  // Commands
  await says(/SX-3\*\* · Blocked[\s\S]*SX-4\*\* · Ready to accept/,'<@900000> status',{mention:true});assert.ok(!/SX-6/.test(last()))
  await says(/takes no extra text/,'continue but skip the tests',{to:first.id});await says(/not here/,'approve',{to:about(2).id});await says(/not here/,'merge it',{to:about(4).id});await says(/I understand/,'hello',{to:first.id});await says(/Which one/,'<@900000> pause',{mention:true});await says(/don't know SX-99/,'<@900000> pause SX-99',{mention:true})
  assert.deepEqual([1,2,3,4].map(i=>get(i).state),['blocked','staffing','blocked','verification'],'nothing changed so far')
  await says(/SX-1 continues/,'Continue',{to:first.id});assert.equal(get(1).state,'queued');await says(/has changed since/,'continue',{to:first.id})
  await says(/SX-1 is paused/,'<@900000> pause sx-1',{mention:true});assert.equal(get(1).state,'paused');await says(/not running/,'pause',{to:first.id});await says(/SX-1 continues/,'<@!900000> retry SX-1',{mention:true})
  await says(/SX-3 continues/,'continue',{to:about(3).id});assert.deepEqual(get(3).items.map(x=>x.role),['Engineer','Reviewer','Engineer','Reviewer']);assert.equal(get(3).state,'queued')
  await says(/Write what should change/,'feedback',{to:about(2).id});await says(/revised plan/,'feedback: SX-1 first, then smaller parts',{to:about(2).id});assert.deepEqual([get(2).state,get(2).feedback],['queued','SX-1 first, then smaller parts'])
  // An agent's question is posted, its report is not
  const ask7=about(7).embeds[0];assert.match(ask7.title,/Needs your decision/);assert.match(ask7.description,/Reviewer asks:\nRed or blue\? I recommend blue\./);assert.match(hint(get(7)),/Reply `answer`/);assert.ok(!/Secret detail/.test(ask7.description))
  await says(/Write your decision/,'answer',{to:about(7).id});await says(/not waiting for an answer/,'<@900000> answer SX-1 blue',{mention:true});await says(/Reviewer tries again/,'answer: Blue, as you say',{to:about(7).id})
  assert.deepEqual([get(7).state,get(7).index,get(7).decisions[0].text],['queued',1,'Blue, as you say']);await says(/has changed since/,'answer red',{to:about(7).id})
  await says(/no milestone plan/,'feedback smaller',{to:about(5).id});await says(/can't be continued/,'continue',{to:about(4).id})
  plans.providers[0].windows[0].leftPct=1;await app.action({op:'pause',project:'p',id:'o1',orev:get(1).rev});await says(/eligible model/,'<@900000> continue SX-1',{mention:true});assert.equal(get(1).state,'paused')
  // A question: the card and Discord both offer it, the first answer wins
  const q=[{id:'a',question:'Which one?',options:[{label:'Red',description:'warm'},{label:'Blue'}]},{id:'b',question:'Which sizes?',options:[{label:'S'},{label:'M'},{label:'L'}],multiSelect:true},{id:'c',question:'Why?'}]
  Object.assign(get(1),{state:'running',live:{sid:'sess',role:'Engineer'}});const agent={id:'sess'}
  let signal,card;const ask=(questions=q,a=agent,own=new AbortController())=>{const r={questions,agent:a,signal:own.signal};return held.question(r,()=>{signal=r.signal;return new Promise((res,rej)=>{card=res;r.signal.addEventListener('abort',()=>rej(r.signal.reason))})})}
  let got=ask();await n.tick();let post=about(1);assert.match(post.embeds[0].title,/Needs your answer/);assert.match(post.embeds[0].description,/Engineer asks:[\s\S]*`1` Red · warm[\s\S]*3 lines/);assert.equal(post.content,'<@100001>')
  await says(/There are 3 questions/,'1',{to:post.id});await says(/from 1 to 2 for question 1/,'3\n1\nx',{to:post.id});await says(/Choose one option/,'1,2\n1\nx',{to:post.id});assert.equal(signal.aborted,false)
  await says(/Sent to Engineer: Blue · S, L · your text/,'2\n1, 3\nbecause pause',{to:post.id})
  assert.deepEqual(await got,{answers:[{id:'a',selected:['Blue']},{id:'b',selected:['S','L']},{id:'c',selected:[],custom:'because pause'}]});assert.equal(signal.aborted,true,'the card in DSH closes')
  await says(/no longer open/,'1\n1\nx',{to:post.id})
  got=ask([q[2]]);await n.tick();post=about(1);card({answers:[{id:'c',selected:[],custom:'in DSH'}]});assert.equal((await got).answers[0].custom,'in DSH');await says(/no longer open/,'late',{to:post.id})
  const own=new AbortController();got=ask([q[2]],agent,own);own.abort(Error('stopped'));await assert.rejects(got,/stopped/)
  // Plan reviews and permission requests are never offered in Discord
  const still=sent.length;got=ask([{...q[0],intent:{kind:'approval'}}]);await n.tick();card('here');await got;const p=new AbortController();got=held.permission({agent,toolName:'pwsh',signal:p.signal},()=>new Promise(r=>card=r));await n.tick();card('rejected');await got;assert.equal(sent.length,still)
  get(1).input=true;await n.tick();post=about(1);assert.match(post.embeds[0].title,/Needs your decision/);await says(/permission request/,'yes',{to:post.id})
  // Restart: known posts, no repeats. Later removal stops reading
  n.close();n=make();const before=sent.length;await n.tick();assert.equal(sent.length,before);await says(/permission request/,'1',{to:post.id})
  await n.action({op:'discordTest'});assert.equal(sent.at(-2).content,'<@100001>');assert.equal(sent.at(-1).content,undefined,'progress tags nobody')
  await n.action({op:'discordPerson',id:'100001',remove:true});reads=0;await n.tick();assert.equal(reads,0);assert.ok(!readFileSync(cfg,'utf8').includes(token))
  assert.deepEqual(answers([q[0]],'blue'),[{id:'a',selected:['Blue']}]);assert.deepEqual(answers([q[2]],'2'),[{id:'c',selected:[],custom:'2'}]);assert.deepEqual(answers([q[0]],'skip'),[{id:'a',selected:[]}])
  assert.equal(nextStep(part(9,'blocked',{index:1})),undefined);assert.equal(nextStep(part(9,'blocked',{live:{sid:'z'}})),undefined);assert.deepEqual(nextStep(part(9,'blocked',{unsaved:true})),{op:'recheck'});assert.deepEqual(nextStep(part(9,'paused',{milestone:true,items:[]})),{op:'continue'});assert.equal(nextStep(part(9,'blocked',{review:{fixer:null}})),undefined)
  n.close();console.log('PASS people, tagging, replies, commands, questions and limits')
  // --- Buttons
  buttonsOn=true;time+=60000;plans.providers[0].windows[0].leftPct=80;const reset=(k,x)=>Object.assign(get(k),x,{input:false,live:x.live??null});reset(1,{state:'blocked',note:'Engineer is blocked. Read its report.',history:[{at:1},{at:2},{at:3}]});reset(2,{state:'staffing',index:-1,items:[],proposal:{objectives:[]},history:[{at:1},{at:2},{at:3}]})
  n=make();await n.action({op:'discordPerson',id:'100001',name:'Robin'});await n.action({op:'discordPerson',id:'100001',reply:true});await n.tick()
  const labels=m=>(m.components||[]).flatMap(x=>x.components).map(x=>x.label),press=async(m,id,{user='100001',type=3,values}={})=>{const from=calls.length;await n.press({id:'77',token:'tk',application_id:'900000',type,channel_id:'11111',member:{user:{id:user}},message:{id:m.id,channel_id:'11111'},data:{custom_id:id,...(values?{components:values.map(value=>({components:[{value}]}))}:{})}});return calls.slice(from)}
  let one=about(1),two=about(2);assert.deepEqual(labels(one),['New attempt']);assert.ok(!/_Reply/.test(one.embeds[0].description));assert.deepEqual(labels(two),['Revise plan…']);assert.match(two.embeds[0].description,/Approve it in Workstreams/);assert.deepEqual(labels(about(4)),[],'accepting stays in Workstreams')
  let out=await press(one,'ws:continue',{user:'100002'});assert.equal(out.length,1);assert.equal(out[0][2].data.flags,64);assert.match(out[0][2].data.content,/Only people allowed/);assert.equal(get(1).state,'blocked')
  assert.deepEqual(await press(one,'other:continue'),[]);assert.match((await press({id:'1'},'ws:continue'))[0][2].data.content,/too old/)
  out=await press(one,'ws:continue');assert.equal(get(1).state,'queued');assert.deepEqual(out.map(x=>[x[0],x[1].split('/')[1],x[2].type]),[['POST','interactions',5],['PATCH','webhooks',undefined],['PATCH','channels',undefined]]);assert.match(out[1][2].content,/^\*\*Robin:\*\* SX-1 continues/);assert.deepEqual(out[2][2],{components:[]})
  out=await press(one,'ws:continue');assert.match(out[0][2].data.content,/already settled/);assert.equal(out.length,2,'a second press changes nothing')
  out=await press(two,'ws:feedback');assert.equal(out[0][2].type,9);assert.equal(out[0][2].data.components.length,1);assert.equal(get(2).state,'staffing');await press(two,'ws:feedback',{type:5,values:['Smaller\nparts']});assert.deepEqual([get(2).state,get(2).feedback],['queued','Smaller\nparts'])
  // Research: an answer goes on, sending back is a separate step
  {
    const study=()=>reset(1,{state:'blocked',index:0,items:[item('Researcher',{scope:'read only'}),item('Engineer')],asks:{sid:'s',role:'Researcher',changes:false,research:true,next:'Engineer',question:'Go on?'},review:undefined})
    study();const o=get(1);assert.deepEqual(nextStep(o),{op:'decide',then:'next'});assert.match(hint(o),/`answer`[^]*to go on to Engineer[^]*`more`/)
    const got=[],say=text=>reply({text,post:{o:o.id,key:'k'},board:()=>({projects:[{id:'p',objectives:[o]}]}),needs:()=>({key:'k'}),run:f=>f(),action:async a=>{got.push([a.op,a.then,a.text])}})
    assert.match(await say('answer follow it'),/Engineer goes on/);assert.match(await say('more check ferns'),/Researcher tries again/);assert.match(await say('continue'),/continues/)
    assert.deepEqual(got,[['decide','next','follow it'],['decide','retry','check ferns'],['decide','next',undefined]])
    assert.deepEqual(buttons(o,{}).flatMap(x=>x.components).map(x=>x.label),['Answer and go on…','Send back…','Go on']);delete o.asks
  }
  // Questions: options as buttons, several questions as a form
  reset(1,{state:'running',live:{sid:'sess',role:'Engineer'}});got=ask([q[0]]);await n.tick();post=about(1);assert.deepEqual(labels(post),['Red','Blue','Other answer…','Skip']);out=await press(post,'ws:pick:2');assert.deepEqual(await got,{answers:[{id:'a',selected:['Blue']}]});assert.match(out[1][2].content,/Sent to Engineer: Blue/)
  assert.match((await press(post,'ws:pick:1'))[0][2].data.content,/already settled/)
  got=ask();await n.tick();post=about(1);assert.deepEqual(labels(post),['Answer…']);out=await press(post,'ws:answer');assert.equal(out[0][2].data.components.length,3);await press(post,'ws:answer',{type:5,values:['1','1,2','two\nlines']});assert.deepEqual((await got).answers.map(x=>x.custom??x.selected),[['Red'],['S','M'],'two lines'])
  n.close();buttonsOn=false
  // Without a connection the message still goes out after a moment, with the written hint
  reset(1,{state:'blocked',note:'Again blocked.',history:[{at:1},{at:2},{at:3},{at:4}]});n=make();let was=sent.length;await n.tick();assert.equal(sent.length,was,'waits for the connection first');time+=16000;await n.tick();assert.deepEqual(labels(about(1)),[]);assert.match(about(1).embeds[0].description,/Reply/);n.close()
  console.log('PASS Discord buttons, forms, double presses and strangers')
  // --- The live connection
  {
    const made=[],got=[],said=[];class Fake{constructor(url){this.url=url;this.out=[];made.push(this)}send(x){this.out.push(JSON.parse(x))}close(c){this.closed=c}in(x){this.onmessage({data:JSON.stringify(x)})}}
    const until=async f=>{for(let i=0;i<1000&&!f();i++)await new Promise(r=>setTimeout(r,10));assert.ok(f(),String(f))}
    const g=gateway({token:'tk',on:d=>got.push(d),problem:x=>said.push(x),WebSocket:Fake,retry:()=>5});const a=made[0];assert.match(a.url,/^wss:\/\/gateway\.discord\.gg\/\?v=10/)
    a.in({op:10,d:{heartbeat_interval:60000}});assert.equal(a.out[0].op,2);assert.equal(a.out[0].d.intents,0);assert.equal(g.ready,false);a.in({op:0,t:'READY',s:1,d:{session_id:'S',resume_gateway_url:'wss://again.example'}});assert.ok(g.ready)
    a.in({op:0,t:'INTERACTION_CREATE',s:2,d:{id:'9'}});assert.deepEqual(got,[{id:'9'}]);a.in({op:1});assert.deepEqual(a.out.at(-1),{op:1,d:2})
    a.onclose({code:1006});assert.ok(!g.ready);await until(()=>made.length===2);assert.match(made[1].url,/^wss:\/\/again\.example/);made[1].in({op:10,d:{heartbeat_interval:20}});assert.deepEqual(made[1].out[0],{op:6,d:{token:'tk',session_id:'S',seq:2}});made[1].in({op:0,t:'RESUMED',s:3,d:{}})
    await until(()=>made.length===3);assert.equal(made[1].closed,4000,'no answer to a heartbeat: connects again')
    made[2].in({op:10,d:{heartbeat_interval:60000}});made[2].in({op:9,d:false});await until(()=>made.length===4);made[3].in({op:10,d:{heartbeat_interval:60000}});assert.equal(made[3].out[0].op,2,'a lost session starts anew')
    made[3].onclose({code:4004});assert.match(said.at(-1),/rejected the bot token/);await new Promise(r=>setTimeout(r,60));assert.equal(made.length,4,'gives up on a bad token');g.close()
  }
  console.log('PASS live connection: start, resume, lost heartbeats and refusal')
}finally{app.close();rmSync(dir,{recursive:true,force:true})}