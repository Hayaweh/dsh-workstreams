import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {notifier} from '../src/discord/notify.js'
import {compose,gather,moment,slots,valid} from '../src/discord/report.js'
import {period} from '../src/quota/budget.js'

const H=3600000,D=24*H,iso=x=>new Date(x).toISOString().slice(0,16),utc=x=>Date.parse(x+':00Z')
// Times of day in a zone, also around the change to and from summer time
assert.equal(iso(moment('09:00','Europe/Stockholm',utc('2026-12-26T01:00'))),'2026-12-26T08:00')
assert.equal(iso(moment('09:00','Europe/Stockholm',utc('2026-12-25T23:30'))),'2026-12-26T08:00','the day of that zone')
assert.equal(iso(moment('09:00','Asia/Kolkata',utc('2026-12-26T01:00'))),'2026-12-26T03:30')
assert.equal(iso(moment('09:00','Europe/Stockholm',utc('2026-03-28T12:00'))),'2026-03-28T08:00');assert.equal(iso(moment('09:00','Europe/Stockholm',utc('2026-03-29T12:00'))),'2026-03-29T07:00')
{const s=slots('09:00','America/Los_Angeles',utc('2026-12-26T16:59'));assert.deepEqual([iso(s.last),iso(s.next)],['2026-12-25T17:00','2026-12-26T17:00']);assert.equal(iso(slots('09:00','America/Los_Angeles',utc('2026-12-26T17:00')).last),'2026-12-26T17:00')}
assert.ok(valid('23:59','UTC'));for(const x of [['24:00','UTC'],['9:00','UTC'],['09:00','Mars/Base'],['09:00','']])assert.ok(!valid(...x),x.join())

const T=utc('2026-12-26T08:00'),F=T-D,run=(sid,at,end,more)=>({sid,role:'Engineer',index:0,at,endedAt:end,passed:true,reply:'OK',access:{sandbox:'workspace-write'},...more})
const obj=(id,key,state,more)=>({id,key,goal:key+' does *something*\nlong text',state,note:'',history:[{at:1}],runs:[],index:0,items:[],...more})
const game={id:'g',name:'Game',cwd:'W:\\Fake\\Game',objectives:[
  obj('m','G-1','accepted',{milestone:true,acceptedAt:T-H}),
  obj('a','G-2','accepted',{parent:'m',acceptedAt:T-2*H,tree:{cwd:'W:\\Fake\\trees\\G-2'},runs:[
    run('s1',F-2*H,F+H,{}),                                                                        // began before: one hour counts
    run('s2',F+2*H,F+6*H,{waits:[{at:F+3*H,end:F+4*H,why:'rest'},{at:F+3.5*H,end:F+5*H,why:'quota'}]}), // four hours, two of them waiting
    run('s3',F+7*H,F+8*H,{role:'Reviewer',access:{sandbox:'read-only'},passed:undefined,reply:'Bad.\nCHANGES_NEEDED'}),
    run('s0',F-9*H,F-8*H,{}),run('p',F+9*H,F+9*H,{index:-1})]}),
  obj('old','G-3','accepted',{acceptedAt:F}),obj('w','G-4','staffing',{note:'Plan'}),obj('q','G-5','running',{live:{sid:'s5',role:'QA',selection:{model:'m'}},runs:[{sid:'s5',role:'QA',index:0,at:T-H}]})]},quiet={id:'o',name:'Other',cwd:'W:\\Fake\\Other',objectives:[]}
