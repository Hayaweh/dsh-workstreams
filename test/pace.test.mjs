import assert from 'node:assert/strict'
import {pacer,outlook,between,priceOf,usedSince,frame,grants,settle} from '../src/quota/pace.js'
import {sums} from '../src/quota/budget.js'
const H=3600000,Q=900000,near=(a,b,d=.01,why)=>assert.ok(Math.abs(a-b)<=d,`${why||''} ${a} is not ${b}`),round=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,Math.round(v*100)/100]))

// Spend between two moments, also inside a quarter and in the quarter that is still filling
{
  const m=new Map([[0,10],[1,20],[2,30]]);assert.equal(between(m,0,3*Q),60);assert.equal(between(m,Q/2,Q),5);assert.equal(between(m,Q,2.5*Q),35);assert.equal(between(m,2*Q,2.5*Q,2.5*Q),30,'the last quarter is only half read');assert.equal(between(undefined,0,Q),0)
}
// What 1% is worth: recent use counts, a reset does not
{
  const m=new Map(Array.from({length:40},(_,q)=>[q,q<20?100:40])),marks=Array.from({length:41},(_,q)=>[q*Q,q<=20?100-q:80-(q-20)]);near(priceOf(marks,m),40)
  assert.equal(priceOf([[0,50],[Q,49]],m),undefined,'one point says too little');near(priceOf([[0,50],[Q,45],[2*Q,100],[3*Q,95]],m),20);assert.equal(usedSince([[0,50],[Q,45],[2*Q,100],[3*Q,97]],0,96),4);assert.equal(usedSince([[0,50],[Q,45],[2*Q,42]],Q,40),5);assert.equal(usedSince([],0,40),0)
}
// What will be left at the reset: the week before counts as one day, idle hours included
{
  const D=24*H,now=100*D,w=(left,passed)=>({left,days:7,resetsAt:new Date(now+(7-passed)*D).toISOString()}),at=(d,y)=>[now-d*D,y],go=(marks,week)=>outlook(marks,week,now)
  // 10% a day before the reset, which was half a day ago
  const old=Array.from({length:8},(_,i)=>at(7.51-i,100-10*i));let r=go([...old.slice(0,8),at(.49,100)],w(100,.5));near(r.rate*24,10/1.5,.01);near(r.left,100-10/1.5*6.5,.1);assert.equal(r.early,true)
  r=go([...old,at(.49,100),at(.1,95)],w(95,.5));near(r.rate*24,10,.01,'the same speed as before');near(r.left,30,.1)
  assert.equal(go([],w(99,.5)),undefined,'nothing known yet');assert.equal(go([at(.9,50),at(.49,100)],w(99,.5)),undefined,'less than a day known')
  r=go([],w(70,3));near(r.left,30,.1,'after a day, this week alone is enough');assert.equal(r.early,false)
  // Idle days count: 60% on one day, then nothing for four
  r=go([at(5.5,100),at(4.5,40)],w(100,.5));near(r.rate*24,12/1.5,.01);
  // But not days with an empty quota
  r=go([at(4.5,100),at(2.5,0)],w(100,.5));near(r.rate*24,50/1.5,.01)
  // A refill in the middle of a week starts the count again
  r=go([at(4,80),at(2,40),at(1.99,100),at(.5,90)],w(90,3));near(r.rate*24,(10+20)/(1.99+1),.2);assert.equal(go(old,{left:50,resetsAt:new Date(now-1).toISOString()}),undefined)
}
// Timeframes start at a time of day
{
  const at=(d,h,m=0)=>new Date(2026,11,d,h,m).getTime();assert.deepEqual(frame(at(26,9),24,'08:00'),{from:at(26,8),to:at(27,8)});assert.deepEqual(frame(at(26,7,59),24,'08:00'),{from:at(25,8),to:at(26,8)});assert.deepEqual(frame(at(26,8),6,'08:00'),{from:at(26,8),to:at(26,14)});assert.deepEqual(frame(at(26,3),6,'08:00'),{from:at(26,2),to:at(26,8)})
}
// Shares and what one project owes the others. Everybody ends up paying for exactly his own overshoot
{
  const w={a:1,b:1};let r=settle(100,w,{},{a:70,b:50});near(r.over,20);assert.deepEqual(round(r.owed),{a:10,b:-10});assert.deepEqual(grants(80,w,r.owed).cap,{a:30,b:50},'the next 80 are split 30 and 50: a had 70+30, b had 50+50')
  assert.deepEqual(settle(100,w,{},{a:60,b:60}).owed,{},'both alike');assert.deepEqual(settle(100,w,{},{a:80,b:20}).owed,{},'b did not use its part, so nothing is missing');assert.deepEqual(round(settle(100,{a:3,b:1},{},{a:75,b:45}).owed),{a:-15,b:15})
  r=grants(20,w,{a:30,b:-30});assert.deepEqual(r,{cap:{a:0,b:20},rest:{a:20,b:-20}});r=settle(20,w,{a:30,b:-30},{a:0,b:20});assert.deepEqual(round(r.owed),{a:20,b:-20},'the rest is paid from the budget after that')
  const three=settle(90,{a:1,b:1,c:1},{},{a:60,b:30,c:30}).owed;assert.deepEqual(round(three),{a:20,b:-10,c:-10});near(Object.values(three).reduce((x,y)=>x+y,0),0);r=settle(100,w,{},{a:50,b:50,z:20});assert.deepEqual(r.owed,{},'a project without a share owes nothing')
  // In the end, whatever happens, all got the same
  const got={a:0,b:0};let owed={},left=1000;for(let day=0;day<10;day++){const total=left/(10-day),{cap}=grants(total,w,owed),spent={a:cap.a+(day%3===0?30:0),b:cap.b+(day===4?55:0)};owed=settle(total,w,owed,spent).owed;for(const k in got)got[k]+=spent[k];left-=spent.a+spent.b}near(got.a-(owed.a||0),got.b-(owed.b||0),15,'the last day aside')
}
console.log('PASS spend, value of 1%, timeframes, shares and paying back')

