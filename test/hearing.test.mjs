import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {engine} from '../src/engine/core.js'
import {alone} from '../src/machines/hub.js'
import {plain,audible,player,sonic,listens,hearingNote,hearers} from '../src/engine/hearing.js'
import {sighted,barred,permit,unseeing} from '../src/engine/able.js'
import {regroup,regroupPrompt} from '../src/engine/milestone.js'
import {dsh} from './dsh.mjs'

// Which models can hear, who is told so, and where a step that listens runs.
for(const [a,b] of [['openai/gpt-6.3-astra','gpt-6.3-astra-500k'],['anthropic/claude-opus-5.6','claude-opus-5-6'],['openai/gpt-6.3-astra:batch','gpt-6.3-astra']])assert.equal(plain(a),plain(b))
assert.notEqual(plain('gpt-6.3-astra'),plain('gpt-6.2-astra'))
const net=data=>async()=>({json:async()=>({data})}),model=(id,...input)=>({id,architecture:{input_modalities:input}})
assert.deepEqual(await audible(net([model('a/ear-1','text','audio'),model('a/ear-1:batch','audio'),model('a/eye','image'),{id:'odd'}])),['ear1']);await assert.rejects(audible(net([model('a/eye','image')])),/no model/)
assert.equal(player({tools:{getAll:()=>[{name:'read',description:'Audio? No.'},{name:'video_read',description:'Frames and audio'}]}}),'video_read');for(const x of [{},{tools:{}},{tools:{getAll:()=>[{name:'video_cut'}]}}])assert.equal(player(x),undefined)
for(const x of [{role:'Listening reviewer'},{role:'Reviewer',task:'Listen blind to the clips'},{role:'Reviewer',mandate:'Judge it by ear'},{role:'QA',task:'Listen to the regenerated clips'}])assert.ok(listens(x)&&sonic(x),JSON.stringify(x))
for(const x of [{role:'Engineer',task:'Remove the event listener. The server listens on port 80 and listens to events.'},{role:'Audio Designer',task:'Make the sound'},undefined])assert.ok(!listens(x))
assert.ok(sonic({role:'Audio Designer'}));assert.ok(!sonic({role:'Engineer',task:'A soundtrack-free, unsound idea'}))
const claude={provider:'anthropic',model:'opus'},gpt={provider:'openai',model:'astra'},can=s=>s?s.model==='astra':undefined,pick=n=>({opus:claude,astra:gpt})[n]
{
  const ear={role:'Listening reviewer',mandate:'Listen',scope:'read only',selection:gpt,task:'Listen'},o={index:0,items:[ear]},go=(steps,items,hears)=>regroup({why:'',steps},{index:0,items},[],undefined,pick,undefined,undefined,hears)
  // The model it has can hear, the one it asks for cannot.
  const [a]=go([{role:ear.role,model:'opus',task:'Again'}],[ear],can).steps;assert.deepEqual([a.selection.model,a.mute,a.swap,a.deaf,a.unmet],['astra','opus',undefined,undefined,undefined])
  assert.equal(go([{role:ear.role,model:'opus'}],[ear],can),undefined,'nothing is left of it')
  const [b]=go([{role:ear.role,model:'opus',task:'Again'}],[{...ear,selection:claude}],can).steps;assert.deepEqual([b.selection.model,b.mute,b.deaf],['opus',undefined,true],'it may stay on a model that measures, and the owner sees it')
  const [c]=go([{role:ear.role,model:'astra'}],[{...ear,selection:claude}],can).steps;assert.deepEqual([c.selection.model,c.swap,c.deaf],['astra','opus',undefined])
  const [d]=go([{role:ear.role,model:'opus',task:'Again'}],[ear]).steps;assert.deepEqual([d.selection.model,d.swap,d.deaf],['opus','astra',undefined],'as before while nothing is known')
  assert.ok(regroupPrompt(o,[],['opus'],false,'',undefined,false,hearers(['astra'],'video_read',true)).includes('Only astra can hear sound here, and only on the main computer'));assert.match(hearers([],'video_read'),/No model can hear/);assert.match(hearers(['astra']),/No model can hear/)
  assert.match(hearingNote(true,'video_read'),/video_read plays/);assert.match(hearingNote(false),/by measuring.*spectrogram.*"To listen to"/s)
  console.log('PASS a suggestion does not move a listening step to a model that cannot hear')
}
{
  for(const x of [{role:'Look reviewer'},{role:'Reviewer',task:'Compare the new screenshots with the reference'},{role:'QA',task:'Check it by eye'}])assert.ok(sighted(x),JSON.stringify(x))
  for(const x of [{role:'Engineer',task:'Take a screenshot button out of the menu. Look up the API.'},{role:'Reviewer',task:'Review the code'},undefined])assert.ok(!sighted(x),JSON.stringify(x))
  // A switch counts for the provider's model in all sizes. Older boards kept only the name of the model.
  const b={deaf:['gpt63astra']},big={provider:'codex',model:'gpt-6.3-astra-500k'},same={provider:'codex',model:'gpt-6.3-astra'},other={provider:'openai',model:'gpt-6.3-astra'}
  assert.ok(barred(b,'hear',big)&&barred(b,'hear',other)&&!barred(b,'see',big)&&!barred(b,'hear',undefined));permit(b,'hear',same,true);assert.deepEqual(b,{})
  permit(b,'see',big,false);permit(b,'see',same,false);assert.deepEqual(b,{blind:['codex/gpt63astra']});assert.ok(barred(b,'see',same)&&!barred(b,'see',other));permit(b,'use',big,false);assert.ok(barred(b,'use',big)&&!barred(b,'use',same));permit(b,'use',big,true);permit(b,'see',big,true);assert.deepEqual(b,{})
  // The same for pictures as for sound.
  const eye={role:'Look reviewer',mandate:'Judge the pictures',scope:'read only',selection:gpt,task:'Look'},go=(model,sel,sees)=>regroup({why:'',steps:[{role:eye.role,model,task:'Again'}]},{index:0,items:[{...eye,selection:sel}]},[],undefined,pick,undefined,undefined,undefined,sees).steps[0]
  const a=go('opus',gpt,can);assert.deepEqual([a.selection.model,a.dim,a.blind,a.unmet],['astra','opus',undefined,undefined]);const c=go('opus',claude,can);assert.deepEqual([c.selection.model,c.dim,c.blind],['opus',undefined,true]);assert.equal(go('astra',claude,can).swap,'opus');assert.equal(go('opus',gpt).selection.model,'opus')
  assert.match(unseeing(['opus']),/^ opus cannot see pictures here/);assert.equal(unseeing([]),'')
  console.log('PASS what the owner switched off for a model')
}
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-hearing-')),cwd=join(temp,'repo'),git=(...a)=>execFileSync('git',['-c','core.hooksPath=NUL',...a],{cwd,stdio:['ignore','pipe','pipe']})
const now=Date.now;let ahead=0;Date.now=()=>now()+ahead;let app
try{
  mkdirSync(cwd);git('init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false']])git('config',k,x);writeFileSync(join(cwd,'a.txt'),'a\n');git('add','-A');git('commit','-qm','a')
  const d=dsh('m',cwd,{anthropic:'opus',openai:'astra'}),sent=[],laptop={id:'m1',name:'Laptop',limit:2};d.ctx.tools.getAll=()=>[{name:'video_read',description:'Frames and audio'}]
  const hosts={...alone,has:id=>id==='m1',open:()=>true,find:id=>id==='m1'?laptop:undefined,name:id=>id?'Laptop':'Desk',unfit:(m,{on})=>on!==undefined&&on!==m.id?'meant for another one':undefined,here:()=>undefined,away:()=>undefined,prepare:id=>{sent.push(id);return {state:'busy',why:'Copying'}}}
  app=engine(d.ctx,join(temp,'board.json'),join(temp,'trees'),{access:async()=>true,hosts})
  const P=()=>app.db.projects[0],o=()=>P().objectives[0],act=(op,data={})=>app.action({op,project:P()?.id,id:o()?.id,prev:P()?.rev||0,orev:o()?.rev||0,...data}),told=()=>d.started.filter(x=>x[0]===o().live.sid).map(x=>x[1]).join('\n')
  const till=async(f,what)=>{for(let i=0;i<400;i++){if(f())return;ahead+=31000;await app.tick();await new Promise(r=>setTimeout(r,10))}throw Error('Never: '+what+' '+JSON.stringify([o()?.state,o()?.note,o()?.index]))}
  const say=text=>{const s=d.S(o().live.sid);d.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});d.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false}
  const roles=[{role:'Engineer',job:'Engineer',kind:'make',mandate:'Build',scope:'workspace edits',selection:claude},{role:'Listening reviewer',job:'Reviewer',kind:'check',mandate:'Listen to the clips',scope:'read only',selection:gpt}]
  await app.action({op:'project',name:'Tune',cwd});await app.action({op:'savePreset',name:'Duo',roles});assert.equal((await app.supply()).sound.known,false)
  app.hear(['astra']);assert.deepEqual((await app.supply()).sound,{known:true,tool:'video_read'})
  const row=async m=>(await app.supply()).able.flatMap(x=>x.models).find(x=>x.model===m),flip=(kind,on,model='astra')=>app.action({op:'settings',able:{provider:model==='opus'?'anthropic':'openai',model,kind,on}});assert.deepEqual(await row('astra'),{model:'astra',see:null,hear:true,on:{use:true,see:true,hear:true},used:{roles:1,steps:0,plans:false}});assert.equal((await row('opus')).hear,false)
  await app.action({op:'plan',project:P().id,goal:'Horn',selection:claude,prev:P().rev||0,orev:0});await till(()=>o()?.live,'planner');assert.match(told(),/astra[^,.;]*\(can hear sound\)/);say(JSON.stringify({team:'Duo',tasks:['Build it','Listen to the clips']}));await till(()=>o().state==='staffing','plan')
  await act('approve',{items:o().items,preset:''});await till(()=>o().live?.role==='Engineer','engineer');assert.doesNotMatch(told(),/hear sound|You can(not)? hear/,'nothing about sound in other work');say('Built.\nWORK_DONE')
  await till(()=>o().live?.role==='Listening reviewer','listener');assert.match(told(),/You can hear: video_read plays/);assert.match(told(),/Only astra can hear sound here\. For/);assert.doesNotMatch(told(),/The session before you worked/)
  const again=async()=>{say('Unclear.\nBLOCKED');await till(()=>o().state==='blocked','blocked');o().runs.at(-1).host='m1';await act('decide',{then:'retry',text:'Again',sid:o().asks?.sid,selection:gpt})}
  // The last session was on the laptop, which has room. It listens, so it comes here.
  app.db.machines=[laptop];await again();await till(()=>o().live,'listener again');assert.equal(o().live.host,undefined);assert.deepEqual(sent,[]);assert.match(told(),/The session before you worked on the computer Laptop/)
  await flip('hear',false);assert.equal((await row('astra')).on.hear,false);await again();await till(()=>sent.length,'any computer will do for measuring');assert.equal(sent[0],'m1');app.db.machines=[]
  await till(()=>o().live,'listener here');assert.match(told(),/You cannot hear sound in this session/);assert.match(told(),/No model can hear sound here/)
  assert.doesNotMatch(told(),/cannot see pictures/);await assert.rejects(flip('smell',false),/what to switch/);await flip('hear',true);assert.equal(app.db.deaf,undefined)
  // Without pictures it measures. A model that is switched off starts its own steps, but no session may suggest it.
  await flip('see',false);await flip('use',false,'opus');await again();await till(()=>o().live,'reviewer without pictures');assert.match(told(),/You cannot see pictures in this session/);assert.match(told(),/Models here: astra\. One/)
  await flip('use',true,'opus');await flip('use',false);await again();await till(()=>o().live,'its own model still starts');assert.equal(o().live.selection.model,'astra');assert.match(told(),/Models here: opus\. One/);assert.deepEqual((await app.route()).map(x=>[x.model,!!x.unused]),[['opus',false],['astra',true]]);assert.equal((await row('astra')).used.steps,1)
  console.log('PASS a step that listens runs where sound can be played, and others measure')
}finally{app?.close();Date.now=now;await new Promise(r=>setTimeout(r,200));try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{ /* Windows may still hold a file. */ }}
process.exit(process.exitCode??0)