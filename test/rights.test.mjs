import assert from 'node:assert/strict'
import {engine} from '../src/engine/core.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {unchanged,preflight} from '../src/engine/isolation.js'

// A role with full access to the PC: only the owner gives it, and what uses it waits for him.
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},F='```'
const make=(role,scope,selection,more={})=>({role,mandate:'General '+role,scope,...(selection?{selection}:{}),...more})
const feature=[make('Engineer','workspace edits',claude,{task:'build'}),make('Reviewer','read only',gpt,{task:'review'})],pair={name:'Pair',roles:feature.map(({task,...x})=>x)}
const admin={name:'Admin',about:'Work outside the project',roles:[make('Installer','full access',claude),make('Reviewer','read only',gpt)]}
const root=realpathSync(tmpdir()),temp=mkdtempSync(join(root,'workstreams-rights-')),cwd=join(temp,'repo'),file=join(temp,'board.json'),trees=join(temp,'trees')
const left={anthropic:90,openai:90},soon=new Date(Date.now()+90*3600000).toISOString(),win=leftPct=>({window:'7d',leftPct,resetsAt:soon})
const sessions=new Map(),started=[];let app,n=0,fresh='workspace-write'
const S=id=>sessions.get(id),log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
const ctx={
  tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:Object.entries(left).map(([provider,x])=>({provider,measuredMinutesAgo:1,windows:[win(x)]}))})}:undefined},
  llm:{listProviders:()=>[{id:'anthropic'},{id:'openai'},{id:'paid'}],listModels:async p=>[{id:{anthropic:'opus',openai:'astra',paid:'pricey'}[p]}],resolveModelInfo:async()=>({})},get:()=>undefined,
  workspaceRegistry:{create:async()=>({id:'w'}),archiveSession:async()=>{}},
  workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
  agents:{get:id=>S(id)?{session:{id,header:{cwd}},model:{select(m){S(id).model=m}}}:undefined},
  permissionPresets:{resolve:name=>({sandbox:name,approval:name==='danger-full-access'?'never':'ask'}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode});log(S(s.id),'approval/policy',{policy:mode==='danger-full-access'?'never':'ask'})}},
  sessionController:{
    create:async()=>{const sessionId='s'+n++,s={cwd,mode:fresh,log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:fresh==='danger-full-access'?'never':'ask'});return {sessionId}},
    resolveAgent:async()=>({}),cancel:async()=>{},
    state:async({sessionId})=>({cursor:S(sessionId).log.length-1,running:!!S(sessionId).running,pendingInput:[],queue:[]}),
    prompt:async a=>{const s=S(a.sessionId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
    events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
    projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
    wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:{cursor:s.log.length-1,running:!!s.running,pendingInput:[],queue:[]},reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
  }}
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead
try{
  mkdirSync(cwd);const git=(at,...args)=>execFileSync('git',['-c','core.hooksPath=NUL',...args],{cwd:at,stdio:['ignore','pipe','pipe']}).toString().trim()
  git(cwd,'init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,x)
  writeFileSync(join(cwd,'a.txt'),'a\n');git(cwd,'add','-A');git(cwd,'commit','-qm','a')
  const open=()=>{app=engine(ctx,file,trees,{access:async()=>true})};open()
  const P=()=>app.db.projects[0],get=id=>P().objectives.find(x=>x.id===id),by=text=>P().objectives.find(x=>x.goal.startsWith(text))
  const act=(op,id,data={})=>app.action({op,project:P()?.id,id,prev:P()?.rev||0,orev:P()&&id?get(id).rev||0:0,...data})
  const ticks=async(k=5)=>{for(let i=0;i<k;i++){ahead+=31000;await app.tick()}}
  const turn=async(o,text)=>{const s=S(get(o).live.sid);log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});log(s,'turn/end',{reason:{kind:'completed'}});s.running=false;await ticks()}
  const last=()=>started.at(-1)[1],put=(o,f)=>writeFileSync(join(get(o).tree.cwd,f),f+'\n'),begin=async goal=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,'{}');await act('approve',id,{items:feature,preset:''});await ticks();return id}
  const roles=o=>get(o).items.map(x=>x.role+(x.round>1?x.round:'')),auto=x=>act('auto',null,{start:false,plans:false,teams:false,results:false,at:3,...x}),minute=async()=>{for(let i=0;i<3;i++){ahead+=31000;await app.tick()}},pass=async(o,f)=>{if(f)put(o,f);await turn(o,'Built\nWORK_DONE');await turn(o,'Good\nWORK_DONE')}
  await app.action({op:'project',name:'Racer',cwd});await app.action({op:'settings',limit:10,rounds:2});await app.action({op:'savePreset',...pair})

  await assert.rejects(app.action({op:'savePreset',name:'Odd',roles:[make('X','everything',claude)]}),/Invalid role scope/);await app.action({op:'savePreset',...admin});assert.equal(app.db.presets.find(x=>x.name==='Admin').roles[0].scope,'full access')

  // --- The session really gets it, is told what that means, and the reviewer after it does not
  await act('plan',null,{goal:'Install a tool',selection:claude});const a=by('Install a tool').id;await ticks();assert.equal(get(a).live.access.sandbox,'read-only');assert.match(last(),/"full access" can change anything/)
  await turn(a,JSON.stringify({team:'Admin',tasks:['install it','check it']}));assert.equal(get(a).items[0].scope,'full access');assert.match(get(a).note,/Full access to your PC: Installer\. Read what it has to do/)
  await act('approve',a,{items:get(a).items,preset:''});await ticks();const s=S(get(a).live.sid);assert.deepEqual([get(a).live.role,get(a).live.access,s.mode],['Installer',{sandbox:'danger-full-access',approval:'never'},'danger-full-access']);assert.match(last(),/no sandbox stops a mistake/);assert.match(last(),/List every change outside the worktree/)
  const r=get(a).live;unchanged(ctx,r);s.mode='workspace-write';assert.throws(()=>unchanged(ctx,r),/permissions of this session were changed/);s.mode='danger-full-access'
  put(a,'tool.txt');await turn(a,'Installed\nWORK_DONE');assert.deepEqual([get(a).live.role,get(a).live.access],['Reviewer',{sandbox:'read-only',approval:'ask'}]);assert.match(last(),/An earlier role had full access/)
  await turn(a,'Undo it\nCHANGES_NEEDED');assert.deepEqual([get(a).live.role,get(a).live.access.sandbox],['Installer','danger-full-access'],'a second round keeps what the owner gave');await turn(a,'Undone\nWORK_DONE');await turn(a,'Good\nWORK_DONE');assert.equal(get(a).state,'verification')
  const plain=await begin('Plain work');assert.equal(get(plain).live.access.sandbox,'workspace-write');assert.ok(!/full access to his PC/.test(last()))
  console.log('PASS a role with full access')

  // --- New chats in DSH start with full access: a session gives up what its role does not have, in one step, and nothing else is touched
  {
    fresh='danger-full-access';const wide={sandbox:fresh,approval:'never'},edits={sandbox:'workspace-write',approval:'ask'},reads={sandbox:'read-only',approval:'ask'},modes=s=>s.log.filter(e=>e.type==='sandbox/mode').map(e=>e.data.mode)
    await act('plan',null,{goal:'Wide default',selection:claude});const {id}=by('Wide default'),now=()=>[get(id).live?.role,get(id).live?.access,modes(S(get(id).live?.sid))];await ticks();assert.deepEqual(now(),['Orchestrator',reads,[fresh,'read-only']])
    await turn(id,JSON.stringify({team:'Pair',tasks:['a','b']}));await act('approve',id,{items:[...get(id).items,make('Installer','full access',claude,{task:'install'}),make('Helper',undefined,claude,{task:'help'})],preset:''});await ticks()
    assert.deepEqual(now(),['Engineer',edits,[fresh,'workspace-write']]);await turn(id,'Built\nWORK_DONE');assert.deepEqual(now(),['Reviewer',reads,[fresh,'read-only']]);await turn(id,'Good\nWORK_DONE')
    assert.deepEqual(now(),['Installer',wide,[fresh]],'its role has it');await turn(id,'Installed\nWORK_DONE');assert.deepEqual(now(),['Helper',edits,[fresh,'workspace-write']]);await act('cancel',id);await ticks()

    const {permissionPresets:presets,sessionController:api}=ctx,{resolve}=presets,start=async()=>S((await api.create()).sessionId),check=s=>preflight(ctx,[...sessions].find(x=>x[1]===s)[0],'workspace edits',cwd)
    const refused=async(s,why)=>{const {mode}=s,had=s.log.length;await assert.rejects(check(s),why);assert.deepEqual([s.mode,s.log.length],[mode,had],'left as it is')}
    let s=await start();log(s,'turn/start');await refused(s,/Session changed/);s=await start();s.running=true;await refused(s,/Session busy/);s=await start();s.cwd=temp;await refused(s,/directory or cursor changed/)
    s=await start();s.mode='custom';await refused(s,/Set this session to workspace-write with Ask approval/)
    for(const odd of [()=>{throw Error('unknown preset')},()=>({sandbox:'workspace-write',approval:'never'}),()=>({sandbox:fresh,approval:'ask'})]){presets.resolve=odd;await refused(await start(),/Cannot safely restrict this session to Workspace-write \+ Ask/)}
    presets.resolve=resolve;assert.deepEqual((await check(await start())).access,edits);fresh='workspace-write'
  }
  console.log('PASS sessions get the rights of their role also where new chats have full access')

  // --- Files from the owner reach every session, and a long goal comes as a file
  {
    const file1=app.attach('con.txt',Buffer.from('spec')),read=p=>readFileSync(p,'utf8'),long='Long goal\n'+'word '.repeat(3000)+'last.';assert.equal(file1.name,'_con.txt')
    await assert.rejects(act('plan',null,{goal:'X',selection:claude,files:[{id:'../x'}]}),/Unknown file/);await assert.rejects(act('plan',null,{goal:'X',selection:claude,files:[{id:'gone'}]}),/Attach it again/)
    await act('plan',null,{goal:long,selection:claude,milestone:true,files:[file1]});const {id}=by('Long goal');await ticks();const at=last().match(/^- F2: (.*_con\.txt) \(4 bytes\)$/m)[1];assert.equal(read(at),'spec');assert.match(last(),/Open all of them before you plan/)
    const full=last().match(/as a whole: (.*description\.txt)/)[1];assert.ok(last().length<16000&&!last().includes('last.'));assert.equal(read(full).replace(/\s+/g,' ').trim(),long.replace(/\s+/g,' ').trim());assert.ok(read(full).split('\n').every(l=>l.length<=160))
    assert.match(last(),/Nobody after you sees F1 \(description\.txt\), F2 \(_con\.txt\) unless you pass it on/);const kid=(k,goal,more)=>({id:k,goal,after:k==='2'?['1']:[],team:'Pair',tasks:['a','b'],...more})
    await turn(id,JSON.stringify({objectives:[kid('1','Part A'),kid('2','Part B',{files:['f2','F9']})]}));assert.deepEqual(get(id).proposal.objectives.map(x=>x.files),[undefined,[file1.id]]);await act('approveMilestone',id,get(id).proposal);await ticks();assert.equal(by('Part A').parent,id)
    // Not passed on: neither the file nor the long text, only the title and the planner's words
    assert.ok(!/_con\.txt|description\.txt|word word/.test(last()));assert.match(last(),/put what you need into this objective/);const b2=by('Part B');assert.deepEqual(b2.given,[file1.id]);await act('given',b2.id,{files:[]});assert.ok(!get(b2.id).given);await act('given',b2.id,{files:[file1.id]})
    await turn(by('Part A').id,'Built\nWORK_DONE');await turn(by('Part A').id,'Good\nWORK_DONE');assert.equal(get(b2.id).live?.role,'Engineer');assert.match(last(),/that the planner passed on for this objective:\n- .*_con\.txt \(4 bytes\)\nOpen the ones your work needs/);assert.ok(!/description\.txt/.test(last()))
    const part=by('Part B').id,two=app.attach('two.txt',Buffer.from('2'));await act('files',part,{files:[two]});assert.deepEqual(get(part).files,[two]);await act('files',part,{files:[]});assert.ok(!get(part).files);assert.throws(()=>read(join(dirname(dirname(at)),two.id,'two.txt')))
    await act('pause',part);await turn(part,'Built\nWORK_DONE');await act('preview',id);await act('delete',id,{keep:false});assert.ok(!get(id));assert.throws(()=>read(at));assert.throws(()=>read(full))
  }
  // One objective: each step gets only what the plan gives it, and what the owner adds later
  {
    const pic=app.attach('pic.png',Buffer.from('p')),long='Long one\n'+'word '.repeat(3000)+'last.';await act('plan',null,{goal:long,selection:claude,files:[pic]});const {id}=by('Long one');await ticks()
    await turn(id,JSON.stringify({team:'Pair',tasks:['x','y'],files:[['F2'],['F1']]}));assert.deepEqual(get(id).items.map(x=>x.files),[[pic.id],[id]]);await act('approve',id,{items:get(id).items,preset:''});await ticks()
    assert.match(last(),/pic\.png/);assert.ok(!/description\.txt/.test(last()));assert.match(last(),/put what you need into your assignment/);const add=app.attach('late.txt',Buffer.from('l'));await act('files',id,{files:[pic,add]});await turn(id,'Built\nWORK_DONE')
    assert.match(last(),/description\.txt\nRead it before/);assert.match(last(),/late\.txt/);assert.ok(!/pic\.png/.test(last()));await turn(id,'Good\nWORK_DONE');assert.equal(get(id).state,'verification')
  }
  // What the owner attaches to an answer goes to that session, and stays with the answer
  {
    await act('plan',null,{goal:'Answer me',selection:claude});const {id}=by('Answer me'),file=(n,s='x')=>app.attach(n,Buffer.from(s)),read=p=>readFileSync(p,'utf8');await ticks();await turn(id,JSON.stringify({team:'Pair',tasks:['x','y']}));await act('approve',id,{items:get(id).items,preset:''});await ticks()
    const live=file('live.txt','now'),[way]=app.hand(get(id).live.sid,[live]);assert.equal(read(way.path),'now');assert.deepEqual(get(id).runs.at(-1).files,[live]);assert.throws(()=>app.hand('nobody',[live]),/has ended/);assert.throws(()=>app.hand(get(id).live.sid,[{id:'gone'}]),/Attach it again/)
    await turn(id,'Stuck\nOWNER DECISION\nWhich logo? I recommend A.\nBLOCKED');assert.equal(get(id).state,'blocked');await assert.rejects(act('decide',id,{then:'retry',text:''}),/Write your decision/)
    const logo=file('logo.png','pic');await act('decide',id,{then:'retry',text:'',files:[logo]});await ticks();assert.deepEqual(get(id).decisions.at(-1).files,[logo]);assert.match(last(),/See the attached files\.\n  Files from the owner with this[^\n]*:\n  - .*logo\.png \(3 bytes\)/);assert.match(last(),/an earlier session for this same assignment[^\n]*\n  - .*live\.txt/)
    await turn(id,'Built\nOWNER DECISION\nBig or small? I recommend big.\nWORK_DONE');const extra=file('size.txt');await act('reply',id,{sid:get(id).open[0].sid,text:'Small',files:[extra]});assert.deepEqual(get(id).decisions.at(-1).files,[extra]);assert.ok(!/live\.txt/.test(last()),'the next role does not get it')
    const at=read(last().match(/  - (.*logo\.png)/)[1]);assert.equal(at,'pic');await turn(id,'Good\nWORK_DONE');await act('preview',id);await act('delete',id,{keep:false});assert.throws(()=>read(way.path));assert.throws(()=>read(join(dirname(dirname(way.path)),logo.id,'logo.png')))
  }
  // --- Every team gets its own color; the owner's choice stays
  const color=n=>app.db.presets.find(x=>x.name===n)?.color;for(const name of ['C1','C2','C3'])await app.action({op:'savePreset',name,roles:pair.roles});assert.equal(new Set(app.db.presets.map(x=>x.color)).size,app.db.presets.length)
  await assert.rejects(app.action({op:'savePreset',name:'C4',color:'red;x',roles:pair.roles}),/Invalid color/);const c2=color('C2');await app.action({op:'savePreset',name:'C1',color:'#ABCDEF',replace:true,roles:pair.roles});assert.equal(color('C1'),'#abcdef');await app.action({op:'savePreset',name:'C1',replace:true,roles:pair.roles});assert.deepEqual([color('C1'),color('C2')],['#abcdef',c2])
  for(const name of ['C1','C2','C3'])await app.action({op:'removePreset',name,replace:true})
  // --- Pausing lets the running step finish
  await act('pause',plain);assert.ok(get(plain).live);assert.match(get(plain).note,/^Pauses when this step is done/);put(plain,'p.txt');await turn(plain,'Done\nWORK_DONE');assert.deepEqual([get(plain).state,get(plain).live,get(plain).index],['paused',null,1])

  // --- A planner or an agent cannot give it, and automatic approval leaves it to the owner
  const plan=async(goal,reply)=>{await act('plan',null,{goal,selection:claude});const {id}=by(goal);await ticks();await turn(id,JSON.stringify(reply));return id}
  const own=await plan('Own idea',{name:'Mine',useFor:'x',roles:[{role:'Fixer',mandate:'Fix',scope:'full access'},{role:'Reviewer'}],tasks:['a','b']});assert.ok(get(own).items.every(x=>x.scope!=='full access'));assert.ok(!/Full access/.test(get(own).note))
  await auto({start:true,plans:true,teams:true});const w=await plan('Waits',{team:'Admin',tasks:['a','b']}),g=await plan('Goes',{team:'Pair',tasks:['a','b']});await minute();assert.deepEqual([get(w).state,get(w).index],['staffing',-1]);assert.equal(get(g).live?.role,'Engineer')
  const split=await (async()=>{await act('plan',null,{goal:'Large',selection:claude,milestone:true});const {id}=by('Large');await ticks();await turn(id,JSON.stringify({objectives:[{id:'1',goal:'Part',after:[],team:'Admin',tasks:['a','b']}]}));return id})();await minute();assert.equal(get(split).state,'staffing');assert.match(get(split).note,/Full access to your PC: Installer/)
  const ask=steps=>'Missing.\n'+F+'team\n'+JSON.stringify({why:'Needs more rights',steps})+'\n'+F+'\nBLOCKED'
  await turn(g,ask([{role:'Installer',task:'install'},{role:'Engineer',scope:'full access',task:'build'},{role:'Reviewer'}]));await minute();assert.equal(get(g).state,'blocked');assert.deepEqual(get(g).runs.at(-1).team.steps.map(x=>x.scope),['full access','workspace edits','read only'])
  await act('decide',g,{then:'team',items:get(g).runs.at(-1).team.steps});await ticks();assert.deepEqual([get(g).live.role,get(g).live.access.sandbox],['Installer','danger-full-access'])
  await turn(g,ask([{role:'Installer'},{role:'Reviewer'}]));await minute();console.log('PASS only the owner gives full access')
}finally{app?.close();Date.now=now;rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