const off=[{from:F+7*H,to:F+7.5*H}],tests={s1:[[F-H,F+.5*H,0,'Old suite'],[F+.5*H,F+.75*H,2,'Build']],s2:[[F+4.5*H,F+5.5*H,0,'Full *suite*'],[F+5.5*H,F+5.75*H,1]],s5:[[T-H/4,null,0,'Smoke']]},need=o=>o.state==='staffing'?{head:'Plan ready to approve'}:undefined,rows=gather({projects:[game,quiet],off,tests,from:F,to:T,need})
assert.deepEqual([rows[0].milestones,rows[0].objectives,rows[0].steps,rows[0].back,rows[0].live,rows[0].needs.length],[1,1,2,1,1,1])
assert.deepEqual(Object.fromEntries(Object.entries(rows[0].time).map(([k,n])=>[k,n/H])),{plan:0,edit:.25+1+.25,review:.5+.75,test:.5+.5+.25,cmd:.25,you:0,quota:1,slot:0,line:.25},'each moment once: off, paused, waiting, tests, other commands, work');assert.deepEqual([rows[0].work/H,rows[0].wait/H],[4.25,1.25]);assert.deepEqual(rows[0].longest.map(x=>[x.what,x.time/H]),[['Old suite',.5],['Build',.25],['Full *suite*',1],['Smoke',.25]])
// Between sessions: the owner's part, the queue, and what is not a wait for a place
{
  const h=(...x)=>x.map(([state,at,more])=>({state,at,...more})),p={id:'p',name:'P',cwd:'W:\\p',objectives:[obj('x','P-1','accepted',{acceptedAt:F+10*H,history:h(['queued',F-H],['staffing',F+H],['queued',F+3*H,{quota:F+4*H}],['running',F+5*H],['verification',F+6*H],['accepted',F+10*H]),runs:[run('x1',F+5*H,F+7*H)]}),obj('y','P-2','queued',{after:'x',history:h(['queued',F])})]},g=gather({projects:[p],rests:[{from:F+8*H,to:F+9*H}],from:F,to:T})[0].time
  assert.deepEqual([g.slot,g.you,g.quota,g.edit].map(n=>n/H),[1+1+14,2+2,1,2])
};assert.deepEqual(rows[0].done.map(o=>o.key),['G-1','G-2'])

// What it cost, to a quarter of an hour
const Q=900000,fine=(at,cwd,n,model='x/m')=>({[[Math.floor(at/Q),model,0,cwd].join('|')]:[n*1e6,0,0,0,1]}),db={version:4,fine:0,roots:{'w:\\fake\\game':['w:\\fake\\trees']},prices:{'x/m':{rate:[1,0,0,0],tiers:[]}},files:{
  'p/s2':{rows:{'2026-12-20|x/m|0|C:\\else':[7e6,0,0,0,1]},fine:fine(F,'W:\\Fake\\Game',5)},
  'p/z':{rows:{'2026-12-25|x/m|0|W:\\Fake\\trees\\G-2\\sub':[3e6,0,0,0,1]},fine:{...fine(T-1,'W:\\Fake\\trees\\G-2',2),...fine(T,'W:\\Fake\\Game',100),...fine(F-1,'W:\\Fake\\Game',4),...fine(F-D-1,'W:\\Fake\\Game',50),...fine(T-H,'C:\\private',9),...fine(T-H,'C:\\x',1,'x/none')}},'p/old':{rows:{}}}}
const done=[{o:game.objectives[0],all:game.objectives.slice(0,2)},{o:game.objectives[1],all:[game.objectives[1]]}],spent=period(db,[game,quiet],F,T,done)
assert.deepEqual(spent,{total:16,own:{g:7},other:9,models:{m:16},kinds:{edit:5,other:11},unpriced:1,objectives:{m:10,a:10},week:10,month:10,before:4});assert.ok(!('before' in period({...db,fine:F},[game],F,T)),'the time before is not known yet')

