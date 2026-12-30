import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {notifier,ref} from '../src/discord/notify.js'

const dir=mkdtempSync(join(tmpdir(),'workstreams-notify-')),file=join(dir,'discord.json'),token='A'.repeat(26)+'.Bcdefg.'+'h'.repeat(38)
let time=1000,vault={},sent=[],fail={},calls=0
const answer=(body,status=200,headers={})=>({ok:status<300,status,headers:new Headers(headers),json:async()=>body})
async function fetch(url,init){
  calls++;const path=url.replace('https://discord.com/api/v10','')
  if(init.headers.authorization!=='Bot '+token)return answer({},401)
  if(path==='/users/@me')return answer({id:'9'})
  if(path==='/applications/@me')return answer({id:'777',name:'My bot'})
  if(path==='/users/@me/guilds')return answer([{id:'1',name:'Home'}])
  if(path==='/guilds/1/channels')return answer([{id:'22222',name:'progress',type:0,position:2},{id:'11111',name:'attention',type:0,position:1},{id:'33333',name:'voice',type:2,position:3}])
  const c=path.match(/^\/channels\/(\d+)\/messages$/)[1]
  if(fail[c])return fail[c]==='net'?Promise.reject(Error('secret '+token)):answer({},fail[c],fail[c]===429?{'retry-after':'60'}:{})
  sent.push({c,...JSON.parse(init.body)});return answer({id:'5'})
}
const part=(id,key,state,more={})=>({id,key,goal:key+' title\nlong private text',state,note:'',history:[{at:1}],runs:[],...more})
const p={id:'p',name:'Sand',objectives:[part('m','S-1','running',{milestone:true}),part('a','S-2','accepted',{parent:'m',acceptedAt:500}),part('b','S-3','blocked',{parent:'m',note:'Engineer is blocked. Read its report.'}),part('c','S-4','waiting',{parent:'m'})]}
const board=()=>({projects:[p]}),credentials=()=>({resolve:async r=>vault[r]&&{value:vault[r]},set:async(r,v)=>{vault[r]=v},unset:async r=>{delete vault[r]}})
const make=()=>notifier({file,board,credentials,fetch,hold:20,now:()=>time})
try{
  let n=make(),s=await n.action({op:'discord'})
  assert.deepEqual([s.token,calls],[false,0]);await n.tick();assert.equal(calls,0,'silent until set up')
  await assert.rejects(n.action({op:'discordToken',token:'short'}),/does not look like/)
  await assert.rejects(n.action({op:'discordToken',token:'x'.repeat(60)}),/rejected/);assert.deepEqual(vault,{},'a refused token is not stored')
  s=await n.action({op:'discordToken',token:' '+token+' '});assert.equal(vault[ref],token)
  assert.equal(s.bot,'My bot');assert.match(s.invite,/client_id=777&scope=bot&permissions=117760/);assert.deepEqual(s.channels.map(c=>c.name),['#attention · Home','#progress · Home'])
  assert.ok(!JSON.stringify(s).includes(token),'the token never goes back')
  await assert.rejects(n.action({op:'discordTest'}),/Choose a channel/);await assert.rejects(n.action({op:'discordChannels',attention:'../x'}),/from the list/)
  assert.equal((await n.action({op:'discordChannels',attention:'11111'})).hush,'details','private from the start');await assert.rejects(n.action({op:'discordChannels',hush:true}),/Choose what/);assert.equal((await n.action({op:'discordChannels',hush:'off'})).hush,'off');await n.action({op:'discordChannels',project:'p',channel:'22222'})
  await assert.rejects(n.action({op:'discordChannels',project:'nope',channel:'22222'}),/no longer/)
  // Open requests are posted after the hold; older results are not news
  await n.tick();assert.equal(sent.length,0);time+=20;await n.tick();assert.equal(sent.length,1)
  assert.equal(sent[0].c,'11111');assert.match(sent[0].embeds[0].title,/S-3 · Blocked/);assert.match(sent[0].embeds[0].description,/Engineer is blocked/);assert.ok(!JSON.stringify(sent[0]).includes('private'))
  assert.deepEqual([sent[0].allowed_mentions,sent[0].content],[{parse:[],users:[]},undefined]);assert.ok(sent[0].enforce_nonce&&sent[0].nonce.length<=25)
  time+=99;await n.tick();assert.equal(sent.length,1);n.close();n=make();time+=99;await n.tick();time+=99;await n.tick();assert.equal(sent.length,1,'not again after a restart')
  // Fixed, then blocked again: a new message. Stopped by the owner: none
  const b=p.objectives[2];b.state='running';await n.tick();b.state='blocked';b.history.push({at:2});await n.tick();time+=20;await n.tick();assert.equal(sent.length,2)
  b.history.push({at:3});b.note='Stopped. Inspect partial changes.';await n.tick();time+=20;await n.tick();assert.equal(sent.length,2)
  // Questions: quick answers stay quiet, a second question from the same session is posted again
  Object.assign(b,{state:'running',live:{sid:'s',role:'Engineer'},input:true});await n.tick();time+=10;b.input=false;await n.tick();b.input=true;await n.tick();time+=10;await n.tick();assert.equal(sent.length,2)
  time+=10;await n.tick();assert.match(sent[2].embeds[0].title,/Needs your decision/);b.input=false;await n.tick();b.input=true;await n.tick();time+=20;await n.tick();assert.equal(sent.length,4)
  // Progress goes to the project's own channel
  Object.assign(b,{state:'accepted',live:null,input:false,acceptedAt:time});await n.tick();assert.equal(sent[4].c,'22222');assert.match(sent[4].embeds[0].title,/Merged into S-1/);assert.match(sent[4].embeds[0].description,/2 of 3 objectives done/)
  // A broken progress channel does not hold up the one that matters; failures wait, then succeed once
  const c=p.objectives[3],m=p.objectives[0];fail={22222:403};Object.assign(c,{state:'accepted',acceptedAt:time});m.state='verification';m.note='All 3 objectives passed';p.objectives.push(part('d','S-9','blocked',{note:'Later in the list'}));await n.tick();time+=20
  time+=15000;await n.tick();assert.deepEqual(sent.slice(-2).map(x=>x.embeds[0].title),['S-1 · Ready to accept','S-9 · Blocked']);p.objectives.pop();assert.match((await n.action({op:'discord'})).problem,/may not post/);const count=sent.length
  fail={};await n.tick();assert.equal(sent.length,count,'waits before trying again');time+=300000;await n.tick();assert.equal(sent.length,count+1);await n.tick();assert.equal(sent.length,count+1);assert.equal((await n.action({op:'discord'})).problem,'')
  // Rate limit and lost connection: the same nonce, and no secret in the message
  fail={11111:429};m.state='staffing';m.history.push({at:9});await n.tick();time+=20;await n.tick();time+=59000;calls=0;await n.tick();assert.equal(calls,0);time+=2000;fail={11111:'net'};await n.tick();assert.equal(calls,1)
  const problem=(await n.action({op:'discord'})).problem;assert.match(problem,/could not be reached/);assert.ok(!problem.includes(token))
  fail={};time+=300000;await n.tick();assert.match(sent.at(-1).embeds[0].title,/Plan ready/)
  // Out of quota: posted once per wait, also when it tried again in between; later when no reading confirms it
  {
    const had=sent.length,live={sid:'q',role:'Engineer',selection:{model:'opus'},cuts:[]},q=part('q','S-7','running',{live,runs:[live],dry:{at:5,low:true,back:'2026-12-27T14:00:00.000Z'}});p.objectives.push(q)
    await n.tick();time+=20;await n.tick();assert.equal(sent.length,had+1);assert.match(sent.at(-1).embeds[0].title,/S-7 · Waiting for quota/);assert.match(sent.at(-1).embeds[0].description,/opus ran out of quota\. It resets <t:1798380000:f>/);assert.equal(sent.at(-1).c,'11111');assert.equal(sent.at(-1).components,undefined)
    delete q.dry;live.cuts.push({at:time,why:'quota',since:5});await n.tick();q.dry={at:5,low:true};await n.tick();time+=99;await n.tick();assert.equal(sent.length,had+1)
    q.dry={at:6};await n.tick();time+=99;await n.tick();assert.equal(sent.length,had+1);time+=900000;await n.tick();assert.equal(sent.length,had+2);p.objectives.pop();await n.tick()
  }
  await n.action({op:'discordTest'});assert.equal(sent.filter(x=>/Test/.test(x.embeds[0].title)).length,2)
  assert.ok(!readFileSync(file,'utf8').includes(token));s=await n.action({op:'discordRemove'});assert.deepEqual([s.token,vault],[false,{}]);calls=0;await n.tick();assert.equal(calls,0)
  // Sync problems: once per problem, tagged as attention, a lost connection only when it lasts, and none when switched off
  await n.action({op:'discordToken',token});await n.action({op:'discordChannels',attention:'11111',hush:'off'});await n.action({op:'discordPerson',id:'55555',name:'Me'});await n.tick();time+=20;await n.tick()
  let at=sent.length;const until=async ms=>{await n.tick();time+=ms;await n.tick();return sent.length-at}
  p.sync={remote:'origin',problem:'Edits are in the way.'};assert.equal(await until(10),0);assert.equal(await until(10),1)
  assert.deepEqual([sent.at(-1).c,sent.at(-1).content,sent.at(-1).embeds[0].title,sent.at(-1).embeds[0].footer.text],['11111','<@55555>','Not in sync with origin','Workstreams · Sand']);assert.match(sent.at(-1).embeds[0].description,/Edits are in the way/)
  assert.equal(await until(999999),1);p.sync.problem='The push was refused.';assert.equal(await until(20),2,'another problem');delete p.sync.problem;await n.tick()
  p.sync={remote:'origin',problem:'Could not reach origin.',offline:true};assert.equal(await until(899999),2);delete p.sync.problem;await n.tick();p.sync.problem='Could not reach origin.';assert.equal(await until(20),2,'a short outage is not posted')
  p.sync.problem+=' Trying again.';assert.equal(await until(900000),3);p.sync.problem='Could not reach origin.';assert.equal(await until(900000),3,'one message per outage')
  p.autosync=false;p.sync={remote:'origin',problem:'Something else'};assert.equal(await until(900000),3);delete p.autosync;delete p.sync
  n.close();console.log('PASS Discord setup, token storage, attention and progress messages, repeats, restarts and failures')
}finally{rmSync(dir,{recursive:true,force:true})}