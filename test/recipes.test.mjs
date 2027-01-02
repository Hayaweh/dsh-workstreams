import {checked,written,pledge,origins,offered,sumIn,fill,pattern,agrees,request} from '../src/machines/recipes.js'
import {toolbox} from '../src/machines/tools.js'
import {hub,alone} from '../src/machines/hub.js'
import {engine} from '../src/engine/core.js'
import {parts,label,surroundings,needsOf} from '../src/machines/match.js'
import {copyFileSync,mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dsh} from './dsh.mjs'

const F='```',base={tool:'smelt',name:'Smelt',about:'Melts things',version:'1.2.0',latest:{url:'https://smelt.example/versions',find:'v(\\d+\\.\\d+\\.\\d+)'}},part={files:[{url:'https://smelt.example/smelt-{version}.zip',sumAt:'https://smelt.example/{version}.sums'}],start:'smelt.exe',check:{run:['smelt.exe','--version'],find:'(\\d+\\.\\d+\\.\\d+)'},path:['.'],env:{SMELT_HOME:'{dir}'}},whole={...base,windows:part}
{// What a session wrote is checked before anything of it is used.
  const r=checked(whole);assert.deepEqual(r.names,['smelt']);assert.deepEqual(origins(r),['smelt.example']);assert.equal(fill('{version} {major}-{minor}.{patch}.{build}','1.2.3'),'1.2.3 1-2.3.0')
  const bad=(x,re)=>assert.throws(()=>checked({...whole,...x}),re),inPart=(x,re)=>bad({windows:{...part,...x}},re)
  bad({tool:'../x'},/short name/);bad({tool:'python'},/already/);bad({version:'latest'},/version/);bad({latest:{url:'http://x.example',find:'(\\d)'}},/latest/);bad({latest:{url:'https://x.example',find:'(a+)+'}},/latest/);bad({windows:undefined},/nothing for/)
  inPart({files:[{url:'http://smelt.example/a.zip'}]},/https/);inPart({files:[{url:'https://u:p@smelt.example/a.zip'}]},/https/);inPart({files:[{...part.files[0],to:'../..'}]},/inside/);inPart({files:[{...part.files[0],sum:'abc'}]},/SHA/);inPart({start:'C:/Windows/x.exe'},/inside/);inPart({check:{}},/check/);inPart({check:{exists:'bin'}},/contain the version/);inPart({path:['..']},/path/);inPart({env:{PATH:'x'}},/cannot be set/);inPart({env:{NODE_OPTIONS:'x'}},/cannot be set/);inPart({admin:true},/script/);inPart({admin:true,script:'x'},/outside/)
  // A new word of the owner is needed for another origin, another script or more rights, not for another path.
  const p=pledge(r),same=x=>pledge(checked({...whole,windows:{...part,...x}}))===p;assert.ok(same({start:undefined}));assert.ok(!same({script:'echo'}));assert.ok(!same({files:[{url:'https://other.example/a.zip'}]}))
  assert.deepEqual(origins(checked({...whole,windows:{...part,files:[{url:'https://github.com/a/b/releases/x.zip'}]}})),['github.com/a/b'],'on a site for everybody the account counts')
  assert.deepEqual(offered('v1.2.0 v1.10.0 v1.9.9-rc v1.2.0',base.latest.find),['1.10.0','1.9.9','1.2.0']);assert.equal(pattern('(x*)*'),undefined);assert.ok(agrees('1.2','1.2.0')&&!agrees('1.3','1.2.0')&&!agrees('1','1.2.0'))
  const h='a'.repeat(64);assert.equal(sumIn(`${'b'.repeat(64)}  other.zip\n${h}  x.zip`,'x.zip'),'sha256:'+h);assert.equal(sumIn(`{"name": "x.zip","digest":"sha256:${h}"}`,'x.zip'),'sha256:'+h);assert.equal(sumIn('nothing','x.zip'),undefined)
  const w=written(`Text\n${F}recipes\n${JSON.stringify([{need:'smelt 1.2',...whole},{need:'card',cannot:'It is hardware'},{need:'bad',tool:'bad'}])}\n${F}`,[{need:'smelt 1.2'},{need:'card'},{need:'bad'},{need:'gone'}])
  assert.deepEqual([w.recipes.map(x=>x.recipe.tool),w.none,w.wrong.length],[['smelt'],[{need:'card',why:'It is hardware'}],2]);assert.equal(written('no list',[]),undefined);assert.match(written(F+'recipes\n[{]\n'+F,[]).wrong[0],/JSON/)
  assert.match(request([{need:'smelt',here:['C:/smelt'],old:'404'}],['windows x64'],'T'),/installed by hand in C:\/smelt[\s\S]*out of date: 404/)
  console.log('PASS a recipe is checked before it is used')
}
const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-recipes-')),cwd=join(temp,'repo'),git=(...a)=>execFileSync('git',['-c','core.hooksPath=NUL',...a],{cwd,stdio:['ignore','pipe','pipe']}),till=async(f,what)=>{for(let i=0;i<300;i++){if(await f())return;await new Promise(r=>setTimeout(r,20))}throw Error('Never: '+what)}
let app,h;const now=Date.now;let ahead=0
try{
  // Installing from one. The tool here is Node under another name, so its version is the one of Node.
  const real=process.versions.node
  if(process.platform==='win32'){
    const name='smelt-'+real;mkdirSync(join(temp,'pack',name),{recursive:true});copyFileSync(execFileSync('where.exe',['node']).toString().split(/\r?\n/)[0],join(temp,'pack',name,'smelt.exe'));execFileSync('C:\\Windows\\System32\\tar.exe',['-a','-cf',join(temp,'s.zip'),'-C',join(temp,'pack'),name]);const zip=readFileSync(join(temp,'s.zip'));let sum=createHash('sha256').update(zip).digest('hex'),loads=0
    const get=async(u,o)=>/versions$/.test(u)?new Response('v'+real+' v0.1.0'):/sums$/.test(u)?new Response(sum+'  smelt-'+real+'.zip'):u.endsWith(real+'.zip')?(o?.method==='HEAD'||loads++,new Response(o?.method==='HEAD'?null:zip)):new Response('',{status:404})
    const dir=join(temp,'tools'),box=toolbox({dir:()=>dir,get}),r=checked({...whole,version:real});assert.ok(!parts('smelt').tool)
    await box.trial(r);assert.deepEqual(readdirSync(dir),['.files'],'nothing of a trial stays but the download');box.learn([r]);assert.deepEqual(parts('Smelt '+real),{tool:'smelt',version:real});assert.equal(label('smelt'),'Smelt')
    assert.equal(await box.resolve('smelt'),real);assert.equal(await box.resolve('smelt','7.7.7'),undefined);await box.install(['smelt ='+real]);assert.deepEqual(box.jobs(),[]);assert.equal(loads,1,'downloaded once');assert.deepEqual(readdirSync(dir),['smelt-'+real])
    const t=box.list().find(x=>x.name==='smelt');assert.deepEqual([t.version,t.own,t.folder],[real,true,'smelt-'+real]);const env=surroundings(['smelt'],box.list(),{smelt:real});assert.ok(JSON.stringify(env).includes('SMELT_HOME'))
    // What goes wrong says why, and leaves nothing behind.
    const fails=async(x,re)=>{await assert.rejects(box.trial(checked({...whole,version:real,windows:{...part,...x}})),re);assert.deepEqual(readdirSync(dir).filter(n=>n!=='.files'),['smelt-'+real])}
    await fails({script:'throw "no luck"'},/exit code 1[\s\S]*no luck/);await fails({start:'gone.exe'},/no gone\.exe/);await fails({check:{run:['smelt.exe','-p','"9.9.9"'],find:'(\\d+\\.\\d+\\.\\d+)'}},/version 9\.9\.9 and not/);await fails({files:[{url:'https://smelt.example/nothing.zip'}]},/answered 404/)
    rmSync(join(dir,'.files'),{recursive:true,force:true});sum='0'.repeat(64);await fails({},/checksum/)
    await box.trial(checked({...whole,version:real,windows:{files:[],script:['New-Item -ItemType Directory bin | Out-Null','Set-Content "bin\\$env:TOOL_VERSION.txt" x'],check:{exists:'bin/{version}.txt'}}}));box.close()
    console.log('PASS a recipe is tried in a folder of its own, then installed')
  }
  // From the press on the button to the tool on every computer, with sessions that make mistakes.
  mkdirSync(cwd);git('init','-q','-b','main');for(const [k,x] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false']])git('config',k,x);writeFileSync(join(cwd,'a.txt'),'a\n');git('add','-A');git('commit','-qm','a')
  const d=dsh('m',cwd,{anthropic:'opus'}),claude={provider:'anthropic',model:'opus'},tried=[],installed=[],learnt=[];let flaw='It did not start',newest='1.4.0',mine=[]
  const kit={list:()=>mine,jobs:()=>[],refresh:async()=>{},install:x=>installed.push(...x),forget(){},learn:l=>{learnt.splice(0,9,...l);tool.learn(l)},weigh:async(r,v)=>({['u'+v]:{sum:'s'}}),resolve:async(n,v)=>v??(newest||Promise.reject(new RangeError('No answer'))),trial:async r=>{tried.push(r);if(flaw)throw new RangeError(flaw);return {sums:{u:{sum:'s'}}}}},tool=toolbox({dir:()=>join(temp,'t2')})
  const make=()=>hub({ctx:d.ctx,dir:temp,db:()=>app.db,save:()=>app.save(),version:'1',secrets:{get:async()=>'{}'},network:()=>[],bind:'127.0.0.1',kit,every:20})
  app=engine(d.ctx,join(temp,'board.json'),join(temp,'trees'),{access:async()=>true,hosts:new Proxy({},{get:(_,k)=>h?.[k]??alone[k]})});h=make();await app.action({op:'project',name:'Tune',cwd})
  Date.now=()=>now()+ahead;const P=()=>app.db.projects[0],row=()=>h.view().kit.recipes.find(x=>x.tool==='melt'),say=(sid,text)=>{const s=d.S(sid);d.log(s,'assistant/message',{message:{source:s.model,content:[{type:'text',text}]}});d.log(s,'turn/end',{reason:{kind:'completed'}});s.running=false},step=async()=>{ahead+=10000;await app.tick()}
  P().needs={...P().needs,sure:[],maybe:[],found:[{need:'melt 1',name:'Melt 1',why:'Melts'},{need:'magic',name:'Magic',why:'Spells'}]};const melt={need:'melt 1',...base,tool:'melt',name:'Melt'},os={windows:part,macos:part,linux:part},list=x=>F+'recipes\n'+JSON.stringify(x)+'\n'+F
  await assert.rejects(app.action({op:'recipes',items:[],selection:claude}),/Choose 1/);await app.action({op:'recipes',items:['Melt 1','magic'],selection:claude});const job=app.db.making[0],told=()=>d.started.filter(x=>x[0]===job.sid).map(x=>x[1])
  assert.equal(d.S(job.sid).mode,'read-only');assert.match(told()[0],/- melt 1[\s\S]*Melts/);await assert.rejects(app.action({op:'recipes',items:['melt 1'],selection:claude}),/already/)
  // A mistake in the list and a recipe for the owner. Nothing runs before he allows it.
  say(job.sid,list([{...melt,...os},{need:'magic',tool:'no'}]));await step();assert.equal(row().next.state,'ask');assert.deepEqual(tried,[]);assert.deepEqual(row().next.from,['smelt.example']);await step();assert.equal(told().length,1,'it waits for him')
  await h.action({op:'machineRecipe',tool:'melt',yes:true});await till(()=>row().next.state==='failed','the failed trial');await step();assert.match(told()[1],/It did not start/);assert.match(told()[1],/magic: /)
  // Corrected in the same place: no new question. What moved elsewhere asks again.
  say(job.sid,list([{...melt,...os,windows:{...part,files:[{url:'https://elsewhere.example/{version}.zip'}]}},{need:'magic',cannot:'It needs a licence'}]));await step();assert.equal(row().next.state,'ask');flaw='';await h.action({op:'machineRecipe',tool:'melt',yes:true})
  await till(()=>row()?.version,'the recipe in use');assert.equal(row().next,undefined);assert.ok(needsOf(P()).includes('melt 1'));assert.equal(app.db.kit['melt 1'],'1.2.0');await till(()=>installed.includes('melt =1.2.0'),'installed');await step();assert.equal(app.db.making,undefined);assert.equal(app.db.unmade.magic.why,'It needs a licence');assert.equal(learnt[0].tool,'melt')
  const view=()=>h.view().kit.rows.find(x=>x.need==='melt 1');assert.ok(view().able&&view().made&&view().follows)
  // The newest version, until he types one.
  await h.action({op:'machineKit',need:'melt 1',latest:true});assert.equal(app.db.kit['melt 1'],'1.4.0');assert.ok(view().latest);assert.ok(installed.includes('melt =1.4.0'));newest='';await h.action({op:'machineKit',need:'melt 1',latest:true}).then(()=>assert.fail('no answer'),e=>assert.match(e.message,/No answer/));assert.equal(app.db.kit['melt 1'],'1.4.0')
  await h.action({op:'machineKit',need:'melt 1',version:'1.3.0'});assert.deepEqual([app.db.kit['melt 1'],view().latest],['1.3.0',undefined]);assert.equal(app.db.kit['#latest'],undefined)
  // A tool installed by hand that no project names stays where it is, and can go to others. Everything is still known after a start.
  mine=[{name:'forge',version:'2',other:true,own:true,at:'/f'}];newest='1.0.0';await app.action({op:'recipes',items:['forge'],selection:claude});const j2=app.db.making[0];assert.match(d.started.findLast(x=>x[0]===j2.sid)[1],/installed by hand in \/f/)
  say(j2.sid,list([{...base,need:'forge',tool:'forge',name:'Forge',...os}]));await step();h.close();h=make();await h.begun;await h.action({op:'machineRecipe',tool:'forge',yes:true});await till(()=>app.db.kit['#placed'],'placed');assert.deepEqual(app.db.kit['#placed'],{forge:['']});await till(()=>installed.includes('forge =1.2.0'),'forge')
  const f=h.view().kit.rows.find(x=>x.need==='forge');assert.ok(f.loose);await step();assert.equal(app.db.making,undefined)
  // Putting one away ends its session too.
  await app.action({op:'recipes',items:['melt 1'],selection:claude});say(app.db.making[0].sid,list([{...melt,version:'1.5.0',...os}]));await step();assert.equal(row().next.state,'ask','its makers are others now');await h.action({op:'machineRecipe',tool:'melt'});await step();assert.equal(app.db.making,undefined);assert.equal(row().version,'1.2.0')
  tool.close();console.log('PASS a session writes recipes, the owner allows them, and every computer gets the tool')
}finally{Date.now=now;app?.close();h?.close();await new Promise(r=>setTimeout(r,200));try{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{/* Windows may still hold a file. */}}
process.exit(process.exitCode??0)