// What is left of each subscription is read again while the page is open, sooner on Quota.
import assert from 'node:assert/strict'
import {mock} from 'node:test'
mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:Date.parse('2026-12-27T12:00:00Z')})
const state=[],effects=[];let offset=0,effect=0,Page,left=60,down=false;const asked=[]
const react={createElement:(type,props,...children)=>({type,props,children}),
  useEffect(run,on){const i=effect++,old=effects[i];if(old&&on&&old.on.every((x,k)=>Object.is(x,on[k]))&&old.on.length===on.length)return;effects[i]={on,run,off:old?.off,due:true}},
  useState(v){const i=offset++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}}
const row=()=>({provider:'openai',account:'openai',plan:'ChatGPT',model:'sample',left,age:3,efforts:[],week:{left,resetsAt:'2027-01-02T00:00:00Z',days:7}})
const board={rev:1,limit:2,presets:[],roles:[],metered:true,projects:[{id:'p',key:'AL',name:'Alpha',cwd:'W:/alpha',memory:{sources:[]},objectives:[]}]}
global.fetch=async(url,q)=>{const {op}=JSON.parse(q?.body??'{}');asked.push(op);if(op==='models'&&down)return {ok:false,status:500,headers:{get(){}},json:async()=>({error:'Not reachable'}),text:async()=>''};const v=op==='models'?[row()]:op==='paces'?[]:board;return {ok:true,status:200,headers:{get(){}},json:async()=>structuredClone(v),text:async()=>JSON.stringify(v)}}
global.window={addEventListener(){},removeEventListener(){},__ModuleLoader__:{load:x=>x.factory(()=>react).apply({locale:{bind:()=>k=>k,register(){}},effect(){},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{}})}}
global.document??={querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}}
await import('../src/client.js')
const settle=async()=>{for(let i=0;i<40;i++)await Promise.resolve()}
// Only the page itself runs its effects here
const draw=async()=>{offset=0;effect=0;const x=Page();for(const e of effects)if(e?.due){e.due=false;e.off?.();e.off=e.run()}await settle();return x}
const click=(x,name)=>{let hit;(function walk(x){if(Array.isArray(x))return x.forEach(walk);if(!x?.type)return;if(x.type==='button'&&x.children.flat().includes(name))hit??=x;x.children.forEach(walk)})(x);assert.ok(hit,name);return hit.props.onClick()}
const count=()=>asked.filter(x=>x==='models').length,wait=async s=>{for(let i=0;i<s;i++){mock.timers.tick(1000);await settle()}}
await draw();let page=await draw();assert.equal(count(),1,'once when the page opens');assert.equal(state[1][0].left,60)
left=41;await wait(50);assert.equal(count(),1);await wait(12);assert.equal(count(),2,'each minute');assert.equal(state[1][0].left,41);const same=state[1]
await wait(61);assert.equal(count(),3);assert.equal(state[1],same,'an equal reading does not draw the page again')
await wait(10);left=33;click(page,'quota');page=await draw();assert.equal(count(),4,'right away when Quota opens');assert.equal(state[1][0].left,33)
left=30;await wait(16);assert.equal(count(),5,'every 15 seconds there');assert.equal(state[1][0].left,30)
down=true;await wait(16);assert.equal(count(),6);assert.equal(state[1][0].left,30,'a failed reading changes nothing');assert.ok(!state.includes('Not reachable'),'and does not alarm')
down=false;left=28;await wait(16);assert.equal(state[1][0].left,28,'and the next one is taken')
click(page,'board');page=await draw();const n=count();await wait(30);assert.equal(count(),n,'less often elsewhere')
left=20;click(page,'Refresh quotas');await settle();assert.equal(state[1][0].left,20)
// Going to another page of DSH and back: what was kept is read again
for(const e of effects)e?.off?.()
assert.ok(Array.isArray(window.dshWorkstreams.get('models')),'what is kept for the next visit is the list itself')
state.length=0;effects.length=0;page=await draw();assert.equal(state[1][0].left,20,'the page opens again')
for(const e of effects)e?.off?.()
// What an earlier version left behind in an open window
window.dshWorkstreams.set('models',()=>[]);state.length=0;effects.length=0;await draw();assert.ok(Array.isArray(state[1]));for(const e of effects)e?.off?.()
// A failure stays where it happened, and can be tried again
react.Component=class{constructor(p){this.props=p}setState(x){Object.assign(this.state,x)}}
await import('../src/client.js?guard')
const outer=Page(),Guard=outer.type,make=props=>Object.assign(new Guard(props),{}),guard=make(outer.props),text=x=>Array.isArray(x)?x.map(text).join(' '):x?.type?text(x.children):typeof x==='string'?x:''
guard.props={...outer.props,children:'inside'};assert.equal(guard.render(),'inside')
Object.assign(guard.state,Guard.getDerivedStateFromError(Error('Broken here')));assert.match(text(guard.render()),/Workstreams could not be shown.*Broken here.*Try again/s)
assert.equal(Guard.getDerivedStateFromProps({at:guard.state.at},guard.state),null);assert.equal(Guard.getDerivedStateFromProps({at:'elsewhere'},guard.state).bad,null,'another tab is not affected')
window.dshWorkstreams.set('new goal',{v:'typed'});click(guard.render(),'Try again');assert.equal(guard.render(),'inside');assert.ok(!window.dshWorkstreams.has('models'));assert.ok(window.dshWorkstreams.has('new goal'),'what was typed stays')
process.exit(0)