// The message
const text=x=>JSON.stringify(x),plans=[{plan:'Claude',left:77},{plan:'ChatGPT',left:0,back:'2026-12-27T00:21:00Z'}],say=more=>compose({rows,spent,plans,from:F,to:T,zone:'Europe/Stockholm',...more})
{
  const [a,t,b,c]=say({rests:[{from:F-H,to:F+H/2}]});assert.match(a.title,/^Daily report · Saturday,? 26 December$/);assert.match(a.description,/Fri.*25 Dec.*09:00 – Sat.*26 Dec.*09:00 \(24 h\)/)
  assert.deepEqual(a.fields.slice(0,6).map(x=>x.value),['1','1','2','4 h 15 min','1 h 15 min','$16.00']);assert.match(a.fields[6].value,/1 milestone · 1 objective · 2 steps · 1 sent back by reviews\n🏁 \*\*G-1\*\* G-1 does \\\*something\\\* · \$10\.00\n✅ \*\*G-2\*\*/);assert.equal(a.fields.length,7,'a quiet project is left out')
  assert.equal(t.title,'Time · 4 h 15 min of work');assert.equal([...t.description.split('\n')[0]].length,20);assert.match(t.description,/^🟦+🟩+🟨+🟫\n/u);assert.match(t.fields[0].value,/🟦 Building: \*\*1 h 30 min\*\* · 35%\n🟩 Reviewing: \*\*1 h 15 min\*\* · 29%\n🟨 Testing: \*\*1 h 15 min\*\* · 29%\n🟫 Other long commands: \*\*15 min\*\* · 6%/u);assert.equal(t.fields[1].value,'For quota: **1 h**\nFor a turn to test: **15 min**\nAll work paused: **30 min** of the day');assert.match(t.fields[2].value,/^\*\*G-2\*\* Full \\\*suite\\\* · 1 h\n\*\*G-2\*\* Old suite · 30 min/)
  assert.match(b.description,/▲ \*\*300% more\*\* than in the same time before \(\$4\.00\)/);assert.match(b.description,/not your bill/);assert.match(b.description,/1 call without a known price is missing/);assert.match(b.fields[0].value,/Game: \*\*\$7\.00\*\* · 44%\nEverything else in DSH: \*\*\$9\.00\*\* · 56%/);assert.match(b.fields[2].value,/Other sessions: \*\*\$11\.00\*\* · 69%\nBuilding: \*\*\$5\.00\*\*/);assert.deepEqual(b.fields.slice(3).map(x=>x.value),['$10.00','$10.00'])
  assert.equal(c.title,'Waiting for you · 1');assert.match(c.description,/G-4\*\* Plan ready to approve/);assert.deepEqual(c.fields.map(x=>x.value),['1 session','Claude: **77%**\nChatGPT: **0%**, back <t:1798330860:R>']);assert.equal(say({paused:true}).at(-1).fields[0].value,'Paused')
  const none=compose({rows:gather({projects:[quiet],from:F,to:T}),spent:undefined,from:F,to:T,zone:'UTC'});assert.equal(none.length,2);assert.match(none[0].description,/Nothing was worked on/);assert.equal(none[1].title,'Nothing waits for you')
  assert.equal(say({spent:undefined})[0].fields[5].value,'not known');assert.equal(say({spent:undefined})[2].title,'Spending · not known')
  // Discord refuses messages that are too long
  const many=Array.from({length:12},(_,k)=>({id:'p'+k,name:'Project '+k,cwd:'W:\\p'+k,objectives:Array.from({length:80},(_,i)=>obj(k+'-'+i,`P-${i}`,i%2?'accepted':'staffing',{acceptedAt:T-H-i,goal:'x'.repeat(300)}))})),big=compose({rows:gather({projects:many,from:F,to:T,need}),spent,plans,from:F,to:T,zone:'UTC'})
  assert.ok(big.reduce((n,e)=>n+[e.title,e.description??'',e.footer?.text??'',...e.fields.flatMap(f=>[f.name,f.value])].join('').length,0)<=6000);for(const e of big){assert.ok(e.fields.length<=25);assert.ok((e.description??'').length<=4096);for(const f of e.fields)assert.ok(f.name.length<=256&&f.value.length>0&&f.value.length<=1024)}
  assert.match(text(big),/and \d+ more/)
}

