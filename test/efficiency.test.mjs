// What the page Costs says about efficiency: steps, objectives, reviews, and the time before and after a change.
import assert from 'node:assert/strict'
import {mkdtempSync,realpathSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {efficiency,enough} from '../src/quota/efficiency.js'
import {day,quarter} from '../src/quota/usage-scan.mjs'
import {engine} from '../src/engine/core.js'

const now=new Date(2026,11,24,12).getTime(),D=86400000,H=3600000 // a Thursday
const prices={'anthropic/m':{rate:[1,2,3,4],tiers:[],source:'test'},'openai/n':{rate:[10,0,0,0],tiers:[],source:'test'}},cwd='W:\\Fake\\Game',tree='W:\\Trees\\one'
// steps requests at a moment: each reads and writes so many millions of tokens
const usage={files:{},prices,fine:now-20*D},spend=(sid,at,steps,each,{model='anthropic/m',where=cwd,created=at}={})=>{
  const s=usage.files['g/'+sid]??={rows:{},fine:{},cwd:where,created};for(const [rows,key] of [[s.rows,day(at)],[s.fine,Math.floor(at/quarter)]]){const n=rows[[key,model,0,where].join('|')]??=[0,0,0,0,0];n[0]+=steps*each*1e6;n[4]+=steps}
}
const run=(sid,at,more={})=>({sid,role:'Engineer',index:0,at,endedAt:at+H,...more}),done=(id,at,runs,more={})=>({id,state:'accepted',acceptedAt:at,items:[],runs,...more})
const board={projects:[{id:'g',cwd,objectives:[]},{id:'o',cwd:'W:\\Fake\\Other',objectives:[]}],tweaks:[],versions:[]},[g,o]=board.projects,eff=(more={})=>efficiency(usage,board,{now,...more})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' is not '+b)

// Nothing yet
{const e=eff();assert.deepEqual([e.points,e.quality,e.objectives,e.models],[[],[],[],[]]);assert.equal(e.recent.steps,0);assert.equal(e.recent.median,undefined)}
// First try and rework: what came after the first review that sent the work back, with the help its sessions started
spend('a1',now-3*D,10,1);spend('a2',now-3*D+2*H,5,1);spend('a3',now-3*D+4*H,4,1);spend('help',now-3*D+5*H,1,1,{where:tree});spend('early',now-3*D+H/2,2,1,{where:tree})
g.objectives.push(done('a',now-2*D,[run('a1',now-3*D),run('a2',now-3*D+2*H,{target:'x',returned:true}),run('a3',now-3*D+4*H)],{tree:{cwd:tree}}))
{const e=eff(),[x]=e.objectives;near(x.first,17);near(x.rework,5);assert.equal(x.steps,22);near(e.recent.cost,22);near(e.recent.rework,5/22);assert.equal(e.points.length,7,'a week at least');assert.equal(e.quality.at(-3).finished,1)}
// A plan review is no review of work. A milestone, unfinished work and one with lost logs are no finished objectives. The last is counted
g.objectives.push(done('m',now-D,[run('m1',now-D)],{milestone:true}),{...done('w',undefined,[run('w1',now-D,{passed:true}),run('w2',now-D,{target:'y',passed:true})]),state:'running'},done('lost',now-D,[run('gone',now-D)]));for(const x of ['m1','w1','w2'])spend(x,now-D,1,1)
// Why work came back: every must once, and nothing for reports that name no reason
{const r=g.objectives[0].runs[1];assert.equal(eff().causes,undefined);r.review={findings:[{severity:'must',reason:'bug'},{severity:'must',reason:'bug'},{severity:'must',reason:'plan',earlier:1},{severity:'should',reason:'proof'},{severity:'must',reason:'requirement'},{severity:'must'}]};assert.deepEqual(eff().causes,{bug:2,requirement:1});delete r.review}
{const e=eff();assert.equal(e.finished,1);assert.equal(e.partial,1);assert.deepEqual([e.recent.reviews,e.recent.returned],[2,1])}
// One model at a time, the one with the most steps lately, and one project
spend('n1',now-10*D,900,1,{model:'openai/n'});o.objectives.push(done('n',now-9*D,[run('n1',now-10*D)]))
{const e=eff();assert.equal(e.model,'anthropic/m');assert.deepEqual(e.models,['openai/n','anthropic/m']);assert.equal(e.points.reduce((s,x)=>s+x.steps,0),25)
  assert.equal(eff({model:'all'}).points.reduce((s,x)=>s+x.steps,0),925);assert.equal(eff({model:'openai/n'}).points.reduce((s,x)=>s+x.steps,0),900);assert.equal(eff({model:'gone'}).model,'anthropic/m')
  assert.equal(eff({project:'o'}).finished,1);assert.equal(eff({project:'o'}).model,'openai/n')}
