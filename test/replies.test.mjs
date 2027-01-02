import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {engine} from '../src/engine/core.js'
import {notifier,ref,needs} from '../src/discord/notify.js'
import {gateway} from '../src/discord/gateway.js'
import {covered,permissionCard,questionCard,planCard,reportCard} from '../src/discord/cards.js'
import {answers,nextStep,hint,buttons,reply,mayNot} from '../src/discord/replies.js'
import {asks} from '../src/engine/asks.js'

const dir=mkdtempSync(join(tmpdir(),'workstreams-replies-')),token='t'.repeat(60),s={provider:'openai',model:'m'}
let time=Date.parse('2026-12-22T15:00:00Z'),id=1000n,rooms={11111:[],22222:[]},sent=[],reads=0;const calls=[]
const answer=(body,status=200)=>({ok:status<300,status,headers:new Headers(),json:async()=>body})
async function fetch(url,init){
  if(url.includes('cdn.discordapp.com')){assert.ok(!init.headers,'no token goes to the file server');return {ok:!url.includes('lost'),status:200,arrayBuffer:async()=>Buffer.from('data')}}
  const u=new URL(url),path=u.pathname.replace('/api/v10','')
  if(/^\/(interactions|webhooks)\//.test(path)||init.method==='PATCH'){const form=init.body?.get,data=JSON.parse(form?init.body.get('payload_json'):init.body);if(form&&noFiles)return answer({},403);if(form)data.file=await init.body.get('files[0]').text();calls.push([init.method,path,data]);if(path.startsWith('/webhooks/'))return answer({id:String(++id)});return {ok:true,status:204,headers:new Headers(),json:async()=>{throw Error('empty')}}}
  if(path==='/users/@me')return answer({id:'900000'})
  if(path==='/applications/@me')return answer({id:'900000',name:'Bot',owner:{id:'100001',username:'robin',global_name:'Robin'}})
  if(path==='/users/@me/guilds')return answer([{id:'1',name:'Home'}])
  if(path==='/guilds/1/channels')return answer([])
  if(path==='/guilds/1/members/search')return answer(u.searchParams.get('query')==='li'?[{nick:null,user:{id:'100002',username:'lisa'}},{user:{id:'5',username:'librarian',bot:true}}]:[])
  const c=path.match(/^\/channels\/(\d+)\/messages$/)[1]
  if(init.method==='GET'){reads++;const after=u.searchParams.get('after'),all=rooms[c].filter(m=>!after||BigInt(m.id)>BigInt(after)).reverse();return answer(all.slice(0,Number(u.searchParams.get('limit'))))}
  const m={id:String(++id),type:0,author:{id:'900000',bot:true},timestamp:new Date(time).toISOString(),c,...JSON.parse(init.body?.get?.('payload_json')??init.body)};if(pauseAt&&sent.length>=pauseAt&&!init.body?.get){pauseAt=0;return answer({},429)}if(refuseAll&&(m.components||init.body?.get))return answer({},400);if(init.body?.get){if(noFiles)return answer({},403);m.file=await init.body.get('files[0]').text()}rooms[c].push(m);sent.push(m);return answer(m)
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
const held=asks({hand:(sid,list)=>app.hand(sid,list),open:new Map(),live:sid=>app.db.projects.flatMap(p=>p.objectives).find(o=>o.live?.sid===sid)?.live})
const cfg=join(dir,'discord.json'),make=()=>notifier({asked:held.open,give:held.give,attach:app.attach,offer:o=>app.offer(o),file:cfg,board:()=>app.db,credentials:()=>({resolve:async r=>vault[r]&&{value:vault[r]},set:async(r,v)=>{vault[r]=v},unset:async r=>{delete vault[r]}}),action:a=>app.action(a),fetch,connect:o=>{if(buttonsOn===null)o.problem('No connection');return {ready:buttonsOn,close(){}}},hold:0,now:()=>time})
let buttonsOn=null,pauseAt=0,noFiles=false,refuseAll=false,n
// null: the live connection failed. false: it is not up yet.
n=make();const last=()=>sent.at(-1).content,says=async(re,...a)=>{const k=sent.length;write(...a);await n.tick();assert.equal(sent.length,k+1,'one answer to '+a[0]);assert.match(last(),re)},quiet=async(...a)=>{const k=sent.length;write(...a);await n.tick();assert.equal(sent.length,k,'no answer to '+a[0])}
const about=n=>sent.findLast(m=>m.embeds?.[0].title.startsWith(`SX-${n} `))
try{
  await n.action({op:'discordToken',token});await n.action({op:'discordChannels',attention:'11111',progress:'22222',hush:'off'})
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
  await says(/takes no extra text/,'continue but skip the tests',{to:first.id});await says(/not approve/,'approve',{to:about(2).id});await says(/takes no extra text|not approve/,'merge it',{to:about(4).id});await says(/exact word/,'yes',{to:about(4).id});await says(/I understand/,'hello',{to:first.id});await says(/Which one/,'<@900000> pause',{mention:true});await says(/don't know SX-99/,'<@900000> pause SX-99',{mention:true})
  assert.deepEqual([1,2,3,4].map(i=>get(i).state),['blocked','staffing','blocked','verification'],'nothing changed so far')
  await says(/SX-1 continues/,'Continue',{to:first.id});assert.equal(get(1).state,'queued');await says(/has changed since/,'continue',{to:first.id})
  await says(/SX-1 is paused/,'<@900000> pause sx-1',{mention:true});assert.equal(get(1).state,'paused');await says(/not running/,'pause',{to:first.id});await says(/SX-1 continues/,'<@!900000> retry SX-1',{mention:true})
  await says(/SX-3 continues/,'continue',{to:about(3).id});assert.deepEqual(get(3).items.map(x=>x.role),['Engineer','Reviewer','Engineer','Reviewer']);assert.equal(get(3).state,'queued')
  await says(/Write what should change/,'feedback',{to:about(2).id});await says(/revised plan/,'feedback: SX-1 first, then smaller parts',{to:about(2).id});assert.deepEqual([get(2).state,get(2).feedback],['queued','SX-1 first, then smaller parts'])
  // An agent's question is posted, its report is not
  const ask7=about(7).embeds[0];assert.match(ask7.title,/Needs your decision/);assert.match(ask7.description,/Reviewer asks:\nRed or blue\? I recommend blue\./);assert.match(hint(get(7)),/Reply `answer`/);assert.ok(!/Secret detail/.test(ask7.description))
  await says(/Write your decision/,'answer',{to:about(7).id});await says(/not waiting for an answer/,'<@900000> answer SX-1 blue',{mention:true});await says(/Nothing was sent yet/,'answer: Blue, as you say',{to:about(7).id});assert.equal(get(7).state,'blocked');await says(/Reviewer checks again/,'answer check: Blue, as you say',{to:about(7).id})
  assert.deepEqual([get(7).state,get(7).index,get(7).decisions[0].text],['queued',1,'Blue, as you say']);await says(/has changed since/,'answer red',{to:about(7).id})
  await says(/no milestone plan/,'feedback smaller',{to:about(5).id});await says(/can't be continued/,'continue',{to:about(4).id})
  plans.providers[0].windows[0].leftPct=1;await app.action({op:'pause',project:'p',id:'o1',orev:get(1).rev});await says(/eligible model/,'<@900000> continue SX-1',{mention:true});assert.equal(get(1).state,'paused')
  // A question: the card and Discord both offer it, the first answer wins
  const q=[{id:'a',question:'Which one?',options:[{label:'Red',description:'warm'},{label:'Blue'}]},{id:'b',question:'Which sizes?',options:[{label:'S'},{label:'M'},{label:'L'}],multiSelect:true},{id:'c',question:'Why?'}]
  Object.assign(get(1),{state:'running',live:{sid:'sess',role:'Engineer'}});const agent={id:'sess'}
  let signal,card;const ask=(questions=q,a=agent,own=new AbortController())=>{const r={questions,agent:a,signal:own.signal};return held.question(r,()=>{signal=r.signal;return new Promise((res,rej)=>{card=res;r.signal.addEventListener('abort',()=>rej(r.signal.reason))})})}
  let got=ask();await n.tick();let post=about(1);assert.match(post.embeds[0].title,/Needs your answer/);assert.match(post.embeds[0].description,/Engineer\*\* has 3 questions[\s\S]*1 of 3[\s\S]*`1` \*\*Red\*\* · warm[\s\S]*3 lines/);assert.equal(post.content,'<@100001>')
  await says(/There are 3 questions/,'1',{to:post.id});await says(/from 1 to 2 for question 1/,'3\n1\nx',{to:post.id});await says(/Choose one option/,'1,2\n1\nx',{to:post.id});assert.equal(signal.aborted,false)
  await says(/Sent to Engineer: Blue · S, L · your text/,'2\n1, 3\nbecause pause',{to:post.id})
  assert.deepEqual(await got,{answers:[{id:'a',selected:['Blue']},{id:'b',selected:['S','L']},{id:'c',selected:[],custom:'because pause'}]});assert.equal(signal.aborted,true,'the card in DSH closes')
  await says(/already answered/,'1\n1\nx',{to:post.id})
  got=ask([q[2]]);await n.tick();post=about(1);card({answers:[{id:'c',selected:[],custom:'in DSH'}]});assert.equal((await got).answers[0].custom,'in DSH');await says(/already answered/,'late',{to:post.id})
  const own=new AbortController();got=ask([q[2]],agent,own);own.abort(Error('stopped'));await assert.rejects(got,/stopped/)
  // Without the right to approve, plan reviews and permission requests are not offered in Discord
  const still=sent.length;got=ask([{...q[0],intent:{kind:'approval'}}]);await n.tick();card('here');await got;const p=new AbortController();got=held.permission({agent,toolName:'pwsh',signal:p.signal},()=>new Promise(r=>card=r));await n.tick();card('rejected');await got;assert.equal(sent.length,still)
  get(1).input=true;await n.tick();post=about(1);assert.match(post.embeds[0].title,/Needs your decision/);await says(/Open it in Workstreams/,'yes',{to:post.id})
  // Restart: known posts, no repeats. Later removal stops reading
  n.close();n=make();const before=sent.length;await n.tick();assert.equal(sent.length,before);await says(/Open it in Workstreams/,'1',{to:post.id})
  await n.action({op:'discordTest'});assert.equal(sent.at(-2).content,'<@100001>');assert.equal(sent.at(-1).content,undefined,'progress tags nobody')
  await n.action({op:'discordPerson',id:'100001',remove:true});reads=0;await n.tick();assert.equal(reads,0);assert.ok(!readFileSync(cfg,'utf8').includes(token))
  assert.deepEqual(answers([q[0]],'blue'),[{id:'a',selected:['Blue']}]);assert.deepEqual(answers([q[2]],'2'),[{id:'c',selected:[],custom:'2'}]);assert.deepEqual(answers([q[0]],'skip'),[{id:'a',selected:[]}])
  assert.equal(nextStep(part(9,'blocked',{index:1})),undefined);assert.equal(nextStep(part(9,'blocked',{live:{sid:'z'}})),undefined);assert.deepEqual(nextStep(part(9,'blocked',{unsaved:true})),{op:'recheck'});assert.deepEqual(nextStep(part(9,'paused',{milestone:true,items:[]})),{op:'continue'});assert.equal(nextStep(part(9,'blocked',{review:{fixer:null}})),undefined)
  n.close();console.log('PASS people, tagging, replies, commands, questions and limits')
  // --- Buttons
  buttonsOn=true;time+=60000;plans.providers[0].windows[0].leftPct=80;const reset=(k,x)=>Object.assign(get(k),x,{input:false,live:x.live??null});reset(1,{state:'blocked',note:'Engineer is blocked. Read its report.',history:[{at:1},{at:2},{at:3}]});reset(2,{state:'staffing',index:-1,items:[],proposal:{objectives:[]},history:[{at:1},{at:2},{at:3}]})
  n=make();await n.action({op:'discordPerson',id:'100001',name:'Robin'});await n.action({op:'discordPerson',id:'100001',reply:true});await n.tick()
  const labels=m=>(m.components||[]).flatMap(x=>x.components).map(x=>x.label),press=async(m,id,{user='100001',type=3,values}={})=>{const from=calls.length;await n.press({id:'77',token:'tk',application_id:'900000',type,channel_id:'11111',member:{user:{id:user}},message:{id:m.id,channel_id:'11111'},data:{custom_id:id,...(values?type===5?{components:values.map(value=>({components:[{value}]}))}:{values}:{})}});return calls.slice(from)}
  let one=about(1),two=about(2);assert.deepEqual(labels(one),['New attempt']);assert.ok(!/_Reply/.test(one.embeds[0].description));assert.deepEqual(labels(two),['Revise plan…']);assert.match(two.embeds[0].description,/Approve it in Workstreams/);assert.deepEqual(labels(about(4)),[],'accepting stays in Workstreams')
  let out=await press(one,'ws:continue',{user:'100002'});assert.equal(out.length,1);assert.equal(out[0][2].data.flags,64);assert.match(out[0][2].data.content,/Only people allowed/);assert.equal(get(1).state,'blocked')
  assert.deepEqual(await press(one,'other:continue'),[]);assert.match((await press({id:'1'},'ws:continue'))[0][2].data.content,/too old/)
  out=await press(one,'ws:continue');assert.equal(get(1).state,'queued');assert.deepEqual(out.map(x=>[x[0],x[1].split('/')[1],x[2].type]),[['POST','interactions',5],['PATCH','webhooks',undefined],['PATCH','channels',undefined]]);assert.match(out[1][2].content,/^\*\*Robin:\*\* SX-1 continues/);assert.deepEqual(out[2][2],{components:[]})
  out=await press(one,'ws:continue');assert.match(out[0][2].data.content,/already settled/);assert.equal(out.length,2,'a second press changes nothing')
  out=await press(two,'ws:feedback');assert.equal(out[0][2].type,9);assert.deepEqual(out[0][2].data.components.map(x=>[x.type,x.component.type,x.component.required]),[[18,4,true],[18,19,false]]);assert.equal(get(2).state,'staffing');await press(two,'ws:feedback',{type:5,values:['Smaller\nparts']});assert.deepEqual([get(2).state,get(2).feedback],['queued','Smaller\nparts'])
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
  reset(1,{state:'running',live:{sid:'sess',role:'Engineer'}});got=ask([q[0]]);await n.tick();post=about(1);assert.deepEqual(labels(post),['Red','Blue','Other answer…','Skip']);out=await press(post,'ws:pick:0:2');assert.deepEqual(await got,{answers:[{id:'a',selected:['Blue']}]});assert.match(out[1][2].content,/Sent to Engineer: Blue/)
  assert.match((await press(post,'ws:pick:0:1'))[0][2].data.content,/already settled/)
  // Finished, but with an open question: an answer, or with the right to approve also as it is
  {const o={key:'A-1',state:'blocked',items:[item('Engineer')],index:0,runs:[],asks:{sid:'s',role:'Engineer',done:true,question:'Ship it?'}},names=x=>buttons(o,{},undefined,x).flatMap(x=>x.components).map(x=>x.label);assert.deepEqual([names(),names({may:true})],[['Answer…'],['Answer…','Finish as it is']]);assert.equal(nextStep(o),undefined);assert.match(hint(o,true),/Engineer then goes on with it\. Reply .next. to go on without that: finish as it is/)}
  // Several questions, one after another in the same message
  got=ask();await n.tick();post=about(1);assert.deepEqual(labels(post),['Red','Blue','Other answer…','Skip']);out=await press(post,'ws:pick:0:1');assert.equal(out.length,1);assert.equal(out[0][2].type,7);assert.match(out[0][2].data.embeds[0].description,/✅ Red[^]*2 of 3/)
  assert.match((await press(post,'ws:pick:0:2'))[0][2].data.content,/just answered/,'a double press does not answer the next one')
  const menu=out[0][2].data.components[0].components[0];assert.deepEqual([menu.type,menu.max_values,menu.options.map(x=>x.label)],[3,3,['S','M','L']]);out=await press(post,'ws:pick:1',{values:['1','2']});assert.match(out[0][2].data.embeds[0].description,/✅ S, M/);assert.deepEqual(labels(out[0][2].data),['Answer…','Skip'])
  out=await press(post,'ws:answer:2');assert.equal(out[0][2].data.custom_id,'ws:answer:2');out=await press(post,'ws:answer:2',{type:5,values:['two\nlines']});assert.match(out[1][2].content,/Sent to Engineer/);assert.deepEqual((await got).answers.map(x=>x.custom??x.selected),[['Red'],['S','M'],'two\nlines'])
  // --- Options that a session wrote in its report
  {
    const asked1=(question,more={})=>reset(1,{state:'blocked',index:0,items:[item('Engineer'),item('Reviewer',{scope:'read only'})],asks:{sid:'s1',role:'Engineer',question},open:undefined,review:undefined,history:[...get(1).history,{at:time}],...more}),kind=x=>x.components.map(y=>[y.type,y.component?.type,y.content])
    const text='Which look?\n- A (recommended): calm\n- B: loud';asked1(text);get(1).runs=[{sid:'s1',index:0,role:'Engineer',reply:'Done.\nOWNER DECISION\n'+text+'\n\nBLOCKED',at:1,endedAt:2}];await n.tick();post=about(1)
    assert.deepEqual(labels(post).slice(0,3),['A (recommended): calm','B: loud','Other answer…']);assert.match(post.embeds[0].description,/Which look\?/)
    // The form shows the question again, because it covers the message
    out=await press(post,'ws:answer');assert.equal(out[0][2].type,9);assert.deepEqual(kind(out[0][2].data),[[10,undefined,text],[18,4,undefined],[18,19,undefined]]);assert.equal(out[0][2].data.components[1].label,'Your answer');assert.equal(get(1).state,'blocked')
    out=await press(post,'ws:say:0:2');assert.match(out[1][2].content,/tries again with your answer/);assert.equal(get(1).state,'queued');assert.equal(get(1).decisions.at(-1).text,'Option B: loud');assert.match((await press(post,'ws:say:0:1'))[0][2].data.content,/already settled/)
    // A review: an option that says what follows is sent at once. Anything else waits for one more press
    {
      const q1='Is 59 fine?\n- A: set 60\n- B: leave it',checked=then=>{asked1(q1,{index:1,items:[item('Installer',{result:'done'}),item('QA',{scope:'read only'}),item('Installer',{task:'Delete the old tools.'})],runs:[{sid:'m',index:0,role:'Installer',passed:true,reply:'a',commit:'c'},{sid:'s1',index:1,role:'QA',reply:'OWNER DECISION\n'+q1+'\n\nBLOCKED',at:1,endedAt:2}],asks:{sid:'s1',role:'QA',next:'Installer',question:q1,...(then?{then}:{})},review:{sid:'s1',role:'QA',fixer:'Installer'},decisions:undefined})}
      checked([['fix','next']]);await n.tick();post=about(1);assert.match(post.embeds[0].description,/A: Installer fixes it, then QA checks again\./);assert.match((await press(post,'ws:say:0:2')).at(-1)[2].content??'',/not approve/);assert.equal(get(1).state,'blocked')
      out=await press(post,'ws:say:0:1');assert.match(out[1][2].content,/Installer fixes it, then QA checks again/);assert.deepEqual([get(1).state,get(1).index,get(1).items.length,get(1).decisions.at(-1).text],['queued',2,5,'Option A: set 60'])
      checked();await n.tick();post=about(1);out=await press(post,'ws:say:0:1');assert.equal(out.length,1);assert.equal(out[0][2].type,7);assert.match(out[0][2].data.embeds[0].description,/A: set 60[^]*What should follow\?[^]*Fix this/);assert.deepEqual(labels(out[0][2].data),['Fix this','Check again','Answer again']);assert.equal(get(1).state,'blocked')
      out=await press(post,'ws:undo');assert.deepEqual(labels(out[0][2].data).slice(0,3),['A: set 60','B: leave it','Other answer…']);out=await press(post,'ws:answer',{type:5,values:['Make it 61']});assert.equal(out[0][2].type,7);assert.match((await press(post,'ws:then:next'))[0][2].data.content,/not approve/);await press(post,'ws:then:fix');assert.deepEqual([get(1).state,get(1).index,get(1).decisions.at(-1).text],['queued',2,'Make it 61'])
    }
    // Only a recommendation: agree with one press
    asked1('Split it off? I recommend yes.');get(1).runs=[{sid:'s1',index:0,role:'Engineer',reply:'Done.\nOWNER DECISION\nSplit it off? I recommend yes.\n\nBLOCKED',at:1,endedAt:2}];await n.tick();post=about(1);assert.deepEqual(labels(post).slice(0,2),['Agree with the recommendation','Answer…']);await press(post,'ws:agree');assert.equal(get(1).decisions.at(-1).text,'Agreed. Do what you recommend.')
    // Two questions, one after another, and answered together. An open question in finished work takes the same way.
    const both='1. Books?\n   - A: out\n   - B: in\n2. Fire?\n   - A: now\n   - B: later';reset(1,{state:'running',index:1,asks:undefined,review:undefined,runs:[{sid:'s1',index:0,role:'Engineer',passed:true,reply:'Done.\nOWNER DECISION\n'+both+'\n\nWORK_DONE',at:1,endedAt:2}],decisions:undefined,open:[{sid:'s1',role:'Engineer',at:1,question:both}],live:{sid:'other',role:'Reviewer'}});await n.tick();post=about(1)
    assert.match(post.embeds[0].description,/Question 1 of 2:\*\* 1\. Books\?$/);assert.deepEqual(labels(post),['A: out','B: in','Other answer…']);out=await press(post,'ws:say:0:1');assert.equal(out.length,1);assert.equal(out[0][2].type,7);assert.match(out[0][2].data.embeds[0].description,/✅ 1\. A: out[^]*Question 2 of 2:\*\* 2\. Fire\?/);assert.deepEqual(labels(out[0][2].data),['A: now','B: later','Other answer…'])
    assert.match((await press(post,'ws:say:0:1'))[0][2].data.content,/just answered/);const wide=(await press(post,'ws:answer'))[0][2].data.components[0].content;assert.match(wide,/^✅ 1\. A: out[^]*Books/)
    await press(post,'ws:say:1:2');assert.equal(get(1).decisions.at(-1).text,'1. Books? → Option A: out\n2. Fire? → Option B: later')
    // A question of a running session stands in the form too
    reset(1,{state:'running',open:undefined,runs:[],live:{sid:'sess',role:'Engineer'}});got=ask([q[0]]);await n.tick();post=about(1);const shown=(await press(post,'ws:answer:0'))[0][2].data.components[0];assert.equal(shown.type,10);assert.ok(shown.content.startsWith(q[0].question));assert.match(shown.content,/1\. \*\*Red\*\*/);await press(post,'ws:pick:0:1');await got
    // How much the reviews let pass, before he accepts
    const o={id:'z',key:'Z-1',goal:'Z',state:'verification',index:1,items:[item('Reviewer',{scope:'read only'})],runs:[{sid:'r',index:0,role:'Reviewer',passed:true,target:'c',review:{tests:[],findings:[{severity:'should',title:'One',where:'',detail:''},{severity:'idea',title:'Two',where:'',detail:''}]}}],history:[{at:1}],gaps:[{key:'1'},{key:'2'}]},p={objectives:[o]}
    assert.match(needs(o,undefined,undefined,p,true).text,/\*\*2 known gaps\*\* · 🟠 1 should be fixed · 💡 1 idea/);assert.match(needs(o).text,/2 known gaps/);o.runs[0].review.findings=[];delete o.gaps;assert.doesNotMatch(needs(o,undefined,undefined,p,true).text+needs(o).text,/gap/)
    console.log('PASS options from a report as buttons, the question in the form, and known gaps')
  }
  // --- Deciding needs a right of its own
  {
    const desc=m=>m.embeds[0].description,permit=(command,more={})=>{const id='c'+command.length;held.saw({agent,callId:id,name:'pwsh',arguments:{command,...more}});const own=new AbortController();return held.permission({agent,toolName:'pwsh',callId:id,reason:'r',signal:own.signal},()=>new Promise(()=>{}))}
    got=permit('git push');await n.tick();assert.match(sent.at(-1).embeds?.[0].title??'',/Needs|Asks|SX/);assert.ok(!/git push/.test(JSON.stringify(sent)),'nobody may approve, so the command is not sent')
    await n.action({op:'discordPerson',id:'100002',reply:true});await n.action({op:'discordPerson',id:'100001',decide:true});await n.tick();post=about(1);assert.match(post.embeds[0].title,/Asks for permission/);assert.match(desc(post),/```powershell\ngit push\n```/);assert.deepEqual(labels(post),['Allow once','Do not allow']);assert.equal(post.file,undefined)
    out=await press(post,'ws:allow',{user:'100002'});assert.match(out[0][2].data.content,/not approve/);await says(/not approve/,'allow',{to:post.id,from:'100002'});assert.equal(held.open.size,1)
    out=await press(post,'ws:allow');assert.equal(await got,'allowed-once');assert.match(out[1][2].content,/Allowed once/);assert.deepEqual(out[2][2],{components:[]})
    got=permit('rm x');await n.tick();await says(/`allow`/,'yes',{to:about(1).id});await says(/was told/,'refuse',{to:about(1).id});assert.equal(await got,'rejected')
    // Long: all of it as a file. Without the right to attach files it comes as messages before the one with the buttons
    const long='echo '+'y'.repeat(9000);got=permit(long);await n.tick();post=about(1);assert.equal(post.file,long);assert.match(desc(post),/only the start/);assert.deepEqual(labels(post),['Allow once','Do not allow']);await press(post,'ws:refuse');await got
    noFiles=true;const lines=Array.from({length:700},(_,i)=>'echo line '+i+' ``` '+'q'.repeat(i%30)).join('\n');let was=sent.length;got=permit(lines);pauseAt=sent.length+2;await n.tick();assert.equal(sent.length,was+2,'Discord asked for a pause');time+=120000;await n.tick()
    let all=sent.slice(was);post=all.at(-1);assert.ok(all.length>4&&all.length<11,String(all.length));assert.equal(all.slice(0,-1).map(m=>desc(m).replace(/^```powershell\n|\n```$/g,'')).join('').replaceAll('\u200b',''),lines,'every page once, in order');assert.ok(all.slice(0,-1).every((m,i)=>!m.components&&!m.content&&m.embeds[0].title===`SX-1 · The whole command, ${i+1} of ${all.length-1}`&&desc(m).split('```').length===3&&desc(m).length<4096))
    assert.deepEqual(labels(post),['Allow once','Do not allow']);assert.match(desc(post),new RegExp(`only the start\\.\\n\\n⬆️ All of it is in the ${all.length-1} messages above\\.`));assert.ok(!/attached file/.test(desc(post)));await press(post,'ws:allow');assert.equal(await got,'allowed-once')
    // Far too long even for that
    got=permit('echo '+'y'.repeat(60000));was=sent.length;await n.tick();assert.equal(sent.length,was+1);post=about(1);assert.deepEqual(labels(post),['Do not allow']);assert.match(desc(post),/only the start\.\n\n⚠️ Discord cannot show all of it here, so decide it in Workstreams/);await says(/not shown here in full/,'allow',{to:post.id});assert.equal(held.open.size,1);await press(post,'ws:refuse');await got;noFiles=false
    // A message Discord does not take goes out in a plain form
    refuseAll=true;got=permit('dir');await n.tick();post=about(1);refuseAll=false;assert.match(desc(post),/^Open it in Workstreams/);assert.deepEqual(labels(post),[]);await says(/was told/,'refuse',{to:post.id});await got
    // Answered elsewhere: the buttons go away
    got=permit('ls');await n.tick();post=about(1);const [open]=held.list();held.settle({prompt:open.id,allow:true});await got;let from=calls.length;await n.tick();await n.tick();assert.ok(calls.slice(from).some(x=>x[0]==='PATCH'&&x[1].endsWith('/messages/'+post.id)&&!x[2].components.length))
    // A plan review keeps to its options
    got=ask([{id:'p',question:'Use the plan?',intent:{kind:'approval'},options:[{label:'Yes'},{label:'No'}]}]);await n.tick();post=about(1);assert.deepEqual(labels(post),['Yes','No']);assert.match((await press(post,'ws:pick:0:1',{user:'100002'}))[0][2].data.content,/not approve/);await press(post,'ws:pick:0:2');assert.deepEqual((await got).answers[0].selected,['No'])
    // Plans, results and going on anyway
    const did=[],o=get(1),run=(text,x,may=true)=>reply({text,post:{o:o.id,key:'k',whole:true},may,board:()=>({projects:[{id:'p',objectives:[Object.assign(o,{live:null,asks:undefined,review:undefined,tree:undefined},x)]}]}),needs:()=>({key:'k'}),run:f=>f(),offer:o=>app.offer(o),action:async a=>{did.push([a.op,a.then,a.merge,a.items?.map(x=>x.role)])}})
    assert.match(await run('approve',{state:'staffing',index:0,items:[item('Engineer'),item('Reviewer')]}),/is approved/);assert.match(await run('merge',{state:'verification',tree:{head:'c'}}),/merged/);assert.match(await run('accept',{state:'verification'}),/is accepted/);assert.match(await run('merge',{state:'verification'}),/no changes to merge/)
    assert.match(await run('next',{state:'blocked',asks:{role:'Reviewer',changes:true},review:{fixer:'Engineer'}}),/continue anyway/);assert.match(await run('next',{state:'blocked'}),/not waiting for that/);assert.match(await run('approve',{state:'verification'}),/not waiting for that/);assert.match(await run('accept',{state:'verification'},false),/not approve/)
    assert.deepEqual(did,[['approve',undefined,undefined,['Engineer','Reviewer']],['accept',undefined,true,undefined],['accept',undefined,undefined,undefined],['decide','next',undefined,undefined]])
    Object.assign(o,{state:'verification',tree:{head:'c'}});assert.deepEqual(buttons(o,{},undefined,{may:true}).flatMap(x=>x.components).map(x=>x.label),['Accept and merge','Accept without merging','Request changes…']);assert.deepEqual(buttons(o,{}).flatMap(x=>x.components).map(x=>x.label),['Request changes…']);assert.deepEqual(labels({components:buttons(o,{},undefined,{may:true,whole:false})}),['Request changes…'])
    // The real thing, from the button to the board
    reset(1,{state:'staffing',index:0,items:[item('Engineer'),item('Reviewer',{scope:'read only'})],asks:undefined,review:undefined,tree:undefined,open:undefined,history:[{at:1},{at:5}]});get(1).live=null;await n.tick();post=about(1);assert.match(post.embeds[0].title,/Plan ready/);assert.match(desc(post),/\*\*1\. Engineer\*\* · m · changes files/);assert.match(post.file,/# 2\. Reviewer/);assert.deepEqual(labels(post),['Approve and start','Approve, start later'])
    get(1).items[0].task='Another task';out=await press(post,'ws:approve');assert.match(out[0][2].data.content,/has changed/);assert.equal(get(1).state,'staffing','what was approved is what was shown');await n.tick();out=await press(about(1),'ws:approve');assert.match(out[1][2].content,/is approved/);assert.equal(get(1).state,'queued')
    // Approved, but started another time, with the button or in words, also for the plan of a milestone
    const team=()=>[item('Engineer'),item('Reviewer',{scope:'read only'})],plan=(more,at)=>{reset(1,{state:'staffing',index:0,items:team(),ready:undefined,history:[{at:1},{at}],...more});get(1).live=null;return n.tick()}
    await plan({},6);assert.equal((await press(about(1),'ws:later',{user:'100002'}))[0][2].data.content,mayNot);out=await press(about(1),'ws:later');assert.match(out[1][2].content,/is approved\. It waits in the backlog until you start it/);assert.deepEqual([get(1).state,get(1).ready,get(1).items.length],['backlog',true,2])
    app.db.projects[0].auto={start:true};await plan({},7);await says(/is approved\. It starts when it is its turn/,'later',{to:about(1).id});assert.equal(get(1).state,'backlog');delete app.db.projects[0].auto
    await plan({},8);await says(/takes no extra text/,'later please',{to:about(1).id});assert.equal(get(1).state,'staffing')
    // Work that has started already goes on when its next steps are approved, so there is no later
    const going={state:'staffing',index:0,items:[item('Planner',{plan:true}),item('Engineer')]};assert.deepEqual(labels({components:buttons(going,{},undefined,{may:true,a:{op:'approve'}})}),['Approve the steps','Revise plan…']);assert.doesNotMatch(hint(going,true,{op:'approve'}),/later/);assert.match(await run('later',going),/not waiting for that/)
    const big={milestone:true,state:'staffing',index:-1,items:[]};assert.deepEqual(labels({components:buttons(big,{},undefined,{may:true,a:{op:'approveMilestone'}})}),['Approve and start','Approve, start later','Revise plan…']);assert.match(hint(big,true,{op:'approveMilestone'}),/`later` to approve it and start it another time/);assert.deepEqual(labels({components:buttons(big,{},undefined,{a:{op:'approveMilestone'}})}),['Revise plan…'])
  }
  // Kept private: the channel gets the ID, and the rest only shows to whoever asks for it
  {
    const team=()=>[item('Engineer',{task:'Hidden task'}),item('Reviewer',{scope:'read only'})],plan=at=>{reset(1,{state:'staffing',index:0,items:team(),asks:undefined,review:undefined,tree:undefined,open:undefined,ready:undefined,note:'Secret note',history:[{at:1},{at}]});get(1).live=null;return n.tick()},copy=()=>({id:String(id)}),desc=x=>x.embeds[0].description
    assert.equal((await n.action({op:'discordChannels',hush:'all'})).hush,'all');let from=sent.length;await plan(40);post=about(1);assert.equal(sent.length,from+1);assert.deepEqual(labels(post),['Show it to me']);assert.equal(post.file,undefined);assert.match(post.content,/<@100001>/);assert.doesNotMatch(JSON.stringify(sent.slice(from)),/Secret|Goal 1|Hidden|Sand/)
    await says(/not shown here in full/,'approve',{to:post.id});assert.equal(get(1).state,'staffing','nothing is approved unseen');await says(/only in Workstreams/,'status',{mention:true})
    assert.match((await press(post,'ws:show',{user:'7'}))[0][2].data.content,/Only people allowed/)
    out=await press(post,'ws:show');assert.deepEqual([out[0][2].type,out[0][2].data.flags],[5,64]);assert.match(desc(out[1][2]),/Goal 1[^]*Hidden task/);assert.match(out[1][2].file,/# 1\. Engineer/);assert.ok(labels(out[1][2]).includes('Approve and start'));const seen=copy()
    // Somebody without the right to decide reads it too, without the buttons for that
    out=await press(post,'ws:show',{user:'100002'});assert.match(desc(out[1][2]),/Hidden task/);assert.ok(!labels(out[1][2]).includes('Approve and start'));assert.match((await press(copy(),'ws:approve',{user:'100002'}))[0][2].data.content,/not approve/)
    from=sent.length;out=await press(seen,'ws:approve');assert.equal(get(1).state,'queued');assert.equal(out[0][2].type,6);assert.match(out[1][2].content,/is approved/);assert.deepEqual([out[1][2].embeds,out[1][2].components],[[],[]]);assert.ok(out[2][1].endsWith('/channels/11111/messages/'+post.id),'the button in the channel goes away');assert.equal(sent.length,from)
    assert.match((await press(seen,'ws:approve'))[0][2].data.content,/already settled/)
    // Several questions stay in the private copy, and so does a refusal
    reset(1,{state:'running',live:{sid:'sess',role:'Engineer'},runs:[{sid:'sess',index:0,role:'Engineer'}]});got=ask([q[0],q[1]]);await n.tick();post=about(1);assert.doesNotMatch(JSON.stringify(post),/Red/);await press(post,'ws:show');const mine=copy();assert.deepEqual(labels(calls.at(-1)[2]).slice(0,2),['Red','Blue']);out=await press(mine,'ws:pick:0:1');assert.equal(out[0][2].type,7);assert.match(desc(out[0][2].data),/✅ Red/)
    out=await press(mine,'ws:pick:1:skip');out=out.length?out:[];await got.catch(()=>{});assert.ok(!sent.some(m=>/✅ Red/.test(JSON.stringify(m))&&BigInt(m.id)>BigInt(post.id)))
    // Without the right to attach files it comes in pages, the buttons last
    noFiles=true;await plan(41);get(1).items[0].scope='full access';await n.tick();post=about(1);out=await press(post,'ws:show');assert.ok(out.length>=3);assert.deepEqual([out.at(-1)[0],out.at(-1)[2].flags],['POST',64]);assert.ok(labels(out.at(-1)[2]).includes('Approve and start'));assert.ok(out.slice(1,-1).every(x=>!x[2].components));noFiles=false
    // Off again: as before
    // The usual level: the reason stays, what a plan holds, commands and files need a press
    await n.action({op:'discordChannels',hush:'details'});from=sent.length;await plan(43);post=about(1);assert.match(desc(post),/Goal 1[^]*Secret note[^]*Engineer[^]*🔒 The plan is private/);assert.doesNotMatch(JSON.stringify(sent.slice(from)),/Hidden task/);assert.equal(post.file,undefined);assert.ok(labels(post)[0]==='Show the plan'&&!labels(post).includes('Approve and start'))
    await says(/not shown here in full/,'approve',{to:post.id});out=await press(post,'ws:show');assert.match(desc(out[1][2]),/Hidden task/);assert.match(out[1][2].file,/# 1\. Engineer/);await press(copy(),'ws:approve');assert.equal(get(1).state,'queued')
    {const e=permissionCard({role:'Engineer',permission:{tool:'pwsh',rights:'danger-full-access',why:'It needs the installer',command:'secret.exe /x'}}),x=covered({...e,q:'1',head:'Asks for permission'});assert.match(x.text,/It needs the installer/);assert.doesNotMatch(x.text,/secret/);assert.equal(x.covered,'the command');const plainly={text:'Red or blue?'};assert.equal(covered(plainly),plainly);assert.match(covered({text:'Run\n```\nsecret\n```\nnow?'}).text,/^Run\n-# \(Code is not shown here\.\)\nnow\?$/)}
    // A plain question hides nothing, so it is answered in the channel as before
    reset(1,{state:'running',live:{sid:'sess',role:'Engineer'},runs:[{sid:'sess',index:0,role:'Engineer'}]});got=ask([q[0]]);await n.tick();post=about(1);assert.match(desc(post),/Red/);assert.ok(labels(post).includes('Red')&&!labels(post).some(x=>/^Show/.test(x)));await press(post,'ws:pick:0:1');await got
    await n.action({op:'discordChannels',hush:'off'});await plan(42);assert.match(desc(about(1)),/Hidden task/);console.log('PASS private content: a button in the channel, everything else only for the reader')
  }
  // Files, in the form of a button and with a reply
  {
    const file=(filename,more={})=>({id:'9',filename,size:4,url:'https://cdn.discordapp.com/attachments/1/'+filename,...more}),sendForm=async(m,id,text,files)=>{const from=calls.length;await n.press({id:'78',token:'tk',application_id:'900000',type:5,channel_id:'11111',member:{user:{id:'100001'}},message:{id:m.id,channel_id:'11111'},data:{custom_id:id,resolved:{attachments:Object.fromEntries(files.map((x,i)=>['f'+i,x]))},components:[{type:18,component:{type:4,custom_id:'t0',value:text}},{type:18,component:{type:19,custom_id:'files',values:files.map((x,i)=>'f'+i)}}]}});return calls.slice(from)}
    const plain=(k)=>({id:'q'+k,question:'Look '+k+'?'}),run=()=>{const r=[{sid:'sess',index:0,role:'Engineer'}];return r}
    reset(1,{state:'running',live:{sid:'sess',role:'Engineer'},runs:run(),decisions:[],asks:undefined});got=ask([plain(1),plain(2)]);await n.tick();post=about(1)
    out=await sendForm(post,'ws:answer:0','Like this',[file('lost.png')]);assert.match(out.at(-1)[2].content,/lost\.png could not be loaded, so nothing was sent/);out=await sendForm(post,'ws:answer:0','Like this',[file('x.png',{url:'https://evil.example/x.png'})]);assert.match(out.at(-1)[2].content,/could not be loaded/)
    out=await sendForm(post,'ws:answer:0','Like this',[file('a.png')]);assert.equal(out[0][2].type,6);assert.match(out.at(-1)[2].embeds[0].description,/✅ Like this\n📎 a\.png[^]*2 of 2/);out=await sendForm(post,'ws:answer:1','And this',[file('b.png')]);assert.match(out[1][2].content,/with files/)
    let said=(await got).answers.map(x=>x.custom);assert.match(said[0],/^Like this\n\nFiles from the owner[^]*a\.png \(4 bytes\)$/);assert.match(said[1],/^And this[^]*b\.png/);assert.equal(readFileSync(said[1].match(/- (.*b\.png)/)[1],'utf8'),'data');assert.deepEqual(get(1).runs[0].files.map(x=>x.name),['a.png','b.png'])
    got=ask([plain(1)]);await n.tick();await says(/with files/,'',{to:about(1).id,attachments:[file('c.png')]});assert.match((await got).answers[0].custom,/^See the attached files\.[^]*c\.png/)
    reset(1,{state:'blocked',index:0,items:[item('Engineer')],runs:[{sid:'x9',index:0,role:'Engineer',reply:'Hm\nOWNER DECISION\nWhich logo?\nBLOCKED'}],note:'Engineer is blocked.',history:[{at:1},{at:77}],asks:{sid:'x9',role:'Engineer',changes:false,question:'Which logo?'}});await n.tick();post=about(1)
    await says(/Write .answer. or/,'',{to:post.id,attachments:[file('d.png')]});await says(/so nothing was done/,'pause',{to:post.id,attachments:[file('d.png')]});assert.equal(get(1).state,'blocked')
    out=await sendForm(post,'ws:answer','This one',[file('d.png')]);assert.match(out[1][2].content,/tries again with your answer/);assert.deepEqual([get(1).state,get(1).decisions.at(-1).text,get(1).decisions.at(-1).files.map(x=>x.name)],['queued','This one',['d.png']])
    // With requested changes they join the files of the objective, which its planner opens
    reset(4,{state:'verification',index:1,items:[item('Engineer',{result:'done'})],files:undefined,history:[{at:1},{at:78}]});await n.tick();out=await sendForm(about(4),'ws:feedback','Smaller',[file('e.png')]);assert.match(out[1][2].content,/gets a plan/);assert.deepEqual([get(4).state,get(4).files.map(x=>x.name)],['queued',['e.png']])
  }
  // Every message stays within what Discord takes
  {
    const huge='w'.repeat(20000),role='Engineer';for(const c of [permissionCard({role,permission:{tool:'pwsh',why:huge,about:huge,command:huge}}),permissionCard({role,permission:{tool:'x',details:'a ``` b'}}),questionCard(role,Array(9).fill({id:'q',question:huge,header:huge,options:Array(9).fill({label:huge,description:huge})})),planCard({note:huge},{items:Array(12).fill(item('Role',{task:huge}))}),planCard({},{objectives:Array(10).fill({id:'a',goal:huge,team:'T',after:['a']}),teams:[{name:'T',fresh:true,roles:Array(12).fill(item('R',{mandate:huge,scope:'full access'}))}]})]){assert.ok(c.text.length<=3700,String(c.text.length));assert.ok(c.file&&(c.needed||c.file.name==='question.md'))}
    const r=reportCard({role:'QA',reply:'Fine.\n```review\n{"commit":"","tests":[{"name":"a","result":"pass"}],"findings":[{"severity":"must","title":"Broken"},{"severity":"idea","title":"Nice"}]}\n```\nCHANGES_NEEDED'});assert.match(r.text,/^\*\*Report of QA\*\*\nFine\.\n\n[^]*✅ 1 passed[^]*🔴 Broken\n💡 Nice$/);assert.ok(r.file)
  }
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