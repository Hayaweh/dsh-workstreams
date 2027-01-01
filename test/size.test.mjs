// Every click, hover, scroll and new answer has 16 ms, on a very busy board too. Times differ per computer, so this checks what
// they depend on: the page draws what is near the screen, and that stays the same however large the board is.
import assert from 'node:assert/strict'
const state=[],hour=36e5,now=Date.now();let offset=0,Page
const react={createElement:(type,props,...children)=>({type,props,children}),useEffect(){},useState(v){const i=offset++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}}
global.fetch=async()=>new Promise(()=>{})
global.window={innerHeight:1330,__ModuleLoader__:{load:x=>x.factory(()=>react).apply({locale:{bind:()=>k=>k,register(){}},effect(){},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{}})}};await import('../src/client.js')
const kept=window.dshWorkstreams,selection={provider:'openai-codex',model:'gpt',reasoningEffort:'high'}
const items=['Engineer','Reviewer'].map(role=>({role,mandate:'M',scope:'workspace write',task:'T',instance:1,instances:1,selection}))
// n finished objectives, n waiting ones and n milestones with two parts each, all worked on in the last day
function board(n){
  const one=(id,st,more={})=>{const at=now-(1+n%7)*hour;return {id,key:'AL-'+id,goal:'Objective '+id,state:st,note:'',index:0,items,runs:st==='backlog'?[]:[0,1].map(i=>({sid:id+'-'+i,role:items[i].role,index:i,at:at+i*6e5,endedAt:at+i*6e5+5e5,selection,passed:true,report:'Done',usage:{}})),history:[{at,state:'running',note:'Engineer'},{at:at+2e6,state:st,note:'Merged into main'}],live:null,after:[],...more}}
  const objectives=[];for(let i=0;i<n;i++)objectives.push(one('a'+i,'accepted'),one('b'+i,'backlog'),one('m'+i,'accepted',{milestone:true}),one('p'+i,'accepted',{parent:'m'+i}),one('q'+i,'accepted',{parent:'m'+i}))
  return {rev:1,limit:2,presets:[],roles:[],projects:[{id:'p',key:'AL',name:'Alpha',cwd:'W:/alpha',memory:{sources:[]},objectives}]}
}
function drawn(db,tab,more={}){
  state.length=0;kept.clear();kept.set('board',db);kept.set('tab',{v:tab,base:'""'});for(const [k,v] of Object.entries(more))kept.set(k,{v,base:{'board query':'""',timeline:'{"span":0,"end":null}','history show':'"all"'}[k]})
  offset=0;let n=0,rolls=0,size=0
  const walk=x=>{
    if(Array.isArray(x))return x.forEach(walk);if(x==null||typeof x==='boolean')return;if(!x.type)return void(size+=String(x).length)
    if(typeof x.type==='function'){const at=offset,own=x.type.name==='Rolls';if(own)offset=6000+4*rolls++;const y=x.type(x.props);if(own)offset=at;return walk(y)}
    if(x.props?.hidden)return;n++;for(const v of Object.values(x.props||{}))if(typeof v==='string')size+=v.length;x.children.forEach(walk)
  }
  for(let i=0;i<2;i++){offset=0;n=0;rolls=0;size=0;walk(Page())}
  return {n,size}
}
const seen=new Map();const small=board(40),large=board(1200);assert.equal(large.projects[0].objectives.length,6000)
for(const [tab,more] of [['board'],['board',{'board query':'objective'}],['timeline'],['timeline',{timeline:{span:12*hour,end:null}}],['activity'],['activity',{'activity show':'sessions'}],['activity',{'history show':'done'}],['project'],['quota'],['settings'],['teams']]){
  const a=drawn(small,tab,more),b=drawn(large,tab,more),name=tab+' '+JSON.stringify(more||{})
  if(process.env.SHOW)console.log(name,a,b)
  const mark=a.n+' '+a.size;assert.ok(seen.get(mark)===undefined||seen.get(mark)===tab,name+' is a page of its own');seen.set(mark,tab)
  assert.ok(a.n>20,name+' shows something');assert.ok(b.n<=a.n*1.1+20,`${name}: ${b.n} elements on a large board, ${a.n} on a small one`)
  assert.ok(b.n<2600,`${name}: ${b.n} elements`);assert.ok(b.size<=a.size*1.3+2000,`${name}: ${b.size} characters on a large board, ${a.size} on a small one`)
}
// And nothing is left out: the lists keep the space of what is not drawn
const spaces=(()=>{const out=[];offset=0;let rolls=0;state.length=0;kept.clear();kept.set('board',large);(function walk(x){if(Array.isArray(x))return x.forEach(walk);if(!x?.type)return;if(typeof x.type==='function'){const at=offset,own=x.type.name==='Rolls';if(own)offset=6000+4*rolls++;const y=x.type(x.props);if(own)offset=at;return walk(y)}if(x.props?.className==='rolls')out.push(x.children.at(-1).props.style.height);x.children.forEach(walk)})(Page());return out})()
assert.ok(spaces.filter(x=>x>1e5).length>=2,'room for more than a thousand cards: '+spaces)