// Hours come from the quarters, and the quality still goes by days
{const e=eff({by:'hour'});assert.equal(e.points.at(-1).at,now);assert.equal(e.points.reduce((s,x)=>s+x.steps,0),3);assert.equal(new Date(e.quality.at(-1).at).getHours(),0)}
assert.equal(new Date(eff({by:'week'}).points.at(-1).at).getDay(),1,'weeks start on Monday')
// Parts of the cost add up
{const e=efficiency({files:{'g/a1':{rows:{[[day(now),'anthropic/m',0,cwd].join('|')]:[1e6,1e6,1e6,1e6,2]},cwd}},prices},board,{now}),x=e.points.at(-1);near(x.written,5);near(x.output,2);near(x.carried,3);assert.equal(x.context,3e6)}

// A check that was planned from the start is no rework, one that was added for the next round is. A model without a price leaves the objective out
usage.files={};o.objectives=[];for(const x of ['p1','p2','p3','p4'])spend(x,now-2*D,1,1);const planned=done('p',now-D,[run('p1',now-2*D),run('p2',now-2*D,{index:1,target:'x',returned:true}),run('p3',now-2*D,{index:2}),run('p4',now-2*D,{index:3,target:'x',passed:true})],{items:[{},{},{round:2},{}]});g.objectives=[planned]
{const [x]=eff().objectives;near(x.first,3);near(x.rework,1)} spend('p1',now-2*D,1,1,{model:'local/free'});{const e=eff();assert.equal(e.finished,0);assert.equal(e.partial,1)}

// Work that was added on advice is rework too
for(const k of ['rows','fine'])usage.files['g/p1'][k]=Object.fromEntries(Object.entries(usage.files['g/p1'][k]).filter(([x])=>!x.includes('local/')));planned.items[2]={advice:true};near(eff().objectives[0].rework,1)
// Rework in its parts. A merge and the checks that follow only because of it are none, with or without a review that sent work back
{const runs=[['r1',{}],['r2',{target:'x',returned:true}],['r3',{}],['r4',{target:'y',passed:true}],['r5',{}],['r6',{}],['r7',{target:'z',passed:true}]].map(([sid,more],index)=>{spend(sid,now-2*D,index+1,1);return run(sid,now-2*D,{index,...more})}),items=[{},{},{round:2},{round:2},{round:2,advice:true},{merge:{id:'m'}},{round:3,recheck:true}],kept=g.objectives
  g.objectives=[done('parts',now-D,runs,{items})];const e=eff(),[x]=e.objectives,c=e.quality.find(x=>x.finished);for(const y of [x,c]){near(y.first,3);near(y.fix,3);near(y.check,4);near(y.other,5);near(y.merge,13);near(y.rework,12)}
  near(e.recent.rework,12/28);near(e.recent.median,28);near(e.recent.redo.fix,3/28);near(x.median,28)
  runs[1].returned=false;runs[1].passed=true;const [y]=eff().objectives;near(y.rework,0);near(y.merge,13);g.objectives=kept}

