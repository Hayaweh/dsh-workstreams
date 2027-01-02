import assert from 'node:assert/strict'
import {starters} from '../src/engine/jobs.js'
// The page groups by day, so the test always runs in the afternoon.
{
  const real=Date,skip=new real().setHours(15,0,0,0)-real.now()
  globalThis.Date=class extends real{constructor(...a){a.length?super(...a):super(real.now()+skip)}static now(){return real.now()+skip}}
}
let Page,opened,offset=0
// Two neighbours with the same key: React then leaves old ones on the page at every change.
const alike=(type,props,children)=>{for(const list of [children,...children.filter(Array.isArray)]){const keys=list.filter(x=>x?.props?.key!==undefined).map(x=>String(x.props.key)),twice=keys.find((k,i)=>keys.indexOf(k)!==i);assert.equal(twice,undefined,`<${type?.name??type} ${props?.className??''}> has two children with the key ${twice}`)}}
const selection={model:'sample',provider:'local'}
const project={id:'a',name:'Alpha',brief:'',cwd:'X',objectives:['running','backlog','blocked','accepted','staffing','verification','paused'].map((state,i)=>({
  id:String(i),goal:'Task '+i,state,index:i===4?-1:0,items:[{role:'Engineer',task:'Review',mandate:'Check',selection}],history:[{state,at:i}],
  runs:i===0?[{role:'Engineer',selection,sid:'one',at:10}]:[],live:i===0?{role:'Engineer',selection,sid:'one'}:null,input:i===0,after:i===1?'0':null
}))}
const db={projects:[project,{...project,id:'b',name:'Beta',objectives:[]}],presets:[],jobs:starters}
const state=[db,[{...selection,left:60,efforts:[]}]]
const react={createElement:(type,props,...children)=>{alike(type,props,children);return {type,props,children}},useEffect(){},useState(v){const i=offset++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}}
global.window={__ModuleLoader__:{load:m=>m.factory(()=>react).apply({locale:{bind:()=>k=>k},effect(){},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{openSession:s=>opened=s}})}}
await import('../src/client.js')
// A new window: nothing remembered
const fresh=()=>{state.length=2;window.dshWorkstreams.clear();window.dshWorkstreams.set('timeline wide',90000)}
let steady=false,copy
function render(){
  // The page never changes a board: what is new comes in new objects. The tests change theirs, so each picture gets a copy.
  const own=state[0];state[0]=steady&&copy?.of===own?copy.db:{...own,projects:own.projects.map(p=>({...p,objectives:p.objectives.map(o=>({...o}))}))};copy={of:own,db:state[0]}
  offset=0;let links=0,boxes=0,rolls=0;const nodes=[]
  function walk(x){if(Array.isArray(x))return x.forEach(walk);if(!x?.type)return
    // Links in a text come and go with it, so their hooks do not take part in the order of the others.
    if(x.type.name==='Place'){const at=offset;offset=900+links++;const y=x.type(x.props);offset=at;return walk(y)}
    // So does the message box of a step.
    if(x.type.name==='Mailbox'){const at=offset;offset=2000+20*boxes++;walk(x.type(x.props));offset=at;return}
    // And where he writes to a lead.
    if(x.type.name==='TalkBox'){const at=offset;offset=8000;walk(x.type(x.props));offset=at;return}
    // And what counts as done, which comes and goes with the plan.
    if(x.type.name==='Grow'){const at=offset;offset=8200;walk(x.type(x.props));offset=at;return}
    if(x.type.name==='Counts'){const at=offset;offset=8100;walk(x.type(x.props));offset=at;return}
    if(x.type.name==='Unplan'){const at=offset;offset=8300;walk(x.type(x.props));offset=at;return}
    if(x.type.name==='Replan'){const at=offset;offset=8320;walk(x.type(x.props));offset=at;return}
    // And the lists that draw only what is near the screen.
    if(x.type.name==='Rolls'){const at=offset;offset=6000+4*rolls++;Object.assign(x,x.type(x.props));offset=at}
    if(typeof x.type==='function')return walk(x.type(x.props))
    if(x.props?.hidden)return
    nodes.push(x);x.children.forEach(walk)
  }
  try{walk(Page())}finally{state[0]=own}return nodes
}
// Another tab is another component, so its hooks start anew. What the page remembers is kept.
const click=label=>{render().find(x=>x.type==='button'&&x.children[0]===label).props.onClick();if(/^(board|lead|timeline|activity|teams|quota|costs|projects|machines|audit|settings)$/.test(label))state.length=2}
assert.equal(render().filter(x=>x.props?.className==='lane').length,5)
assert.ok(JSON.stringify(render()).includes('Requires: Task 0'))
{
  const was=global.fetch,asked=[];global.fetch=async(_,q)=>{asked.push(JSON.parse(q.body));return {ok:true,json:async()=>({})}}
  click('activity');click('open');await new Promise(r=>setTimeout(r));assert.equal(opened,'one');assert.deepEqual([asked[0].op,asked[0].sid],['open','one'],'an archived session is brought back first')
  opened='';global.fetch=async()=>{throw Error('offline')};click('open');await new Promise(r=>setTimeout(r));assert.equal(opened,'one','opens anyway');global.fetch=was
}
fresh();click('quota');assert.match(JSON.stringify(render()),/60/)
fresh();click('activity');assert.equal(render().filter(x=>/^event( band1)?$/.test(x.props?.className||'')).length,6,'all but the one that works now');assert.ok(render().some(x=>x.props?.className==='event band1'))
fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 1')).props.onClick()
assert.match(JSON.stringify(render()),/Accept the prerequisite/)
{const x=render().filter(x=>x.props?.['aria-label']==='Add another prerequisite').at(-1);assert.equal(x.props.value,'');const ids=JSON.stringify(x.children);assert.ok(ids.includes('Task 4'));assert.ok(!ids.includes('Task 3'),'finished already');assert.ok(!ids.includes('Task 1'),'not itself');assert.ok(!ids.includes('Task 0'),'chosen already');assert.ok(render().some(x=>x.props?.['aria-label']?.startsWith('Remove prerequisite')))}
// A goal without a title line shows its start as the title and the whole text below
{
  const o=db.projects[0].objectives.find(x=>x.live),was=o.goal;o.goal='word '.repeat(2000).trim();const shown=()=>render().filter(x=>x.type!=='style').flatMap(x=>x.children.flat(9)).filter(x=>typeof x==='string');fresh();click('board');assert.ok(shown().some(x=>x.endsWith('word…')));assert.ok(shown().every(x=>x.length<300),'only its start on the board');render().find(x=>x.type==='button'&&/^tile/.test(x.props.className||'')&&JSON.stringify(x.children).includes('word…')).props.onClick();state.length=2;render().find(x=>x.type==='button'&&x.children.flat(9)[0]==='Description').props.onClick();assert.ok(shown().some(x=>x.includes(o.goal)),'all of it on its own page');o.goal=was;fresh()
}
// Each team has its own color, and the owner can change it
{
  const kept=db.presets;db.presets=[{name:'A',color:'#528ff2',roles:[{role:'x',mandate:'y'}]},{name:'B',color:'#123456',roles:[{role:'x',mandate:'y'}]}];fresh();click('teams')
  assert.deepEqual(render().filter(x=>x.props?.className==='preset').map(x=>x.props.style['--tone']),['#528ff2','#123456']);click('+ New preset')
  const hue=n=>render().find(x=>x.type==='button'&&x.props['aria-label']===n);assert.ok(hue('Orange').props['aria-pressed'],'starts with a free color');hue('Pink').props.onClick();assert.ok(hue('Pink').props['aria-pressed']&&!hue('Orange').props['aria-pressed'])
  render().find(x=>x.props?.type==='color').props.onChange({target:{value:'#abcdef'}});assert.equal(render().find(x=>x.props?.type==='color').props.value,'#abcdef');click('Cancel');db.presets=kept;fresh()
}
// Work that waits for quota stands out on the board, also when it is only queued, and so does a milestone with nothing else left
{
  const kept=project.objectives,step=[{role:'Reviewer',mandate:'Look',task:'x',selection}],dry='Waiting for quota: ChatGPT has 0% left, and a new session needs more than 5%. It starts by itself.'
  const make=(key,extra)=>({id:'w'+key,key,goal:'Work '+key,state:'queued',index:0,items:step,runs:[],history:[{at:1,state:'queued'}],queuedAt:1,rev:1,...extra}),words=x=>typeof x==='string'||typeof x==='number'?String(x):Array.isArray(x)?x.map(words).join(' '):words(x?.children??'')
  const up=make('W-1',{state:'running',milestone:true,items:[],index:0,note:''}),one=make('W-2',{parent:'wW-1',note:dry}),two=make('W-3',{parent:'wW-1',note:'Waiting for pacing: W-9 goes first on ChatGPT.'});project.objectives=[up,one,two]
  const card=k=>render().find(x=>/^tile/.test(x.props?.className||'')&&words(x).trim().startsWith(k));fresh();click('board')
  for(const k of ['W-1','W-2'])assert.ok(card(k).props.className.includes('dry')&&/Waiting for quota/.test(words(card(k))),k)
  two.note='Waiting for a free session.';assert.ok(!card('W-1').props.className.includes('dry')&&/Running/.test(words(card('W-1'))),'one that can go on is enough')
  // A part whose milestone takes in the project first says so, also on its own page
  up.items=[{role:'Integrator',merge:{},mandate:'m',task:'t',selection}];two.note='Everything it waited for is merged';assert.match(words(card('W-3')),/Waits for W-1.*takes in the current project version first/);assert.ok(!card('W-3').props.className.includes('dry'))
  // Its own session is told apart from the work of its objectives
  const dot=k=>card(k).children[0].children.some(x=>x?.props?.className==='dot'),own={sid:'w',role:'Integrator',index:0,selection,at:1};assert.ok(!dot('W-1')&&/Running/.test(words(card('W-1'))))
  up.live=own;up.runs=[own];assert.ok(dot('W-1'));assert.match(words(card('W-1')),/Resolving a conflict/);assert.doesNotMatch(words(card('W-1')),/Running/)
  const merge=up.items;for(const [items,said] of [[[{...step[0],recheck:true}],/Checking the merge/],[step,/Integrator at work/],[[],/Planning/]]){up.items=items;assert.match(words(card('W-1')),said)}
  up.items=merge;up.testing='running';assert.match(words(card('W-1')),/Testing/);delete up.testing
  card('W-1').props.onClick();assert.equal(words(render().find(x=>x.props?.className==='pill')),'Resolving a conflict');fresh();click('board')
  // Everything paused: said on every page, and on the cards
  {
    const was=global.fetch,sent=[],says=()=>words(render()),press=l=>render().find(x=>x.type==='button'&&words(x).trim()===l).props.onClick();global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>({})}}
    await press('⏸ Pause all work');assert.match(says(),/Frees the PC within seconds/);await press('Stop now');state[0]=db;const {op,on,now,hours}=sent.find(x=>x.op==='rest');assert.deepEqual([op,on,now,hours],['rest',true,true,undefined])
    const before={...two},live={sid:'l',role:'Reviewer',index:0,selection,at:1};Object.assign(two,{state:'running',note:'',live,runs:[{...live}]});db.rest={at:1,now:true};fresh();click('board');assert.match(says(),/Stopping all work…/);assert.match(words(card('W-3')),/Stopping for the pause/)
    const own=up.live;delete up.live;two.runs[0].rested=true;assert.match(words(card('W-3')),/Paused with all work/);assert.match(says(),/All work is paused.*1 session keeps its place/s)
    delete two.runs[0].rested;db.rest={at:1,now:false,until:Date.now()+3600000};assert.match(words(card('W-3')),/Pauses after this step/);assert.match(says(),/1 session is still working\. Nothing new starts\. It goes on by itself .*at/s);await press('Resume all work');state[0]=db;assert.equal(sent.findLast(x=>x.op==='rest').on,false)
    up.live=own;delete db.rest;delete two.live;Object.assign(two,before);global.fetch=was;fresh();click('board')
  }
  // One project paused: left out wherever all projects are shown, until it is chosen
  {
    const was=global.fetch,sent=[],says=()=>words(render()),find1=l=>render().find(x=>x.type==='button'&&words(x).trim()===l),press=l=>find1(l).props.onClick();global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>({})}}
    const p=db.projects.find(x=>x.objectives.includes(two));fresh();click('project');const tab1=render().find(x=>x.type==='button'&&/^pick2/.test(x.props?.className||'')&&words(x).includes(p.name));tab1?.props.onClick();await press('⏸ Pause project');assert.match(says(),/go to your other projects/);await press('Stop now');state[0]=db;{const x=sent.findLast(x=>x.op==='park');assert.deepEqual([x.on,x.now,x.project],[true,true,p.id])}
    const before={...two},live={sid:'l',role:'Reviewer',index:0,selection,at:1};Object.assign(two,{state:'running',note:'',live,runs:[{...live}]});const mine=up.live;delete up.live
    p.rest={at:1,now:true};fresh();click('board');assert.ok(card('W-3'),'still there while it stops');assert.match(words(card('W-3')),/Stopping for the pause/);p.rest={at:1,now:false};assert.match(words(card('W-3')),/Pauses after this step/)
    live.rested=true;const picks1=()=>render().find(x=>x.type==='select'&&x.props['aria-label']==='All projects');for(const t of ['board','timeline']){fresh();click(t);assert.doesNotMatch(says(),/W-3/);assert.ok(!words(picks1()).includes(p.name),'not even by name')}
    {const others=db.projects.filter(x=>x!==p);for(const x of others)x.rest={at:1,now:true};const lives=others.flatMap(x=>x.objectives).filter(o=>o.live).map(o=>[o,o.live]);for(const [o,l] of lives)o.live={...l,rested:true};fresh();click('board');assert.match(says(),/projects are paused|project is paused/);for(const x of others)delete x.rest;for(const [o,l] of lives)o.live=l}
    fresh();click('activity');assert.ok(words(picks1()).includes(p.name))
    // Under Projects it is in a group of its own, and every project remembers where the owner was in it
    {
      const o={...up,id:'zz1',key:'ZZ-1',goal:'Second home',parent:undefined,milestone:undefined,live:undefined,runs:[],after:null,state:'backlog'},other={...p,id:'zz',name:'Zebra',rest:undefined,cards:[],lead:undefined,objectives:[o]},settle=()=>{render();state.length=2},row=n=>render().find(x=>/^pick2/.test(x.props?.className||'')&&words(x).includes(n)),pick=n=>{row(n).props.onClick();settle()},has=c=>render().some(x=>x.props?.className===c)
      db.projects.push(other);fresh();click('project');settle();assert.match(words(render().find(x=>x.props?.className==='projNav')),new RegExp('Zebra.*Paused.*'+p.name));assert.match(row(p.name).props.className,/parked/);assert.doesNotMatch(row('Zebra').props.className,/parked/)
      pick('Zebra');render().find(x=>x.props?.className==='piece'&&words(x).includes('Second home')).props.onClick();settle();assert.ok(has('projNav')&&!has('hero'),'the list stays beside an objective')
      pick(p.name);assert.match(says(),/This project is paused/);pick('Zebra');assert.ok(!has('hero'),'back in the objective');pick('Zebra');assert.ok(has('hero'),'and then to the first page of the project');pick(p.name)
    }
    await press('Resume project');db.projects.splice(db.projects.findIndex(x=>x.id==='zz'),1);state[0]=db;assert.equal(sent.findLast(x=>x.op==='park').on,false)
    delete p.rest;up.live=mine;delete two.live;Object.assign(two,before);global.fetch=was;fresh();click('board')
  }
  // Work that goes back and forth shows its round, and a finished one how much the reviews let pass
  {
    const part=(role,more={})=>({role,mandate:'m',task:'t',selection,...more}),was=[two.items,two.index,two.state,two.note,two.parent];Object.assign(two,{items:[part('Engineer'),part('Reviewer',{scope:'read only'}),part('Engineer',{round:2}),part('Reviewer',{scope:'read only',round:2})],index:1,state:'running',note:'',parent:undefined})
    const badge=()=>card('W-3').children.flat(3).flatMap(x=>x?.children||[]).find(x=>/round/.test(x?.props?.className||''));assert.ok(!badge(),'the first round needs no words');two.index=2;assert.equal(words(badge()),'Round 2');assert.ok(!/warn/.test(badge().props.className));two.items[2].round=7;assert.ok(/warn/.test(badge().props.className))
    two.state='verification';two.index=4;two.gaps=[{key:'a'},{key:'b'},{key:'c',in:'x'}];assert.ok(!badge());assert.match(words(card('W-3')),/2 known gaps/);delete two.gaps;assert.doesNotMatch(words(card('W-3')),/known gap/)
    ;[two.items,two.index,two.state,two.note,two.parent]=was
  }
  card('W-3').props.onClick();assert.match(words(render()),/It cannot start before that, also when places are free/);project.objectives=kept;fresh()
}
// The role library: each role once, with its teams and what differs between them. Saving sends only what was changed
{
  const kept=db.presets,was=global.fetch,asked=[],r={role:'Reviewer',mandate:'Look',scope:'read only'};db.presets=[{name:'A',color:'#528ff2',roles:[r,{role:'Engineer',mandate:'Build'}]},{name:'B',color:'#123456',roles:[{...r,role:'reviewer',mandate:'Look closely'}]}];db.roles=[{role:'Listener',mandate:'Hear',scope:'read only'}]
  const words=x=>typeof x==='string'||typeof x==='number'?String(x):Array.isArray(x)?x.map(words).join(' '):words(x?.children??''),seen=()=>render().filter(x=>x.props?.className==='preset role1').map(words),tapped=l=>render().find(x=>x.type==='button'&&words(x).startsWith(l)).props.onClick()
  fresh();click('teams');tapped('Roles');const cards=seen();assert.equal(cards.length,3);assert.match(cards[0],/Reviewer.*A.*B.*Not the same in every team: responsibilities/);assert.match(cards.find(x=>/Listener/.test(x)),/Not in a team yet.*Remove/);assert.doesNotMatch(cards[0],/Remove/)
  global.fetch=async(_,q)=>{asked.push(JSON.parse(q.body));return {ok:true,json:async()=>structuredClone(db)}};render().find(x=>x.props?.className==='preset role1').children.flat().find(x=>JSON.stringify(x).includes('Edit')).children.flat().find(x=>x?.children?.[0]==='Edit').props.onClick()
  const save=()=>render().find(x=>x.type==='button'&&x.children[0]==='Save in 2 teams');assert.ok(save().props.disabled,'nothing changed yet');render().find(x=>x.props?.['aria-label']==='Responsibilities').props.onChange({target:{value:'Look twice'}});await save().props.onClick();const sent1=asked.find(x=>x.op==='saveRole');assert.equal(sent1.was,'Reviewer');assert.deepEqual(sent1.role,{mandate:'Look twice'})
  // Several roles at once: a model, an effort or both. Each role shows what becomes of it, and copies in teams count one by one
  {
    const kept1=state[1],one=(model,reasoningEffort)=>({provider:'p',model,...(reasoningEffort?{reasoningEffort}:{})}),box=l=>render().find(x=>x.props?.['aria-label']===l),bar=()=>words(render().find(x=>x.props?.className==='mixer')).replace(/\s+/g,' '),tick=l=>box('Select '+l).props.onChange(),set=(l,value)=>box(l).props.onChange({target:{value}})
    state[1]=[{...one('big'),left:50,efforts:['low','high','max']},{...one('small'),left:50,efforts:['low']}];const teams=db.presets
    db.presets=[{name:'A',color:'#528ff2',roles:[{...r,selection:one('big','high')},{role:'Engineer',mandate:'Build',selection:one('small','low')}]},{name:'B',color:'#123456',roles:[{...r,selection:one('small')}]}];state[0]=db;fresh();click('teams')
    if(!box('Select Engineer'))tapped('Roles');assert.ok(!box('Model for the selected roles'));tick('Reviewer');tick('Engineer');tick('Listener');assert.match(bar(),/3 roles selected/);assert.match(bar(),/Choose what to change/)
    // Only the effort: a model that lacks it stays as it is, and the page says so
    set('Effort for the selected roles','max');assert.match(bar(),/Reviewer big · high → big · max/);assert.match(bar(),/does not have this effort: Reviewer \(small\), Engineer \(small\)/)
    // Another model keeps the effort where it has it, and an effort that it lacks is dropped from the choice
    set('Model for the selected roles','p\nsmall');assert.equal(box('Effort for the selected roles').props.value,'');assert.match(bar(),/Reviewer big · high → small Listener chosen at staffing → small/);assert.doesNotMatch(bar(),/Engineer (small|big)/);tick('Listener');set('Effort for the selected roles','low')
    const go=render().find(x=>x.type==='button'&&words(x)==='Change 1 role');asked.length=0;await go.props.onClick();const own={scope:r.scope||'inherit',tools:r.tools||'',job:r.job||''};assert.deepEqual(asked.find(x=>x.op==='roleSet').changes,[{was:'Reviewer',from:{selection:one('big','high'),...own},to:{selection:one('small','low')}},{was:'Reviewer',from:{selection:one('small'),...own},to:{selection:one('small','low')}}]);assert.ok(!box('Model for the selected roles'),'done, so nothing is ticked')
    // Scope and tool instructions, with or without a model. Full access needs its own click first
    const press=()=>render().find(x=>x.type==='button'&&x.props.className==='primary'&&/^Change/.test(words(x))),click1=l=>render().find(x=>x.type==='button'&&words(x)===l).props.onClick(),last=()=>asked.filter(x=>x.op==='roleSet').at(-1).changes
    const base=db.presets;db.presets=[{name:'A',color:'#528ff2',roles:[{role:'Engineer',mandate:'Build',selection:one('small','low'),tools:'No web'},{role:'Artist',mandate:'Draw',scope:'read only'}]}];state[0]=db;fresh();click('teams');if(!box('Select Engineer'))tapped('Roles');tick('Engineer');tick('Artist')
    set('Scope for the selected roles','read only');assert.match(bar(),/Engineer DSH default → Read only The other selected roles stay/);set('Tool instructions for the selected roles','add');box('Tool instructions to add').props.onChange({target:{value:' Read only the docs '}})
    assert.match(bar(),/Engineer DSH default → Read only No web → No web\. Read only the docs Artist no tool instructions → Read only the docs/);await press().props.onClick();assert.deepEqual(last(),[{was:'Engineer',from:{selection:one('small','low'),scope:'inherit',tools:'No web',job:''},to:{scope:'read only',tools:'No web. Read only the docs'}},{was:'Artist',from:{selection:null,scope:'read only',tools:'',job:''},to:{tools:'Read only the docs'}}])
    tick('Engineer');tick('Artist');assert.ok(press().props.disabled,'the choice is empty again');set('Tool instructions for the selected roles','none');assert.match(bar(),/No web → no tool instructions/);set('Scope for the selected roles','full access');assert.match(bar(),/Give the selected roles full access/);assert.ok(press().props.disabled);assert.doesNotMatch(bar(),/→ Full access/)
    click1('Keep the current rights');assert.ok(!press().props.disabled);assert.equal(box('Scope for the selected roles').props.value,'');set('Scope for the selected roles','full access');click1('Give full access');assert.match(bar(),/DSH default → Full access/);assert.match(bar(),/Can change anything/);await press().props.onClick();assert.deepEqual(last().map(c=>c.to),[{scope:'full access',tools:''},{scope:'full access'}])
    // Too long together: that part stays, the rest changes
    db.presets[0].roles[0].tools='x'.repeat(395);state[0]={...db};fresh();click('teams');if(!box('Select Engineer'))tapped('Roles');tick('Engineer');set('Tool instructions for the selected roles','add');box('Tool instructions to add').props.onChange({target:{value:'Read only'}});assert.match(bar(),/longer than 400 characters: Engineer/);assert.ok(press().props.disabled);click1('Clear selection');db.presets=base;state[0]=db;fresh();click('teams');if(!box('Select Engineer'))tapped('Roles')
    // Found by its model
    const find=render().find(x=>x.props?.['aria-label']==='Search roles, jobs, teams or models');find.props.onChange({target:{value:'big'}});assert.equal(seen().length,1);render().find(x=>x.props?.['aria-label']==='Search roles, jobs, teams or models').props.onChange({target:{value:''}});db.presets=teams;state[1]=kept1
  }
  // Jobs: the list by kind of work, a new one, a change and a removal, and a role that gets one
  {
    const base=db.presets,label=l=>render().find(x=>x.props?.['aria-label']===l),type=(l,value)=>label(l).props.onChange({target:{value}}),btn=l=>render().find(x=>x.type==='button'&&words(x).trim()===l),page=()=>words(render()).replace(/\s+/g,' '),last=op=>asked.filter(x=>x.op===op).at(-1)
    db.presets=[{name:'A',color:'#528ff2',roles:[{role:'Ann',mandate:'Look',scope:'full access',job:'Reviewer',kind:'check'}]}];state[0]={...db};fresh();click('teams');tapped('Jobs')
    assert.match(page(),/Makes Changes the work\..*Engineer.*Checks Passes the work.*Reviewer.*Roles Ann.*Tests.*QA.*Researches.*Analyst/);assert.match(page(),/Only this job: 3D art content/)
    assert.equal(render().filter(x=>x.type==='button'&&words(x)==='Remove').length,starters.length-1,'not while a role has it')
    btn('+ New job').props.onClick();assert.ok(btn('Save job').props.disabled);type('For example Translator','qa');assert.match(page(),/already a job with this name/);type('For example Translator','Translator');type('For example: Translates texts and checks them with a native speaker’s eye.','Texts');render().find(x=>x.type==='button'&&/^Checks/.test(words(x))).props.onClick();type('For example: po, xliff','.po, XLIFF');assert.match(page(),/Say what work belongs only to this job/);type('For example: All translated texts','Texts');assert.ok(!btn('Save job').props.disabled);await btn('Save job').props.onClick()
    assert.deepEqual(last('saveJob').job,{name:'Translator',kind:'check',about:'Texts',area:'Texts',files:['po','xliff'],how:''});assert.ok(btn('+ New job'),'back to the list')
    tapped('Roles');assert.match(seen()[0],/Ann +Look +Reviewer/);tapped('Edit');type('Job','Engineer');assert.match(page(),/Changes the work\. Findings come back to it/);const save1=()=>render().find(x=>x.type==='button'&&words(x)==='Save role');await save1().props.onClick();assert.deepEqual(last('saveRole').role,{job:'Engineer'})
    db.presets=base;state[0]=db;fresh();click('teams')
  }
  global.fetch=was;db.presets=kept;delete db.roles;state[0]=db;fresh()
}
// Pausing lets the session finish its step, so it is not shown as paused yet
{
  const o=db.projects[0].objectives.find(x=>x.live),was={...o};{const before={...o};Object.assign(o,{state:'running',testing:'command',job:{label:'npm test',at:1}});delete o.input;delete o.dry;fresh();click('board');assert.match(JSON.stringify(render()),/Waiting for its command/);for(const k in o)delete o[k];Object.assign(o,before)}
  Object.assign(o,{state:'paused',testing:'waiting',note:'Pauses when this step is done.'});delete o.input;delete o.dry;fresh();click('board');const all=()=>JSON.stringify(render())
  assert.match(all(),/Waiting to test, then pauses/);o.testing='running';assert.match(all(),/Testing, then pauses/);delete o.testing;assert.match(all(),/Pauses after this step/);for(const k in o)delete o[k];Object.assign(o,was);fresh()
}
// Full access is given only after a warning
{
  fresh();click('teams');state.length=12;click('+ New preset');const rights=()=>render().find(x=>x.type==='select'&&JSON.stringify(x).includes('Full access')),alert=()=>render().find(x=>x.props?.className==='risk'),choose=v=>rights().props.onChange({target:{value:v}})
  choose('full access');assert.match(JSON.stringify(alert()),/can read, change and delete any file/);click('Keep the current rights');assert.ok(!alert());assert.equal(rights().props.value,'','nothing changed')
  choose('full access');click('Give full access');assert.ok(!alert());assert.equal(rights().props.value,'full access');assert.match(JSON.stringify(render()),/without asking you/);choose('read only');assert.equal(rights().props.value,'read only');assert.ok(!alert(),'less rights need no warning')
}
fresh();click('teams');state.length=12;click('+ New preset');click('+ Role')
const tab=name=>render().find(x=>x.props?.role==='tab'&&x.children[0]===name).props.onClick()
// A part of the settings
const theme=name=>{click('settings');render().find(x=>x.props?.role==='tab'&&x.children[0]===name).props.onClick();state.length=2}
const control=label=>render().find(x=>x.props?.['aria-label']===label)
const disabled=()=>render().find(x=>x.children[0]==='Save preset').props.disabled
assert.equal(render().filter(x=>x.props?.['aria-label']==='Responsibilities').length,1)
assert.ok(disabled());click('Cancel')
render().find(x=>x.type==='button'&&JSON.stringify(x).includes('Feature team')).props.onClick()
assert.equal(control('Role').props.value,'Engineer');assert.ok(!disabled())
click('Move down');click('Duplicate');assert.equal(control('Role').props.value,'Engineer')
control('Instances').props.onChange({target:{value:'12'}});assert.ok(disabled())
click('Remove');assert.equal(control('Role').props.value,'QA');assert.ok(!disabled())
// A page opened by a click starts with its own state, as a keyed component does in React
const setup=part=>{click('Project settings');state.length=2;click(part);state.length=2;settle()},settle=()=>{offset=0;Page();state.length=offset},item=name=>{render().find(x=>x.props?.className==='piece'&&JSON.stringify(x).includes(name)).props.onClick();settle()},press=label=>{click(label);settle()}
const compose=()=>{render().find(x=>x.props?.className==='create').props.onClick();settle()}
// A session that waits while a pause is on: nothing to do, its newest words, and the pause can be taken back. Then a question in finished work.
{
  const {o,p}=db.projects.flatMap(p=>p.objectives.map(o=>({o,p}))).find(({o})=>o.live),kept=structuredClone(p.objectives),list=p.objectives,run={role:'Engineer',index:0,at:1,sid:'w1',selection:{provider:'local',model:'m'},heard:'Third in line.'}
  const one={id:'w',key:'AL-90',goal:'Wait here',state:'paused',note:'Pauses when this step is done.',testing:'waiting',index:0,items:[{role:'Engineer',task:'t',mandate:'m',scope:'workspace edits',selection:run.selection}],history:[{state:'paused',at:1,note:''}],runs:[run],live:run}
  const all=()=>JSON.stringify(render());p.objectives=[one];fresh();click('project');item('Wait here');assert.match(all(),/Nothing for you to do/);assert.match(all(),/in line for its turn/);assert.match(all(),/Third in line/);assert.ok(render().some(x=>x.type==='button'&&x.children[0]==='Do not pause'));assert.ok(!/has a question for you/.test(all()))
  {
    // A message to the session, from its step
    const was=global.fetch,sent=[],find=k=>render().find(x=>x.type==='button'&&x.children[0]===k),words=x=>Array.isArray(x)?x.map(words).join(' '):x?.children?words(x.children):typeof x==='string'?x:'',box=()=>render().find(x=>x.props?.className==='mailbox'),field=()=>render().find(x=>x.props?.['aria-label']==='What should Engineer know or do differently?')
    global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};assert.ok(!field());find('Send a message').props.onClick();state.length=2;assert.ok(find('Send').props.disabled);assert.match(words(box()),/It is not interrupted/)
    field().props.onChange({target:{value:'Drop that test'}});await find('Send').props.onClick();state.length=2;const m=sent.find(x=>x.op==='message');assert.deepEqual([m.sid,m.text,m.files],['w1','Drop that test',[]]);assert.ok(!field(),'it closes after sending');global.fetch=was
    run.mail=[{id:'m1',at:1,text:'Drop that test',sent:2,files:[{id:'f',name:'plan.txt'}]}];assert.match(words(box()),/reads this when its current action ends.*Drop that test.*plan\.txt.*Send another message/s);one.input=true;assert.match(words(box()),/after your answer/);delete one.input;one.dry={at:1};assert.match(words(box()),/when it goes on/);delete one.dry
    run.mail[0].read=3;assert.match(words(box()),/Read \d/);one.live=null;state.length=2;assert.ok(!find('Send another message'),'only while it works');assert.match(words(box()),/Drop that test/);one.live=run;delete run.mail;state.length=2
  }
  one.open=[{sid:'w1',role:'Engineer',at:1,question:'Red or **blue**? I recommend blue.'}];state.length=2;assert.match(all(),/Engineer has a question for you/);assert.match(all(),/Agree with the recommendation/);assert.match(all(),/Waiting to test, then pauses/,'the step still says what it does');assert.ok(render().find(x=>x.type==='button'&&x.children[0]==='Send answer').props.disabled)
  // One line leads to the list on the board, from every page but the board and the question's own
  const banner=()=>render().filter(x=>x.props?.className==='line attention'&&/question/.test(JSON.stringify(x))),others=db.projects.flatMap(p=>p.objectives).filter(o=>o!==one&&(o.input||o.open?.length)).length;assert.equal(banner().length,others?1:0)
  for(let i=0;i<9;i++)p.objectives.push({...one,id:'w'+i,key:'AL-10'+i,live:null,runs:[]});fresh();click('activity');assert.equal(banner().length,1);assert.match(JSON.stringify(banner()),new RegExp(`${10+others} questions for you`));assert.match(JSON.stringify(banner()),new RegExp(`and ${4+others} more`))
  render().find(x=>x.type==='button'&&x.children[0]==='Show').props.onClick();state.length=2;assert.equal(banner().length,0);assert.ok(render().some(x=>/^metric on/.test(x.props?.className||'')&&x.children.includes('Need attention')));p.objectives.length=1
  fresh();click('board');assert.match(all(),/Question for you/);assert.match(all(),/Engineer asks: Red or blue\?/);p.objectives=list;assert.deepEqual(p.objectives,kept);fresh()
}
fresh();click('project');setup('General')
const removal=()=>render().find(x=>x.type==='button'&&x.children[0]==='Remove project')
assert.ok(removal().props.disabled);control('Type Alpha to confirm').props.onChange({target:{value:'alpha'}});assert.ok(removal().props.disabled)
control('Type Alpha to confirm').props.onChange({target:{value:'Alpha'}});assert.ok(!removal().props.disabled)
// The counters open the list behind them
{
  fresh();const counter=x=>render().find(y=>/^metric/.test(y.props?.className||'')&&y.children.includes(x)),lines=()=>render().filter(x=>x.props?.className==='event'),text=x=>JSON.stringify(x.children)
  assert.equal(lines().length,0);for(const [name,has] of [['Projects',project.name],['Need attention','Task 0']]){const n=counter(name).children.at(-1).children[0];counter(name).props.onClick();assert.equal(lines().length,Math.min(10,n),name);assert.ok(lines().some(x=>text(x).includes(has)),name)}
  // One that asks you something is not counted as live, on the board or under Agents, until it goes on
  {
    const o=db.projects.flatMap(p=>p.objectives).find(o=>o.input&&o.live),n=()=>counter('Live sessions').children.at(-1).children[0],before=n(),dry=o.dry,state0=o.state,flat=x=>Array.isArray(x)?x.map(flat).join(' '):x&&typeof x==='object'?flat(x.children):String(x??''),part=name=>render().filter(x=>x.type==='section').map(flat).find(x=>x.trim().startsWith(name))
    delete o.dry;o.state='running';const role=o.live.sid;if(!o.runs.some(r=>r.sid===role))throw Error('no run');o.input=false;assert.equal(n(),before+1);o.input=true;assert.equal(n(),before)
    fresh();click('activity');assert.match(part('Waiting for your answer'),/Task 0/);assert.ok(!/Task 0/.test(part('Working now')));o.input=false;assert.ok(!part('Waiting for your answer'));assert.match(part('Working now'),/Task 0/);o.input=true;o.state=state0;if(dry)o.dry=dry;fresh();click('board');counter('Need attention').props.onClick()
  }
  assert.equal(counter('Projects').props['aria-expanded'],false);assert.ok(lines().some(x=>text(x).includes('has a question')))
  lines().find(x=>text(x).includes('Task 0')).children[0].props.onClick();assert.ok(render().some(x=>x.props?.className==='headline'),'leads to the item');fresh();counter('Accepted').props.onClick();assert.ok(lines().length);counter('Accepted').props.onClick();assert.equal(lines().length,0);fresh()
}
// Activity: what counts first, and only as much as one can read
{
  const flat=x=>x==null||x===false||x===true?'':Array.isArray(x)?x.map(flat).join(' '):typeof x==='object'?flat(x.children):String(x),M=60000,noon=new Date().setHours(12,0,0,0)-864e5
  const run=(sid,role,from,more={})=>({sid,role,index:role==='QA'?1:0,access:{sandbox:role==='QA'?'read-only':'workspace-write'},selection,at:from,endedAt:from+10*M,reply:'x',...more})
  const o={id:'big',key:'AG-1',goal:'Big job',state:'accepted',index:1,items:[project.objectives[0].items[0],{role:'QA',mandate:'m',task:'t',scope:'read only',job:'QA',kind:'test',selection}],live:null,history:[{at:noon,state:'queued',note:'Planning approved'},{at:noon+M,state:'running',note:'Engineer'},{at:noon+20*M,state:'blocked',note:'QA is blocked. Read its report.'},{at:noon+30*M,state:'queued',note:'Owner approved round 2'},{at:noon+90*M,state:'accepted',note:'Merged into main. Sessions archived'}],
    runs:[run('p','Engineer',noon+M,{passed:true,access:{sandbox:'workspace-write'}}),run('q','QA',noon+12*M,{reply:'Fix it\nCHANGES_NEEDED'}),run('r','QA',noon+14*M,{review:{commit:'a',tests:[],findings:[]},returned:true}),run('s','QA',noon+16*M,{reply:'No\nBLOCKED'}),...Array.from({length:60},(_,i)=>run('e'+i,'Engineer',noon-(i+1)*864e5,{passed:true}))]}
  const slow={id:'slow',key:'AG-2',goal:'Slow job',state:'running',index:0,items:o.items,history:[{at:Date.now()-60*M,state:'running',note:'Engineer'}],runs:[run('live','Engineer',Date.now()-60*M,{endedAt:undefined,reply:undefined})]};slow.live=slow.runs[0]
  const queue={id:'queue',key:'AG-3',goal:'Next job',state:'queued',index:0,items:o.items,runs:[],live:null,note:'Waiting for quota',history:[{at:noon,state:'queued',note:''}]}
  db.projects.push({id:'ag',name:'Agency',key:'AG',cwd:'X',brief:'',objectives:[o,slow,queue],memory:{}});fresh();click('activity')
  const entries=()=>render().filter(x=>x.type==='div'&&/^entry/.test(x.props?.className||'')),has=x=>entries().filter(e=>flat(e).includes(x)),pick=name=>render().find(x=>x.type==='button'&&x.props['aria-pressed']!==undefined&&x.children[0]===name).props.onClick()
  assert.equal(entries()[0].props.className,'entry live');assert.match(flat(has('Slow job')),/usually 10 min/);assert.ok(render().some(x=>x.props?.className==='warn'&&/usually/.test(x.children[0])),'marked when it takes much longer');assert.match(flat(has('Next job')),/Waiting for quota/)
  assert.equal(entries().filter(x=>/^entry( band1)?$/.test(x.props.className)).length,31,'thirty finished ones and one that waits');click('Show 34 more');assert.equal(entries().filter(x=>/^entry( band1)?$/.test(x.props.className)).length,65)
  pick('Asked for changes');assert.equal(has('Big job').length,2);pick('Did not finish');assert.match(flat(has('Big job')),/Blocked/);assert.equal(has('Big job').length,1);pick('All')
  control('Find objective, role or model').props.onChange({target:{value:'qa'}});assert.equal(has('Big job').length,3);assert.equal(has('Slow job').length,0);control('Find objective, role or model').props.onChange({target:{value:''}})
  // Per role: work that a review sent back is not counted as good
  assert.ok(!render().some(x=>/^score/.test(x.props?.className||'')),'the statistics are under Teams');click('teams');click('Role statistics');control('Statistics of').props.onChange({target:{value:'ag'}})
  const score=role=>render().find(x=>/^score/.test(x.props?.className||'')&&flat(x).includes(role)),bar=role=>score(role).children[1].props['aria-label']
  assert.equal(bar('Engineer'),'Engineer: 60 no changes asked, 1 sent back by a review');assert.match(flat(score('Engineer')),/98%.*10 min/);assert.equal(score('QA'),undefined);assert.match(flat(render().find(x=>x.props?.className==='few')),/QA · \S+ +2 +1/,'too few for a bar')
  o.state='running';assert.match(bar('Engineer'),/59 no changes asked, 1 sent back by a review, 1 not reviewed yet/);o.state='accepted'
  // The switch between both lists is remembered. What works now is not listed a second time among the objectives, but its earlier days are.
  {const on=()=>render().filter(x=>/^sideBy1/.test(x.props?.className||'')).map(x=>x.props.className),events=()=>render().filter(x=>/^event/.test(x.props?.className||'')&&/Slow job/.test(flat(x))).length;fresh();click('activity');assert.deepEqual(on(),['sideBy1 on','sideBy1']);pick('Sessions');assert.deepEqual(on(),['sideBy1','sideBy1 on']);assert.equal(window.dshWorkstreams.get('activity show').v,'sessions');pick('Objectives')
    assert.equal(events(),0);slow.history.unshift({at:noon-3*864e5,state:'queued',note:''});assert.equal(events(),1);slow.history.shift()
    // A paused project takes no place at the top, and is still found in what was done
    const p=db.projects.at(-1);p.rest={at:1,now:false};slow.live.rested=true;assert.ok(!entries().some(x=>/ live/.test(x.props.className)&&/Slow job/.test(flat(x))));assert.equal(events(),1);assert.ok(has('Big job').length);delete p.rest;delete slow.live.rested
    // With nothing to do the top says so
    {const calm=()=>/Nothing happening now/.test(flat(render())),was=db.projects.map(p=>[p,p.objectives]);assert.ok(!calm());for(const p of db.projects)p.objectives=p.objectives.filter(x=>x.state==='accepted'&&!x.live);assert.ok(calm());for(const [p,l] of was)p.objectives=l}
    // The old names of the page still lead to it
    for(const old of ['agents','history']){fresh();window.dshWorkstreams.set('tab',{v:old});db.front=old;state.length=2;assert.ok(render().some(x=>x.props?.className==='sideBy'),old)}delete db.front;fresh();click('activity')}
  // Objectives: one line per objective and day, with what came of it
  click('activity');state.length=2;const line=()=>render().find(x=>/^event/.test(x.props?.className||'')&&/Merged into main/.test(flat(x)))
  assert.match(flat(line()),/4 sessions, 40 min · QA asked for changes 2 times · blocked once · you decided once/);assert.ok(!/Sessions archived|Owner approved round 2/.test(flat(line())));const count=render().filter(x=>/^event/.test(x.props?.className||'')).length;assert.ok(count>=40&&count<60)
  line().children[0].props.onClick();assert.match(flat(line()),/Owner approved round 2/);assert.ok(!/running/.test(flat(line())));click('Show earlier days');assert.ok(render().filter(x=>/^event/.test(x.props?.className||'')).length>count)
  pick('Needed you');assert.ok(line());assert.ok(render().filter(x=>/^event/.test(x.props?.className||'')).every(x=>!/Slow job/.test(flat(x))));db.projects.pop();fresh()
}
// Settings, conflicts and cost
fresh();click('settings');state.length=11;assert.equal(control('Sessions at once').props.value,'2');assert.equal(control('Full test runs at once').props.value,'1');assert.match(JSON.stringify(render()),/tests that measure speed can fail/)
project.objectives[5].clash=[{id:'6',conflict:true,files:['other.tscn']},{id:null,conflict:true,files:['a.tscn']}];project.objectives[5].tree={head:'x',base:'0123456789ab',branch:'b',cwd:'W'}
fresh();click('board');assert.match(JSON.stringify(render()),/Conflicts with the project/)
render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 5')).props.onClick()
assert.ok(render().some(x=>x.children[0]==='Resolve conflict'));assert.match(JSON.stringify(render()),/a\.tscn/);assert.deepEqual(render().filter(x=>x.type==='li'&&/tscn/.test(x.children[0])).map(x=>x.children[0]),['a.tscn'],'work that is not merged is no conflict')
{
  // While it still runs there is nothing to do, so nothing asks for attention
  const o=project.objectives[5],was=[o.state,o.live];o.state='running';o.live={sid:'zz',role:'Engineer',index:0,selection,at:1};fresh();click('board');assert.ok(!/Conflicts with the project/.test(JSON.stringify(render())))
  render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 5')).props.onClick();const tab=render().find(x=>x.props?.role==='tab'&&x.children[0]==='Conflicts');assert.ok(!tab.props['aria-selected']&&!tab.children[1]);tab.props.onClick();assert.match(JSON.stringify(render()),/Nothing to do now\. When this is finished, a session combines/);assert.ok(!render().some(x=>x.children[0]==='Resolve conflict'));[o.state,o.live]=was
  if(!o.live)delete o.live
}
// A session that waits for quota is not counted as live, and has its own list under Agents
{
  const o=db.projects.flatMap(p=>p.objectives).find(o=>o.live&&o.state==='running'),keep=[o.dry,o.live,o.runs,o.input],run=o.runs.find(r=>r.sid===o.live.sid)??o.live,seen=()=>JSON.stringify(render()),live=()=>JSON.stringify(render().find(x=>x.props?.key==='Live sessions'&&x.type==='button').children.at(-1))
  if(!o.runs.includes(run))o.runs=[...o.runs,run];o.input=false;fresh();click('board');const before=live();assert.ok(!/Waiting for quota/.test(seen()));const pink=()=>render().filter(x=>/\bdry\b/.test(x.props?.className||'')&&x.props.style['--tone']==='#d4557a').length;assert.equal(pink(),0);o.dry={at:Date.now()-9e6,low:true};assert.equal(pink(),1);o.dry.ready=true;assert.equal(pink(),0);delete o.dry.ready;assert.ok(/Waiting for quota/.test(seen()),JSON.stringify([o.state,o.input,o.parent,o.key]));assert.notEqual(live(),before)
  click('activity');assert.ok(/take no place until then/.test(seen()));o.dry.ready=true;assert.ok(/Waiting for a free session/.test(seen()));[o.dry,o.live,o.runs,o.input]=keep;if(!o.dry)delete o.dry
}
// The route answers some requests itself. An action with the same name would never reach the engine
{
  const {readFileSync}=await import('node:fs'),ops=f=>new Set([...readFileSync(new URL(f,import.meta.url),'utf8').matchAll(/a\.op===?'(\w+)'|\[([^\]]*)\]\.includes\(a\.op\)/g)].flatMap(m=>m[1]??[...m[2].matchAll(/'(\w+)'/g)].map(x=>x[1])))
  {// The leads: what needs the owner, a chat to start or open, and the direction
    const was=global.fetch,sent=[];global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};fresh();click('lead');const names=render().map(x=>x.children?.[0]).filter(x=>typeof x==='string')
    const look=name=>{const x=render().find(x=>x.props?.role==='tab'&&x.children[0]===name);assert.ok(x,name);x.props.onClick()};
    // One project at a time, and the others beside it
    assert.equal(names.filter(x=>x==='Talk to the lead').length,1);assert.ok(!names.includes('Open chat'));look('Direction');const box=()=>render().find(x=>/^For example: The race mode/.test(x.props?.['aria-label']||'')),save=()=>render().find(x=>x.children?.[0]==='Save direction')
    assert.ok(save().props.disabled);box().props.onChange({target:{value:'Races first'}});assert.ok(!save().props.disabled);await save().props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).project,sent.at(-1).text],['direction',db.projects[0].id,'Races first']);box().props.onChange({target:{value:''}})
{// A direction that comes from an accepted proposal is shown at once, and what the owner is writing is kept
  const p=db.projects[0],was=p.direction,seen=()=>JSON.stringify(render().map(x=>x.children)),set=text=>{p.direction={text,at:2}};set('Cars first');assert.match(seen(),/Cars first/);assert.ok(!box(),'to read, until Edit');render().find(x=>x.children?.[0]==='Edit').props.onClick();assert.equal(box().props.value,'Cars first');assert.ok(save().props.disabled)
  set('Boats first');assert.equal(box().props.value,'Boats first');assert.ok(save().props.disabled);assert.doesNotMatch(seen(),/Unsaved/)
  box().props.onChange({target:{value:'Boats first, then'}});set('Planes first');assert.equal(box().props.value,'Boats first, then');assert.match(seen(),/was changed while you were writing/);assert.ok(!save().props.disabled)
  render().find(x=>x.children?.[0]==='Show the new one').props.onClick();assert.equal(box().props.value,'Planes first');assert.ok(save().props.disabled);render().find(x=>x.children?.[0]==='Back').props.onClick();assert.ok(!box())
  // A long one has its parts beside it
  set('# Course\n\n## Goal\nWin\n\n## First\n- Cars\n\n## Later\nBoats');const parts=render().find(x=>x.props?.className==='inside1');assert.deepEqual(parts.children.slice(1).map(x=>x.children[0]),['Goal','First','Later']);assert.deepEqual(render().filter(x=>x.type==='h3').map(x=>x.children[0]),['Goal','First','Later']);p.direction=was
}
    db.projects[0].lead={sid:'l',selection,at:1};fresh();click('lead');assert.ok(render().some(x=>x.children?.[0]==='Open in DSH'));look('Chat');assert.ok(!render().some(x=>x.props?.className==='talkLines'),'nothing before the first answer')
    {// Writing to it: Enter sends once, Shift+Enter does not, and the text stays when it did not arrive
      const at=sent.length,field=()=>render().find(x=>x.props?.['aria-label']==='Message to the lead'),go=()=>render().find(x=>x.type==='button'&&['Send','Sending…'].includes(x.children?.[0])),key=more=>{let kept1=true;field().props.onKeyDown({key:'Enter',preventDefault(){kept1=false},...more});return kept1},rest=()=>new Promise(r=>setTimeout(r,5))
      assert.ok(go().props.disabled);assert.ok(!key());assert.equal(sent.length,at,'nothing to send');field().props.onChange({target:{value:'What is stuck?'}});assert.ok(key({shiftKey:true}));assert.ok(key({nativeEvent:{isComposing:true}}));assert.equal(sent.length,at)
      const good=global.fetch;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:false,json:async()=>({error:'DSH did not take the message. Try again.'})}};key();await rest();assert.equal(field().props.value,'What is stuck?');assert.ok(render().some(x=>x.props?.role==='alert'&&/did not take/.test(x.children?.[0])))
      global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>({sent:true})}};{const was=global.document,list={scrollTop:-400};global.document={...was,querySelector:x=>x==='.wsb .talkLines'?list:null};key();await rest();assert.equal(list.scrollTop,0,'to the message that was sent');if(was)global.document=was;else delete global.document};assert.equal(field().props.value,'');{const box=()=>render().find(x=>x.props?.className==='talkModel'),pick=n=>{const all=[],go=x=>{if(Array.isArray(x))x.forEach(go);else if(x?.props){if(x.props['aria-label']===n)all.push(x);go(x.children)}};go(box());return all[0]};assert.ok(pick('Select model'));const n=sent.length;pick('Select model').props.onChange({target:{value:'0'}});await rest();const x=sent.slice(n).find(x=>x.op==='leadModel');assert.ok(x.selection.model&&x.project===db.projects[0].id);sent.length=n}
        const [a,b]=sent.slice(at);assert.deepEqual([a.op,a.text,b.text,a.project],['leadSay','What is stuck?','What is stuck?',db.projects[0].id]);assert.equal(a.n,b.n,'sent again under the same name')
      field().props.onChange({target:{value:'What is stuck?'}});key();await rest();assert.notEqual(sent.at(-1).n,b.n,'the same words later are a new message');global.fetch=good
      // Its question is answered here and counts beside Lead
      db.prompts=[{id:'q9',sid:'l',role:'Lead',at:1,questions:[{id:'a',question:'Red or blue?',options:[{label:'Red'}]}]}];assert.ok(render().some(x=>x.children?.[0]==='Lead has a question for you'));assert.ok(JSON.stringify(render().find(x=>x.props?.className==='talkLines')).includes('Red or blue?'),'in the chat, where the text box does not cover it');assert.ok(render().some(x=>x.props?.className==='count warn'&&x.children?.[0]===1));delete db.prompts
    }
    delete db.projects[0].lead
    // Its proposals: do it, change it first, or turn it down with a reason
    db.projects[0].direction={text:'One\nTwo\nThree',at:1};db.projects[0].cards=[{n:1,kind:'add',state:'open',at:1,why:'You asked',head:'Add an objective: Boats',what:'It goes to the backlog.',goal:'Boats'},{n:2,kind:'direction',state:'open',at:1,why:'Decided',head:'Change the direction',what:'',text:'One\nTwo and a half\nThree'},{n:3,kind:'pause',state:'open',at:1,why:'W',head:'Pause X',what:'',no:'X is not running.'},{n:4,state:'done',done:2,result:'Added as X-9: Cars'}]
    fresh();click('lead');const words=x=>typeof x==='string'?x:[].concat(x?.children??x??[]).filter(y=>y&&typeof y!=='boolean').map(y=>typeof y==='object'?words(y):String(y)).join(''),cards=()=>render().filter(x=>/^offer( open)?$/.test(x.props?.className||'')),unfold=i=>{const x=cards()[i];if(x.props.className==='offer')x.children[0].props.onClick()},press=async(i,label)=>{unfold(i);const inside=[],walk=x=>{if(Array.isArray(x))return x.forEach(walk);if(x&&typeof x==='object'){inside.push(x);walk(x.children)}};walk(cards()[i]);const b=inside.find(x=>x.type==='button'&&words(x)===label);assert.ok(b,label);return b}
    assert.deepEqual(cards().map(x=>x.props.className),['offer open','offer','offer'],'one is open, the others are a line');assert.match(words(cards()[1]),/Change the direction.*Decided/);unfold(1);assert.deepEqual(cards().map(x=>x.props.className),['offer','offer open','offer']);assert.equal(cards().length,3);assert.deepEqual(render().filter(x=>['plus','minus'].includes(x.props?.className)).map(x=>[x.props.className,words(x)]),[['minus','Two'],['plus','Two and a half']]);assert.ok((await press(2,'Do it')).props.disabled);assert.ok(render().some(x=>x.props?.className==='past1'&&/^✓Added as X-9: Cars/.test(words(x))))
    await (await press(0,'Do it')).props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).n,sent.at(-1).yes,sent.at(-1).goal],['card',1,true,undefined]);(await press(0,'Change')).props.onClick();const way=label=>render().find(x=>x.type==='button'&&x.children?.[0]?.children?.[0]===label).props.onClick();way('Edit it myself');const has=label=>render().some(x=>x.type==='button'&&x.children?.[0]===label);assert.ok(!has('Undo my changes'));const typed=v=>render().find(x=>x.type==='textarea'&&x.props['aria-label']==='Text').props.onChange({target:{value:v}});typed('Oars');(await press(0,'Back')).props.onClick();way('Tell the lead');(await press(0,'Back')).props.onClick();way('Edit it myself');assert.equal(render().find(x=>x.type==='textarea'&&x.props['aria-label']==='Text').props.value,'Oars','kept');(await press(0,'Undo my changes')).props.onClick();assert.ok(!has('Undo my changes'));render().find(x=>x.type==='textarea'&&x.props['aria-label']==='Text').props.onChange({target:{value:'Big boats'}});await (await press(0,'Do it')).props.onClick();assert.deepEqual([sent.at(-1).goal,sent.at(-1).milestone],['Big boats',false])
    ;(await press(1,'No')).props.onClick();render().find(x=>/^Reason, if/.test(x.props?.['aria-label']||'')).props.onChange({target:{value:'Not yet'}});await (await press(1,'Turn it down')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).yes,sent.at(-1).note],[2,false,'Not yet'])
    ;(await press(2,'Change')).props.onClick();render().find(x=>x.props?.['aria-label']==='What should be different?').props.onChange({target:{value:'Not that one'}});await (await press(2,'Send to the lead')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).wish],[3,'Not that one'])
    Object.assign(db.projects[0].cards[0],{asked:'Bigger',prior:'Boat',wish:{text:'Even bigger',at:1}});fresh();click('lead');assert.match(words(cards()[0]),/You asked: Bigger.*The lead is working on it/);await press(0,'Do not wait');db.projects[0].cards[0].wish={text:'Even bigger',at:1,back:2,reply:'How big?'};fresh();click('lead');assert.match(words(cards()[0]),/answered without a new version.*How big\?/);await press(0,'Do it')
    {const q=db.projects[0],had=q.cards;q.cards=[{n:9,kind:'message',state:'open',at:1,why:'W',head:'Send a message to QA of X-1',what:'It was written for Engineer, whose step is over.',to:'QA',press:'Send to QA instead',text:'Hi'}];fresh();click('lead');await (await press(0,'Send to QA instead')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).to,sent.at(-1).yes],[9,'QA',true]);Object.assign(q.cards[0],{no:'X-1 is finished, so nobody would read it.',press:undefined});fresh();click('lead');assert.match(words(cards()[0]),/^.*It cannot be done now: X-1 is finished.*Why: /);assert.equal((await press(0,'Do it')).props.disabled,true);q.cards=had;fresh();click('lead')}
    {const q=db.projects[0],had=q.cards;q.cards=[{n:6,kind:'edit',state:'open',at:1,why:'W',head:'Change what X-1 Boats should do',what:'',was:'Boats\nThey float',goal:'Boats\nThey sail',files:[{id:'f1',name:'sail.png',size:2000}]}];fresh();click('lead');assert.match(words(cards()[0]),/Attaches this file:sail\.png2/);assert.deepEqual(render().filter(x=>['plus','minus'].includes(x.props?.className)).map(x=>[x.props.className,words(x)]),[['minus','They float'],['plus','They sail']]);await (await press(0,'Do it')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).yes],[6,true]);q.cards=had}
    // A long direction: only what is different, until the owner wants all of it
    {const l=Array.from({length:40},(_,i)=>i===20?'## Rules':'Line '+i),q=db.projects[0];q.direction={text:l.join('\n'),at:9};q.cards=[{n:7,kind:'direction',state:'open',at:1,why:'W',head:'Change the direction',what:'',text:l.map(x=>x==='Line 30'?'Line thirty':x).join('\n')}];fresh();click('lead');const rows=()=>render().find(x=>x.props?.className==='versus').children.map(words);assert.deepEqual(rows(),['28 unchanged lines · Rules','Line 28','Line 29','Line 30','Line thirty','Line 31','Line 32','7 unchanged lines']);render().find(x=>x.children?.[0]==='Show the whole text').props.onClick();assert.equal(rows().length,41)}
    // Known gaps to close: each has its reason, and what should stay is unticked on the card
    {const q=db.projects[0],had=q.cards;q.cards=[{n:8,kind:'gaps',state:'open',at:1,why:'W',head:'Close 3 known gaps of 2 objectives',what:'Off.',gaps:[{id:'a',key:'X-1',name:'Boats',list:[{gap:'1',title:'Slow',severity:'should',why:'Fixed since'},{gap:'2',title:'Dull',severity:'idea',why:'Not worth it'}]},{id:'b',key:'X-2',name:'Sails',list:[{gap:'3',title:'Torn',severity:'should',why:'New sails',gone:true}]}]}]
      fresh();click('lead');assert.match(words(cards()[0]),/X-1 Boats.*Slow.*Fixed since.*Dull.*Not worth it.*X-2 Sails.*Torn.*Off the list already/);const ticks=()=>render().filter(x=>x.type==='input'&&x.props.type==='checkbox');assert.deepEqual(ticks().map(x=>x.props.checked),[true,true,false]);ticks()[1].props.onChange({target:{checked:false}});await (await press(0,'Close 1 gap')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).gaps],[8,['1']]);q.cards=had}
    // What counts as done: one card with the lists of several objectives, and each list can be changed or left out
    {const q=db.projects[0],kept=q.objectives,had=q.cards,field=l=>render().find(x=>x.type==='textarea'&&x.props['aria-label']===l);q.cards=[{n:8,kind:'done',state:'open',at:1,why:'W',head:'Say what counts as done for 2 objectives',what:'From the next step on.',lists:[{id:'a',key:'X-1',name:'Boats',done:['It floats','It turns'],was:['It swims']},{id:'b',key:'X-2',name:'Sails',done:['It is white']}]}]
    fresh();click('lead');assert.match(words(cards()[0]),/X-1 Boats.*It floats.*The list it has now.*It swims.*X-2 Sails/);await (await press(0,'Do it')).props.onClick();assert.deepEqual([sent.at(-1).n,sent.at(-1).lists],[8,undefined])
    ;(await press(0,'Change')).props.onClick();render().find(x=>x.type==='button'&&x.children?.[0]?.children?.[0]==='Edit it myself').props.onClick();field('What counts as done for X-1').props.onChange({target:{value:'It floats\n\n It sinks never '}});field('What counts as done for X-2').props.onChange({target:{value:''}});await (await press(0,'Do it')).props.onClick();assert.deepEqual(sent.at(-1).lists,[{id:'a',done:['It floats','It sinks never']},{id:'b',done:[]}])
    // Work that was planned before there were lists: the lead is asked for them with one button
    delete q.cards;q.lead={sid:'l1',selection,at:1};const o=(id,key,more={})=>({id,key,goal:key,state:'running',index:0,items:[{role:'Engineer',task:'t',scope:'workspace edits',selection}],runs:[],history:[{at:1,state:'running'}],...more});q.objectives=[o('a','X-1'),o('b','X-2',{checklist:{at:1,by:'planner',list:['x']}}),o('c','X-3',{state:'accepted',index:1}),o('d','X-4',{milestone:true,items:[]})]
    fresh();click('lead');const tab=render().find(x=>x.props?.role==='tab'&&x.children[0]==='Proposals');tab.props.onClick();assert.match(words(render()),/1 objective under way has no list of what counts as done/);const n=sent.length;await render().find(x=>x.children?.[0]==='Let the lead write it').props.onClick();assert.equal(sent[n].op,'leadSay');assert.match(sent[n].text,/for: X-1\./);q.objectives=kept;q.cards=had;delete q.lead}
    // It starts with the project that has something to decide
    if(db.projects.length>1){const [a,b]=db.projects;b.cards=a.cards;delete a.cards;fresh();click('lead');assert.equal(render().find(x=>x.props?.className==='leadIn').children[0].children[0].children[0].children[0].children[1],b.name);delete b.cards}
    delete db.projects[0].cards;delete db.projects[0].direction;global.fetch=was;fresh()
  }
  const route=ops('../src/index.js'),engine=ops('../src/engine/core.js');assert.ok(route.has('models')&&engine.has('remodel')&&engine.has('restaff'));assert.deepEqual([...route].filter(x=>engine.has(x)),[])
  // An answer that is no board leaves the page as it was, and is not remembered
  const was=global.fetch,shown=state[0],kept=window.dshWorkstreams;let calls=0;global.fetch=async()=>{calls++;return {ok:true,json:async()=>[{model:'x'}]}};fresh();click('settings');{const f=()=>render().find(x=>x.props?.['aria-label']==='Sessions at once').props,n=calls;f().onChange({target:{value:'7'}});await f().onBlur();assert.ok(calls>n,'it was sent')};global.fetch=was;assert.equal(state[0],shown);assert.ok(!Array.isArray(kept.get('board')))
}
// A session that waits: its question is answered on the page
{
  const o=db.projects[0].objectives[0],keep=[o.live,o.input,o.state],posts=[],was=global.fetch;o.live={role:'QA',selection,sid:'one'};o.input=true;o.state='running'
  global.fetch=async(_,q)=>{if(q.headers['x-file-name'])return {ok:true,json:async()=>({id:'f-'+q.body.name,name:q.body.name,size:5})};posts.push(JSON.parse(q.body));return {ok:true,json:async()=>({...db,rev:1})}}
  const all=()=>JSON.stringify(render()),lines=()=>render().filter(x=>x.props?.className==='event'),openIt=()=>{fresh();click('board');render().find(y=>/^metric/.test(y.props?.className||'')&&y.children.includes('Need attention')).props.onClick();lines().find(x=>JSON.stringify(x).includes('Task 0')).children[0].props.onClick()}
  const button=l=>render().find(x=>x.type==='button'&&x.children.flat().includes(l)),opt=l=>render().find(x=>/\boption\b/.test(x.props?.className||'')&&x.children[0].children[0]===l)
  // Not known here: straight to the session
  delete db.prompts;openIt();assert.match(all(),/QA waits for you in its session/);assert.equal(button('Open session').props.className,'primary')
  // A question with options, and one without
  db.prompts=[{id:'x1',sid:'one',role:'QA',questions:[{id:'a',question:'Red or **blue**?',options:[{label:'Red',description:'warm'},{label:'Blue'}]},{id:'b',question:'Why?'}]},{id:'x2',sid:'else',role:'Other',questions:[{id:'z',question:'Not mine?'}]}]
  openIt();assert.match(all(),/QA has 2 questions for you/);assert.ok(!render().some(x=>x.children.some(y=>/Not mine|waits for you in its session/.test(y))));assert.equal(button('Send answers').props.disabled,true)
  opt('Blue').props.onClick();assert.equal(opt('Blue').props['aria-pressed'],true);opt('Red').props.onClick();assert.equal(opt('Blue').props['aria-pressed'],false);assert.equal(button('Send answers').props.disabled,true)
  render().find(x=>x.type==='textarea'&&x.props['aria-label']==='Your answer').props.onChange({target:{value:'It is warm'}});const adders=render().filter(x=>x.props?.['aria-label']==='Attach files');assert.equal(adders.length,2,'each question takes files');await adders[0].props.onChange({target:{files:[{name:'a.png',size:5}]}});await new Promise(r=>setTimeout(r,20));assert.match(all(),/a\.png/);button('Send answers').props.onClick();await new Promise(r=>setTimeout(r,20))
  const sent=posts.find(x=>x.op==='prompt');assert.deepEqual([sent.prompt,sent.answers],['x1',[{id:'a',selected:['Red'],custom:'',files:[{id:'f-a.png',name:'a.png',size:5}]},{id:'b',selected:[],custom:'It is warm'}]])
  // Permission
  db.prompts=[{id:'x3',sid:'one',role:'QA',guarded:true,permission:{tool:'pwsh',reason:'r',command:{text:'git push',cut:true},rights:'danger-full-access',why:'It has to go out'}}];state[0]=db;openIt();assert.match(all(),/QA asks for permission/);assert.match(all(),/git push/);assert.match(all(),/with your full rights/);assert.match(all(),/Loading the rest/);assert.equal(button('Allow once').props.disabled,true,'not before all of it can be read');button('Do not allow').props.onClick();await new Promise(r=>setTimeout(r,20));assert.equal(posts.at(-1).op==='prompt'?posts.at(-1).allow:posts.findLast(x=>x.op==='prompt').allow,false)
  // A link to a folder opens it on the computer, and one to somewhere unknown shows where it points
  {
    const sent=[];db.prompts=[{...db.prompts[0],permission:undefined,guarded:undefined,questions:[{id:'q',question:'See the [Picture index](<W:/x y/pictures>), [notes](docs/n.md) and [site](https://e.x/).'}]}];state[0]=db;openIt()
    global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:false,json:async()=>({error:'This does not exist any more'})}}
    const link=()=>render().find(x=>x.props?.className==='ref');assert.equal(link().children[0],'Picture index');link().props.onClick({preventDefault(){},stopPropagation(){}});await new Promise(r=>setTimeout(r,20));const open=sent.find(x=>x.op==='show');assert.equal(open.path,'W:/x y/pictures');assert.match(all(),/This does not exist any more/);assert.match(all(),/docs\/n\.md/);assert.match(all(),/"href":"https:\/\/e\.x\/"/)
    // A block of code can be copied as it was written, also one inside a list.
    {const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),later=global.setTimeout,copied=[];global.setTimeout=()=>0;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async x=>{copied.push(x)}}}})
      const was=db.prompts[0].questions[0].question;db.prompts[0].questions[0].question='1. Run\n   ```sh\n   git status\n     git log\n   ```\n2. Then\n\n```\nplain\n```';state[0]=db;openIt();const blocks=()=>render().filter(x=>x.props?.['aria-label']==='Copy this block');assert.equal(blocks().length,2)
      for(const x of blocks())await x.props.onClick();assert.deepEqual(copied,['git status\n  git log','plain']);assert.ok(!render().some(x=>x.children.some(y=>typeof y==='string'&&y.includes('```'))));db.prompts[0].questions[0].question=was;state[0]=db;openIt();global.setTimeout=later;Object.defineProperty(globalThis,'navigator',nav)}
    // Right click copies where it is now, or the path as written when it cannot be found
    const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),later=global.setTimeout;global.setTimeout=()=>0;const copied=[],event={preventDefault(){copied.push('no menu')},stopPropagation(){}};Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async x=>{copied.push(x)}}}})
    await link().props.onContextMenu(event);assert.deepEqual(copied.splice(0),['no menu','W:/x y/pictures']);assert.match(all(),/Path copied as written\. This does not exist/);assert.deepEqual([sent.at(-1).op,sent.at(-1).copy],['show',true])
    global.fetch=async()=>({ok:true,json:async()=>({path:'W:\\y\\pictures',kind:'folder'})});await link().props.onContextMenu(event);assert.deepEqual(copied.splice(0),['no menu','W:\\y\\pictures']);assert.match(all(),/"Path copied"|" Path copied"/)
    global.fetch=async()=>({ok:true,json:async()=>({path:'W:\\c\\a.png',from:'Laptop'})});await link().props.onContextMenu(event);assert.match(all(),/a copy from Laptop/);Object.defineProperty(globalThis,'navigator',nav);global.setTimeout=later
  }
  global.fetch=was;delete db.prompts;[o.live,o.input,o.state]=keep;state.length=0;state.push(db,[{...selection,left:60,efforts:[]}])
}
// A new version: a button on every page, and what became of the last update
{
  const button=()=>render().find(x=>x.type==='button'&&x.props.className==='updateNow'),all=()=>JSON.stringify(render());fresh();click('board');assert.ok(!button())
  db.update={version:'1.0.0',busy:false,next:{sha:'a',version:'1.1.0',count:1,titles:['Better']}};for(const tab of ['board','teams','activity']){fresh();click(tab);assert.ok(button(),tab)};assert.ok(button().children.includes('Update'));assert.match(button().props.title,/1\.1\.0: Better/)
  db.update={version:'1.0.0',busy:true};assert.ok(button().props.disabled)
  db.update={version:'1.1.0',last:{state:'done',to:'1.1.0',titles:['Better'],count:7}};assert.ok(!button());assert.match(all(),/Workstreams was updated to 1\.1\.0/);assert.match(all(),/and 6 more/)
  db.update={version:'1.0.0',last:{state:'failed',to:'1.1.0',problem:'boom',titles:[]}};assert.match(all(),/was not installed\. Version 1\.0\.0 still runs/);assert.match(all(),/boom/);db.update.last.state='restart';assert.match(all(),/Restart DSH to finish/)
  // What is new, once, instead of the short message
  db.update={version:'1.1.0',last:{state:'done',to:'1.1.0',titles:['Better'],count:1},changes:[{version:'1.1.0',date:'2026-01-02',groups:[{name:'New',points:['A **bold** thing']},{name:'Fixed',points:['A bug']}]},{version:'1.0.5',groups:[{name:'Better',points:['Faster']}]}]}
  {
    const was=global.fetch,ops=[],box=()=>render().find(x=>x.type==='dialog');global.fetch=async(_,q)=>{ops.push(JSON.parse(q.body).op);return {ok:true,json:async()=>({same:true})}}
    fresh();const seen=JSON.stringify(box());for(const x of [/2 versions, up to 1\.1\.0/,/"New"/,/"bold"/,/A bug/,/1\.0\.5/,/Faster/])assert.match(seen,x);assert.ok(!/was updated to/.test(all()))
    let opened=0;box().props.ref({open:false,showModal(){opened++}});box().props.ref({open:true,showModal(){opened++}});box().props.ref(null);assert.equal(opened,1)
    const at={};box().props.onClick({target:{},currentTarget:at});assert.ok(box(),'a click inside keeps it open');box().props.onClick({target:at,currentTarget:at});assert.ok(!box());await new Promise(r=>setTimeout(r,20));assert.ok(ops.includes('updateSeen'));global.fetch=was
  }
  fresh();delete db.update
}
fresh();click('costs');assert.match(JSON.stringify(render()),/Reading your session history/)
// Two parts of the page with the same style name spoil each other: the daily report once squeezed the chart of the last 30 days
{const all=render(),inside=(x,test)=>!!x&&typeof x==='object'&&(Array.isArray(x)?x.some(y=>inside(y,test)):test(x)||inside(x.children,test)),of=name=>all.find(x=>x.props?.className===name),bar=x=>x.props?.className==='bar';assert.ok(inside(of('wsTop'),bar)&&!inside(of('wsBody'),bar),'the menu does not scroll with the page');assert.ok(inside(of('wsBody'),x=>x.type==='article'))}
{const css=(await import('node:fs')).readFileSync(new URL('../src/client.js',import.meta.url),'utf8');for(const [name,n] of [['daily',0],['parts',2],['options',1]])assert.equal(css.split('.wsb .'+name+'{').length-1,n,name)}
// Quota per subscription with its forecast, and the cost of each day
{
  const words=x=>Array.isArray(x)?x.map(words).join(''):x==null||typeof x==='boolean'?'':typeof x==='object'?typeof x.type==='function'?words(x.type(x.props)):words(x.children):String(x),was=state[1],all=()=>{state.length=2;return words(render().find(x=>x.props?.className==='usage'))},soon=new Date(Date.now()+2*864e5).toISOString(),row=(left,pace,more)=>({...selection,left,account:'local',plan:'My plan',efforts:[],...(pace?{pace:{window:'7d',used:100-left,resetsAt:soon,left:pace}}:{}),...more})
  fresh();click('quota');state[1]=[row(60,20,{age:3})];assert.match(all(),/Last read3 min ago/);state[1]=[row(60,20,{age:0})];assert.match(all(),/Last readjust now/);fresh();click('quota');state[1]=[row(60,20),row(60,20,{model:'second'}),row(9,undefined,{model:'third'})];assert.match(all(),/My plan60% left/);assert.match(all(),/On course for 20% left at the reset/);assert.match(all(),/sample, second/);assert.match(all(),/third9% left/);assert.ok(!/Runs out/.test(all()))
  // What is always kept free, and what that means right now
  {
    const o=db.projects[0].objectives[0],was={...o},set=()=>render().find(x=>x.props?.['aria-label']==='Always keep free: My plan').props;Object.assign(o,{live:{role:'R',sid:'f',at:1,selection:{provider:'local',model:'m'}}});delete o.dry
    assert.equal(Number(set().value),5);assert.match(all(),/running now: a new session starts above \d+%/);db.floors={local:0};db.each=7;assert.match(all(),/running now: a new session starts above 0%/,'nothing is added where nothing is kept free');db.reserves={local:20};assert.match(all(),/planning and building start above 20%, reviews above 0%/);delete db.floors;delete db.each;delete db.reserves;for(const k in o)delete o[k];Object.assign(o,was)
  }
  state[1]=[row(60,-12)];assert.match(all(),/Runs out before the reset, around/);assert.match(all(),/Back above 5% if unused/);state[1]=[row(60)];assert.match(all(),/No forecast yet/)
  {const kept=window.dshWorkstreams.get('paces'),fresh7=new Date(Date.now()+6.5*864e5).toISOString(),say=ahead=>{window.dshWorkstreams.set('paces',[{id:'local',plan:'My plan',mode:'off',keep:5,left:98,resetsAt:fresh7,line:90,spare:8,...(ahead?{ahead}:{})}]);state[1]=[{...row(98,40),pace:{window:'7d',used:2,resetsAt:fresh7,left:40}}];return all()}
    assert.match(say({left:20.4,rate:.5,early:true}),/On course for 20% left at the reset.*Mostly from your use before the reset/);assert.match(say({left:-30,rate:.8,early:true}),/Runs out before the reset, around/);assert.doesNotMatch(say({left:20,rate:.5,early:false}),/Mostly from/);assert.match(say(),/Just reset, and use before that is not known yet/)
    if(kept)window.dshWorkstreams.set('paces',kept);else window.dshWorkstreams.delete('paces')}
  db.metered=true;const run=db.projects[0].objectives.find(o=>o.runs.length).runs[0],at=run.at,from=run.selection;Object.assign(run,{at:Date.now(),selection:{provider:'codex-runtime',model:'x'}});assert.match(all(),/ChatGPT5% or less left, or no fresh reading/);Object.assign(run,{at,selection:from});delete db.metered;state[1]=was
  fresh();click('costs');window.dshWorkstreams.set('usage',{since:'2026-08-16',total:[30,30,30,30],projects:[{id:'a',name:'Alpha',cost:[20,20,20,20],guessed:0}],other:{cost:[10,10,10,10],folders:[]},providers:[],unpriced:[],skipped:0,days:[{day:'2026-12-22',own:{},other:0},{day:'2026-12-23',own:{a:20},other:10}]})
  state.length=2;const cols=render().filter(x=>/^col/.test(x.props?.className||''));assert.equal(cols.length,2);assert.match(cols[1].props.title,/\$30\.00\nAlpha \$20\.00\nEverything else \$10\.00/);assert.match(all(),/\$30\.00 per active day/);window.dshWorkstreams.delete('usage');fresh();click('costs');render()
}
const at=state.findIndex((x,i)=>i>1&&x===null),spend={since:'2026-08-16',total:[1,2,3,1234.5],projects:[{id:'a',name:'Alpha',cost:[0,0,3,1200],guessed:5}],other:{cost:[1,2,0,34.5],folders:[{name:'X',cost:[0,0,0,34.5]}]},providers:[{name:'Anthropic',cost:[1,2,3,1234.5],models:[{name:'opus',cost:[1,2,3,1234.5],source:'list'}]}],unpriced:[{name:'local/q',calls:2}],skipped:0}
const slot=state.map((x,i)=>x===null?i:-1).filter(i=>i>1);assert.ok(slot.length)
let seen='';for(const i of slot){const keep=[...state];state[i]=spend;try{seen+=JSON.stringify(render())}catch{ /* Not the usage slot. */ }state.length=0;state.push(...keep)}
for(const text of ['$1,235','$1,200','$34.50','includes $5.00 matched','Anthropic','not your bill','local/q (2 calls)'])assert.ok(seen.includes(text),text)
// A failed review shows its findings and the three choices
const fail=project.objectives[2];Object.assign(fail,{review:{sid:'r',role:'QA',fixer:'Engineer'},asks:{sid:'r',role:'QA',changes:true},items:[{...fail.items[0]},{role:'QA',task:'T',mandate:'M',scope:'read only',selection}],index:1,runs:[{sid:'r',role:'QA',selection,at:1,reply:'The wheel is square\nCHANGES_NEEDED'}]})
fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 2')).props.onClick()
for(const label of ['Run one more round','Continue anyway','No round limit for this task','Remove limit'])assert.ok(render().some(x=>x.children[0]===label),label)
const text=x=>Array.isArray(x)?x.map(text).join(''):x?.children?text(x.children):typeof x==='string'?x:'',seenIn=name=>text(render().find(x=>x.props?.className===name))
assert.equal(seenIn('findings prose'),'The wheel is square','without its closing line')
{
  // An agent's question: the answer goes out once, with the chosen next step
  const sent=[],was=global.fetch,find=label=>render().find(x=>x.type==='button'&&x.children[0]===label),box=()=>render().find(x=>x.props?.['aria-label']==='Your decision')
  const box1=()=>render().find(x=>x.type==='textarea'&&/^(Or write|Anything to add)/.test(x.props['aria-label']))
  const kept={...fail};delete fail.review;Object.assign(fail,{index:0,runs:[{sid:'r',role:'Engineer',index:0,selection,at:1,endedAt:180001,reply:'# Found\n\n| A | B |\n|---|---|\n| **one** | [two](<C:/x y.md>) |\n\n- <b>raw</b>\n\nOWNER DECISION\nRed or blue?\nBLOCKED'}],asks:{sid:'r',role:'Engineer',changes:false,question:'Red or blue?',next:'QA'}})
  global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}}
  // A review that asks: first to take the answer as it is, then to have only the answer checked
  {
    const primary=()=>render().filter(x=>x.type==='button'&&x.props.className==='primary'&&x.props.onClick).map(x=>x.children[0]).filter(x=>/^(Send|Fix|Check|Next|Answer)/.test(x)),pick=k=>render().find(x=>x.props?.role==='radio'&&text(x).startsWith(k)),was=fail.asks.question;fail.review={sid:'r',role:'Engineer',fixer:'Builder'};fail.asks.question='Is 59 fine?'
    const ways={fix:{then:'fix',send:'fix and check again',label:'Fix this',says:'Builder fixes it, then Engineer checks again'},retry:{then:'retry',send:'check again',label:'Check again',says:'Engineer checks again'},next:{then:'next',send:'go on',label:'Next step: test it',says:'QA goes on'}},q=(question,...then)=>({question,options:then.map((k,i)=>({key:'AB'[i],text:'AB'[i]+': '+question+i,...(k?{then:k}:{})}))})
    // Every option says what it leads to. A picked one leaves one main button, and the other ways under it
    db.picks={r:{ways,rest:'',list:[q('Fine','fix','next')]}};assert.match(text(pick('A')),/Builder fixes it, then Engineer checks again\./);assert.deepEqual(primary(),[]);assert.ok(find('Check again').props.disabled)
    pick('A').props.onClick();assert.deepEqual(primary(),['Send A: fix and check again']);assert.ok(!find('Fix this'));assert.ok(find('Something else')||render().some(x=>x.children?.[0]==='Something else'));assert.ok(find('Next step: test it'));await find('Send A: fix and check again').props.onClick();assert.deepEqual([sent.at(-1).then,sent.at(-1).picks],['fix',[0]])
    pick('B').props.onClick();assert.deepEqual(primary(),['Send B: go on']);await find('Send B: go on').props.onClick();assert.equal(sent.at(-1).then,'next')
    // His own words, or an option that says nothing: no button is marked as the right one
    box1().props.onChange({target:{value:'Mine'}});assert.deepEqual(primary(),[]);assert.ok(!find('Next step: test it').props.disabled);box1().props.onChange({target:{value:''}})
    db.picks.r.list=[q('Fine',undefined,'next')];pick('A').props.onClick();assert.deepEqual(primary(),[]);await find('Check again').props.onClick();assert.deepEqual([sent.at(-1).then,sent.at(-1).picks],['retry',[0]])
    // Several answers: the fix comes first
    db.picks.r.list=[q('One','fix','next'),q('Two','fix','next')];pick('A: One').props.onClick();assert.deepEqual(primary(),[]);pick('B: Two').props.onClick();assert.deepEqual(primary(),['Send your answers: fix and check again']);await find('Send your answers: fix and check again').props.onClick();assert.deepEqual([sent.at(-1).then,sent.at(-1).picks],['fix',[0,1]])
    delete db.picks;delete fail.review;fail.asks.question=was;sent.length=0
  }
  assert.equal(seenIn('question'),'Red or blue?');assert.ok(find('Answer & continue').props.disabled);assert.ok(!find('Skip to QA').props.disabled);assert.ok(!find('Run one more round'))
  box().props.onChange({target:{value:'x'.repeat(50001)}});assert.ok(find('Answer & continue').props.disabled);box().props.onChange({target:{value:'Blue'}});await find('Answer & continue').props.onClick()
  const a=sent.find(x=>x.op==='decide');assert.deepEqual([a.then,a.text,a.id],['retry','Blue',fail.id]);assert.equal(box().props.value,'','the box is empty after sending');assert.equal(a.picks,undefined)
  // Options in the question can be picked. Nothing is sent before the button below; picking again takes it back
  db.picks={r:{rest:'',list:[{question:'Red or blue?',options:[{text:'A: Red',good:true},{text:'B: Blue'}]}]}}
  {const option=k=>render().find(x=>x.props?.role==='radio'&&text(x).startsWith(k)),n=sent.length;assert.match(text(option('A')),/Recommended/);assert.ok(find('Answer & continue').props.disabled);option('B').props.onClick();assert.equal(option('B').props['aria-checked'],true);assert.equal(option('A').props['aria-checked'],false);const field=k=>render().some(x=>x.type==='textarea'&&x.props['aria-label']?.startsWith(k));assert.ok(field('Anything to add to the option'));option('B').props.onClick();assert.ok(field('Or write your own answer'));assert.ok(find('Answer & continue').props.disabled);option('B').props.onClick();assert.equal(sent.length,n)
    await find('Answer & continue').props.onClick();const b=sent.filter(x=>x.op==='decide').at(-1);assert.deepEqual([b.then,b.text,b.picks],['retry','',[1]]);assert.equal(option('B').props['aria-checked'],false)
    // What to do first stands above the question, and the report opens by itself when the question speaks of it
    const whole=()=>render().find(x=>x.type==='details'&&JSON.stringify(x).includes('Read the whole report'));assert.ok(!whole()?.props?.open);db.picks.r.steps=[{title:'Your test',text:'1. Open it.\n2. Press P.'}];const all=JSON.stringify(render());assert.match(all,/Do this first: Your test/);assert.match(all,/follow the steps below, then pick what fits/);assert.ok(all.indexOf('Red or blue?',all.indexOf('Press P.'))>0);db.picks={r:{rest:'',list:[],look:true}};if(whole())assert.equal(whole().props.open,true);delete db.picks}
  // Without a question the page says so, and trying again needs no text
  const asking=fail.asks.question;delete fail.asks.question;assert.match(text(render().find(x=>x.props?.className==='decide')),/did not say what it needs.*What to do:.*Try again/s);assert.ok(!find('Try again').props.disabled);fail.asks.question=asking
  // Research: going on is the main choice and needs no text
  {
      // A question that names a model: that one is ready to choose, also when it has to wait for quota
      const was=fail.asks,cards=()=>render().filter(x=>/^choice/.test(x.props?.className||'')),mine=()=>cards().find(x=>/model/.test(x.props.className)),btn1=()=>render().find(x=>x.children?.[0]==='Do it again on this model');assert.ok(btn1().props.disabled);assert.notEqual(cards()[0],mine());assert.ok(render().some(x=>x.children?.[0]==='Change the team from here on'));assert.ok(!render().some(x=>x.children?.[0]==='Other options'))
      state[1].push({provider:'z',model:'ear-6.3-big',left:40,efforts:['low']});fail.asks={...was,question:'Repeat it on Ear 6.3 Big?'};assert.ok(!btn1().props.disabled);assert.equal(btn1().props.className,'primary');assert.equal(render().filter(x=>x.type==='button'&&x.props.className==='primary'&&/^(Answer|Do it)/.test(x.children[0])).length,1)
      await btn1().props.onClick();const q=sent.at(-1);assert.deepEqual([q.op,q.then,q.selection],['decide','retry',{provider:'z',model:'ear-6.3-big'}]);state[0]=db;state[1].pop();fail.asks=was
    }
    fail.asks={...fail.asks,role:'Researcher',research:true};const main=()=>render().find(x=>x.type==='button'&&x.props.className==='primary'&&/^(Go on|Finish)/.test(x.children[0]));assert.equal(main().children[0],'Go on to QA');assert.ok(!main().props.disabled);assert.ok(find('Send back to Researcher').props.disabled)
  await main().props.onClick();assert.equal(sent.filter(x=>x.op==='decide').at(-1).then,'next');delete fail.asks.next;assert.equal(main().children[0],'Finish with this report')
  // Done, and only an answer is missing
  fail.asks={sid:'r',role:'Engineer',changes:false,done:true,question:'Red or blue? I recommend blue.'};render().find(x=>x.type==='textarea'&&x.props['aria-label']==='Your decision').props.onChange({target:{value:''}});assert.ok(render().some(x=>x.children.some(y=>/is done, and there is a question for you/.test(y))));assert.ok(find('Answer & continue').props.disabled);await find('Agree with the recommendation').props.onClick();assert.deepEqual([sent.at(-1).then,sent.at(-1).text],['retry','Agreed. Do what you recommend.']);await find('Finish as it is').props.onClick();assert.equal(sent.filter(x=>x.op==='decide').at(-1).then,'next')
  fail.asks={sid:'r',role:'Engineer',changes:false,question:'Red or blue?',next:'QA'}
  // A suggested team: one click uses it, and it can be changed first
  const step=(role,was,more)=>({role,mandate:'M',scope:'read only',tools:'',count:1,selection,task:'Do '+role,was,...more}),wish={why:'W',steps:[step('3D Artist','new',{scope:'workspace edits'}),step('Engineer','changed')],dropped:['QA']}
  fail.runs[0].team=wish;fail.asks.team=['3D Artist','Engineer'];fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 2')).props.onClick()
  const decide=()=>render().find(x=>x.props?.className==='decide');assert.match(text(decide()),/Engineer asks for a different team/);assert.match(seenIn('lineup'),/3D ArtistNew.*may edit files.*Do 3D Artist.*EngineerNew assignment/s);assert.ok(render().some(x=>text(x)==='No longer planned: QA'))
  const note=()=>render().find(x=>x.props?.['aria-label']?.startsWith('Extra instructions'));assert.ok(find('Keep the team & answer').props.disabled);note().props.onChange({target:{value:'Be quick'}});await find('Use this team').props.onClick()
  const used=sent.at(-1);assert.deepEqual([used.op,used.then,used.text,used.items.map(x=>x.role)],['decide','team','Be quick',['3D Artist','Engineer']])
  render().find(x=>x.type==='button'&&x.children[0]==='Remove').props.onClick();await find('Use the changed team').props.onClick();assert.deepEqual(sent.at(-1).items.map(x=>x.role),['Engineer']);assert.equal(sent.at(-1).then,'team')
  wish.steps[0].selection=null;assert.ok(find('Use this team').props.disabled,'a model is missing');delete fail.runs[0].team;delete fail.asks.team
  fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 2')).props.onClick()
  // A suggestion that cannot be used is not hidden: why, what the agent wrote, and the team to choose
  const plainReply=fail.runs[0].reply,asked=fail.asks.question;delete fail.asks.question;fail.runs[0].reply='Stuck\n```team\noops: [\n```\nBLOCKED';fail.runs[0].misfit=fail.asks.misfit='its team block could not be read'
  fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 2')).props.onClick()
  assert.match(text(decide()),/asks for a different team/);assert.match(seenIn('misfit'),/cannot be used as it is: its team block could not be read.*wrote.*oops: \[.*Choose the team/s);assert.equal(text(decide()).split('oops').length,2,'once')
  await find('Use this team').props.onClick();assert.equal(sent.at(-1).then,'team');assert.ok(sent.at(-1).items.length>0);fail.runs[0].reply=plainReply;if(asked)fail.asks.question=asked;delete fail.runs[0].misfit;delete fail.asks.misfit
  fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Task 2')).props.onClick()
  // Reports are shown as text and tables, and their markup is never turned into HTML
  const nodes=render(),report=nodes.slice(nodes.findIndex(x=>x.props?.className==='report')).find(x=>x.props?.className==='prose');assert.ok(nodes.some(x=>x.type==='td'));assert.match(text(report),/<b>raw<\/b>/);assert.ok(!/BLOCKED|\*\*|\|/.test(text(report)));assert.ok(nodes.some(x=>x.props?.className==='ref'&&x.props.title.startsWith('Open on this computer: C:/x y.md')));assert.ok(nodes.some(x=>x.type==='h4'));assert.ok(nodes.every(x=>!x.props?.dangerouslySetInnerHTML))
  assert.ok(nodes.some(x=>x.props?.className==='steps'));assert.match(seenIn('steps'),/3 min/)
  for(const k of Object.keys(fail))delete fail[k];Object.assign(fail,kept);global.fetch=was
}
// Status, count and reason are separate elements
Object.assign(fail,{goal:'Task 2\nLonger text',note:'QA asks for changes.'})
const top=render().find(x=>x.props?.className==='headline'),part=name=>render().find(x=>x.props?.className===name).children[0]
assert.ok(top);assert.equal(part('reason'),'QA asks for changes.');tab('Description');assert.match(seenIn('goal prose'),/Longer text/);tab('Steps')
assert.ok(render().some(x=>x.type==='h2'&&x.children[0]==='Task 2'))
// The project page lists its work, what needs the owner first. An item, new work and the settings are pages of their own.
project.key='AL';project.objectives.forEach((o,i)=>{o.key='AL-'+(i+1)})
fresh();click('project')
{
  const lines=()=>render().filter(x=>x.props?.className==='piece'),keyOf=x=>x.children[1].children[0],lots=()=>render().filter(x=>x.props?.className==='lot'),creates=()=>render().filter(x=>x.props?.className==='create').length,shown=x=>render().some(y=>y.props?.className===x)
  assert.equal(lines().length,7);assert.deepEqual(lots().map(x=>[x.children[0].children[1],x.props.open]),[['Needs attention',true],['Backlog',true],['Accepted',false]])
  assert.ok(!shown('headline'),'no item on the project page');assert.equal(creates(),1);assert.ok(!removal(),'settings are apart')
  lines().find(x=>keyOf(x)==='AL-4').props.onClick();settle();assert.equal(text(render().find(x=>x.props?.className==='headline').children[0]),'Task 3')
  assert.ok(!shown('lot'));assert.ok(!shown('switcher'));assert.ok(!shown('hero'));press('← Alpha');assert.equal(lines().length,7)
  // The backlog is listed in the order it starts by itself
  const [a,b]=[project.objectives[1],{...project.objectives[1],id:'late',key:'AL-9',history:[{state:'backlog',at:50}]}];project.objectives.push(b);const order=()=>lines().map(keyOf).filter(x=>['AL-2','AL-9'].includes(x))
  assert.deepEqual(order(),['AL-2','AL-9']);b.first=1;assert.deepEqual(order(),['AL-9','AL-2']);project.objectives.pop()
  // New work: from the board too, for the project that is chosen there, and the text moves along to another project
  click('board');assert.equal(creates(),1);compose();const where=()=>control('Project for the new work'),goal='What should change? Describe the result you want.';assert.equal(where().props.value,'a')
  control(goal).props.onChange({target:{value:'New thing'}});where().props.onChange({target:{value:'b'}});settle();assert.equal(where().props.value,'b');assert.equal(control(goal).props.value,'New thing');control(goal).props.onChange({target:{value:''}})
  // It says so when a project approves plans and starts work without the owner
  const says=x=>JSON.stringify(render()).includes(x);assert.ok(says('You approve it before any work starts'));db.projects[1].auto={start:true,plans:true,at:1};assert.ok(!says('You approve it before'));assert.ok(says('approved by itself'));assert.ok(says('starts by itself when it is its turn'));db.projects[1].auto.start=false;assert.ok(says('approved by itself'));assert.ok(says('No model is used'));delete db.projects[1].auto
  press('← Beta');assert.ok(render().some(x=>x.children[0]==='Nothing here yet'));assert.equal(creates(),1)
}
{// A saved objective: its text, kind and files can be changed before a plan is requested
  const p=db.projects[0],o={id:'word',key:'ZZ-8',goal:'Old words\nMore',state:'backlog',index:-1,items:[],runs:[],history:[{at:1000,state:'backlog',note:''}]},sent=[],was=global.fetch;p.objectives.push(o)
  global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>structuredClone(db)}}
  const only=v=>render().filter(x=>x.type==='button'&&x.children?.[0]===v);fresh();click('board');render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('Old words')).props.onClick();only('Edit')[0].props.onClick();state.length=2
  assert.equal(control('What should it do?').props.value,o.goal);control('What should it do?').props.onChange({target:{value:'New words'}});only('Milestone').at(-1).props.onClick();await only('Save changes')[0].props.onClick()
  assert.deepEqual([sent.at(-1).op,sent.at(-1).goal,sent.at(-1).milestone,sent.at(-1).files],['goal','New words',true,[]]);state[0]=db;p.objectives.splice(p.objectives.indexOf(o),1);global.fetch=was
}
{// A plan is taken back before the work starts: of one objective, of a whole milestone after a second look, and of the rest of one
  const p=db.projects[0],kept=p.objectives,sent=[],was=global.fetch,item={role:'Engineer',task:'T',scope:'workspace edits',selection},o=(id,more={})=>({id,key:id.toUpperCase(),goal:'Goal '+id,state:'queued',index:0,items:[item],runs:[],history:[{at:1,state:'queued'}],...more}),run={sid:'r',index:0,role:'Engineer',at:1,endedAt:2,selection,reply:'Done'}
  global.fetch=async(u,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>structuredClone(db)}}
  const open=name=>{fresh();state[0]=db;click('board');render().find(x=>/^tile/.test(x.props?.className||'')&&JSON.stringify(x).includes(name)).props.onClick();state.length=2},one=name=>render().filter(x=>x.type==='button'&&x.children.flat().join('')===name)
  p.objectives=[o('zq1')];open('ZQ1');await one('Take plan back')[0].props.onClick();assert.deepEqual([sent.at(-1).id,sent.at(-1).selection],['zq1',undefined])
  p.objectives=[o('zq1',{runs:[run]})];open('ZQ1');assert.equal(one('Take plan back').length,0,'its work has started')
  p.objectives=[o('zqm',{milestone:true,state:'running',items:[]}),o('zq2',{parent:'zqm',state:'waiting',after:[]}),o('zq3',{parent:'zqm',state:'waiting',after:['zq2']})];open('ZQM');const n=sent.length;await one('Take plan back')[0].props.onClick();assert.equal(sent.length,n,'asked first');assert.match(JSON.stringify(render()),/2 planned objectives/);await one('Take the plan back')[0].props.onClick();assert.equal(sent.at(-1).id,'zqm')
  Object.assign(p.objectives[1],{runs:[run],state:'accepted',index:1});open('ZQM');assert.equal(one('Take plan back').length,0);assert.equal(one('Plan 1 objective again').length,1)
  Object.assign(p.objectives[2],{state:'backlog',index:-1,items:[]});open('ZQM');assert.equal(one('Plan 1 objective again').length,0);assert.match(JSON.stringify(render()),/Needs a plan/)
  p.objectives=kept;global.fetch=was;fresh()
}
{// A step whose model is switched off: among what needs attention, with a place to choose another one
  const p=db.projects.find(p=>p.objectives.some(o=>o.state==='queued'&&o.items.length&&!o.milestone))??db.projects[0],o=structuredClone(p.objectives.find(o=>o.items.length&&!o.milestone)),sent=[],was=global.fetch
  for(const k of ['asks','review','live','aside','parent','input','open','vet'])delete o[k];Object.assign(o,{id:'lack',key:'ZZ-9',goal:'No model',state:'queued',index:0,lacks:1000,note:'Waiting: astra cannot be used, because its provider is switched off.',items:[{...o.items[0],role:'Painter'}],runs:[],history:[{at:1000,state:'queued',note:''}]});p.objectives.push(o)
  global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>structuredClone(db)}}
  fresh();click('board');const card=()=>render().find(x=>x.props?.className==='tile'&&JSON.stringify(x).includes('No model'));assert.match(JSON.stringify(card()),/Needs another model/);assert.equal(JSON.stringify(card()).split('cannot be used').length,2,'said once')
  card().props.onClick();assert.ok(render().some(x=>x.type==='h2'&&x.children.includes('Painter needs another model')));assert.ok(render().find(x=>x.children?.[0]==='Use this model').props.disabled)
  p.objectives.splice(p.objectives.indexOf(o),1);global.fetch=was
}
{// Project memory: its own tab, decided once
  const part=(k,f,t)=>k+' · '+f+':1\n'+t
  const p=db.projects.find(x=>x.name==='Beta'),had={...p},dirs={'':{names:['docs/','README.md']},docs:{names:['new.md','plan.md']}}
  delete p.approved;delete p.reviewed
  p.memory={at:1000,dirs,sources:[{path:'docs/new.md',time:2000}],draft:[part('Overview','README.md','The site shows recipes.'),part('Decisions','docs/new.md','Use **green**.'),part('Progress','docs/plan.md','Search is next.')].join('\n\n')}
  const all=()=>JSON.stringify(render()),rows=()=>render().filter(x=>x.props?.className==='memo'),sent=[],was=global.fetch;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>structuredClone(db)}}
  fresh();click('project');render().find(x=>x.props?.role==='tab'&&x.children[0]==='Work');window.dshWorkstreams.set('project',{v:p.id,base:'""'});state.length=2
  assert.deepEqual(render().filter(x=>x.props?.role==='tab').map(x=>x.children[0]).slice(0,3),['Work','Project memory','Project settings']);assert.match(all(),/You decide this once/)
  press('Open project memory');assert.match(all(),/Check what planners may read/);assert.deepEqual(rows().map(x=>x.props.open),[true,true,true])
  for(const [label,use] of [['Use excerpts',true],['Use no excerpts',false]]){await render().find(x=>x.type==='button'&&x.children[0]===label).props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).use,sent.at(-1).draft],['memory',use,p.memory.draft])}
  state[0]=db;p.approved='older';p.reviewed='older';assert.match(all(),/Planners read 3 excerpts/);assert.match(all(),/follow your notes by themselves/);assert.ok(!/needs? you to decide|new version is ready/.test(all()));assert.ok(!rows().some(x=>x.props.open));p.approved='';assert.match(all(),/Planners read no excerpts/);assert.ok(render().some(x=>x.children?.[0]==='Use excerpts'))
  p.memoryError=true;assert.match(all(),/folder cannot be read/);assert.ok(control('Architecture, decisions, constraints and useful paths'))
  global.fetch=was;for(const k of Object.keys(p))if(!(k in had))delete p[k];Object.assign(p,had)
}
fresh();click('project');setup('General')
const save=()=>render().find(x=>x.children[0]==='Save acronym').props.disabled
assert.ok(save());control('2–6 letters or digits').props.onChange({target:{value:'ax'}});assert.ok(!save());control('2–6 letters or digits').props.onChange({target:{value:'a-'}});assert.ok(save())
db.home='W:\\Trees';fresh();theme('Folders');offset=0;Page();state.length=offset // drop the board's own state
const keepFolder=()=>render().find(x=>x.children[0]==='Save folder').props.disabled
assert.equal(control('Worktree folder').props.value,'W:\\Trees');assert.ok(keepFolder());control('Worktree folder').props.onChange({target:{value:'W:\\Other'}});assert.ok(!keepFolder())
// Milestone: the plan is edited and approved once, then its parts are shown by step
{
  const role=(role,scope,sel)=>({role,mandate:'M',scope,selection:sel,count:1}),sent=[]
  const m={id:'m',key:'AL-20',goal:'VR support',milestone:true,state:'staffing',index:-1,items:[],runs:[],history:[{state:'staffing',at:1}],planner:selection,live:null,proposal:{
    objectives:[{id:'A',goal:'Runtime',after:[],team:'XR',tasks:['a']},{id:'B',goal:'Interior',after:[],team:'Feature',tasks:['b']},{id:'C',goal:'Foveation',after:['A'],team:'XR',tasks:['c']}],
    teams:[{name:'XR',about:'VR work',fresh:true,roles:[{...role('XR engineer','workspace edits'),novel:true,why:'Knows headsets'}]},{name:'Feature',about:'',fresh:false,roles:[role('Engineer','workspace edits',selection)]}]}}
  project.objectives.unshift(m);global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}}
  const open=()=>{fresh();click('project');item('VR support')};open()
  const go=()=>render().find(x=>x.children[0]==='Approve plan & start'),text=()=>JSON.stringify(render())
  {// What came of the check of the plan
    const words=x=>x==null||typeof x==='boolean'?'':Array.isArray(x)?x.map(words).join(' '):typeof x==='object'?words(x.children):String(x),page=()=>words(render()),point=(title,state,more)=>({title,where:'A',detail:'Why',round:1,state,...more})
    assert.doesNotMatch(page(),/Plan checked|still objects/);m.vet={phase:'done',done:2,by:'sample',points:[point('Too big','fixed')],hints:[]};assert.match(page(),/Plan checked/);assert.match(page(),/2 rounds, 1 point fixed/)
    m.vet.points.push(point('No test','open',{refused:true,note:'There is one'}));assert.match(page(),/still objects/);assert.match(page(),/The planner disagrees: +There is one/)
    m.vet={phase:'check',done:0,points:[],hints:[]};m.checker={provider:'other',model:'gone'};m.state='queued';assert.ok(render().some(x=>x.children[0]==='Show me the plan now'));assert.match(page(),/gone checks it before you get it/)
    // One objective becomes a milestone, and the other way round
    {const keep1={...m};m.grown='Two pages';m.state='staffing';delete m.vet;open();assert.ok(page().includes('This was one objective before.'));await render().find(x=>x.children?.[0]==='Plan it as one objective').props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).milestone],['replan',false])
      delete m.grown;open();assert.ok(!page().includes('This was one objective before.'));delete m.milestone;delete m.proposal;m.items=[{...role('Engineer','workspace edits',selection),task:'Do'}];open();assert.ok(page().includes('Too big for one objective?'));await render().find(x=>x.children?.[0]==='Plan it as a milestone').props.onClick();
      // While the plan is checked, only its reviewer is at work
      {const old={state:m.state,runs:m.runs,live:m.live,vet:m.vet,index:m.index};m.state='running';m.index=-1;m.vet={phase:'check',done:0,points:[],hints:[]};m.runs=[{sid:'pp',index:-1,role:'Orchestrator',selection,at:1,endedAt:2,reply:'{}'},{sid:'vv',index:-1,role:'Plan reviewer',selection,vets:true,at:3}];m.live=m.runs[1];open();const row=n=>words(render().find(x=>x.type==='summary'&&words(x).includes(n)));assert.match(row('Plan review'),/Checking the plan/);assert.match(row('1. Engineer'),/Not started/);assert.doesNotMatch(row('1. Engineer'),/Checking the plan/);Object.assign(m,old);open();await render().find(x=>x.children?.[0]==='Plan it as a milestone').props.onClick()}
      assert.deepEqual([sent.at(-1).op,sent.at(-1).milestone,sent.at(-1).selection],['replan',true,selection])
      m.parent='other';open();assert.ok(!page().includes('Too big for one objective?'),'not for a part of a milestone');delete m.parent;for(const k of Object.keys(m))delete m[k];Object.assign(m,keep1);open()}
    // How much runs side by side, and which objectives do without QA
    {const kept=m.proposal;m.state='staffing';delete m.vet;const full=[role('Engineer','workspace edits',selection),{...role('Reviewer','read only',selection),kind:'check'},{...role('QA','read only',selection),kind:'test'}];m.proposal={fast:true,chain:'One thing is tuned',objectives:[{id:'A',goal:'One',after:[],team:'T',tasks:['a','b','try A'],light:true},{id:'B',goal:'Two',after:[],team:'T',tasks:['a','b','try B']},{id:'C',goal:'Three',after:['A','B'],team:'T',tasks:['a','b','try C']}],teams:[{name:'T',about:'',fresh:false,roles:full}]};m.runs=[{sid:'zz',index:-1,role:'Orchestrator',at:1,endedAt:2,reply:'{}'}];open();const lap=()=>words(render().find(x=>x.props?.className==='lap')).replace(/ +/g,' '),qa=n=>render().find(x=>x.props?.['aria-label']==='QA for objective '+n)
      assert.match(lap(),/3 objectives up to 2 at once longest chain 2 2 with QA/);assert.match(page(),/Why not more side by side/);const tries=n=>render().some(x=>x.props?.['aria-label']==='QA assignment '+n);assert.ok(!tries(1)&&tries(2));assert.equal(qa(3),undefined,'the last one always has QA');assert.equal(qa(1).props.value,'light');qa(1).props.onChange({target:{value:'qa'}});assert.ok(tries(1));qa(2).props.onChange({target:{value:'light'}});assert.ok(!tries(2));m.proposal=kept;m.runs=[];open()}
    m.state='staffing';delete m.vet;open();assert.match(words(render().find(x=>x.props?.['aria-label']==='Plan reviewer')),/gone · other · not available now/);delete m.checker;open()
  }
  assert.ok(go().props.disabled);assert.match(text(),/Choose a model for every role/);assert.match(text(),/New team/);assert.match(text(),/New role/);assert.match(text(),/No model suggested\. Knows headsets/);assert.match(text(),/From your library/)
  render().filter(x=>x.props?.['aria-label']==='Select model').filter(x=>x.props.value==='').at(-1).props.onChange({target:{value:'0'}});assert.ok(!go().props.disabled)
  const chip=(n,label)=>render().filter(x=>x.type==='section'&&x.props?.className==='planItem')[n].children.flat(9).filter(x=>x?.props?.className==='chips').flatMap(x=>x.children.flat()).find(x=>x?.children?.[0]===label)
  chip(0,'C · Foveation').props.onClick();assert.ok(go().props.disabled);assert.match(text(),/in a circle/);chip(0,'C · Foveation').props.onClick()
  render().find(x=>x.props?.['aria-label']==='Name of the new team').props.onChange({target:{value:'VR team'}});assert.ok(!go().props.disabled)
  await render().find(x=>x.children[0]==='Approve, start later').props.onClick();assert.equal(sent.pop().later,true);{const w=x=>{control('Sessions at once in this milestone').props.onChange({target:{value:x}});return text()};assert.match(w('0'),/No own limit: it can use all/);assert.ok(!go().props.disabled);assert.match(w('-1'),/whole number from 1 to 100/);assert.ok(go().props.disabled);assert.match(w('1.5'),/Check the number/);const most=db.limit||2;assert.match(w(String(most)),/changes nothing: your overall limit is already/);assert.ok(!go().props.disabled,'only a warning');assert.match(w(String(most+3)),/changes nothing/);assert.ok(!/changes nothing/.test(w('')));db.limit=4;assert.ok(!/changes nothing/.test(w('2')));db.limit=most}await go().props.onClick();const a=sent.findLast(x=>x.op==='approveMilestone');assert.equal(a.limit,2);assert.deepEqual(a.objectives.map(x=>x.team),['VR team','Feature','VR team']);assert.equal(a.teams[0].name,'VR team');assert.equal(a.teams[0].roles[0].selection.model,'sample')
  const part=(id,goal,st,after,x={})=>({id,key:'AL-2'+id,parent:'m',goal,state:st,after,index:0,items:[{role:'Engineer',task:'T',mandate:'M',selection}],runs:[],history:[{state:st,at:1}],live:null,...x})
  Object.assign(m,{state:'running',index:0,proposal:undefined,tree:{cwd:'W',base:'0123456789',branch:'b'}});project.objectives.splice(1,0,part('1','Runtime','accepted',[]),part('2','Interior','blocked',[],{index:1,clash:[{id:'m',conflict:true,files:['x']},{id:'3',conflict:true,files:['y']}],tree:{cwd:'P',base:'0123456789',branch:'p',head:'h'}}),part('3','Foveation','waiting',['1','2']))
  open();assert.match(text(),/Step 1 · nothing to wait for/);assert.match(text(),/Step 2/);assert.match(text(),/1 of 3 objectives done/);{const w=()=>control('Sessions at once in this milestone');assert.equal(w().props.value,'');const sends=sent.length;w().props.onChange({target:{value:'1'}});assert.equal(sent.length,sends,'saved on Enter or on leaving the field');await w().props.onBlur();assert.deepEqual([sent.at(-1).op,sent.at(-1).limit],['width',1]);m.limit=1;for(const none of ['','0']){sent.length=0;w().props.onChange({target:{value:none}});await w().props.onBlur();assert.equal(sent.at(-1).limit,null)};delete m.limit}assert.ok(render().some(x=>x.children[0]==='Pause after the current steps'))
  // One kind of information at a time: the plan as lines, everything else behind its tab
  const tabs=()=>render().filter(x=>x.props?.role==='tab').map(x=>x.children[0]);assert.deepEqual(tabs(),['Objectives','Teams','Description','Details'])
  const pieces=()=>render().filter(x=>x.props?.className==='piece');assert.equal(pieces().length,3);assert.match(JSON.stringify(pieces()[2]),/Waits for AL-22/);assert.ok(!JSON.stringify(pieces()[2]).includes('AL-21'),'finished work is no longer listed')
  assert.ok(!render().some(x=>x.children[0]==='Delete…'));tab('Details');assert.equal(pieces().length,0);assert.ok(render().some(x=>x.children[0]==='Delete…'));tab('Objectives')
  // Another model after approval: work that has not started first, later steps of work that has only when asked for
  {
    const [,,two,three]=project.objectives,keep=JSON.stringify([two,three]),other={provider:selection.provider,model:'other',left:50,efforts:['high']},pickers=()=>render().filter(x=>x.props?.['aria-label']==='Select model'),press=l=>render().find(x=>x.type==='button'&&String(x.children[0]).startsWith(l)).props.onClick()
    state[1].push(other);Object.assign(two,{runs:[{sid:'r',index:0,role:'Engineer',selection,at:1,endedAt:2}],items:[two.items[0],{role:'Reviewer',task:'T',mandate:'M',selection}],team:'Feature'});three.team='Feature'
    const lib=db.presets;db.presets=[{name:'Feature',project:null,roles:[{role:'Reviewer',mandate:'M',scope:'read only',selection:{provider:other.provider,model:'other',reasoningEffort:'high'}}]}]
    window.dshWorkstreams.clear();open();tab('Teams');const change=()=>render().find(x=>x.children[0]==='Change models');assert.equal(pickers().length,1);assert.ok(change().props.disabled)
    pickers()[0].props.onChange({target:{value:'1'}});assert.match(text(),/1 step in 1 objective will change/);press('Also later steps of AL-22');assert.equal(pickers().length,2);press('Use the models from your library');assert.match(text(),/2 steps in 2 objectives will change/)
    {
      // Fallback models: add, order, effort and remove. They count as a change by themselves
      const third={provider:'z',model:'third',left:null,efforts:[]},box=()=>render().filter(x=>x.props?.className==='spares')[0],inside=(x,f,out=[])=>{if(Array.isArray(x))x.forEach(y=>inside(y,f,out));else if(x&&typeof x==='object'){if(f(x))out.push(x);inside(x.children,f,out)}return out},one=(f)=>inside(box(),f)[0],add=v=>one(x=>x.props?.['aria-label']==='+ Add fallback model').props.onChange({target:{value:v}}),names=()=>inside(box(),x=>x.type==='strong').map(x=>x.children[0])
      state[1].push(third);const own=state[1].findIndex(m=>m.model===selection.model);assert.deepEqual(names(),[]);add('0');add('0');assert.deepEqual(names(),[state[1][own].model,'third']);one(x=>x.props?.['aria-label']==='Use third earlier').props.onClick();assert.deepEqual(names(),['third',state[1][own].model])
      one(x=>x.props?.['aria-label']==='Remove '+state[1][own].model).props.onClick();assert.deepEqual(names(),['third']);state[1].pop();assert.match(JSON.stringify(box()),/not available now/)
    }
    await change().props.onClick();const q=sent.at(-1);assert.equal(q.op,'remodel');assert.equal(q.steps.filter(x=>x.fallbacks?.[0]?.model==='third').length,1);assert.deepEqual(q.steps.map(x=>[x.id,x.index,x.role,x.selection.model]).sort(),[['2',1,'Reviewer','other'],['3',0,'Engineer','other']])
    open();item('Foveation');tab('Team');render().find(x=>x.props?.['aria-label']==='Role').props.onChange({target:{value:'Tester'}});await render().find(x=>x.children[0]==='Save team').props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).id,sent.at(-1).items[0].role],['crew','3','Tester'])
    const [a,b]=JSON.parse(keep);for(const [x,y] of [[two,a],[three,b]]){for(const k in x)delete x[k];Object.assign(x,y)};state[1].pop();db.presets=lib;open()
  }
  // On the board, the part that needs the owner sits in its milestone's card; the others are in the folded list
  fresh();click('board')
  const kids=()=>render().find(x=>x.props?.className==='kids'),inKids=JSON.stringify(kids());assert.match(inKids,/Other objectives/);assert.equal((inKids.match(/"className":"kid"/g)||[]).length,2);assert.ok(!/Part of /.test(text()))
  // On the project page the milestone is one line that says what goes on inside
  click('project');assert.equal(pieces().filter(x=>/Runtime|Interior|Foveation/.test(JSON.stringify(x.children[2].children[0]))).length,0);assert.match(JSON.stringify(pieces().find(x=>JSON.stringify(x).includes('VR support'))),/AL-22 Blocked/);item('VR support')
  item('Interior')
  assert.equal(render().find(x=>x.props?.role==='tab'&&x.props['aria-selected']).children[0],'Conflicts','a conflict the owner can resolve comes first')
  assert.equal(render().filter(x=>x.children[0]==='Resolve conflict').length,1);assert.ok(!render().some(x=>x.type==='button'&&/^Continue with /.test(x.children[0])));assert.ok(render().some(x=>String(x.children[0]).startsWith('AL-20 · ')&&x.type==='button'))
  // Finished work that is not right yet: ask for changes, look at the steps for them, or take it back
  {
    const old=project.objectives,step=(role,x={})=>({role,task:'Do '+role,mandate:'M',scope:role==='Engineer'?'workspace edits':'read only',selection,...x}),run=(i,role,x={})=>({sid:'c'+i,index:i,role,selection,at:1,endedAt:2,reply:'Report\nWORK_DONE',passed:true,access:{sandbox:role==='Engineer'?'workspace-write':'read-only'},...x})
    const c={id:'c',key:'AL-70',goal:'Colours',state:'verification',index:2,planner:selection,items:[step('Engineer',{result:'done'}),step('Reviewer',{result:'done'})],runs:[run(0,'Engineer'),run(1,'Reviewer')],history:[{state:'verification',at:1}],live:null,tree:{cwd:'W',base:'0123456789',branch:'b',head:'h'}}
    project.objectives=[c];fresh();click('project');item('Colours')
    const go=()=>render().find(x=>x.children[0]==='Plan the changes');assert.ok(go().props.disabled,'nothing written yet');control('What should change?').props.onChange({target:{value:'Make it red'}});await go().props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).id,sent.at(-1).text,sent.at(-1).selection.model],['revise','c','Make it red',selection.model])
    Object.assign(c,{state:'staffing',items:[...c.items,step('Orchestrator',{task:'Make it red',plan:{at:5}}),step('Engineer',{task:'Paint'}),step('Reviewer')],runs:[...c.runs,run(2,'Orchestrator',{passed:undefined,reply:'{"team":"x"}'})]});fresh();click('project');item('Colours')
    assert.ok(!go());assert.match(text(),/You asked for/);assert.match(text(),/"2 \/ 12 serial sessions"/);assert.ok(!render().some(x=>x.children[0]==='Approve, start later'),'it has started already')
    await render().find(x=>x.children[0]==='Approve these steps').props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).items.map(x=>x.task)],['approve',['Paint','Do Reviewer']])
    control('What should be different?').props.onChange({target:{value:'Smaller'}});await render().find(x=>x.children[0]==='Plan again').props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).feedback],['replan','Smaller'])
    await render().find(x=>x.children[0]==='Keep the result as it was').props.onClick();assert.equal(sent.at(-1).op,'keep')
    tab('Sessions');assert.match(text(),/3\. Orchestrator · Plan for your changes/);project.objectives=old;open()
  }
  m.state='paused';open();assert.ok(render().some(x=>x.children[0]==='Continue milestone'))
  Object.assign(m,{state:'verification',tree:{...m.tree,head:'h'}});assert.ok(render().some(x=>x.children[0]==='Accept & merge into project'))
  // Deleting: stop first, then see what is lost, then confirm
  const has=label=>render().some(x=>x.type==='button'&&x.children[0]===label),live=project.objectives[3];tab('Details')
  live.live={role:'Engineer',selection,sid:'z'};assert.ok(has('Stop 1 session'));assert.ok(!has('Delete…'));live.live=null
  await render().find(x=>x.children[0]==='Delete…').props.onClick();assert.equal(sent.at(-1).op,'preview')
  m.losses={files:['a.txt'],ignored:[],commits:2,branches:['b'],unmerged:['b'],waiting:[]};assert.match(text(),/2 commits are on no other branch/);assert.match(text(),/cannot be recovered/)
  await render().find(x=>x.children[0]==='Delete, but keep the commits on their branch').props.onClick();assert.equal(sent.at(-1).op,'delete');assert.equal(sent.at(-1).keep,true)
}
// All steps are in view, and only the running one is open. Only a very long history folds.
{
  const was=project.objectives,step=i=>({role:i%2?'Reviewer':'Engineer',task:'T'+i,mandate:'M',scope:i%2?'read only':'workspace edits',round:1+(i>>1),selection,...(i===7?{result:'returned'}:{})})
  const run=i=>({sid:'s'+i,role:step(i).role,index:i,selection,at:1,endedAt:i===8?undefined:60001,reply:i===8?undefined:'Report '+i,...(i===7?{review:{commit:'',tests:[],findings:[{severity:'must',title:'X',detail:'',place:''}]}}:{})})
  const o={id:'long',key:'AL-60',goal:'Long',state:'running',index:8,items:Array.from({length:10},(_,i)=>step(i)),runs:Array.from({length:9},(_,i)=>run(i)),history:[{state:'running',at:1}]};o.live=o.runs[8]
  project.objectives=[o];fresh();click('project');item('Long')
  const steps=()=>render().filter(x=>x.type==='details'&&/^step/.test(x.props?.className??'')),past=()=>render().find(x=>x.type==='details'&&x.props?.className==='past')
  assert.equal(steps().length,10);assert.equal(past(),undefined);assert.deepEqual(steps().map(x=>x.props.open),Array.from({length:10},(_,i)=>i===8))
  assert.match(text(steps()[7]),/8\. Reviewer · Round 4.*Changes requested.*1 to fix/s);assert.match(text(steps()[9]),/Not started/);assert.equal(render().filter(x=>x.children[0]==='open').length,9,'the running session is opened from the top')
  {const {items,runs,index}=o,many=n=>{o.items=Array.from({length:n+1},(_,i)=>({...step(i),result:undefined}));o.runs=[];o.index=n};many(100);assert.equal(past(),undefined);many(101);assert.equal(past().children.flat().filter(x=>/^step/.test(x?.props?.className??'')).length,51);assert.equal(steps().length,102);Object.assign(o,{items,runs,index})}
  project.objectives=was
}
// Pickers start on the model used last, unless it is no longer offered
{
  const kept=structuredClone([project.objectives,db.projects[1].objectives,state[1]]),A={model:'first',provider:'local'},B={model:'second',provider:'local'}
  const run=(selection,index,at,sandbox='workspace-write')=>({role:'R',selection,index,at,sid:'s'+at,access:{sandbox}})
  // The control right before a button: [model, effort]
  const near=(label,last=false)=>{const all=render(),hits=all.map((x,i)=>x.type==='button'&&x.children[0]===label?i:-1).filter(i=>i>=0),at=last?hits.at(-1):hits[0];assert.ok(at>=0,label)
    const back=name=>all.slice(0,at).findLast(x=>x.props?.['aria-label']===name);return {model:back('Select model'),effort:back('Default effort')}}
  const value=(label,last)=>near(label,last).model.props.value,none=()=>db.projects[1].objectives=[]
  const base={id:'q',key:'AL-50',goal:'Remember',state:'blocked',index:0,items:[{role:'Engineer',task:'t',mandate:'m',selection:{...B,reasoningEffort:'high'}}],history:[{state:'blocked',at:1}],runs:[run(A,-1,5),run(B,0,9)],live:null}
  const open=(o,make)=>{project.objectives=[o];fresh();click('project');make?compose():item('Remember')},retry='Continue with Engineer',plan='Request plan'
  const draft={...base,state:'backlog',index:-1,items:[],runs:[]}
  none();state[1]=[{...A,left:50,efforts:['high']},{...B,left:60,efforts:['high']}]
  // What counts as done is on the page of the objective, and only the owner changes it
  {const sent=[],was=global.fetch;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};const list=()=>render().find(x=>x.props?.className==='goalList')?.children.length,b=l=>render().find(x=>x.type==='button'&&x.children[0]===l),box=()=>render().find(x=>/^One point per line/.test(x.props?.['aria-label']||''));open({...base,checklist:{at:1,by:'planner',list:['It opens','It closes']}});assert.equal(list(),2);b('Change').props.onClick();assert.ok(b('Save list').props.disabled,'nothing changed');box().props.onChange({target:{value:Array(16).fill('x').join('\n')}});assert.ok(b('Save list').props.disabled);box().props.onChange({target:{value:'It opens\n\nIt locks'}});const n=sent.length;await b('Save list').props.onClick();assert.deepEqual([sent[n].op,sent[n].id,sent[n].list],['checklist','q',['It opens','It locks']]);open(base);assert.equal(list(),undefined);assert.ok(b('Write the list'));global.fetch=was}
  open(base);assert.equal(value(retry),1);assert.equal(near(retry).effort.props.value,'high');open(base,true);assert.equal(value(plan),0);open(base)
  near(retry).model.props.onChange({target:{value:'0'}});assert.equal(value(retry),0);near(retry).model.props.onChange({target:{value:''}});assert.equal(value(retry),'','clearing stays cleared')
  open({...base,index:-1,planner:A,items:[],runs:[run(A,-1,5)]});assert.equal(value('Continue with the planner'),0)
  for(const make of [true,false]){open(draft,make);assert.equal(value(plan),'')}
  db.projects[1].objectives=[{...base,id:'other',runs:[run(A,-1,1),run(B,-1,7),run(A,0,9)]}];for(const make of [true,false]){open(draft,make);assert.equal(value(plan),1,'another project')}
  none();open({...base,clash:[{id:null,conflict:true,files:['x']}],tree:{cwd:'P',base:'0123456789',branch:'p',head:'h'},runs:[run(A,0,3),run(B,1,9,'read-only')]});assert.equal(value('Resolve conflict'),0,'last model that edited')
  state[1]=[{...A,left:50,efforts:[]}];open(base);assert.equal(value(retry),'','not offered any more')
  project.objectives=kept[0];db.projects[1].objectives=kept[1];state[1]=kept[2]
}
// Leaving the page and coming back: same place and text, but no armed confirmation
{
  const leave=()=>{state.length=2},on=()=>render().find(x=>x.type==='button'&&x.props['aria-pressed']&&x.children[0]!==undefined&&typeof x.children[0]==='string').children[0]
  fresh();click('project');compose();const box='What should change? Describe the result you want.'
  control(box).props.onChange({target:{value:'Half a thought'}});leave();assert.equal(on(),'project');assert.equal(control(box).props.value,'Half a thought')
  control(box).props.onChange({target:{value:''}});leave();assert.equal(control(box).props.value,'')
  press('← Alpha');setup('General');control('Type Alpha to confirm').props.onChange({target:{value:'Alpha'}});leave();assert.equal(control('Type Alpha to confirm').props.value,'')
  fresh();assert.equal(on(),'board')
}
// The board: next one first in every list, or by age
{
  const all=[...project.objectives],o=(id,state,at,more={})=>({id,key:id,goal:'Goal '+id,state,index:state==='backlog'?-1:0,items:[{role:'Engineer',task:'T',selection}],runs:[],history:[{state:'backlog',at},{state,at:at+100}],...more}),live=(id,made,at)=>{const r={sid:id,role:'Engineer',index:0,selection,at};return o(id,'running',made,{live:r,runs:[r]})}
  project.objectives=[o('B4','backlog',40,{after:['B1']}),o('B3','backlog',30,{first:1}),o('B2','backlog',20),o('B1','backlog',10),o('B0','backlog',5,{hold:true}),o('Q2','queued',3,{queuedAt:9}),o('Q1','queued',4,{queuedAt:8}),live('L2',1,70),live('L1',2,60),o('N2','verification',50),o('N1','verification',45),o('D1','accepted',7,{acceptedAt:500}),o('D2','accepted',8,{acceptedAt:600})]
  const order=()=>render().filter(x=>x.props?.className==='lane').map(l=>[...new Set(JSON.stringify(l).replace(/Requires: [^"]*/g,'').match(/Goal \w\d/g)||[])].map(x=>x.slice(5)).join(' ')),by=v=>render().find(x=>x.props?.['aria-label']==='Order of the lists').props.onChange({target:{value:v}})
  fresh();state[0]=db;click('board');assert.deepEqual(order(),['B3 B1 B2 B4 B0','','L1 L2 Q1 Q2','N1 N2','D2 D1'])
  db.shelves=false;by('new');assert.deepEqual(order(),['B4 B3 B2 B1 B0','','Q1 Q2 L1 L2','N2 N1','D2 D1']);by('old');assert.deepEqual(order(),['B0 B1 B2 B3 B4','','L2 L1 Q2 Q1','N1 N2','D1 D2']);by('');delete db.shelves;assert.match(order()[0],/^B3/)
  // The backlog in parts, with fixes for known gaps first, in every order and also in a search. The Filters menu switches them off
  const parts=()=>render().filter(x=>x.type==='details'&&/^shelf/.test(x.props.className)).map(x=>x.children[0].children[0]+' '+[...new Set(JSON.stringify(x).replace(/Requires: [^"]*/g,'').match(/Goal \w\d/g))].map(y=>y.slice(5)).join(' '))
  assert.deepEqual(parts(),['Ready to start B3 B1 B2','Waits for other work B4','On hold B0']);project.objectives.unshift(o('B5','backlog',60,{fixes:{of:'D1',keys:[]}}));assert.equal(parts()[0],'Fixes for known gaps B5');by('new');assert.deepEqual(parts(),['Fixes for known gaps B5','Ready to start B3 B2 B1','Waits for other work B4','On hold B0']);by('old');assert.equal(parts()[1],'Ready to start B1 B2 B3');by('')
  const search=v=>control('Find objective or role').props.onChange({target:{value:v}}),filter=()=>render().find(x=>x.props?.role==='switch'&&x.props['aria-label']==='Backlog categories by status');search('Goal B');assert.equal(parts().length,4);assert.match(render().find(x=>/^shelf/.test(x.props?.className)).props.key||'',/found$|^$/);search('')
  const was=global.fetch,sent=[];global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};assert.equal(filter().props['aria-checked'],true);await filter().props.onClick();assert.equal(sent.at(-1).shelves,false);db.shelves=false;assert.deepEqual(parts(),[]);assert.equal(filter().props['aria-checked'],false);await filter().props.onClick();assert.equal(sent.at(-1).shelves,true);delete db.shelves;global.fetch=was;state[0]=db
  {// To do: approved plans and what the owner paused, with the one step that gets it going
    const flat=x=>x==null||typeof x==='boolean'?'':Array.isArray(x)?x.map(flat).join(' '):typeof x==='object'?flat(x.children):String(x),old=project.objectives,col=n=>render().filter(x=>x.props?.className==='lane')[n],go2=()=>render().filter(x=>x.type==='button'&&/^(Start|Continue) T/.test(x.props['aria-label']||'')),ask={state:'blocked',index:0,parent:'T3',asks:{role:'Engineer',question:'Red or blue?'},note:'Engineer needs your decision: Red or blue?'}
    project.objectives=[o('T1','backlog',10,{ready:true,index:0}),o('T2','paused',20,{aside:true}),{...o('T3','paused',30,{aside:true,milestone:true,index:0,items:[]})},o('T4','blocked',31,ask),o('T5','paused',32),o('T6','backlog',33,{ready:true,after:['T5']}),{...live('T7',40,50),aside:true,state:'paused',note:'Pauses when this step is done.'}]
    fresh();state[0]=db;click('board');assert.deepEqual(order(),['','T1 T3 T4 T2 T6','T7','T5','']);assert.deepEqual(parts(),['Ready to start T1','Paused T3 T4 T2','Waits for other work T6'])
    assert.match(flat(col(1)),/1 question waiting/);assert.match(flat(col(1)),/Red or blue/);assert.deepEqual(go2().map(x=>x.props['aria-label']),['Start T1','Continue T3','Continue T2'])
    const was=global.fetch,sent=[];global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};for(const b of go2())await b.props.onClick();assert.deepEqual(sent.filter(x=>x.id).map(x=>[x.op,x.id,!!x.selection]),[['start','T1',false],['continue','T3',false],['resume','T2',true]]);global.fetch=was
    const m=project.objectives[2];m.state='running';delete m.aside;state[0]={...db};assert.deepEqual(order(),['','T1 T2 T6','T7','T3 T4 T5',''],'continued: its question needs the owner again')
    delete project.objectives[3].asks;Object.assign(project.objectives[3],{state:'blocked',aside:true,note:'Stopped. What it changed so far is kept in the worktree.'});state[0]={...db};assert.deepEqual(order()[1].includes('T3'),true,'only paused work is left in it')
    project.objectives=old;db.front='activity';fresh();state[0]=db;click('teams');state.length=2;render().find(x=>x.props?.className==='home1').props.onClick();assert.equal(window.dshWorkstreams.get('tab').v,'activity');delete db.front;state.length=2;render().find(x=>x.props?.className==='home1').props.onClick();assert.equal(window.dshWorkstreams.get('tab').v,'board');fresh();state[0]=db;click('board')
  }
  // The page of the project has the same parts
  fresh();state[0]=db;click('project');assert.deepEqual(parts(),['Fixes for known gaps B5','Ready to start B3 B1 B2','Waits for other work B4','On hold B0']);db.shelves=false;assert.deepEqual(parts(),[]);delete db.shelves;fresh();state[0]=db;click('board')
  project.objectives=project.objectives.filter(x=>x.state!=='backlog'||x.id==='B1');assert.deepEqual(parts(),[],'one part needs no heading')
  project.objectives=all;fresh();state[0]=db
}
// Known gaps: faults are ticked at first, accepting sends what is ticked, and accepted work offers the rest
{
  const posts=[],was=global.fetch,all=[...project.objectives],F=(severity,title)=>({severity,title,where:'a.js:1',detail:'Why '+title}),flat=x=>x==null||typeof x==='boolean'?'':Array.isArray(x)?x.map(flat).join(''):typeof x==='object'?flat(x.children):String(x)
  const part={id:'gp',key:'AL-81',parent:'gm',goal:'Part',state:'accepted',index:2,items:[{role:'Engineer',task:'T'},{role:'Reviewer',task:'T',scope:'read only'}],runs:[{sid:'g1',role:'Reviewer',index:1,selection,at:1,endedAt:2,target:'v',passed:true,reply:'Good',review:{commit:'',tests:[],findings:[F('should','Slow start'),F('idea','Gold trim'),F('should','Loud')]}}],history:[{state:'accepted',at:1}]}
  const mile={id:'gm',key:'AL-80',goal:'Gap mile',milestone:true,state:'verification',index:0,items:[],runs:[],history:[{state:'verification',at:2}],tree:{cwd:'W',base:'0123456789',branch:'m',head:'h'},gaps:[0,2,1].map(i=>({key:'gp|g1|'+i}))}
  global.fetch=async(_,q)=>{posts.push(JSON.parse(q.body));return {ok:true,json:async()=>db}};project.objectives=[mile,part]
  const box=()=>render().filter(x=>x.type==='input'&&x.props.type==='checkbox'),press1=l=>render().find(x=>x.type==='button'&&flat(x)===l).props.onClick(),seen=()=>flat(render()),go=()=>{fresh();state[0]=db;click('board');render().find(x=>x.props?.className==='tile'&&flat(x).includes('Gap mile')).props.onClick()}
  go();assert.deepEqual(box().map(x=>x.props.checked),[true,true,false]);assert.match(seen(),/Known gaps3/);assert.match(seen(),/AL-81 · Reviewer · a\.js:1/);assert.match(seen(),/Accepting also puts one objective for 2 gaps in the backlog, under Fixes for known gaps/)
  box()[1].props.onChange({target:{checked:false}});assert.match(seen(),/one objective for 1 gap in/);await press1('Accept & merge into project');assert.deepEqual([posts.at(-1).op,posts.at(-1).merge,posts.at(-1).gaps],['accept',true,['gp|g1|0']]);state[0]=db
  press1('Tick none');assert.match(seen(),/Accepting creates nothing for these/);await press1('Accept without merging');assert.deepEqual(posts.at(-1).gaps,[]);state[0]=db;press1('Choose all');assert.ok(box().every(x=>x.props.checked))
  // The team that did the work can fix what is ticked and falls to it. A round that has not begun can be skipped
  {const kept=mile.gaps;mile.gaps=kept.map((g,i)=>({...g,...(i===1?{needs:'3D Artist'}:{by:'Engineer'})}));go();assert.match(seen(),/Needs another role: 3D Artist/);assert.match(seen(),/Engineer did this work and can fix/);press1('Choose all');await press1('Fix 2 gaps now');assert.deepEqual([posts.at(-1).op,posts.at(-1).gaps],['mend',['gp|g1|0','gp|g1|1','gp|g1|2'].filter((k,i)=>mile.gaps.find(g=>g.key===k).by)]);state[0]=db
    const was={...mile},mend={at:5,keys:['gp|g1|0']};Object.assign(mile,{state:'queued',items:[{role:'Engineer',scope:'workspace edits',task:'T',selection,mend},{role:'Reviewer',scope:'read only',task:'T',selection,mend}]});go();await press1('Skip the fixes');assert.equal(posts.at(-1).op,'unmend');Object.assign(mile,was,{gaps:kept});go();press1('Choose all')}
  // Accepted by itself: the board says so, and one of them has an objective already
  mile.state='accepted';mile.unsifted=true;mile.gaps[0].in='gf';project.objectives.push({id:'gf',key:'AL-82',goal:'Fix it',state:'backlog',index:-1,items:[],runs:[],history:[{state:'backlog',at:3}]});fresh();state[0]=db;click('board');assert.match(seen(),/2 known gaps/);go();assert.equal(box().length,2);assert.match(seen(),/In AL-82/)
  await press1('Create an objective for 1 gap');assert.deepEqual([posts.at(-1).op,posts.at(-1).gaps],['gaps',['gp|g1|2']]);state[0]=db;
  // Closed by hand: off the list at once, and it can be put back
  {go();await press1('Close 1 gap');assert.deepEqual([posts.at(-1).op,posts.at(-1).gaps],['closeGaps',['gp|g1|2']]);state[0]=db;const kept=mile.gaps;mile.gaps=kept.filter(g=>g.key!=='gp|g1|1');mile.closed={'gp|g1|1':{at:1,why:'Not worth it'}};go();assert.match(seen(),/Taken off the list ?1.*Gold trim.*Closed: Not worth it/);assert.doesNotMatch(seen(),/A session compared/);await press1('Put it back');assert.deepEqual([posts.at(-1).op,posts.at(-1).gaps],['reopenGaps',['gp|g1|1']]);state[0]=db;mile.gaps=kept;delete mile.closed;go()}
  // An Integrator of the milestone itself does not hide the button that plans the rest again
  {const was={...mile},next={id:'gn',key:'AL-83',parent:'gm',goal:'Next part',state:'waiting',index:0,items:[{role:'Engineer',task:'T',selection}],runs:[],history:[{state:'waiting',at:3}]};Object.assign(mile,{state:'paused',index:1,items:[{role:'Integrator',merge:true,task:'T',selection}],runs:[{sid:'i1',role:'Integrator',index:0,selection,at:1,endedAt:2,passed:true}]});project.objectives.push(next);go();assert.match(seen(),/Plan the rest again1.*AL-83 has not started/);project.objectives.pop();Object.assign(mile,was);go()}
  // What a check took off the list stays in view with its reason, and a check that waits can be skipped
  {const kept=mile.gaps;mile.gaps=kept.slice(0,1);mile.sifted={at:3,note:'',drop:{'gp|g1|2':{fixed:'Quiet since `a.js`'},'gp|g1|1':{same:'gp|g1|0'}}};go();assert.match(seen(),/Taken off the list ?2/);assert.match(seen(),/Fixed: Quiet since/);assert.match(seen(),/Same as: Slow start/);mile.gaps=[];go();assert.match(seen(),/Nothing is left to fix/);mile.gaps=kept;delete mile.sifted
    const was={...mile};Object.assign(mile,{state:'queued',items:[{role:'Gap checker',scope:'read only',task:'T',selection,sift:['gp|g1|0']}]});go();await press1('Skip this check');assert.equal(posts.at(-1).op,'unsift');Object.assign(mile,was);go()
    fresh();state[0]=db;click('settings');const s=()=>render().find(x=>x.props?.role==='switch'&&/^Check known gaps/.test(x.props['aria-label']));assert.equal(s().props['aria-checked'],true);await s().props.onClick();assert.deepEqual([posts.at(-1).op,posts.at(-1).sift],['settings',false]);
    {const kept=db.hosts,desk=[{name:'DISPLAY1',x:0,y:0,w:2560,h:1440,main:true},{name:'DISPLAY3',x:2560,y:0,w:2560,h:1440}],find=l=>render().find(x=>x.props?.['aria-label']===l)?.props;db.hosts={list:[],here:{facts:{screens:desk}},network:{}}
    await find('Monitor 2, 2560 by 1440').onClick();assert.deepEqual([posts.at(-1).op,posts.at(-1).screen],['settings',{name:'DISPLAY3',x:2560,y:0,w:2560,h:1440}]);db.screen=posts.at(-1).screen;assert.equal(find('Monitor 2, 2560 by 1440')['aria-pressed'],true);assert.equal(find('Monitor 1, 2560 by 1440, main')['aria-pressed'],false)
    db.hosts.here.facts.screens=[desk[0]];assert.match(JSON.stringify(render()),/monitor you chose is not connected/);await render().find(x=>x.children?.[0]==='No preference').props.onClick();assert.equal(posts.at(-1).screen,null);delete db.screen;if(kept)db.hosts=kept;else delete db.hosts}
    go()}
  // The new objective opens, ready to be planned
  {const was=global.fetch;global.fetch=async(_,q)=>{if(JSON.parse(q.body).op==='gaps')project.objectives.unshift({id:'gn',key:'AL-83',goal:'Fix one',fixes:{of:'gm',keys:['gp|g1|2']},state:'backlog',index:-1,items:[],runs:[],history:[{state:'backlog',at:4}]});return {ok:true,json:async()=>db}};go();box().at(-1).props.onChange({target:{checked:true}});await render().find(x=>x.type==='button'&&/^Create an objective for/.test(flat(x))).props.onClick();state[0]=db;assert.match(seen(),/AL-83/);assert.ok(render().some(x=>x.type==='button'&&flat(x)==='Request plan'));project.objectives.shift();global.fetch=was;go()}
  await press1('None of these');assert.deepEqual(posts.at(-1).gaps,[]);state[0]=db
  press1('In AL-82');assert.match(seen(),/Fix it/);project.objectives=all;global.fetch=was;fresh();state[0]=db
}
// Git sync: state, problem on every tab, and the switch
{
  const sent=[],was=global.fetch,kept=project.sync,has=x=>JSON.stringify(render()).includes(x),button=label=>render().find(x=>x.type==='button'&&x.children[0]===label)
  global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}}
  const sync={remote:'origin',branch:'main',to:'main',url:'https://example.invalid/x.git',known:true,ahead:0,behind:0}
  delete project.sync;fresh();click('project');setup('General');assert.ok(has('Local only'));assert.ok(!button('Sync now'))
  project.sync={...sync,known:false};assert.ok(has('Not published'));assert.ok(!button('Sync now'))
  project.sync={...sync,ahead:2};assert.ok(has('2 to push'));await button('Sync now').props.onClick();assert.equal(sent.at(-1).op,'sync')
  {
    const flip=l=>render().find(x=>x.props?.role==='switch'&&x.props['aria-label']===l),own=()=>render().filter(x=>x.props?.role==='switch'&&x.props['aria-label']!=='Split for speed'),names=()=>own().map(x=>x.props['aria-label']),state=()=>own().map(x=>x.props['aria-checked']),last=()=>{const {start,plans,teams,results,gaps,at,op}=sent.at(-1);return [op,start,plans,teams,results,gaps,at]}
    press('How work runs');assert.equal(flip('Split for speed').props['aria-checked'],false);await flip('Split for speed').props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).on],['fast',true]);assert.ok(!control('Most objectives in a plan'));project.fast=true;assert.equal(control('Most objectives in a plan').props.value,'25');await flip('Split for speed').props.onClick();assert.equal(sent.at(-1).on,false);delete project.fast;press('Unattended work')
    assert.deepEqual(names(),['All automations','Auto-start approved plans','Auto-approve plans','Auto-approve team revisions','Auto-accept results','Auto-resolve conflicts','Auto-fix small faults','Auto-create objectives for gaps']);assert.deepEqual(state(),['mixed',false,false,false,false,true,false,false],'conflicts are resolved unless that is switched off');assert.ok(has('1 of 7'));await flip('Auto-resolve conflicts').props.onClick();assert.equal(sent.at(-1).conflicts,false);project.autoresolve=false;assert.deepEqual(state(),Array(8).fill(false));assert.ok(has('Off'));await flip('Auto-resolve conflicts').props.onClick();assert.equal(sent.at(-1).conflicts,true);delete project.autoresolve
    await flip('Auto-accept results').props.onClick();assert.deepEqual(last(),['auto',false,false,false,true,false,1],'results without plans');assert.ok(!has('Backlog items at once'))
    project.auto={start:true,plans:false,teams:true,results:false,at:2};assert.deepEqual(state(),['mixed',true,false,true,false,true,false,false]);assert.ok(has('3 of 7'));assert.ok(has('Backlog items at once'))
    await flip('Auto-start approved plans').props.onClick();assert.deepEqual(last(),['auto',false,false,true,false,false,2]);await flip('All automations').props.onClick();assert.deepEqual(last(),['auto',true,true,true,true,true,2])
    project.auto={start:true,plans:true,teams:true,results:true,gaps:true,fix:true,at:3};assert.equal(state()[0],true);assert.ok(has('"All"'));await flip('All automations').props.onClick();assert.deepEqual(last(),['auto',false,false,false,false,false,3])
    project.pilot='Nothing new starts: 3 are waiting for you.';fresh();click('project');assert.ok(has('3 are waiting for you'));assert.ok(has('No new work starts by itself'));fresh();click('board');{const sign=()=>render().find(x=>x.props?.className==='asks2'&&/no new work/.test(x.children.join('')));assert.equal(sign().props.title,project.pilot);const said=project.pilot;delete project.pilot;assert.ok(!sign());project.pilot=said}delete project.auto;delete project.pilot;fresh();click('project');setup('General')
  }
  assert.ok(control('Main branch'));await control('Main branch').props.onChange({target:{value:'main'}});assert.deepEqual([sent.at(-1).op,sent.at(-1).branch],['trunk','main'])
  const sync1=()=>render().find(x=>x.props?.role==='switch'&&x.props['aria-label']==='Sync by itself').props;assert.equal(sync1()['aria-checked'],true);await sync1().onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).on],['autosync',false])
  // Review while building.
  {click('project');setup('How work runs');const pairs=()=>render().find(x=>x.props?.role==='switch'&&x.props['aria-label']==='Review while building').props;assert.equal(pairs()['aria-checked'],false);await pairs().onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).on],['pairs',true])}
  project.sync={...sync,problem:'Edits are in the way.'};click('board');assert.ok(has('Not in sync with '));assert.ok(has('Edits are in the way.'));button('View project').props.onClick();assert.ok(button('Sync now'))
  project.autosync=false;assert.ok(!has('Not in sync with '));assert.ok(!button('Sync now'));assert.equal(sync1()['aria-checked'],false);await sync1().onClick();assert.equal(sent.at(-1).on,true)
  delete project.autosync;project.sync=kept;if(!kept)delete project.sync;global.fetch=was
}
// The daily report in Discord: off until a channel is chosen, then its time and time zone
{
  const calls=[],was=global.fetch,s={token:true,bot:'B',attention:'',progress:'',projects:{},people:[],channels:[{id:'1',name:'#a'}],problem:'',report:{}};global.fetch=async(_,q)=>{calls.push(JSON.parse(q.body));return {ok:true,json:async()=>s}}
  fresh();window.dshWorkstreams.set('discord',s);theme('Discord');assert.ok(!control('Time zone'));control('Choose a channel');const pick=render().filter(x=>x.type==='select'&&x.props['aria-label']==='Choose a channel').at(-1);await pick.props.onChange({target:{value:'1'}});assert.deepEqual([calls.at(-1).op,calls.at(-1).channel,calls.at(-1).time],['discordReport','1','09:00']);assert.ok(calls.at(-1).zone)
  s.report={channel:'1',time:'09:00',zone:'Asia/Tokyo',next:Date.UTC(2026,11,27)};fresh();window.dshWorkstreams.set('discord',s);theme('Discord');assert.match(JSON.stringify(render()),/Next: Sunday,? 27 December at 09:00/);assert.equal(control('Time zone').props.value,'Asia/Tokyo')
  const n=calls.length;control('Time of the daily report').props.onChange({target:{value:'18:30'}});assert.equal(calls.length,n);control('Time of the daily report').props.onBlur();await new Promise(r=>setTimeout(r));assert.deepEqual([calls.at(-1).time,calls.at(-1).zone,calls.at(-1).channel],['18:30','Asia/Tokyo',undefined]);global.fetch=was
}
// Typed numbers: saved once, when done typing, and never when out of range. Pacing per subscription under Usage.
{
  const sent=[],was=global.fetch;global.fetch=async(_,q)=>{const a=JSON.parse(q.body);if(!['state','models','discord'].includes(a.op))sent.push(a);return {ok:true,json:async()=>a.op==='discord'?{people:[],channels:[]}:db}}
  const type=(label,value)=>control(label).props.onChange({target:{value}}),leave=label=>control(label).props.onBlur()
  fresh();click('settings');type('Sessions at once','1');type('Sessions at once','12');assert.equal(sent.length,0);leave('Sessions at once');assert.deepEqual([sent.length,sent[0].limit],[1,12])
  for(const bad of ['0','101','2.5','']){type('Sessions at once',bad);leave('Sessions at once')}assert.equal(sent.length,1);assert.match(JSON.stringify(render()),/whole number from/)
  type('Extra review rounds','20');leave('Extra review rounds');assert.equal(sent.at(-1).rounds,20)
  fresh();click('quota');{
    const old=state[1];state[1]=[{...selection,left:60,account:'local',plan:'My plan',efforts:[]}];const last=()=>sent.at(-1).pacing,mode=name=>render().find(x=>x.props?.['aria-label']==='Pacing: My plan').children.flat().find(x=>x.children[0]===name)
    assert.equal(mode('Off').props['aria-pressed'],true);mode('Continuous').props.onClick();assert.deepEqual(last(),{account:'local',mode:'steady'});db.pacing={local:{mode:'steady',keep:5}};fresh();click('quota');type('Target at the reset: My plan','15');leave('Target at the reset: My plan');assert.deepEqual(last(),{account:'local',keep:15})
    db.pacing.local.mode='budget';fresh();click('quota');assert.equal(control('Amount: My plan').props.value,'auto');control('Amount: My plan').props.onChange({target:{value:'fixed'}});assert.deepEqual(last(),{account:'local',amount:100});control('New budget: My plan').props.onChange({target:{value:'6'}});assert.equal(last().every,6);type('Time: My plan','07:30');leave('Time: My plan');assert.equal(last().at,'07:30')
    db.pacing.local.amount=80;const id=db.projects[0].id;db.shares={[id]:1};fresh();click('quota');render();const past=(role,n,avg,mid=avg)=>({role,kind:/review/i.test(role)?'review':'edit',model:'sample',n,avg,mid,max:avg*3});window.dshWorkstreams.set('paces',[{id:'local',steps:[past('Engineer',9,24),past('Reviewer',9,1.2,.5),past('Rare reviewer',3,3)],price:12,perHour:1.5,line:40.2,spare:14.6,left:60,mode:'budget',resetsAt:new Date(Date.now()+9e7).toISOString(),budget:{from:1,to:Date.now()+9e6,total:80,spent:50,soon:10,other:0,last:{over:7},projects:[{id,name:'Alpha',cap:80,spent:50,soon:10,owes:4}]}}]);state.length=2
    const words=x=>Array.isArray(x)?x.map(words).join(''):x==null||typeof x==='boolean'?'':typeof x==='object'?typeof x.type==='function'?words(x.type(x.props)):words(x.children):String(x),said=words(render().find(x=>x.props?.className==='usage'))
    assert.match(said,/\$20\.00 left of \$80\.00 · \$50\.00 used, \$10\.00 expected for running steps/);assert.match(said,/Alpha\$60\.00 of \$80\.00, \$4\.00 paid back to the others/);assert.match(said,/exceeded by \$7\.00/);assert.match(said,/1% is worth≈ \$12\.00The 60% left≈ \$720A full quota≈ \$1,200/);assert.match(said,/Used in the last day1\.5% an hour/);db.pacing.local.mode='steady';delete db.pacing.local.amount;window.dshWorkstreams.get('paces')[0].mode='steady';state.length=2;const calm=words(render().find(x=>x.props?.className==='usage'));assert.match(calm,/14% to spareCompared with an even pace/);assert.match(calm,/Even pace now40%/)
    // How many more steps of each role fit until the limits
    assert.match(calm,/Building\s*Engineer24\$24\.00 · 2\.0%/);assert.match(calm,/Reviewing\s*Reviewer≈ 500\$1\.20 · 0\.10%usually \$0\.50/);assert.ok(!/Rare reviewer/.test(calm));db.reserves={local:20};state.length=2;assert.match(words(render().find(x=>x.props?.className==='usage')),/Engineer17\$24.*Reviewer≈ 500/,'reviews may use what is kept for them');delete db.reserves
    render().find(x=>x.type==='button'&&x.children[0]==='Show 1 role with few steps').props.onClick();state.length=2;assert.match(words(render().find(x=>x.props?.className==='usage')),/Rare reviewer/)
    // Only the projects that are on share. The last one stays on; a new one gets an average share
    {db.projects.push({id:'try',name:'Trial',objectives:[],presets:[]});state.length=2;const look=()=>words(render().find(x=>x.props?.className==='usage'));assert.match(look(),/Trial\s*Starts nothing on paced subscriptions/);assert.equal(control('Trial').props['aria-checked'],false);assert.ok(!control('Share of Trial'))
      const n=sent.length;control(db.projects[0].name).props.onClick();assert.equal(sent.length,n,'the last one stays on');control('Trial').props.onClick();assert.deepEqual(sent.at(-1).shares,{[id]:1,try:1});db.shares={[id]:70,try:30};state.length=2;assert.match(look(),/= 70%/);control('Trial').props.onClick();assert.deepEqual(sent.at(-1).shares,{[id]:70});db.projects.pop()}
    // A subscription that tools use has a card of its own, without steps, reviews or a budget
    {const kept=window.dshWorkstreams.get('paces'),card=more=>{window.dshWorkstreams.set('paces',[...kept,{id:'higgsfield',plan:'Higgsfield',tools:true,each:.4,age:3,left:71,mode:'steady',keep:5,last:0,resetsAt:new Date(Date.now()+9e8).toISOString(),line:61.7,spare:9.3,read:1,steps:[],...more}]);state.length=2;return words(render().find(x=>x.props?.className==='usage'))},was=db.pacing
      db.uses={higgsfield:[]};db.pacing={...was,higgsfield:{mode:'steady'}}
      assert.match(card(),/Higgsfield71% left9% to spareCompared with an even pace\. Sessions may use it without asking\./);assert.match(card(),/One use takes about0\.4%/);assert.match(card({spare:.1}),/Nothing to spareSessions ask you first/);assert.match(card({left:undefined,line:undefined}),/No fresh reading/)
      assert.ok(!control('Keep for reviews: Higgsfield'));card();control('Always keep free: Higgsfield').props.save?.(10);db.pacing=was;delete db.uses;window.dshWorkstreams.set('paces',kept);state.length=2}
    // Settings of a subscription that nobody can use now bring no card. Without a reading it has one
    {const kept=window.dshWorkstreams.get('paces'),was=db.pacing,look=list=>{window.dshWorkstreams.set('paces',list);state.length=2;return words(render().find(x=>x.props?.className==='usage'))};db.pacing={...was,openai:{mode:'off'}}
      assert.match(look(kept),/ChatGPT/);assert.doesNotMatch(look([...kept,{id:'openai',gone:true}]),/ChatGPT|openai/);assert.match(look([...kept,{id:'openai',gone:true}]),/My plan/);db.pacing=was;window.dshWorkstreams.set('paces',kept);state.length=2}
    control('Share between projects').props.onClick();assert.equal(sent.at(-1).shares,null);delete db.shares;delete db.pacing;window.dshWorkstreams.delete('paces');state[1]=old
  }
  global.fetch=was
}
// The queue: the list behind its number, in the order of the engine, and three ways to change that order
{
  const was=[...db.projects],m=60000,obj=(id,n,more)=>({id,key:'Q-'+id,goal:'Goal '+id,items:[{role:'Engineer',task:'T',selection}],index:0,note:'Approved',runs:[],live:null,state:'queued',queuedAt:n,history:[{state:'queued',at:Date.now()-n*m}],...more})
  const live={sid:'qq',role:'Engineer',index:0,selection,at:Date.now()-m},one=obj('1',30),two=obj('2',20,{note:'Waiting for quota: 3% left'}),three=obj('3',40,{milestone:true,items:[],index:-1,planner:selection}),part=obj('4',50,{parent:'5'}),mile=obj('5',5,{state:'paused',milestone:true,items:[]}),busy=obj('6',10,{state:'running',live,runs:[live]})
  db.projects.splice(0,99,{id:'q',name:'Queue',objectives:[one,two,three]},{id:'r',name:'Other',objectives:[part,mile,busy]})
  const was2=global.fetch,said=[];global.fetch=async(_,q)=>{const b=JSON.parse(q.body);if(b.op==='queue')said.push([b.project,b.id,b.before,b.after,b.top].filter(x=>x!==undefined).join(' '));return {ok:true,json:async()=>JSON.parse(JSON.stringify(db))}}
  const counter=()=>render().find(y=>/^metric/.test(y.props?.className||'')&&y.children.includes('Queued')),list=()=>render().filter(x=>/^event queued/.test(x.props?.className||'')),of=(row,name)=>row.children.flatMap(x=>x.children||[]).find(x=>x.props?.title===name),after=async()=>{await new Promise(r=>setTimeout(r,5));state[0]=db}
  fresh();state[0]=db;click('board');assert.equal(counter().children.at(-1).children[0],4);assert.deepEqual(render().filter(x=>/^metric( on)?$/.test(x.props?.className||'')).map(x=>x.props.key??x.children.find(y=>typeof y==='string')),['Projects','Queued','Live sessions','Need attention','Accepted']);counter().props.onClick();const rows=list();assert.deepEqual(rows.map(x=>JSON.stringify(x).match(/Q-\d/)[0]),['Q-2','Q-1','Q-3','Q-4'])
  const marks=rows.map(x=>JSON.stringify(x));assert.match(marks[0],/Waiting for quota/);assert.match(marks[1],/"Next"/);assert.match(marks[2],/Plans the milestone/);assert.match(marks[3],/Waits for Q-5/);assert.equal(marks.filter(x=>/"Next"/.test(x)).length,1);assert.match(JSON.stringify(render()),/1 running objective comes first/)
  assert.ok(of(rows[0],'Move up').props.disabled&&of(rows[3],'Move down').props.disabled&&!of(rows[0],'To the top of the queue').props.disabled)
  of(rows[1],'Move up').props.onClick();await after();of(list()[1],'Move down').props.onClick();await after();of(list()[3],'To the top of the queue').props.onClick();await after();assert.deepEqual(said.splice(0),['q 1 2','q 1 3','r 4 true'])
  // Dragging: down puts it behind the row it is dropped on, up before it
  const drag=async(a,b)=>{const e={preventDefault(){},dataTransfer:{setData(){}}};list()[a].props.onDragStart(e);list()[b].props.onDragOver(e);const c=list()[b].props.className;list()[b].props.onDrop(e);await after();return c}
  assert.match(await drag(0,2),/below$/);assert.match(await drag(3,1),/above$/);assert.ok(!/above|below/.test(await drag(1,1)));assert.deepEqual(said.splice(0),['q 2 3','r 4 1']);list()[0].props.onDrop({preventDefault(){}});await after();assert.equal(said.length,0,'something else dropped here')
  list()[1].children.find(x=>x.props?.className==='entry').props.onClick();assert.match(JSON.stringify(render()),/Number 2 of 4 in the queue/);render().find(x=>x.type==='button'&&x.children.includes('Move to the top of the queue')).props.onClick();await after();assert.deepEqual(said,['q 1 true'])
  global.fetch=was2;db.projects.splice(0,99,...was);fresh();state[0]=db
}
// Timeline: which part of the time was work, and what the rest was spent on
{
  const m=60000,at=n=>now-n*m,now=Date.now(),was=[...db.projects],sel=selection,names=['Engineer','Reviewer']
  const items=[...names,...names].map((role,i)=>({role,task:'T',selection:sel,...(i>1?{round:2}:{})}))
  const run=(index,a,b,more={})=>({sid:'t'+index+a,role:items[index]?.role||'Orchestrator',index,selection:sel,access:{sandbox:index%2||index<0?'read-only':'workspace-write'},at:at(a),...(b===undefined?{}:{endedAt:at(b)}),...more})
  const live=run(3,10),obj=(id,more)=>({id,key:'T-'+id,goal:'Goal '+id,items,index:0,note:'',runs:[],live:null,...more})
  const one=obj('1',{state:'running',index:3,live,runs:[run(-1,200,190),run(0,170,130,{passed:true,waits:[{at:at(160),end:at(150)}]}),run(1,125,120,{reply:'x\nCHANGES_NEEDED'}),run(2,60,20,{passed:true}),live],
    history:[['queued',203],['running',200],['staffing',190],['queued',180,175],['running',170],['queued',130],['running',125],['blocked',120],['queued',62],['running',60],['paused',40],['queued',20],['running',10]].map(([state,n,q])=>({state,at:at(n),...(q?{quota:at(q)}:{})}))})
  const two=obj('2',{state:'queued',after:'1',history:[{state:'queued',at:at(30)}]})
  const mile=obj('3',{state:'running',milestone:true,items:[],runs:[run(-1,100,95)],history:[{state:'running',at:at(100)},{state:'staffing',at:at(95)},{state:'running',at:at(90)}]})
  const part=obj('4',{state:'waiting',parent:'3',after:['1'],history:[{state:'waiting',at:at(90)}]}),odd=obj('5',{state:'accepted',runs:[{sid:'odd',role:'Engineer',index:0,selection:sel,at:at(9)}],history:[{state:'running',at:at(9)},{state:'accepted',at:at(8)}]})
  db.projects.splice(0,9,{id:'t',name:'Time',objectives:[two,part,mile,one,odd]})
  fresh();click('timeline');assert.ok(!render().some(x=>/part/.test(x.props?.className||'')),'milestones start collapsed');render().find(x=>x.props?.['aria-label']==='Show the objectives of T-3').props.onClick()
  const line=key=>{const r=render(),rows=r.filter(x=>x.props?.className?.startsWith('tlRow')&&JSON.stringify(x).includes('"'+key+'"'));assert.equal(rows.length,1,key);return rows[0]}
  const flat=x=>Array.isArray(x)?x.flatMap(flat):x?.children?[x,...flat(x.children)]:[],bars=key=>flat(line(key)).filter(x=>/^bar/.test(x.props?.className||'')).map(x=>x.props['aria-label'])
  assert.deepEqual(bars('T-1'),['Orchestrator · 10 min','Engineer · 40 min','Reviewer · 5 min','Engineer · Round 2 · 40 min','Reviewer · Round 2 · 10 min',
    'Waiting for a free session · 3 min','Team ready to approve · 10 min','Waiting for a free session · 5 min','Waiting for quota · 5 min','Waiting for a free session · 5 min','Blocked · 58 min','Waiting for a free session · 2 min','Waiting for a free session · 10 min','Question from Engineer · 10 min'],'a pause during a running session is work, not waiting')
  assert.match(JSON.stringify(line('T-1')).replaceAll('\u00a0',' '),/Work 1 h 35 min · waited 1 h 48 min/)
  assert.deepEqual(bars('T-2'),['Waiting for T-1 · 30 min']);assert.deepEqual(bars('T-3'),['Orchestrator · 5 min','Plan ready to approve · 5 min','Parts in progress · 1 h 30 min']);assert.deepEqual(bars('T-4'),['Waiting for T-1 · 1 h 30 min'])
  assert.deepEqual(bars('T-5'),['Engineer · 1 min'],'a session without an end time stops at the next change')
  assert.deepEqual(render().filter(x=>/^tlRow( part)?( alt)?$/.test(x.props?.className||'')).map(x=>x.props.className.replace(' alt','')+JSON.stringify(x).match(/T-\d/)[0]),['tlRowT-1','tlRowT-3','tlRow partT-4','tlRowT-2','tlRowT-5'],'parts under their milestone, oldest first')
  // Empty space or Escape closes the details; the end of a drag does not count as a click
  const label=l=>render().find(x=>x.props?.['aria-label']===l),chart=()=>render().find(x=>x.props?.className==='tl'),shown=()=>render().some(x=>x.type==='button'&&x.children[0]==='View objective'),spot=button=>({target:{closest:()=>button}})
  label('Reviewer · 5 min').props.onClick();assert.ok(shown());chart().props.onClick(spot({}));assert.ok(shown(),'a click on a bar is not empty space');chart().props.onClick(spot(null));assert.ok(!shown())
  label('Reviewer · 5 min').props.onClick();let stopped=0;chart().props.onKeyDown({key:'Escape',preventDefault(){stopped++}});assert.ok(!shown());chart().props.onKeyDown({key:'Escape',preventDefault(){stopped++}});assert.equal(stopped,1)
  // Collapsing a milestone hides its parts, counts them and shows when they worked
  const lanes=()=>render().filter(x=>/^tlRow( part)?( alt)?$/.test(x.props?.className||'')).map(x=>x.props.className.replace('tlRow','')+JSON.stringify(x).match(/T-\d/)[0]),busy=()=>render().filter(x=>x.props?.className==='busy').length
  const news=()=>{state[0]={...db}} // a new board from the plugin
  part.runs=[run(0,80,70,{passed:true})];news();assert.deepEqual(lanes(),['T-1',' altT-3',' partT-4',' altT-2','T-5']);assert.equal(busy(),0)
  label('Engineer · 10 min').props.onClick();assert.ok(shown());label('Hide the objectives of T-3').props.onClick();assert.ok(!shown(),'hidden steps are not left selected')
  assert.deepEqual(lanes(),['T-1',' altT-3','T-2',' altT-5']);assert.equal(busy(),1);assert.match(JSON.stringify(line('T-3')).replaceAll('\u00a0',' '),/1 objective · Work 15 min · waited 5 min/)
  state.length=2;assert.deepEqual(lanes().length,4,'stays collapsed after leaving the page')
  render().find(x=>x.type==='button'&&JSON.stringify(x).includes('T-4 · Engineer')).props.onClick();assert.ok(lanes().some(x=>/part.*T-4/.test(x)),'a hidden step chosen from the list is shown');assert.ok(shown());click('All')
  label('Hide the objectives of T-3').props.onClick();label('Show the objectives of T-3').props.onClick();assert.equal(lanes().length,5);part.runs=[];news()
  // Milestones start collapsed; opening one by hand lasts
  mile.state='accepted';news();assert.equal(lanes().length,5,'opened by hand before it finished');state[0]=db;fresh();click('timeline');assert.deepEqual(lanes().filter(x=>/part/.test(x)),[]);assert.equal(lanes().length,4)
  label('Show the objectives of T-3').props.onClick();state.length=2;assert.equal(lanes().length,5);mile.state='running';fresh();click('timeline');assert.equal(lanes().length,4,'unfinished ones start collapsed too')
  render().find(x=>x.props?.['aria-label']==='Find objective or role').props.onChange({target:{value:'time'}});assert.equal(lanes().length,5,'a search shows the parts it found');fresh();click('timeline');label('Show the objectives of T-3').props.onClick()
  one.state='accepted';one.live=null;one.acceptedAt=at(25);news();assert.deepEqual(bars('T-2'),['Waiting for T-1 · 5 min','Waiting for a free session · 25 min'])
  const find=label=>render().find(x=>x.props?.['aria-label']===label);find('Reviewer · 5 min').props.onClick();assert.match(JSON.stringify(render()),/Reviewing · Asked for changes/)
  const range=()=>JSON.stringify(render().find(x=>x.props?.className==='tlBar')),first=range();click('1 hour');assert.notEqual(range(),first);assert.ok(!find('Engineer · 40 min'),'outside the shown hour');find('Earlier').props.onClick();find('Earlier').props.onClick();find('Earlier').props.onClick();find('Earlier').props.onClick();assert.ok(find('Engineer · 40 min'));click('Now');assert.ok(!find('Engineer · 40 min'))
  // Moving the view does not work everything out again, and a new board does
  const strip=()=>render().find(x=>x.props?.className==='strip'),drawn=strip();steady=true;click('1 hour');find('Earlier').props.onClick();assert.equal(strip(),drawn);news();assert.notEqual(strip(),drawn);steady=false;state[0]=db
  // While DSH was off nothing worked or waited, also when a step began before and ended after it
  {
    const {live:_,...rest}=one,cut=obj('9',{state:'running',index:1,live:{sid:'t140',role:'Reviewer',selection:sel},runs:[run(0,600,50,{passed:true,waits:[{at:at(590),end:at(570)},{at:at(560),end:at(90),why:'quota'}]}),run(1,40)],history:[{state:'running',at:at(600)},{state:'queued',at:at(50)},{state:'running',at:at(40)}]})
    cut.live.sid=cut.runs[1].sid;db.off=[{from:at(580),to:at(100)},{from:at(30),to:at(20)}];db.projects.splice(0,9,{id:'t',name:'Time',objectives:[cut]});fresh();click('timeline')
    assert.deepEqual(bars('T-9').filter(Boolean),['Engineer · 1 h 10 min','Reviewer · 30 min','Question from Engineer · 10 min','Engineer waited for quota · 10 min','Waiting for a free session · 10 min'].sort((a,b)=>bars('T-9').indexOf(a)-bars('T-9').indexOf(b)))
    assert.equal(render().filter(x=>x.props?.className==='nap').length,2);assert.equal(render().filter(x=>x.type==='button'&&/^bar\b/.test(x.props?.className||'')&&/^Engineer · 1 h/.test(x.props.title)).length,2,'the bar stops and goes on');assert.match(JSON.stringify(render()).replaceAll('\u00a0',' '),/"Work 1 h 20 min · waited 30 min"/);assert.match(JSON.stringify(render().find(x=>x.props?.className==='legend')),/DSH was off.*8 h 10 min/)
    // Its project is paused, so it is not among what works now
    db.projects[0].rest={at:Date.now(),now:false};cut.live.rested=true;click('activity');const row=render().find(x=>x.props?.className==='entry'&&x.props['aria-expanded']===false);assert.match(JSON.stringify(row),/2 sessions, 1 h 30 min/);row.props.onClick();assert.match(JSON.stringify(render()),/DSH was off until .*10 min/);delete db.projects[0].rest;delete cut.live.rested;delete db.off
    // A pause of all work is neither work nor waiting, and one session stood still before
    const halted=obj('8',{state:'running',index:1,live:{sid:'x',role:'Reviewer',selection:sel},runs:[run(0,300,200,{passed:true,waits:[{at:at(290),end:at(270),why:'still'}]}),run(1,90,undefined,{endedAt:undefined,rested:true,waits:[{at:at(60),why:'rest'}]})],history:[{state:'running',at:at(300)},{state:'queued',at:at(200)},{state:'running',at:at(90)}]});halted.live.sid=halted.runs[1].sid
    db.rests=[{from:at(180),to:at(120)}];db.rest={at:at(60),now:true};db.projects.splice(0,1,{id:'t',name:'Time',objectives:[halted]});fresh();click('timeline')
    assert.deepEqual(new Set(bars('T-8').filter(Boolean)),new Set(['Engineer · 1 h 20 min','Reviewer · 30 min','Waiting for a free session · 20 min','Waiting for a free session · 30 min']))
    assert.equal(render().filter(x=>x.type==='button'&&/^bar\b/.test(x.props?.className||'')&&/^Engineer/.test(x.props.title)).length,2);assert.equal(render().filter(x=>x.type==='button'&&/\blive\b/.test(x.props?.className||'')&&/^bar\b/.test(x.props.className)).length,0,'a paused session does not work')
    assert.match(JSON.stringify(render()).replaceAll('\u00a0',' '),/"Work 1 h 50 min · waited 50 min"/);assert.match(JSON.stringify(render().find(x=>x.props?.className==='legend')),/All work paused.*?2 h/);assert.equal(render().filter(x=>x.props?.className==='nap').length,2);assert.doesNotMatch(JSON.stringify(render()),/Working now/);delete db.rest;delete db.rests
    // Only this objective is paused: that shows in its own row, and the others go on
    const busy=obj('9',{state:'running',index:1,live:{sid:'y',role:'Reviewer',selection:sel},runs:[run(0,300,200,{passed:true}),run(1,90,undefined,{endedAt:undefined})],history:[{state:'running',at:at(300)}]});busy.live.sid=busy.runs[1].sid;db.projects[0].objectives.push(busy);fresh();click('timeline')
    assert.equal(render().filter(x=>x.props?.className==='nap').length,0,'no band through all rows');assert.ok(bars('T-8').includes('Paused · 1 h'));assert.ok(bars('T-9').includes('Reviewer · 1 h 30 min'));assert.match(JSON.stringify(render().find(x=>x.props?.className==='legend')),/All work paused.*?–/)
    // Before it: all work was paused, and the session went on a few seconds later
    const was=halted.runs[1].waits;halted.runs[1].waits=[{at:at(60)+2000,end:at(30)+20000,why:'rest'}];halted.runs[1].rested=false;db.rests=[{from:at(60),to:at(30)}];fresh();click('timeline');assert.equal(render().filter(x=>x.props?.className==='nap').length,1);assert.ok(!bars('T-8').some(x=>/^Paused/.test(x||'')));halted.runs[1].waits=was;halted.runs[1].rested=true;delete db.rests;db.projects[0].objectives.pop()
  }
  // Tests, other long commands and the wait for a turn to test, inside the steps. Each moment counts once
  {
    const cut=obj('8',{state:'verification',index:2,runs:[run(0,100,40,{passed:true,waits:[{at:at(70),end:at(65)}]}),run(1,40,20,{passed:true})],history:[{state:'running',at:at(100)},{state:'verification',at:at(20)}]})
    const times={ready:true,sessions:{t0100:[[at(95),at(85),0,'Run unit tests'],[at(90),at(80),0],[at(82),at(76),2,'Build'],[at(75),at(60),1],[at(45),null,0,'Full suite']],t140:[[at(39),at(38.99),1]]}}
    db.projects.splice(0,9,{id:'t',name:'Time',objectives:[cut]});fresh();window.dshWorkstreams.set('testing',times);click('timeline')
    const seen=bars('T-8').filter(x=>/:|waits to test/.test(x));assert.deepEqual(seen,['Engineer: Run unit tests · 15 min','Engineer: Full suite · 5 min','Engineer: Build · 4 min','Engineer waits to test · 5 min','Engineer waits to test · 5 min'])
    assert.deepEqual(render().filter(x=>/^bar\b/.test(x.props?.className||'')&&/filled/.test(x.props.className)).map(x=>x.children.find(y=>typeof y==='string')),['Engineer'],'its label makes room')
    assert.match(JSON.stringify(render()).replaceAll('\u00a0',' '),/"Work 1 h 5 min \(20 min testing\) · waited 35 min"/);const legend=JSON.stringify(render().find(x=>x.props?.className==='legend'));for(const x of [/Testing.*?20 min/,/Other long commands.*?4 min/,/Waiting to test.*?10 min/,/Building.*?21 min/])assert.match(legend,x)
    assert.match(JSON.stringify(render().find(x=>x.props?.className==='longest')),/Longest tests and commands.*T-8 · Engineer: Run unit tests/)
    fresh();window.dshWorkstreams.set('testing',{ready:false,sessions:{}});click('timeline');assert.match(JSON.stringify(render()),/Reading the test times of earlier sessions/);assert.ok(!bars('T-8').some(x=>/:/.test(x)))
  }
  db.projects.splice(0,9,{id:'t',name:'Time',objectives:[]});fresh();click('timeline');assert.match(JSON.stringify(render()),/Nothing to show yet/)
  db.projects.splice(0,9,...was);fresh()
}
{
  // Review evidence is shown as a list, not as JSON, and reviewers can be compared
  const was=db.projects.splice(0,9),v={commit:'abcdef123456',tests:[{name:'unit',result:'pass',detail:'42'},{name:'smoke',result:'fail',detail:''}],findings:[{severity:'idea',title:'Rename it',where:'',detail:''},{severity:'must',title:'No brakes',where:'a.js:1',detail:'<b>x</b>'}]}
  const run=(sid,more)=>({sid,role:'QA',index:1,selection,at:1,endedAt:600001,quota:[50,48],target:'abcdef1234567890',...more}),o={id:'e',key:'EV-1',goal:'Evidence',state:'accepted',index:2,live:null,history:[{state:'accepted',at:1}],items:[{role:'Engineer',task:'T',mandate:'M',selection},{role:'QA',task:'T',mandate:'M',scope:'read only',selection}],
    runs:[run('a',{reply:'plain\nWORK_DONE'}),run('b',{review:v,reply:'Short text\n```review\n{"commit":"abcdef123456"}\n```\nCHANGES_NEEDED'})]}
  const p={id:'ev',name:'Evidence',cwd:'X',brief:'',objectives:[o],memory:{}};db.projects.push(p);fresh();click('project');item('Evidence')
  const all=()=>JSON.stringify(render()),chips=()=>render().filter(x=>x.props?.className==='proofChip').map(x=>x.children[0])
  assert.deepEqual(chips().slice(0,4),['Checked abcdef1234','1 passed, 1 failed','1 to fix','Must fix']);assert.ok(render().filter(x=>/prose/.test(x.props?.className||'')).every(x=>!/"commit|`/.test(text(x))));assert.match(all(),/did not use the fixed form/);assert.match(all(),/<b>x<\/b>/)
  v.commit='999999999';assert.match(chips()[0],/another version/);v.commit='abcdef123456'
  fresh();click('teams');click('Role statistics');const rows=render().filter(x=>x.type==='tr').map(text).filter(x=>x.startsWith('sample'));assert.equal(rows.length,1);assert.match(rows[0],/1 in the fixed form/);assert.match(rows[0],/1 \(50%\)1\.01\.02\.0/)
  // Research at the start is not a review, and a team shows the effort of each role
  {
    const deep={...selection,reasoningEffort:'high'},study={...project.objectives[0],id:'study',state:'accepted',live:null,items:[{role:'Researcher',scope:'read only',task:'T',mandate:'M',selection:deep},{role:'Engineer',scope:'workspace edits',task:'T',mandate:'M',selection}],index:2,runs:[{sid:'st',role:'Researcher',index:0,selection:deep,at:1,endedAt:2,reply:'Found\nWORK_DONE',passed:true}]}
    db.projects[0].objectives.push(study);fresh();click('teams');click('Role statistics');assert.equal(render().filter(x=>x.type==='tr').map(text).filter(x=>x.startsWith('sample · high')).length,0);db.projects[0].objectives.pop()
    db.presets.push({id:'x',name:'Deep',roles:[{role:'Architect',mandate:'M',scope:'read only',selection:deep}]});fresh();click('teams');{const all=render();assert.ok(all.some(x=>x.props?.className==='using'&&/high/.test(JSON.stringify(x))&&/Read only/.test(JSON.stringify(x))))};db.presets.pop();fresh()
  }
  // Quota kept for reviews, per subscription and per model
  const sent=[],old=global.fetch;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>db}}
  state[1]=[{...selection,left:60,efforts:[],account:'local',plan:'My plan'},{provider:'free',model:'open',left:null,efforts:[],account:'free',plan:'free'}];db.reserves={'local/sample':20};fresh();click('quota')
  assert.ok(render().some(x=>x.props?.['aria-label']==='Keep for reviews: My plan'));assert.equal(render().find(x=>x.props?.['aria-label']==='Keep for reviews: sample').props.value,'20');assert.ok(!render().some(x=>x.props?.['aria-label']==='Keep for reviews: free'));assert.match(all(),/No quota data/)
  delete db.reserves;await render().find(x=>x.props?.['aria-label']==='Keep more for reviews on one model').props.onChange({target:{value:'local/sample'}});assert.deepEqual(sent.find(x=>x.op==='settings').reserve,{key:'local/sample',keep:20})
  {// Requesting a plan opens the new item
    const was=global.fetch;global.fetch=async(_,q)=>{const a=JSON.parse(q.body);const copy=structuredClone(db);if(a.op==='plan')copy.projects.find(x=>x.id===a.project).objectives.push({...o,id:'fresh',key:'EV-2',goal:a.goal,state:'queued',index:-1,items:[],runs:[]});return {ok:true,json:async()=>copy}}
    fresh();click('project');compose();control('What should change? Describe the result you want.').props.onChange({target:{value:'Fly'}});control('Select model').props.onChange({target:{value:'0'}});await render().find(x=>x.children[0]==='Request plan').props.onClick();settle();assert.equal(text(render().find(x=>x.props?.className==='headline').children[0]),'Fly');state[0]=db;global.fetch=was
  }
  {// Default models for planning: chosen in the settings, preset in every form for a new plan
    const was=global.fetch,sent=[];let copy=db;global.fetch=async(_,q)=>{const a=JSON.parse(q.body);sent.push(a);if(a.op==='settings'){copy=structuredClone(db);if(a.checker)copy.checker=a.checker;if(a.planner)copy.planner=a.planner}return {ok:true,json:async()=>a.op==='supply'?{source:'tool',unmetered:false,providers:['local']}:copy}}
    fresh();theme('Models');await control('Default plan reviewer').props.onChange({target:{value:'0'}});assert.deepEqual(sent.find(x=>x.op==='settings').checker,{provider:'local',model:'sample'});await control('Integrator').props.onChange({target:{value:'0'}});assert.deepEqual(sent.findLast(x=>x.op==='settings').merger,{provider:'local',model:'sample'});for(const [name,k] of [['Adviser','adviser'],['Gap checker','sifter']]){await control(name).props.onChange({target:{value:'0'}});assert.deepEqual(sent.findLast(x=>x.op==='settings')[k],{provider:'local',model:'sample'})}
    db.checker={provider:'local',model:'sample'};db.planner={provider:'free',model:'open'};state[0]=db
    const others=db.projects.map(p=>p.objectives);fresh();click('project');compose();assert.equal(control('Plan reviewer').props.value,0);assert.equal(control('Select model').props.value,1)
    control('Plan reviewer').props.onChange({target:{value:''}});assert.equal(control('Plan reviewer').props.value,'','None for this plan');control('What should change? Describe the result you want.').props.onChange({target:{value:'Swim'}});await render().find(x=>x.children[0]==='Request plan').props.onClick()
    const plan=sent.find(x=>x.op==='plan');assert.deepEqual([plan.checker,plan.selection.model],[null,'open']);delete db.checker;delete db.planner;state[0]=db;db.projects.forEach((p,i)=>{p.objectives=others[i]});global.fetch=was;fresh()
  }
  {// What models may do: used ones first, a dash where a model cannot do it, one switch at a time
    const was=global.fetch,sent=[],can=(model,x={})=>({model,context:250000,see:true,hear:false,on:{use:true,see:true,hear:true},...x}),able=[{provider:'local',models:[can('spare'),can('sample',{hear:true,on:{use:false,see:true,hear:false},used:{roles:2,steps:1,plans:true}})]},{provider:'other',models:[can('big',{context:1050000,see:null})]}]
    global.fetch=async(_,q)=>{const a=JSON.parse(q.body);sent.push(a);return {ok:true,json:async()=>db}}
    fresh();window.dshWorkstreams.set('supply',{source:'tool',unmetered:false,providers:['local','other'],sound:{known:true,tool:'video_read'},able});theme('Models');const all=()=>JSON.stringify(render()),box=name=>render().find(x=>x.props?.['aria-label']===name);assert.match(all(),/Still used by /);assert.match(all(),/2 roles, 1 open step and your default models/)
    assert.equal(box('Sound: sample (local)').props.checked,false);assert.equal(box('Use it: spare (local)'),undefined);assert.match(all(),/None is used in your teams/)
    await box('Sound: sample (local)').props.onChange({target:{checked:true}});assert.deepEqual(sent.findLast(x=>x.op==='settings').able,{provider:'local',model:'sample',kind:'hear',on:true})
    render().find(x=>x.children[0]==='Show all 2').props.onClick();assert.ok(box('Pictures: spare (local)'));assert.equal(box('Sound: spare (local)'),undefined);global.fetch=was;fresh()
  }
  // The tour: offered on an empty board, goes on when a step is done, and ends for good
  db.projects.length=0;db.rev=1;state[1]=[{...selection,left:60,efforts:[]}];fresh()
  global.fetch=async(_,q)=>{const a=JSON.parse(q.body);if(a.op==='tour')db.tour={step:a.step,base:a.base};return {ok:true,json:async()=>db}}
  const press=async label=>{click(label);state.length=2}
  const tour=()=>render().find(x=>x.props?.className==='tour'),heading=()=>{const l=render(),i=l.findIndex(x=>x.props?.className==='tour');return i<0?undefined:l.slice(i).find(x=>x.type==='h2').children[0]}
  assert.equal(heading(),'Welcome to Workstreams');press('Next');assert.match(heading(),/where the work happens/);assert.ok(render().some(x=>x.props?.['data-tour']==='home'),'the control it points at is on the page');press('Next')
  assert.equal(heading(),'Add your project');assert.ok(render().some(x=>x.props?.['data-tour']==='add'));assert.ok(render().some(x=>x.children[0]==='Skip this step'));db.projects.push(p);state.length=2;assert.ok(render().some(x=>x.children[0]==='✓ Done'));press('Next')
  const marks=()=>render().map(x=>x.props?.['data-tour']).filter(Boolean),seen=[];for(let i=0;i<20&&tour();i++){seen.push(heading());const next=render().find(x=>['Next','Skip this step','Finish'].includes(x.children[0]));if(/planner may read/.test(heading()))assert.ok(marks().includes('memory'));if(/team/.test(heading()))assert.ok(marks().includes('starter'));if(/Describe/.test(heading()))assert.ok(marks().includes('compose'));if(/run by itself/.test(heading()))assert.ok(marks().includes('auto'));if(/Follow/.test(heading()))assert.ok(marks().includes('lanes'));next.props.onClick();state.length=2}
  assert.equal(seen.length,9);assert.equal(tour(),undefined);db.projects.length=0;state.length=2;assert.equal(tour(),undefined,'does not come back by itself');assert.ok(!render().some(x=>x.children?.[0]==='Take the tour'&&x.props?.className==='row barGo'));click('settings');state.length=2;render().find(x=>x.props?.role==='tab'&&x.children[0]==='Updates').props.onClick();state.length=2;render().find(x=>x.children?.[0]==='Take the tour').props.onClick();state.length=2;assert.equal(heading(),'Welcome to Workstreams');click('Hide');assert.equal(tour(),undefined);assert.ok(render().some(x=>x.props?.className==='tourPill'));click('Tour · 1 of 12');click('End tour');assert.equal(tour(),undefined)
  db.denied={path:'W:\\Trees',fix:'icacls "W:\\Trees" /grant "me:(OI)(CI)F"'};assert.match(all(),/full control of this folder/);assert.match(all(),/icacls/);delete db.denied
  delete db.rev;delete db.tour;global.fetch=old;db.projects.push(...was);state[1]=[{...selection,left:60,efforts:[]}];fresh()
}
console.log('PASS evidence, reviewer comparison, kept quota and tour')
{
  // Other computers: their cards, what runs there, where a project may run, and a session there cannot be opened here.
  const words=()=>{const say=x=>typeof x==='string'||typeof x==='number'?String(x):Array.isArray(x)?x.map(say).join(' '):x?.children?say(x.children):'';return say(render().filter(x=>['p','small','strong','span','aside','li','h3','h4','button','label'].includes(x.type)))},was=state[0].machines
  fresh();click('machines');assert.match(words(),/\+ Add a computer/);assert.match(words(),/What each one needs/);assert.doesNotMatch(words(),/Runs on/)
  state[0].machines=[{id:'m1',name:'Laptop',limit:2,tags:['fast'],facts:{system:'linux',cpu:'Ryzen 7',threads:16,memory:31,gpus:[{name:'RTX 4070',memory:8}]}},{id:'m2',name:'Tower',limit:1,facts:{system:'macos',threads:8,memory:16}}]
  const pid=state[0].projects[0].id;state[0].hosts={fit:{[pid]:{'':{},m1:{missing:[{need:'godot 4.8',label:'Godot 4.8',able:true}]},m2:{no:'never'}}},needs:{[pid]:{list:[{need:'godot 4.8',label:'Godot 4.8'}],hints:[{need:'python',label:'Python',why:'There are 7 Python scripts'}],more:[{need:'vulkan sdk',label:'Vulkan SDK',why:'Shaders are built with it.',on:['m1']}]}},waits:[{project:pid,keys:['A-1'],count:2,machines:['m1'],missing:['Godot 4.8']}],here:{name:'Desk',tags:[],facts:{tools:[]},jobs:[]},network:{port:47821,addresses:['100.64.0.1'],trouble:''},list:[{id:'m1',on:true,tools:true,jobs:[]},{id:'m2',on:false,gone:Date.now()-120000}]}
  const o=state[0].projects[0].objectives[0],old=[o.live,o.away];o.live={sid:'x',host:'m1',role:'Engineer',selection:{provider:'a',model:'opus'},at:Date.now()};o.away=Date.now()-240000
  const sent=[],before=global.fetch;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>state[0]}}
  const press=(cls,name)=>{const x=render().find(x=>x.type==='button'&&(x.props?.className??'').includes(cls)&&JSON.stringify(x.children).includes(name));assert.ok(x,name);x.props.onClick()}
  assert.match(words(),/Linux · 31 GB · RTX 4070/);assert.match(words(),/No contact for 2 min/);assert.match(words(),/2 steps of .+ wait, although Laptop is free/);assert.match(words(),/stands still: no contact with Laptop|1 of 2/);assert.match(words(),/Runs on 1 of 3/);assert.match(words(),/1 question/)
  // The list of live sessions names the computer of the current step, and only when there is more than one
  // Tests before this one left copies with the same id, which a real board never has.
  {const ids=new Set();for(const p of state[0].projects)for(const x of p.objectives){if(ids.has(p.id+x.id))x.id+=' copy '+ids.size;ids.add(p.id+x.id)}}
  // Two sessions of one objective: each is counted and has its own line, with its own state and computer.
  {const keep=[o.live,o.dry,o.testing,o.input,o.runs,o.open,o.state],a={...o.live,sid:'beside-a',role:'QA',host:undefined},b={...o.live,sid:'beside-b',role:'Laptop tester',host:'m1'},number=()=>render().find(x=>x.props?.key==='Live sessions'&&x.type==='button').children.at(-1).children[0];fresh();click('board');delete o.input;delete o.dry;delete o.open;o.state='running';const one=number();o.lives=[a,b];o.each=[{live:a,testing:'command'},{live:b}];o.runs=[...o.runs,a,b];state[0]={...state[0]};assert.equal(number(),one+1);fresh();click('activity');const seen=JSON.stringify(render());assert.ok(seen.includes('QA')&&seen.includes('Laptop tester')&&seen.includes('Waiting for its command'));o.each=[{live:a},{live:b,input:true}];state[0]={...state[0]};click('board');assert.equal(number(),one,'one of them asks');delete o.lives;delete o.each;[o.live,o.dry,o.testing,o.input,o.runs,o.open,o.state]=keep;for(const k of ['dry','testing','input','open'])if(o[k]===undefined)delete o[k];state[0]={...state[0]}}
  // With sessions on other computers, all rows get the same width for the last column.
  {const page=()=>render().find(x=>/^journal/.test(x.props?.className||'')).props.className;const list=state[0].projects.flatMap(p=>p.objectives.flatMap(x=>x.runs)),r=list[0],hosts=list.map(x=>x.host),look=()=>{state[0]={...state[0]};fresh();click('activity');return page()};for(const x of list)delete x.host;assert.equal(look(),'journal banded');r.host='m1';assert.equal(look(),'journal banded hosted');{const rows=render().filter(x=>x.props?.className==='day').map(x=>x.children.flat().filter(x=>/^entry/.test(x?.props?.className||''))).find(x=>x.length)??[];assert.ok(rows.length);rows.forEach((x,i)=>assert.equal(/ band1$/.test(x.props.className),i%2===1))}list.forEach((x,i)=>{if(hosts[i])x.host=hosts[i];else delete x.host});state[0]={...state[0]};fresh()}
  {click('board');const tile=()=>render().find(x=>x.props?.key==='Live sessions'&&x.type==='button'),on=()=>render().filter(x=>/^onHost/.test(x.props?.className)).map(x=>x.children[0]);tile().props.onClick();assert.equal(on().filter(x=>x==='Laptop').length,1);assert.ok(render().some(x=>x.props?.className==='onFar'&&x.children[0]==='on Laptop'),'its card says it in the same colour');const host=o.live.host;delete o.live.host;assert.ok(on().length&&on().every(x=>x==='This PC'));o.live.host=host;const all=state[0].machines;state[0].machines=[];assert.equal(on().length,0);state[0].machines=all;tile().props.onClick();click('machines')}
  // Lost for good: three steps with one click, each with what the one before answered
  {const p=state[0].projects[0],o=p.objectives.find(o=>o.live?.host==='m1')??p.objectives.find(o=>o.live),host=o.live.host,on=state[0].hosts.list[0].on,plain=global.fetch;o.live.host='m1';o.away=1;state[0].hosts.list[0].on=false;let k=40;global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));const v=JSON.parse(JSON.stringify(state[0]));v.projects[0].objectives.find(x=>x.id===o.id).rev=++k;return {ok:true,json:async()=>v}}
    press('','Go on elsewhere');assert.match(words(),/is left out/);const was=state[0];press('danger','Leave that out');await new Promise(r=>setTimeout(r,50));state[0]=was;assert.deepEqual(sent.splice(0).map(x=>[x.op,x.orev]),[['cancel',o.rev??0],['machineRelease',41],['resume',42]]);global.fetch=plain;o.live.host=host;delete o.away;state[0].hosts.list[0].on=on}
  // Sessions and full test runs at once, on each computer. An older version there cannot take the second number
  {const l=state[0].hosts.list[0],num=x=>render().find(y=>y.type==='input'&&y.props['aria-label']===x),set=(x,v)=>{num(x).props.onChange({target:{value:String(v)}});num(x).props.onBlur()};press('fRow','Laptop');assert.match(words(),/until Workstreams is updated on Laptop/);assert.ok(!num('Full test runs at once on Laptop'));press('fRow','Laptop')
    l.suites=1;press('fRow','Laptop');sent.length=0;set('Full test runs at once on Laptop',2);assert.deepEqual([sent[0].op,sent[0].id,sent[0].suites],['machineEdit','m1',2]);press('fRow','Laptop');delete l.suites
    press('fRow','Desk');sent.length=0;set('Full test runs at once on Desk',3);assert.deepEqual([sent[0].op,sent[0].suites],['settings',3]);assert.ok(num('Sessions at once on Desk'));press('fRow','Desk');sent.length=0}
  // Paused sessions take no place and stand apart
  {const o=state[0].projects[0].objectives.find(o=>o.live?.host==='m1'),was=[o.live.rested,o.still,o.away];assert.match(words(),/1 of 2/);o.live.rested=true;o.still=1;delete o.away;assert.match(words(),/0 of 2/);assert.match(words(),/1 paused/);press('fRow','Laptop');assert.match(words(),/Paused, takes no place/);press('fRow','Laptop');[o.live.rested,o.still,o.away]=was}
  // The drive of the worktrees, and when it gets tight. An older version does not say how large it is
  {const m=state[0].hosts.list[0],was=m.facts,f=was??state[0].machines[0].facts,look=(disk,space)=>{m.facts={...f,disk,...(space?{space}:{})};const x=render().find(x=>/^fDisk/.test(x.props?.className)&&JSON.stringify(x).includes(' free'));return [x.props.className,JSON.stringify(x.children)]}
    assert.match(look(1620,1863)[1],/"width":"13\.0\d+%".*1\.6 TB free/);assert.deepEqual([look(500,1000)[0],look(50,1000)[0],look(12,1000)[0]],['fDisk','fDisk low','fDisk bad']);assert.doesNotMatch(look(400)[1],/width/);if(was)m.facts=was;else delete m.facts}
  // A tool that is being installed has one row, also while it is still missing
  {const m=state[0].hosts.list[0],row=()=>words().split('Missing for your projects')[1]??'',tags=()=>render().filter(x=>x.props?.className==='fShort').map(x=>x.children[0]);assert.deepEqual(tags(),['Godot 4.8 missing'],'the closed line says it too');press('fRow','Laptop');assert.equal(render().filter(x=>x.props?.className==='fLack').length,1);m.jobs=[{need:'godot 4.8',state:'loading',part:40},{need:'python',state:'waiting'}];assert.match(row(),/Godot 4\.8.*is being downloaded · 40%/);const part=render().filter(x=>x.props?.className==='fIn');assert.equal(JSON.stringify(part[0]).split('is being downloaded').length,2);assert.match(words(),/Being installed.*python.*waits for the one before it/i);m.jobs=[];press('fRow','Laptop')}
  // One that failed is told with its name and the reason, also in the version that all computers agreed on
  {const m=state[0].hosts.list[0];m.jobs=[{need:'python =3.14.11 +numpy==2.5.1',state:'failed',why:'The download was interrupted'},{need:'godot =4.8 .net',state:'failed',why:'No space'}];{const was=m.jobs;m.jobs=[{need:'python =3.14.10 +numpy==2.2.6',state:'failed',there:true,unfit:true,why:'numpy 2.2.6 is not made for it'}];assert.match(words(),/The packages of Python 3\.14\.10 are missing on Laptop.*not made for it\./);await render().find(x=>x.type==='button'&&x.children?.[0]==='Find versions that fit').props.onClick();assert.deepEqual(sent.slice(-2).map(x=>[x.op,x.forget]),[['machineTools','python =3.14.10 +numpy==2.2.6'],['machineKit',undefined]]);m.jobs=was}assert.match(words(),/Python 3\.14\.11 could not be installed on Laptop.*The download was interrupted\..*Godot 4\.8 \(\.NET\) could not be installed/);m.jobs=[{need:'blender =5.3.1',state:'loading',part:10}];press('fRow','Laptop');assert.match(words(),/Blender 5\.3\.1.*is being downloaded · 10%/);press('fRow','Laptop');m.jobs=[]}
  press('fRow','Laptop');assert.match(words(),/Linux · Ryzen 7 · 16 threads · 31 GB memory · RTX 4070 8 GB/);assert.match(words(),/Engineer\s+·\s+opus/);assert.match(words(),/Missing for your projects\s+Godot 4\.8/);assert.match(words(),/All my projects/);press('','Install');assert.deepEqual([sent.at(-1).op,sent.at(-1).id],['machineTools','m1']);{const x=render().filter(x=>x.type==='button'&&x.children[0]==='Check again');assert.equal(x.length,1);await x[0].props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).id,sent.at(-1).look],['machineTools','m1',true])}press('fRow','Laptop')
  render().find(x=>x.props?.className==='fRow'&&x.children[0]?.children?.[0]===state[0].projects[0].name).props.onClick();assert.match(words(),/Can run it\s+Desk/);assert.match(words(),/Godot 4\.8 is missing\s+Laptop/);assert.match(words(),/Not here\s+You decided this\.\s+Tower/);assert.match(words(),/Needed too\?/);assert.match(words(),/Also needed.*stop nothing.*Vulkan SDK\s+Shaders are built with it\. In the folder for tools on Laptop\./);render().find(x=>x.props?.['aria-label']==='Vulkan SDK is not needed').props.onClick();assert.deepEqual(sent.at(-1).no,['vulkan sdk']);
  {// Recipes: what cannot be installed yet is offered, and the owner sees what a recipe would do before it does it
    const was=state[0].hosts,part={system:'windows',files:['https://a.example/x.exe'],script:'run x.exe'},kit={at:'T',rows:[{need:'melt 1',label:'Melt 1',tool:'melt',able:true,made:true,follows:true,want:'1.2.0',projects:[pid],on:[{id:'',version:'1.2.0',own:true,same:true}]}],others:[{name:'forge',version:'2',about:'Forges',on:['']}],recipes:[{tool:'melt',name:'Melt',version:'1.2.0'}],idle:[]}
    state[0].hosts={...was,kit};fresh();click('machines');const press=(label)=>render().find(x=>x.type==='button'&&x.children?.[0]===label).props.onClick();assert.match(words(),/2 tools cannot be installed from here yet/);assert.ok(render().find(x=>x.type==='button'&&x.children?.[0]==='Make the selected tools installable').props.disabled)
    press('Select all of them');await press('Make the selected tools installable');assert.deepEqual([sent.at(-1).op,sent.at(-1).items],['recipes',['forge','vulkan sdk']]);render().find(x=>x.props?.['aria-label']==='Melt 1: pinned or latest').props.onChange({target:{value:'latest'}});assert.deepEqual([sent.at(-1).op,sent.at(-1).need,sent.at(-1).latest],['machineKit','melt 1',true])
    render().find(x=>x.props?.['aria-label']==='Another version of Melt 1').props.onClick();render().find(x=>x.type==='input'&&x.props?.['aria-label']==='Another version of Melt 1').props.onChange({target:{value:'2.0'}});await press('Add');assert.deepEqual([sent.at(-1).op,sent.at(-1).need,sent.at(-1).version],['machineVersion','melt 1','2.0']);kit.rows[0].several=true;state[0]={...state[0]};render().find(x=>x.props?.['aria-label']==='Remove Melt 1').props.onClick();assert.equal(sent.at(-1).off,true)
    kit.recipes.push({tool:'forge',name:'Forge',next:{need:'forge',state:'ask',version:'2.1',from:['a.example'],parts:[part]}});state[0]={...state[0],hosts:{...was,kit}};fresh();click('machines');assert.match(words(),/May Forge\s+2\.1\s+be installed like this.*Loaded from a\.example.*with your rights/s);assert.ok(render().some(x=>x.type==='pre'&&x.children[0]==='run x.exe'));await press('Allow and try it');assert.deepEqual([sent.at(-1).op,sent.at(-1).tool,sent.at(-1).yes],['machineRecipe','forge',true])
    Object.assign(kit.recipes[1].next,{state:'failed',why:'No licence'});state[0]={...state[0]};assert.match(words(),/The recipe did not work\s+No licence/);await press('Put away');assert.equal(sent.at(-1).yes,undefined);state[0]={...state[0],making:[{id:'j',sid:'s',state:'writing',round:1,items:[{need:'vulkan sdk'}]}]};assert.match(words(),/A session looks up how it is installed/);delete state[0].making;state[0].hosts=was;fresh();click('machines');render().find(x=>x.props?.className==='fRow'&&x.children[0]?.children?.[0]===state[0].projects[0].name).props.onClick()
  }press('','Yes');assert.deepEqual(sent.at(-1).add,['python'])
  press('fChip','Laptop');press('','Never run');assert.deepEqual([sent.at(-1).op,sent.at(-1).kind,sent.at(-1).on],['machineRule','never',['m1']]);state[0].projects[0].rules=[{id:'r',role:'QA',kind:'only',on:['m2'],at:1},{id:'s',kind:'never',on:['','m1'],at:1}];state[0].rev=(state[0].rev??0)+1;assert.match(words(),/QA only on Tower/);assert.match(words(),/Never on Desk and Laptop/)
  // Roles: only those with an exception are listed, and a project that differs is marked on both sides
  {const redo=()=>{state[0].rev++},part=()=>words().split(/go(?:es)? before\./)[1].split('A step goes to any free')[0];assert.doesNotMatch(part(),/QA/,'nothing is listed that has no exception');state[0].rules=[{id:'g',role:'QA',kind:'only',on:[''],at:1}];redo();assert.match(part(),/QA\s+only on Desk.*: only on Tower\s+overrides/s);assert.match(words(),/QA only on Tower\s+overrides/)
    const x=render().find(x=>x.type==='button'&&x.props?.['aria-label']==='Remove: QA only on Desk');await x.props.onClick();assert.deepEqual([sent.at(-1).op,sent.at(-1).project,sent.at(-1).drop],['machineRule',undefined,'g'])
    state[0].projects[0].rules=[];delete state[0].rules;redo()}
  delete state[0].projects[0].rules;press('fRow',state[0].projects[0].name);global.fetch=before
  ;[o.live,o.away]=old;if(was)state[0].machines=was;else delete state[0].machines;delete state[0].hosts;fresh()
}
console.log('PASS other computers')
{// The mark calls only for what is neither solved nor seen
  const was=global.fetch,sent=[];global.fetch=async(_,q)=>{sent.push(JSON.parse(q.body));return {ok:true,json:async()=>({})}}
  const db=state[0],o=db.projects[0].objectives[0],x={check:'clean',project:db.projects[0].id,objective:o.id,at:Date.now(),expected:'No logs',happened:'Two logs',lost:'maybe'},all=()=>JSON.stringify(render())
  const look=found=>{state[0]={...state[0],audit:{found}};fresh();click('audit')}
  look([]);assert.ok(!render().some(x=>x.props?.className==='count amber'));assert.match(all(),/first look starts/)
  look([{...x,id:'a'},{...x,id:'b',gone:1,happened:'Gone log'},{...x,id:'c',seen:1,happened:'Seen log'},{...x,id:'d',objective:'nobody'}]);assert.match(all(),/Two logs/);assert.match(all(),/Something may be missing/);assert.match(all(),/Solved/)
  const button=name=>render().find(x=>x.type==='button'&&x.children[0]===name).props.onClick();button('Seen');button('Show again');await new Promise(r=>setTimeout(r));assert.deepEqual(sent.filter(x=>x.op==='auditSeen').map(x=>[x.ids,x.on]),[[['a'],undefined],[['c'],false]])
  global.fetch=was;delete state[0].audit;fresh()
}
console.log('PASS dashboard lanes, timeline, typed project removal, session navigation, quota, activity, dependency detail and team editor')

// A class whose buttons are all laid out freely must belong to one place only. In 0.14.0 one was shared with the page of an objective.
{const code=(await import('node:fs')).readFileSync(new URL('../src/client.js',import.meta.url),'utf8');for(const [,name] of code.matchAll(/\.([\w-]+) button\{[^}]*position:absolute/g))assert.equal([...code.matchAll(new RegExp("className:'(?:[^']* )?"+name+"(?: [^']*)?'",'g'))].length,1,name)}
