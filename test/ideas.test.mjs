// Ideas for saving tokens: what the session logs tell, what each check makes of it, and what the page shows and does.
import assert from 'node:assert/strict'
import {zstdCompressSync} from 'node:zlib'
import {mkdtempSync,mkdirSync,realpathSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scan} from '../src/quota/usage-scan.mjs'
import {ideas} from '../src/quota/ideas.js'
import {efficiency} from '../src/quota/efficiency.js'
import {engine} from '../src/engine/core.js'

const now=Date.now(),D=86400000,H=3600000,cwd='W:\\Fake\\Game',tree='W:\\Trees\\one',model='anthropic/m',prices={[model]:{rate:[4,20,.2,5],tiers:[],source:'test'}}
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-ideas-'))
try{
  // One session as DSH writes it: a start, a tool, a long wait, a wait for the owner, a summary
  const dir=join(temp,'sessions'),file=join(temp,'usage.json'),at=now-D,ev=(type,s,data)=>({type,time:at+s*1000,data}),said=(s,input,output,cacheReadTokens,cacheWriteTokens)=>ev('assistant/message',s,{message:{source:{provider:'anthropic',model:'m'}},usage:{inputTokens:input,outputTokens:output,cacheReadTokens,cacheWriteTokens}})
  const tools=[{name:'mcp__draw__a',description:'x'.repeat(400)},{name:'mcp__draw__b'},{name:'pwsh'}],catalog={kind:'skill-catalog',form:'catalog',entries:[{name:'one',description:'First'},{name:'two',description:'Second'}]}
  const log=[{type:'session',version:4,id:'a',createdAt:at,cwd:tree},ev('system/message',1,{message:{content:[{type:'text',text:'s'.repeat(100)}]}}),ev('user/message',1,{content:[{type:'text',text:'g'.repeat(1000)}],source:{kind:'user'}}),ev('user/message',1,{content:[{type:'text',text:'c'.repeat(300)}],source:catalog}),
    ev('request/header',2,{header:{tools},reason:'initial'}),ev('request/context',2,{contextWindow:1000000}),said(5,0,10,20000,30000),
    ev('tool/call',6,{callId:'1',name:'skill',arguments:'{"name":"one"}'}),ev('tool/result',7,{message:{source:{kind:'tool',callId:'1'}}}),said(10,0,10,50000,10000),
    ev('tool/call',11,{callId:'2',name:'pwsh',arguments:'{}'}),ev('tool/result',611,{message:{source:{kind:'tool',callId:'2'}}}),said(620,0,10,20000,45000),
    ev('tool/call',621,{callId:'3',name:'pwsh',arguments:'{}'}),ev('approval/asked',622,{callId:'3'}),ev('tool/result',1300,{message:{source:{kind:'tool',callId:'3'}}}),said(1310,0,10,20000,50000),
    ev('compaction/summary',1320,{provider:'anthropic',usage:{inputTokens:0,outputTokens:9000,cacheReadTokens:60000,cacheWriteTokens:10000}}),said(1330,0,10,20000,35000)]
  mkdirSync(join(dir,'g','a'),{recursive:true});writeFileSync(join(dir,'g','a','session.v4.jsonl.zstd'),Buffer.concat([log.slice(0,8),log.slice(8)].map(x=>zstdCompressSync(Buffer.from(x.map(e=>JSON.stringify(e)+'\n').join(''))))))
  await scan(dir,file,[{cwd,trees:[tree]}],{web:false});let db=JSON.parse(readFileSync(file,'utf8'));const h=db.files['g/a'].habits
  assert.deepEqual([h.steps,h.start,h.window],[5,50000,1000000]);assert.deepEqual([h.sent[0],h.sent[2],h.sent[3]],[100,300,1300]);assert.equal(h.grown,20000)
  assert.deepEqual(h.waits,[1,40000,1,45000],'a command and a question to the owner are kept apart');assert.deepEqual(h.sums,[1,70000,55000,0,9000,60000,10000,35000])
  assert.deepEqual([h.used,h.loaded],[{skill:1,pwsh:2},{one:1}]);assert.deepEqual(Object.keys(db.lists[h.tools]),['mcp__draw__a','mcp__draw__b','pwsh']);assert.deepEqual(Object.keys(db.lists[h.skills]),['one','two'])
  // A summary costs, but is no step
  {const rows=Object.values(db.files['g/a'].rows);assert.equal(rows.reduce((n,x)=>n+x[4],0),5);assert.equal(rows.reduce((n,x)=>n+x[1],0),9050)}
  // Read on by a version without habits: read again as a whole
  db.files['g/a'].habits.at--;db.files['g/a'].habits.steps=99;db.files['g/a'].bytes--;writeFileSync(file,JSON.stringify(db));await scan(dir,file,[{cwd,trees:[tree]}],{web:false});db=JSON.parse(readFileSync(file,'utf8'));assert.equal(db.files['g/a'].habits.steps,5)
  // An index from before is read again once, for the board only
  delete db.habits;for(const s of Object.values(db.files))delete s.habits;db.roots={'w:\\fake\\game':[tree.toLowerCase()]};writeFileSync(file,JSON.stringify(db));assert.equal(await scan(dir,file,[{cwd,trees:[tree]}],{web:false}),1);assert.equal(await scan(dir,file,[{cwd,trees:[tree]}],{web:false}),0)
  db=JSON.parse(readFileSync(file,'utf8'));assert.equal(db.files['g/a'].habits.steps,5)

  // Many sessions with the same habits
  const names=(n,name,size)=>Object.fromEntries(Array.from({length:n},(_,i)=>[name+i,size])),lists={many:{...names(30,'mcp__draw__',4000),pwsh:9000,read:3000},few:{pwsh:9000,read:3000},all:{used:300,...names(200,'s',330)},one:{used:300}}
  const usage={files:{},prices,lists},board={projects:[{id:'g',cwd,objectives:[{id:'o',items:[],runs:[]}]}],tweaks:[]},runs=board.projects[0].objectives[0].runs
  function add(n,from,{tools='many',skills='all',limit=200000,steps=60,wait=2}={}){
    for(let i=0;i<n;i++){
      const sid='s'+runs.length,start=100000,sums=limit?8:0,rows=[steps*4,steps*600,steps*120000,sums*150000+steps*5000,steps+sums];runs.push({sid,role:'Engineer',at:from+i,endedAt:from+H})
      usage.files['g/'+sid]={created:from+i,cwd:tree,rows:{[['2026-01-01',model,1,tree].join('|')]:rows},habits:{steps,start,sent:[10000,140000,66000,140000],grown:limit?sums*38000:steps*9000,sums:[sums,sums*limit,sums*162000,0,sums*9000,sums*68000,sums*57000,sums*99000],waits:[wait,wait*100000,0,0],used:{pwsh:9,read:2},loaded:{used:1},tools,skills,window:1000000}}
    }
  }
  const find=(more={})=>{const r=ideas({...usage},board,{model,now,...more});return Object.fromEntries(r.checks.map(x=>[x.id,x]))}
  assert.ok(Object.values(find()).every(x=>x.state==='early'),'nothing known yet')
  add(30,now-3*D);let c=find()
  assert.deepEqual([c.limit.state,c.limit.at,c.limit.often],['idea',200000,240]);assert.ok(c.limit.to>200000&&c.limit.to<=500000);assert.ok(c.limit.low<c.limit.high&&c.limit.high<.6)
  assert.equal(c.tools.state,'idea');assert.deepEqual(c.tools.groups.map(g=>[g.name,g.count]),[['draw',30]],'single tools are left alone');assert.ok(c.tools.tokens>30000&&c.tools.tokens<45000)
  assert.equal(c.skills.state,'idea');assert.equal(c.skills.names.length,200);assert.ok(!c.skills.names.includes('used'));assert.equal(c.waits.often,60)
  assert.deepEqual(Object.values(find({model:'anthropic/other'})).map(x=>x.state),Array(4).fill('early'));assert.equal(find({project:'none'}).limit.state,'early')
  // One that was used once is needed
  usage.files['g/s3'].habits.used.mcp__draw__7=1;assert.equal(find().tools.unused,0);delete usage.files['g/s3'].habits.used.mcp__draw__7
  // Also when another project or a helper used it
  usage.files['h/x']={created:now-D,rows:{},habits:{steps:1,used:{mcp__draw__7:1},loaded:{s5:1}}};assert.equal(find().tools.unused,0);assert.ok(!find().skills.names.includes('s5'));delete usage.files['h/x']
  // No limit that DSH refuses
  for(const s of Object.values(usage.files))s.habits.window=2000000;assert.ok(find().limit.to>=400000);for(const s of Object.values(usage.files))s.habits.window=1000000
  // Trimmed results make a session grow slower than its steps say. The real number of summaries counts
  {const high=find().limit.high;for(const s of Object.values(usage.files))s.habits.grown*=2;assert.ok(Math.abs(find().limit.high/high-1)<.01);for(const s of Object.values(usage.files))s.habits.grown/=2}
  // Nor one above what DSH keeps free: a tenth of the window, 32,768 tokens at least. The longest answer does not count
  for(const [window,most] of [[400000,360000],[300000,267232]]){for(const s of Object.values(usage.files))Object.assign(s.habits,{window,cap:128000});const {to}=find().limit;assert.ok(to>200000&&to<=most,window+': '+to)}
  for(const s of Object.values(usage.files)){s.habits.window=1000000;delete s.habits.cap}
  // Models that hold different amounts
  usage.files['g/s1'].habits.window=200000;assert.equal(find().limit.mixed,true);usage.files['g/s1'].habits.window=1000000;assert.equal(find().limit.mixed,undefined)
  // A price step just above the limit is not crossed
  prices[model].tiers=[[250000,8,40,.4,10]];assert.ok((find().limit.to??0)<=250000);prices[model].tiers=[]
  // After a change only what started since counts. Until it is enough, nothing is recommended
  board.tweaks=[{id:'t',at:now-2.5*D,text:'Shorter lists'}];for(const s of Object.values(usage.files))s.created-=D;for(const r of runs)r.at-=D;c=find();assert.ok(Object.values(c).every(x=>x.state==='early'));assert.equal(c.limit.steps,0)
  add(6,now-D/2,{tools:'few',skills:'one',limit:300000,wait:0});c=find();assert.notEqual(c.limit.state,'early');assert.deepEqual([c.tools.state,c.skills.state,c.waits.state],['fine','fine','fine'],'what was changed is no idea any more');assert.equal(c.tools.unused,0)
  // Enough steps, but too soon
  board.tweaks[0].at=now-D;c=find();assert.ok(c.limit.steps>=300&&c.limit.hours<48);assert.ok(Object.values(c).every(x=>x.state==='early'))
  // DSH as it comes summarises late. Then the advice goes the other way
  board.tweaks=[];usage.files={};runs.length=0;add(30,now-D,{limit:0,tools:'few',skills:'one',steps:80,wait:4});c=find();assert.equal(c.limit.state,'idea');assert.equal(c.limit.at,undefined);assert.ok(c.limit.to<=500000)
  // Something put away stays known, but as such
  board.passed={limit:5};assert.equal(find().limit.passed,5);delete board.passed

  // What the owner does with an idea
  const boardFile=join(temp,'board.json'),ctx={logger:{warn(){}},on:()=>()=>{},get(){},tools:{get(){}},llm:{listProviders:()=>[],listModels:async()=>[]},agents:{get(){},list:()=>[]}},app=engine(ctx,boardFile,join(temp,'trees'))
  await app.action({op:'pass',id:'tools'});assert.ok(app.db.passed.tools>0);await app.action({op:'pass',id:'tools',on:false});assert.deepEqual(app.db.passed,{});await assert.rejects(app.action({op:'pass',id:'other'}),/no such idea/)
  await app.action({op:'tweak',at:5,text:'Later',idea:'limit',hope:[.1,.2]});assert.deepEqual([app.db.tweaks[0].idea,app.db.tweaks[0].hope],['limit',[.1,.2]]);await app.action({op:'tweak',at:6,text:'Odd',idea:'limit',hope:['x']});assert.equal(app.db.tweaks[1].hope,undefined);app.close()

  // The page
  const state=[];let offset=0,Page,posted=[],copied='';const react={createElement:(type,props,...children)=>({type,props,children}),useEffect(){},useState(v){const i=offset++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}}
  global.fetch=async(_,o)=>{if(o?.body)posted.push(JSON.parse(o.body));return new Promise(()=>{})};Object.defineProperty(globalThis,'navigator',{value:{clipboard:{writeText:async x=>{copied=x}}},configurable:true})
  global.window={innerHeight:900,__ModuleLoader__:{load:x=>x.factory(()=>react).apply({locale:{bind:()=>k=>k,register(){}},effect(){},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{}})}};await import('../src/client.js');const kept=window.dshWorkstreams
  let buttons=new Map();const draw=()=>{offset=0;buttons=new Map();let out='';const words=x=>Array.isArray(x)?x.map(words).join(''):x==null||typeof x==='boolean'?'':typeof x==='object'?words(x.children):String(x);(function walk(x){if(Array.isArray(x))return x.forEach(walk);if(x==null||typeof x==='boolean')return;if(!x.type)return void(out+=x+' ');if(typeof x.type==='function')return walk(x.type(x.props));if(x.props?.hidden||x.type==='style')return;if(x.type==='button')buttons.set(words(x),[...(buttons.get(words(x))??[]),x.props]);x.children.forEach(walk)})(Page());return out}
  const show=(e,tweaks=[])=>{state.length=0;kept.clear();kept.set('board',{rev:1,limit:1,presets:[],roles:[],tweaks,projects:[{id:'g',key:'G',name:'Game',cwd,memory:{sources:[]},objectives:[]}]});kept.set('tab',{v:'costs',base:'""'});kept.set('costs part',{v:'efficiency',base:'"spent"'});kept.set('efficiency',e);return draw()}
  usage.files={};runs.length=0;add(30,now-3*D);const answer=()=>({...efficiency(usage,board,{now}),ideas:ideas({...usage},board,{model,now})}),e=answer();let out=show(e)
  assert.match(out,/Summarise sessions later, at/);assert.match(out,/Turn off 30 tools that no session uses/);assert.match(out,/draw \(30 tools/);assert.match(out,/Hide 200 skills that no session loads/);assert.match(out,/Hiding deletes nothing/);assert.match(out,/do not add up/);assert.equal(buttons.get('Try it').length,e.ideas.checks.filter(x=>x.state==='idea').length)
  // Try it: what to do, a task for a chat, and the change is noted with what was expected
  const first=[...e.ideas.checks].filter(x=>x.state==='idea').sort((a,b)=>b.high-a.high)[0];buttons.get('Try it')[0].onClick();out=draw();assert.match(out,/preset|plugins/);await buttons.get('Copy as a task for a chat')[0].onClick();assert.match(copied,/show me the change before you make it. Do not delete anything/);assert.match(copied,/^Please change my DeepSeek Harness settings/)
  posted=[];buttons.get('It is done, measure from now')[0].onClick();assert.deepEqual([posted[0].op,posted[0].idea],['tweak',first.id]);assert.deepEqual(posted[0].hope,[first.low,first.high])
  show(e);posted=[];buttons.get('Not for me')[0].onClick();assert.deepEqual([posted[0].op,posted[0].id],['pass',first.id])
  board.passed={[first.id]:5};out=show(answer());assert.match(out,/Put away by you/);assert.ok(buttons.get('Show again'));delete board.passed
  board.tweaks=[{id:'t',at:now-H,text:'Shorter lists',hope:[.17,.22]}];out=show(answer(),board.tweaks);assert.match(out,/Measuring since change 1: 1 of 48 hours, 0 of 300 steps/);assert.match(out,/Expected: 17 to 22% cheaper/);assert.equal(buttons.get('Try it'),undefined);assert.doesNotMatch(out,/Nothing to save/)
  // An answer from before the update has no ideas
  {const {ideas:_,...old}=e;assert.doesNotMatch(show(old),/Worked out from your own sessions/)}
}finally{rmSync(temp,{recursive:true,force:true})}
console.log('PASS ideas: habits in the logs, summaries, tools, skills and waits, after a change, late summaries, the page and its buttons')