// Before and after a change goes by when a session began. Ten objectives a day, one session of 60 steps each
const at=now-3*D;let made=0;function week(from,days,each,more={}){for(let i=0;i<days*10;i++){const t=from+i*D/10,id='c'+made++;spend(id,t,60,each*(1+(i%5-2)/20));g.objectives.push(done(id,t+H,[run(id,t),run(id+'r',t+H/2,{index:1,role:'QA',target:'x',passed:i%4>0,returned:i%4===0})],{items:[{},{}],...more}));usage.files['g/'+id+'r']={rows:{},cwd,created:t+H/2}}}
usage.files={};g.objectives=[];week(at-7*D,7,1);week(at,3,.7);board.tweaks=[{id:'t',at,text:'Shorter lists'}]
{const [t]=eff().tweaks;assert.deepEqual([t.before.steps,t.after.steps,t.before.goals,t.after.hours],[4200,1800,70,72]);near(t.after.cost/t.after.steps,.7);assert.ok(t.chance>=.05&&t.chance<.15);assert.equal(t.after.reviews,30)}
// Work from before it that ends, or comes back, after it says nothing about the change
{const old='old';spend(old,at-H,500,5);spend(old,at+H,500,5);g.objectives.push(done(old,at+5*H,[run(old,at-H,{endedAt:at+2*H}),run('oldr',at+3*H,{index:1,target:'x',returned:true})],{items:[{},{}]}));usage.files['g/oldr']={rows:{},cwd,created:at+3*H}
  const [t]=eff().tweaks;assert.deepEqual([t.after.steps,t.after.reviews,t.after.objectives],[1800,30,30]);assert.deepEqual([t.before.steps,t.before.reviews,t.before.objectives],[5200,71,70]);g.objectives.pop();delete usage.files['g/old']}
// Another mix of roles is no saving: helpers and testers cost half. Only what each role costs counts
{const kept=usage.files,goals=g.objectives;usage.files={};g.objectives=[];const mix=(from,days,part,each)=>{for(let i=0;i<days*20;i++){const cheap=i%20<part*20,t=from+i*D/20,id='m'+made++;spend(id,t,40,(cheap?.5:1)*each*(1+(i%7-3)/30));g.objectives.push(done(id,t+H,[run(id,t,{role:cheap?'Tester':'Artist'})]))}}
  mix(at-7*D,7,.25,1);mix(at,3,.75,1);let [t]=eff().tweaks;const raw=t.after.cost/t.after.steps/(t.before.cost/t.before.steps);assert.ok(raw<.75);assert.ok(Math.abs(t.after.cost/t.after.steps/t.same-1)<.02)
  usage.files={};g.objectives=[];mix(at-7*D,7,.25,1);mix(at,3,.75,.7);[t]=eff().tweaks;assert.ok(1-t.after.cost/t.after.steps/t.same>t.chance);usage.files=kept;g.objectives=goals}
// Chance: the same changes in the figures say less when objectives differ more, and many sessions of one objective are no proof
{const kept=usage.files,goals=g.objectives,chance=(wild,per)=>{usage.files={};g.objectives=[];for(const [from,days] of [[at-7*D,7],[at,3]])for(let i=0;i<days*8;i++){const runs=[],t=from+i*D/8;for(let k=0;k<per;k++){const id='w'+made++;spend(id,t+k*60000,60/per,1+(i%5-2)*wild);runs.push(run(id,t+k*60000))}g.objectives.push(done('w'+made++,t+H,runs))}return eff().tweaks[0].chance}
  const calm=chance(.02,1),wild=chance(.2,1),many=chance(.2,6);assert.equal(calm,.05);assert.ok(wild>.15&&wild<.35,String(wild));near(many,wild);usage.files=kept;g.objectives=goals}
