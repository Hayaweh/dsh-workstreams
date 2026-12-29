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

// Before and after a change: up to the next change, without the quarter of an hour of the change itself
usage.files={};g.objectives=[done('z',now-D,[run('z',now-12*D)])];o.objectives=[];const at=now-2*D+5*60000
for(let i=0;i<12;i++)spend('z',now-9*D+i*12*H,400,i%2?1:1.2);spend('z',at,50,9);spend('z',at+H,400,.8);board.tweaks=[{id:'t',at,text:'Shorter lists'}]
{const [t]=eff().tweaks;assert.equal(t.after.steps,400);near(t.after.cost,320);assert.ok(t.before.steps>enough.steps);assert.ok(t.usual.low>=.99&&t.usual.high<=1.21,'only equally long stretches before it');assert.ok(t.usual.stretches>4)}
board.tweaks.push({id:'u',at:at+30*60000,text:'Another'});{const [t,u]=eff().tweaks;assert.equal(t.after.steps,0,'the next change ends it');assert.equal(t.usual,undefined);assert.equal(u.after.steps,400);assert.equal(u.before.steps,0,'nothing from before the other change')}
// Older than the quarters are kept: whole days, without the day of the change
usage.fine=now;board.tweaks=[{id:'t',at,text:'Shorter lists'}];{const [t]=eff().tweaks;assert.equal(t.after.steps,0);assert.ok(t.before.steps>=enough.steps)}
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
  state.length=0;offset=0;kept.clear();kept.set('board',{rev:1,limit:1,presets:[],roles:[],projects:[{id:'g',key:'G',name:'Game',cwd,memory:{sources:[]},objectives:[]}]});kept.set('tab',{v:'costs',base:'"board"'});kept.set('costs part',{v:'efficiency',base:'"spent"'});if(e)kept.set('efficiency',e)
  let out='';const count={};(function walk(x){if(Array.isArray(x))return x.forEach(walk);if(x==null||typeof x==='boolean')return;if(!x.type)return void(out+=x+' ');if(typeof x.type==='function')return walk(x.type(x.props));if(x.props?.hidden||x.type==='style')return;for(const c of (x.props?.className??'').split(' '))count[c]=(count[c]||0)+1;x.children.forEach(walk)})(Page());return {out,count}
}
assert.match(drawn().out,/Reading your session history/);assert.match(drawn({points:[]}).out,/Reading your session history/,'an answer from an older version')
const page=(after,more={})=>{const e=eff();e.tweaks[0].after={...e.tweaks[0].after,...after};return drawn({...e,...more})}
{const {out,count}=page({});assert.match(out,/Shorter lists/);assert.match(out,/cheaper per step, and lower than ever before/);assert.equal(count.good,1);assert.equal(count.flag,2,'none where every objective was finished after it');assert.equal(count.flagNo,1)}
assert.match(page({cost:440}).out,/inside the usual ups and downs/);assert.match(page({cost:900}).out,/more expensive per step, and higher than ever before/);assert.match(page({steps:120}).out,/Too early to say: 120 of 300 steps/)
{const {out,count}=page({},{points:[],quality:[],objectives:[],tweaks:[]});assert.match(out,/No work in this time/);assert.match(out,/No finished objectives yet/);assert.equal(count.flag,undefined)}
console.log('PASS efficiency: first try and rework, helpers, models, hours to weeks, before and after a change, checks and the page')