const week=(now,left,h)=>({left,resetsAt:new Date(now+h*H).toISOString()}),sel={provider:'anthropic',model:'m'}
// One subscription, two projects. pay(): money spent by a project just now. Every 1% is worth 10 dollars
function world({left=80,h=50}={}){
  const w={now:new Date(2026,11,26,9).getTime(),left};w.reset=w.now+h*H;w.sums=new Map([['anthropic',new Map()]]);w.totals=new Map([['anthropic',new Map()]]);w.sessions=new Map();w.live=[];w.saved=0
  const project=id=>({id,name:id.toUpperCase(),objectives:[]});w.db={projects:[project('a'),project('b')]}
  w.pay=(p,x,at,pct=true)=>{if(at===undefined){at=w.now;w.now+=60000}const q=Math.floor(at/Q),of=w.sums.get('anthropic');if(!of.has(p))of.set(p,new Map());for(const m of [of.get(p),w.totals.get('anthropic')])m.set(q,(m.get(q)||0)+x);if(pct)w.left-=x/10;w.sums=new Map(w.sums)}
  // Past steps of a role, so that its cost is known
  w.past=(p,role,cost,n=3)=>{const o={id:role+p+n,key:'P',state:'accepted',index:1,items:[],runs:[]};for(let i=0;i<n;i++){const sid=role+p+i;o.runs.push({sid,role,at:w.now-9*24*H+i,endedAt:w.now-9*24*H+i+1,index:0,selection:sel,access:{sandbox:'workspace-write'},quota:[]});w.sessions.set(sid,cost)}p.objectives.push(o)}
  w.queued=(p,key,role='Engineer',more={})=>{const o={id:key,key,state:'queued',index:0,items:[{role,selection:sel}],runs:[],queuedAt:++w.count,...more};p.objectives.push(o);return o};w.count=0
  w.run=(p,o)=>{o.state='running';o.live={sid:'live'+o.key,selection:sel,index:o.index,at:w.now};o.runs.push({sid:o.live.sid,role:o.items[o.index].role,at:w.now,index:o.index,selection:sel});w.live.push({p,o})}
  w.end=(o,cost)=>{const p=w.live.find(x=>x.o===o).p;w.live=w.live.filter(x=>x.o!==o);o.live=null;o.runs.at(-1).endedAt=w.now;w.sessions.set(o.runs.at(-1).sid,cost);w.pay(p.id,cost);o.state='accepted'}
  w.rows=()=>[{provider:'anthropic',model:'m',account:'anthropic',plan:'Claude',left:Math.floor(w.left),week:{left:Math.floor(w.left),resetsAt:new Date(w.reset).toISOString()}}]
  w.pace=pacer({db:w.db,commit:()=>w.saved++,running:()=>w.live,reads:x=>/review|qa/i.test(x.role),money:()=>({sums:w.sums,totals:w.totals,sessions:w.sessions,through:w.now}),clock:()=>w.now})
  // One round of the scheduler: starts at most one, in the order of the pacer
  w.round=(max=99)=>{w.pace.gauge(w.rows());w.pace.note(true);const why={};let got;for(const x of w.pace.order(w.db.projects.flatMap(p=>p.objectives.filter(o=>o.state==='queued').map(o=>({p,o}))).sort((x,y)=>x.o.queuedAt-y.o.queuedAt))){const s=w.pace.short(x.p,sel,x.o.items[0],w.rows()[0],x.o);if(s)why[x.o.key]=s;else if(w.live.length<max){w.run(x.p,x.o);got=x.o.key;break}}w.pace.note(false);return {got,why}}
  w.all=()=>{const list=[];for(;;){const r=w.round();if(!r.got)return {list,why:r.why};list.push(r.got)}}
  // A history of use: 1% per quarter in the past, worth 10 dollars each
  w.db.marks={anthropic:Array.from({length:12},(_,i)=>[w.now-(40-i)*H,left+11-i])};for(let i=0;i<11;i++)w.pay('',10,w.now-(40-i)*H,false);w.left=left
  return w
}
{
  const w=world(),[a,b]=w.db.projects;w.past(a,'Engineer',30);w.past(a,'Reviewer',5);
  // Off, which is how it starts
  const o=w.queued(a,'A1');assert.equal(w.pace.short(a,sel,o.items[0],w.rows()[0],o),'');assert.equal(w.pace.on(),false);assert.deepEqual(w.pace.order([1,2]),[1,2])
  // A fixed budget: as many as fit, one after the other. The rest waits for the next budget
  w.pace.change('anthropic',{mode:'budget',amount:100});for(const k of ['A2','A3','A4','A5'])w.queued(a,k);w.queued(a,'A6','Reviewer');let r=w.all();assert.deepEqual(r.list,['A1','A2','A3']);assert.match(r.why.A4,/^Waiting for pacing: there is \$10 of the Claude budget left, and this step costs about \$30\. New budget: 08:00\./);assert.match(r.why.A5,/A4 goes first on Claude/)
  assert.match(r.why.A6,/A4 goes first/,'a smaller step does not overtake')
  // One costs more than expected. What was spent too much comes off the next budget
  w.now+=H;for(const [k,x] of [['A1',30],['A2',30],['A3',70]])w.end(a.objectives.find(o=>o.key===k),x);r=w.all();assert.deepEqual(r.list,[]);assert.match(r.why.A4,/there is \$0\.0 of/)
  w.now=new Date(2026,11,27,8,1).getTime();r=w.all();assert.equal(Math.round(w.db.pools.anthropic.total),70);assert.deepEqual(r.list,['A4'],'one is all that fits, now that such steps cost more');assert.match(r.why.A5,/there is \$3\d of/);assert.equal(Math.round(w.db.pools.anthropic.log[0].over),30)
  // What is not used is gone
  w.now+=H;w.end(a.objectives.find(o=>o.key==='A4'),1);for(const k of ['A5','A6'])a.objectives.find(o=>o.key===k).state='accepted';w.now=new Date(2026,11,28,8,1).getTime();w.reset=w.now+90*H;w.round();assert.equal(Math.round(w.db.pools.anthropic.total),100)
  // A step dearer than the whole budget never starts, and says what to do
  w.pace.change('anthropic',{amount:20});assert.equal(Math.round(w.db.pools.anthropic.total),20,'the running budget follows');w.queued(b,'B1');r=w.all();assert.deepEqual(r.list,[]);assert.match(r.why.B1,/costs about \$3\d, more than the whole budget of \$20\. Raise it or take a longer timeframe on the Quota page/);w.now+=48*H;w.reset+=48*H;assert.deepEqual(w.all().list,[],'not in the next one either')
  // It does not hold up the others for ever
  w.past(b,'Reviewer',5);w.queued(b,'B2','Reviewer');assert.deepEqual(w.all().list,['B2'])
  w.pace.change('anthropic',{mode:'off'});assert.deepEqual(w.all().list,['B1']);assert.equal(w.db.pools.anthropic,undefined)
}
console.log('PASS fixed budget, order, overshoot and small budgets')
{
  // Automatic: what is left above the target, spread evenly until the reset. A slow day makes the next ones bigger
  const w=world({left:55,h:47}),[a]=w.db.projects;w.past(a,'Engineer',30);w.pace.change('anthropic',{mode:'budget'});w.pace.gauge(w.rows());near(w.db.pools.anthropic.total,500*23/47,1);w.now=new Date(2026,11,27,8,1).getTime();w.round();near(w.db.pools.anthropic.total,500,1,'the last day gets the rest')
  // Something else uses the same quota
  w.pay('',200);const o=w.queued(a,'A1');assert.equal(w.pace.short(a,sel,o.items[0],w.rows()[0],o),'');near(w.pace.view(w.rows())[0].budget.total,300,1);near(w.pace.view(w.rows())[0].budget.other,200,1)
  // The subscription starts again earlier than expected: a new budget from there
  w.now+=H;w.left=100;w.reset=w.now+160*H;w.round();near(w.db.pools.anthropic.total,950*(new Date(2026,11,28,8).getTime()-w.now)/(160*H),2)
  // The last hours before the reset are free, if the owner wants that
  w.pace.change('anthropic',{last:3});w.reset=w.now+2*H;w.db.pools.anthropic.total=0;for(let i=0;i<5;i++)w.queued(a,'L'+i);assert.equal(w.all().list.length,5);assert.equal(w.db.pools.anthropic.from,undefined);w.reset=w.now+100*H;w.round();assert.ok(w.db.pools.anthropic.from,'and paced again after it')
  // Without enough use nobody knows what 1% is worth
  const n=world(),o2=n.queued(n.db.projects[0],'N1');n.db.marks={};n.pace.change('anthropic',{mode:'budget'});n.pace.gauge(n.rows());assert.match(n.pace.short(n.db.projects[0],sel,o2.items[0],n.rows()[0],o2),/not enough use of Claude yet/)
}
console.log('PASS automatic budget, other use, early reset and the last hours')
{
  // Shares: each project its part, one step at a time, and paying back what a step cost too much
  const w=world(),[a,b]=w.db.projects;w.past(a,'Engineer',30);w.db.shares={a:1,b:1};w.pace.change('anthropic',{mode:'budget',amount:100});for(const k of ['A1','A2','A3'])w.queued(a,k);for(const k of ['B1','B2','B3'])w.queued(b,k)
  let r=w.all();assert.deepEqual(r.list,['A1','B1']);assert.match(r.why.A2,/A has \$20 of the Claude budget left/);assert.match(r.why.B2,/B has \$20/)
  w.now+=H;w.end(a.objectives.find(o=>o.key==='A1'),90);w.end(b.objectives.find(o=>o.key==='B1'),30);r=w.all();assert.deepEqual(r.list,[],'A used what was left for B');assert.match(r.why.B2,/B has \$0\.0/)
  w.now=new Date(2026,11,27,8,1).getTime();w.pace.gauge(w.rows());const pool=w.db.pools.anthropic;assert.equal(Math.round(pool.total),80);const {cap}=grants(pool.total,w.db.shares,pool.owed);near(cap.a,30,.5);near(cap.b,50,.5);near(90+cap.a-(30+cap.b),40,1,'A had 40 above its 50, of which 20 were free')
  r=w.all();assert.deepEqual(r.list,['B2'],'A pays back first')
  // A project without work leaves its part to the other, a bit more every hour
  const v=world(),[c]=v.db.projects;v.past(c,'Engineer',30);v.db.shares={a:1,b:1};v.pace.change('anthropic',{mode:'budget',amount:100});for(const k of ['A1','A2','A3','A4'])v.queued(c,k);v.pace.gauge(v.rows());v.db.pools.anthropic.from=v.now;assert.deepEqual(v.all().list,['A1']);v.now+=12*H;assert.ok(v.all().list.length>=1,'half of the day has passed')
}
{
  // A project that is turned off starts nothing on a paced subscription, in any mode, and holds nobody up. Elsewhere it goes on
  for(const mode of [{mode:'budget',amount:100},{mode:'steady',keep:5},{mode:'steady',keep:5,last:72}]){
    const w=world(),[a,b]=w.db.projects;w.past(a,'Engineer',30);w.db.shares={b:1};w.queued(a,'A1','Engineer',{raised:true});w.queued(b,'B1');assert.deepEqual(w.all().list.sort(),['A1','B1'],'not paced');for(const p of [a,b])for(const o of p.objectives)if(o.live)w.end(o,30)
    w.pace.change('anthropic',mode);w.queued(a,'A2','Engineer',{raised:true});w.queued(b,'B2');const r=w.all();assert.deepEqual(r.list,['B2'],JSON.stringify(mode));assert.match(r.why.A2,/A is turned off for paced subscriptions, like Claude\. Turn it on under Quota/)
  }
}
console.log('PASS shares, paying back, unused shares and projects that are turned off')
{
  // What the steps of each model and role cost. QA with rights to write still checks, and three steps are the least
  const w=world(),[a,b]=w.db.projects;w.past(a,'Engineer',80);w.past(b,'ENGINEER',20,1);w.past(a,'QA',6);w.past(a,'Artist',9,2)
  assert.deepEqual(w.pace.view(w.rows())[0].steps.map(s=>[s.role,s.kind,s.model,s.n,s.avg,s.mid,s.max]),[['Engineer','edit','m',4,65,80,80],['QA','review','m',3,6,6,6]])
}
{
  // Continuous: an even line from 100% at the start of the week to the target at the reset. With 50 of 168 hours to go it is at 33%
  const w=world({left:60,h:50}),[a]=w.db.projects;w.past(a,'Engineer',80);w.pace.change('anthropic',{mode:'steady',keep:5});for(let i=0;i<12;i++)w.queued(a,'S'+i);let r=w.all();assert.deepEqual(r.list,['S0','S1','S2'],'26% to spare, 8% each');near(w.pace.view(w.rows())[0].line,33.3,.1);assert.match(r.why.S3,/an even pace until the reset has room for this step on Claude around \w+,? \d\d:\d\d\./);assert.match(r.why.S4,/S3 goes first/)
  // Much left late in the week: a burst of the last hours does not hold anything back
  {const f=world({left:48,h:33}),[p]=f.db.projects;f.past(p,'Engineer',30);f.pace.change('anthropic',{mode:'steady',keep:5});f.db.marks.anthropic.push([f.now-6*H,70],[f.now-H,48]);f.pay('',220,f.now-3*H,false);f.queued(p,'F1');assert.deepEqual(f.all().list,['F1'])
   // The same burst at the start of a week: the rest is spread evenly, and the burst is not paid a second time. 73% over 164 hours is 0.45% an hour, so 3% take under 7 hours
   const y=world({left:78,h:164}),[q]=y.db.projects;y.past(q,'Engineer',30);y.pace.change('anthropic',{mode:'steady',keep:5});y.db.marks.anthropic=[[y.now-4*H,2],[y.now-3.9*H,100],[y.now,78]];y.pay('',220,y.now-2*H,false);y.queued(q,'Y1');const {why}=y.round();assert.match(why.Y1,/around Sat,? 1[56]:/);let n=0;while(!y.all().list.length&&n<20){y.now+=H/2;n+=.5}assert.ok(n>5&&n<8,n+' hours')
   // A refill in the middle of the week counts at once
   const z=world({left:94,h:60}),[k]=z.db.projects;z.past(k,'Engineer',30);z.pace.change('anthropic',{mode:'steady',keep:5});z.db.marks.anthropic=[[z.now-20*H,30],[z.now-9*H,12],[z.now-H,94]];z.pay('',180,z.now-15*H,false);for(let i=0;i<4;i++)z.queued(k,'Z'+i);assert.equal(z.all().list.length,4)}
  // A quiet night leaves room for a busy morning
  w.now+=H;for(const k of r.list)w.end(a.objectives.find(o=>o.key===k),80);assert.deepEqual(w.all().list,[]);w.now+=20*H;assert.ok(w.all().list.length>=1)
  // Over the whole time it lands near the target, with one place or with many
  for(const max of [1,8]){
    const s=world({left:80,h:50}),[p]=s.db.projects;s.past(p,'Engineer',30);s.pace.change('anthropic',{mode:'steady',keep:5});for(let i=0;i<400;i++)s.queued(p,'T'+i);const ends=new Map()
    while(s.now<s.reset-H/4){for(;;){const x=s.round(max);if(!x.got)break;ends.set(x.got,s.now+H*(.4+(ends.size%5)/4))}s.now+=H/4;for(const [k,at] of ends)if(at<=s.now){ends.delete(k);s.end(p.objectives.find(o=>o.key===k),20+(k.length*7+Number(k.slice(1)))%5*5)}}
    assert.ok(s.left>=2&&(max===1||s.left<=14),`${max} at once: ${s.left}% left`);if(process.env.SHOW)console.log(max,'at once, left',s.left)
  }
  // A dear step on a nearly used subscription waits until enough quiet hours have paid for it, but not for ever
  const t=world({left:12,h:100}),[p]=t.db.projects;t.past(p,'Engineer',30);t.pace.change('anthropic',{mode:'steady',keep:5});t.db.marks.anthropic.push([t.now-2*H,18],[t.now-H,12]);t.pay('',60,t.now-1.5*H,false);t.queued(p,'D1');assert.deepEqual(t.all().list,[]);let n=0;while(!t.all().list.length&&n<100){t.now+=H;n++}assert.ok(n>5&&n<95,n+' hours');if(process.env.SHOW)console.log('dear step after',n,'hours')
}
{
  // A run notes the lowest limit of its model. That can be one of a few hours, which falls faster and refills all the time, so it says nothing about the week
  const make=five=>{
    const w=world({left:60,h:84}),[p]=w.db.projects;w.past(p,'Engineer',30);w.pace.change('anthropic',{mode:'steady',keep:5})
    if(five)for(let h=40;h>1;h-=2.5){const at=w.now-h*H;p.objectives[0].runs.push({sid:'five'+h,role:'Engineer',at,endedAt:at+2*H,index:0,selection:sel,access:{},quota:[90,15]})}
    return w.pace.view(w.rows())[0]
  }
  const {price,line,spare,perHour}=make(false);assert.ok(price>0);assert.deepEqual([make(true)].map(v=>[v.price,v.line,v.spare,v.perHour]),[[price,line,spare,perHour]])
}
{
  // Use per hour counts the hours that were measured, at most a day
  const rate=marks=>{const w=world({left:60,h:84});w.pace.change('anthropic',{mode:'steady',keep:5});w.db.marks={anthropic:marks.map(([h,y])=>[w.now-h*H,y])};return w.pace.view(w.rows())[0].perHour}
  near(rate([[10,80],[4,70],[1,60]]),2);near(rate([[30,90],[24,84],[1,60]]),1);near(rate([[.2,62],[.1,60]]),2,.01,'less than an hour counts as one')
}
console.log('PASS continuous pacing lands near its target')
{
  // Order of work that waits: first what the owner moved up, then what began first; new objectives after all that. Work on other subscriptions keeps its place
  const w=world(),[a,b]=w.db.projects;w.pace.change('anthropic',{mode:'steady'});const began=(at,i=0)=>({runs:[{at,index:i,role:'x',selection:sel}]}),n=w.queued(a,'NEW'),late=w.queued(a,'LATE','Engineer',began(20)),early=w.queued(b,'EARLY','Engineer',began(10)),up=w.queued(b,'UP','Engineer',{raised:true}),other=w.queued(a,'OTHER');other.items[0].selection={provider:'local',model:'x'}
  const list=[[a,n],[a,other],[a,late],[b,early],[b,up]].map(([p,o])=>({p,o})),keys=()=>w.pace.order(list).map(x=>x.o.key).join(' ');assert.equal(keys(),'UP OTHER EARLY LATE NEW')
  // A part of a milestone that began early goes before a separate new objective, planning is not work yet
  const m=w.queued(b,'PART','Engineer',{parent:'M'}),sister=w.queued(b,'SIS','Engineer',{parent:'M',...began(5)});sister.state='accepted';list.push({p:b,o:m});n.runs=[{at:1,index:-1,role:'Orchestrator',selection:sel}];assert.equal(keys(),'UP OTHER EARLY LATE PART NEW')
  // With shares the project that is behind goes first, which also pays back
  w.db.shares={a:1,b:1};w.pay('b',100,w.now-H);assert.equal(keys(),'UP OTHER LATE NEW EARLY PART')
}
{
  // Sums from the session logs
  const db={files:{'x/s1':{rows:{'2026-12-26|anthropic/m|0|C:\\A':[1e6,0,0,0,1],'2026-12-26|local/x|0|C:\\A':[1,0,0,0,1]},fine:{'8|anthropic/m|0|C:\\A':[1e6,0,0,0,1],'9|codex-runtime/g|0|C:\\Else':[2e6,0,0,0,1]}}},prices:{'anthropic/m':{rate:[4,0,0,0],tiers:[]},'codex-runtime/g':{rate:[1,0,0,0],tiers:[]}}},s=sums(db,[{id:'a',cwd:'C:\\A'}])
  assert.equal(s.sums.get('anthropic').get('a').get(8),4);assert.equal(s.sums.get('openai').get('').get(9),2);assert.equal(s.totals.get('openai').get(9),2);assert.equal(s.sessions.get('s1'),4)
}
console.log('PASS order of waiting work, and sums from the logs')