// Two changes close together are judged as one, and the first says that it was cut short. Far apart, each stands alone
board.tweaks=[{id:'s',at:at-2*H,text:'First'},{id:'t',at,text:'Second'}];{const [s,t]=eff().tweaks;assert.equal(s.chance,undefined);assert.equal(s.next,2);assert.equal(t.first,1);assert.ok(t.before.steps>4000&&t.chance)}
board.tweaks[0].at=at-3*D;{const [s,t]=eff().tweaks;assert.ok(s.chance&&t.chance);assert.equal(t.first,undefined);assert.equal(t.before.steps,1800,'nothing from before the other change')}
// Hours before it count from the first session there is
{const all=g.objectives;g.objectives=all.filter(x=>x.runs[0].at>=at-5*H);const [t]=eff().tweaks;assert.ok(t.before.hours<6);assert.equal(t.chance,undefined);g.objectives=all}
// A change that is older than the quarters of an hour works the same, and two days are needed
board.tweaks=[{id:'t',at,text:'Shorter lists'}];usage.fine=now;assert.equal(eff().tweaks[0].after.steps,1800);assert.equal(efficiency(usage,board,{now:at+40*H}).tweaks[0].chance,undefined)
// Seven whole days, at any time of the day
{const of=(h,m)=>efficiency(usage,board,{now:new Date(2026,11,24,h,m).getTime()}).recent;assert.equal(of(23,30).steps,of(23,59).steps);assert.ok(of(0,5).steps>0)}
{const a=new Date(2026,11,24,11,59).getTime(),b=new Date(2026,11,24,12,1).getTime(),of=now=>{const e=efficiency(usage,board,{now});return e.recent.steps-e.points.at(-1).steps};assert.equal(of(a),of(b),'noon is no border')}
// A clock change makes no column double or lost
{const spring=new Date(2027,2,30,12).getTime(),starts=efficiency({files:{'g/z':{rows:{[[day(spring-6*D),'anthropic/m',0,cwd].join('|')]:[1,0,0,0,1]},cwd}},prices},board,{now:spring}).points.map(x=>day(x.at));assert.equal(new Set(starts).size,starts.length)}

// What the owner enters is checked and kept, and each version is noted once
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-efficiency-'))
try{
  const file=join(temp,'board.json'),ctx={logger:{warn(){}},on:()=>()=>{},get(){},tools:{get(){}},llm:{listProviders:()=>[],listModels:async()=>[]},agents:{get(){},list:()=>[]}},app=engine(ctx,file,join(temp,'trees')),refused=(a,why)=>assert.rejects(app.action({op:'tweak',...a}),why)
  await refused({at:Date.now()+H,text:'x'},/not in the future/);await refused({at:'now',text:'x'},/Choose a time/);await refused({at:1,text:' '},/Enter 1–200/);await refused({at:1,text:'x'.repeat(201)},/Enter 1–200/)
  await app.action({op:'tweak',at:5,text:' Shorter lists '});const [x]=app.db.tweaks;assert.deepEqual([x.at,x.text],[5,'Shorter lists'])
  await assert.rejects(app.action({op:'untweak',id:'other'}),/not there any more/);await app.action({op:'untweak',id:x.id});assert.deepEqual(app.db.tweaks,[])
  app.ran('1.0.0');app.ran('1.0.0');app.ran('1.0.1');assert.deepEqual(app.db.versions.map(v=>v.version),['1.0.0','1.0.1']);app.close();assert.equal(JSON.parse(readFileSync(file,'utf8')).versions.length,2)
}finally{rmSync(temp,{recursive:true,force:true})}