// Once a day, at the chosen time
const dir=mkdtempSync(join(tmpdir(),'workstreams-report-')),file=join(dir,'discord.json')
try{
  let time=utc('2026-12-26T02:00'),fail=0,ready=true;const sent=[],asked=[]
  const answer=(body,status=200)=>({ok:status<300,status,headers:new Headers(),json:async()=>body}),fetch=async(url,init)=>{
    if(url.endsWith('/applications/@me'))return answer({id:'7',name:'B'});if(url.endsWith('/users/@me/guilds'))return answer([])
    if(fail)return answer({},fail);sent.push({c:url.match(/channels\/(\d+)/)[1],...JSON.parse(init.body)});return answer({id:'5'})
  }
  const make=()=>notifier({file,board:()=>({projects:[game]}),credentials:()=>({resolve:async()=>({value:'t'})}),fetch,now:()=>time,step:1,spent:(from,to,list,late)=>{asked.push([from,to,list.length,late]);return ready?spent:undefined},quotas:async()=>[{plan:'Claude',left:20},{plan:'Claude',left:77},{plan:'None',left:null}]})
  let n=make();await assert.rejects(n.action({op:'discordReportNow'}),/Choose a channel/);await assert.rejects(n.action({op:'discordReport',channel:'44444',time:'25:00',zone:'UTC'}),/time zone/);await assert.rejects(n.action({op:'discordReport',channel:'../x'}),/from the list/)
  let s=await n.action({op:'discordReport',channel:'44444',time:'01:00',zone:'Europe/Stockholm'});assert.deepEqual([s.report.channel,s.report.time,s.report.zone,iso(s.report.next)],['44444','01:00','Europe/Stockholm','2026-12-27T00:00'])
  await n.tick();assert.equal(sent.length,0,'a time earlier today is for tomorrow')
  await n.action({op:'discordReport',time:'09:00'});time=T-1;await n.tick();assert.equal(sent.length,0);time=T+5000;await n.tick();assert.equal(sent.length,1);assert.equal(sent[0].c,'44444');assert.deepEqual(asked.at(-1),[F,T,2,false]);assert.match(text(sent[0]),/Claude: \*\*77%/);assert.doesNotMatch(text(sent[0]),/None/);assert.deepEqual(sent[0].allowed_mentions,{parse:[]})
  await n.tick();n.close();n=make();time+=H;await n.tick();assert.equal(sent.length,1,'not again after a restart')
  // At once, without changing when the next one comes
  await n.action({op:'discordReportNow'});assert.equal(sent.length,2);assert.equal(JSON.parse(readFileSync(file,'utf8')).report.last,T)
  // Without the costs none is sent by hand: it says so instead
  ready=false;await assert.rejects(n.action({op:'discordReportNow'}),/still being read/);assert.equal(sent.length,2);ready=true
  // DSH was off for two days: one report for all of it. It waits for the costs, but not for good
  ready=false;time=T+2*D+3*H;n.close();n=make();await n.tick();assert.equal(sent.length,2);time+=899999;await n.tick();assert.equal(sent.length,2);time+=1;await n.tick();assert.equal(sent.length,3);assert.deepEqual(asked.at(-1),[T,T+2*D,0,true]);assert.match(sent[2].embeds[0].description,/\(2 d\)/);ready=true
  // A refusal shows on the page and is tried again
  time=T+3*D;fail=403;await n.tick();s=await n.action({op:'discord'});assert.match(s.problem,/Daily report: The bot may not post/);fail=0;await n.tick();assert.equal(sent.length,3);time+=20000;await n.tick();assert.equal(sent.length,4);assert.equal((await n.action({op:'discord'})).problem,'')
  await n.action({op:'discordReport',channel:''});time+=5*D;await n.tick();assert.equal(sent.length,4);n.close()
  console.log('PASS daily report: times and zones, counts, costs, message limits, once a day, time off and refusals')
}finally{rmSync(dir,{recursive:true,force:true})}