// The page: a verdict only with enough steps, and only outside of the usual ups and downs
const state=[];let offset=0,Page;const react={createElement:(type,props,...children)=>({type,props,children}),useEffect(){},useState(v){const i=offset++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}}
global.fetch=async()=>new Promise(()=>{});global.window={innerHeight:900,__ModuleLoader__:{load:x=>x.factory(()=>react).apply({locale:{bind:()=>k=>k,register(){}},effect(){},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{}})}};await import('../src/client.js')
const kept=window.dshWorkstreams;usage.fine=now-20*D
function drawn(e){
  state.length=0;offset=0;kept.clear();kept.set('board',{rev:1,limit:1,presets:[],roles:[],projects:[{id:'g',key:'G',name:'Game',cwd,memory:{sources:[]},objectives:[]}]});kept.set('tab',{v:'costs',base:'""'});kept.set('costs part',{v:'efficiency',base:'"spent"'});if(e)kept.set('efficiency',e)
  let out='';const count={};(function walk(x){if(Array.isArray(x))return x.forEach(walk);if(x==null||typeof x==='boolean')return;if(!x.type)return void(out+=x+' ');if(typeof x.type==='function')return walk(x.type(x.props));if(x.props?.hidden||x.type==='style')return;for(const c of (x.props?.className??'').split(' '))count[c]=(count[c]||0)+1;x.children.forEach(walk)})(Page());return {out,count}
}
assert.match(drawn().out,/Reading your session history/);assert.match(drawn({points:[]}).out,/Reading your session history/,'an answer from an older version')
const page=(after,more={})=>{const e=eff();e.tweaks[0].after={...e.tweaks[0].after,...after};return drawn({...e,...more})}
{const {out,count}=page({});assert.match(out,/Shorter lists/);assert.match(out,/30% cheaper per step\. Chance alone makes up to/);assert.equal(count.good,1);assert.match(out,/Steps per objective/);assert.match(out,/60 +→ +60 /);assert.doesNotMatch(out,/more steps\.|more steps,/);assert.equal(count.flag,3);assert.equal(count.flagNo,1)}
assert.match(page({cost:1750}).out,/3% cheaper per step\. Up to \d+% can be chance, so this is no clear difference/);assert.match(page({cost:4000}).out,/122% more expensive per step\. Chance alone/);{const {out}=page({steps:120,hours:3.7,goals:2,reviews:2,returned:2});assert.match(out,/Too early to say: 3 of 48 hours, 120 of 300 steps, 2 of 10 objectives/);assert.match(out,/2 of 2/);assert.doesNotMatch(out,/→ {1,3}100%/)}
board.tweaks=[{id:'s',at:at-2*H,text:'First'},{id:'t',at,text:'Second'}];{const {out}=drawn(eff());assert.match(out,/Change 2 came too soon to judge this one alone/);assert.match(out,/Together with change 1: 30% cheaper/)}
board.tweaks=[{id:'r',at:at-3*H,text:'Zero'},{id:'s',at:at-2*H,text:'First'},{id:'t',at,text:'Second'}];assert.match(drawn(eff()).out,/Together with change 1 and those between: 30% cheaper/);board.tweaks=[{id:'t',at,text:'Shorter lists'}]
// Cheaper steps are no gain when objectives take more of them: part of the saving, all of it, or not known yet
{const say=x=>page(x),a=say({length:70});assert.match(a.out,/30% cheaper per step\. .* Objectives take 17% more steps, which takes back a part/);assert.equal(a.count.good,1)
  const b=say({length:90});assert.match(b.out,/But objectives take 50% more steps, so they may not be cheaper/);assert.deepEqual([b.count.good,b.count.mixed],[undefined,1])
  for(const x of [{objectives:4},{hours:60},{length:undefined}]){const c=say({length:90,...x});assert.match(c.out,/30% cheaper per step.*shows when enough are finished/);assert.deepEqual([c.count.good,c.count.mixed],[undefined,undefined])}
  const d=say({cost:2700,length:30});assert.match(d.out,/50% more expensive per step.*But objectives take 50% fewer steps/);assert.deepEqual([d.count.bad,d.count.mixed],[undefined,1]);assert.equal(say({cost:2700}).count.bad,1);assert.equal(say({cost:2700,length:undefined}).count.bad,1)
  assert.match(page({},{models:['anthropic/m','openai/n']}).out,/only for m\. To judge a move of roles to another model, choose All models/);assert.doesNotMatch(a.out,/To judge a move/)}
// Why work came back, the most frequent first
assert.match(page({},{causes:{plan:1,bug:3}}).out,/Why work came back, last 7 days +3 bugs +1 unclear plan /);assert.doesNotMatch(page({}).out,/Why work came back/)
// A model that costs nothing
{const e=eff();delete e.tweaks[0].chance;delete e.tweaks[0].same;assert.match(drawn(e).out,/This model has no price/)}
// The model says for what it counts
assert.doesNotMatch(drawn(eff()).out,/Only the cost per step is for the chosen model/);assert.match(drawn({...eff(),models:['a/b','c/d']}).out,/Only the cost per step is for the chosen model/);assert.match(drawn({...eff(),failed:true}).out,/could not be read/)
{const {out,count}=page({},{points:[],quality:[],objectives:[],tweaks:[]});assert.match(out,/No work in this time/);assert.match(out,/No finished objectives yet/);assert.equal(count.flag,undefined)}
console.log('PASS efficiency: first try and rework, helpers, models, hours to weeks, before and after a change, checks and the page')
