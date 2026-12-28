import {pick,needsOf,hints,shortOf,barred,parts,tidy,label,meets,surroundings,said} from '../src/machines/match.js'
import {toolbox,able,command,widen} from '../src/machines/tools.js'
import {scan} from '../src/machines/needs.js'
import {hub} from '../src/machines/hub.js'
import {copyFileSync,mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync,rmSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join,delimiter,dirname} from 'node:path'
import assert from 'node:assert/strict'

const temp=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-tools-')),put=(f,s='')=>{const at=join(temp,f);mkdirSync(dirname(at),{recursive:true});writeFileSync(at,s)}
try{
  // Words.
  assert.deepEqual(parts('Godot v4.8 (nothing)'),{tool:''});assert.deepEqual(parts('godot 4.8 mono'),{tool:'godot',version:'4.8',net:true});assert.deepEqual(parts('.NET SDK 10'),{tool:'dotnet',version:'10'});assert.deepEqual(parts('headset'),{tool:''})
  assert.equal(tidy(' Node.js  24 '),'node 24');assert.equal(tidy('Headset'),'headset');assert.equal(label('godot 4.8 .net'),'Godot 4.8 (.NET)');assert.equal(label('16 gb graphics'),'16 GB graphics')
  assert.ok(meets('node','24.3.0','22'));assert.ok(!meets('node','18.1.0','22'));assert.ok(!meets('godot','4.9','4.8'),'Godot has to be the same one');assert.ok(meets('godot','4.8.1','4.8'));assert.ok(!meets('python','2.7.1','3.9'))
  // What is there and what is missing. One .NET has to hold all versions.
  const net=(at,sdks,runs,more)=>({name:'dotnet',version:sdks.at(-1)+'.0.1',sdks,runs,at,...more}),godot={name:'godot',version:'4.8',net:true,at:'/g/Godot'},node={name:'node',version:'24.1.0',at:'/n/node',first:true}
  assert.deepEqual(pick(['dotnet 10','dotnet 8'],[net('/a/dotnet',[7],[7]),net('/b/dotnet',[11],[8,10,11])]).found.map(x=>x.tool.at),['/b/dotnet','/b/dotnet'])
  assert.deepEqual(pick(['dotnet 10','dotnet 8'],[net('/a/dotnet',[10],[10]),net('/b/dotnet',[8],[8])]).missing,['dotnet 8'],'two halves are not a whole')
  assert.deepEqual(pick(['godot 4.8 .net','node 26','blender'],[{...godot,net:undefined},node]).missing,['godot 4.8 .net','node 26','blender'])
  assert.equal(pick(['godot 4.8'],[{...godot,version:'4.8',early:'dev6',at:'/dev'},godot]).found[0].tool.at,'/g/Godot','no early version when there is a finished one')
  const p={needs:{sure:['node 22','dotnet 8'],maybe:[{need:'python',why:'There are 3 Python scripts'}],found:[{need:'python 3.13',why:'The tests say so'}]}}
  assert.deepEqual(needsOf(p),['node 22','dotnet 8']);assert.deepEqual(hints(p).map(x=>x.need),['python 3.13'],'one line for one tool')
  p.needs.add=['node 24','headset'];p.needs.no=['dotnet 8','python 3.13'];assert.deepEqual(needsOf(p),['node 24','headset']);assert.deepEqual(hints(p).map(x=>x.need),['python'])
  assert.deepEqual(shortOf(p,{name:'A',facts:{tools:[node]}}),['headset']);assert.deepEqual(shortOf(p,{name:'A',tags:['headset'],facts:{tools:[]}}),['node 24']);assert.deepEqual(shortOf(p,{name:'A',tags:['headset'],facts:{}}),[],'an older version does not say what it has')
  console.log('PASS needs are matched with what a computer has')

  // Exceptions. A rule for one role goes before one for all.
  const A={name:'A',facts:{system:'linux',memory:32}},q={rules:[{id:'1',kind:'only',on:['a']},{id:'2',role:'QA',kind:'only',on:['']},{id:'3',role:'3D Artist',kind:'never',on:['a']}]}
  assert.deepEqual([barred(q,'Engineer','a',A),barred(q,'Engineer','',A),barred(q,'QA','a',A),barred(q,'QA','',A),barred(q,'3D Artist','a',A)],[undefined,'only','only',undefined,'never'])
  assert.equal(barred({rules:[{id:'1',kind:'only',on:[],words:'64 gb'}]},'QA','a',A),'only');assert.equal(barred({rules:[{id:'1',kind:'never',on:[],words:'linux'}]},'QA','a',A),'never');assert.equal(barred({},'QA','a',A),undefined)
  console.log('PASS exceptions of the owner')

  // What a session gets: only what its plain name would not find already, and here only what was installed from here.
  const key=Object.keys(process.env).find(k=>/^path$/i.test(k)),own={...net(join(temp,'t','dotnet'),[10],[8,10]),own:true},env=surroundings(['node 24','dotnet 10','godot 4.8'],[node,own,godot])
  assert.equal(env[key].split(delimiter)[0],join(temp,'t'));assert.equal(env[key].split(delimiter).length,process.env[key].split(delimiter).length+1);assert.equal(env.DOTNET_ROOT,join(temp,'t'));assert.equal(env.GODOT,process.env.GODOT?undefined:'/g/Godot')
  assert.deepEqual(surroundings(['node 24','godot 4.8'],[node,godot],true),{});assert.match(said(['godot 4.8'],[godot]),/Godot 4\.8 \(\.NET\): \/g\/Godot/);assert.equal(said(['godot 4.8'],[]),'')
  console.log('PASS a session finds the tools of its project')

  // A tool that was installed while DSH runs: its folder is in the settings of Windows, but not yet in the search path of this program
  {
    const was=process.env.PATH,home=['HOME','USERPROFILE'].map(k=>[k,process.env[k]]),bin=join(temp,'home','.cargo','bin'),list=()=>process.env.PATH.split(delimiter).filter(Boolean).map(x=>x.toLowerCase());mkdirSync(bin,{recursive:true})
    try{
      for(const [k] of home)process.env[k]=join(temp,'home');const system=join(process.env.SystemRoot??'C:\\Windows','System32').toLowerCase();if(process.platform==='win32')process.env.PATH=was.split(delimiter).filter(x=>x.toLowerCase().replace(/\\$/,'')!==system).join(delimiter)
      const before=list();await widen();assert.deepEqual(list().slice(0,before.length),before,'what was there stays first');assert.ok(list().includes(bin.toLowerCase()));if(process.platform==='win32')assert.ok(list().includes(system));const once=process.env.PATH;await widen();assert.equal(process.env.PATH,once,'nothing twice')
    }finally{process.env.PATH=was;for(const [k,v] of home)if(v===undefined)delete process.env[k];else process.env[k]=v}
    console.log('PASS a tool that was just installed is found without a restart')
  }

  // What the files say.
  const repo=join(temp,'repo'),git=(...a)=>execFileSync('git',['-C',repo,...a],{stdio:'pipe'});mkdirSync(repo);git('init','-q')
  put('repo/project.godot','config/features=PackedStringArray("4.8", "Forward Plus")');put('repo/Game.csproj','<TargetFramework>net10.0</TargetFramework>');put('repo/tests/T.csproj','<TargetFrameworks>net10.0;net8.0-windows</TargetFrameworks>');put('repo/docs/old/Old.csproj','<TargetFramework>net6.0</TargetFramework>')
  put('repo/tools/make.py','import bpy\n');put('repo/web/package.json','{"engines":{"node":">=22"}}');put('repo/.gitattributes','*.png filter=lfs diff=lfs');git('add','-A')
  const seen=await scan(repo);assert.deepEqual([...seen.sure].sort(),['dotnet 10','dotnet 8','git-lfs','godot 4.8 .net','node 22']);assert.deepEqual(seen.maybe,[{need:'python',why:'There is a Python script'},{need:'blender',why:'A script uses it'}]);assert.equal(seen.modules,undefined)
  put('repo/.gitmodules','x');put('repo/pyproject.toml','requires-python = ">=3.12"');git('add','-A');git('-c','user.name=T','-c','user.email=t@example.invalid','-c','commit.gpgSign=false','-c','core.hooksPath=NUL','commit','-qm','a');const next=await scan(repo);assert.ok(next.modules);assert.ok(next.sure.includes('python 3.12'))
  console.log('PASS a project tells its needs')

  // Installing: from the makers' page, only with the right checksum, in one folder, and nothing half done stays. Never from the network here.
  assert.ok(able('node 24'));assert.ok(!able('git-lfs'));assert.ok(!able('headset'));assert.ok(!able('blender','macos'));assert.equal(command('git-lfs','windows'),'winget install GitHub.GitLFS')
  if(process.platform==='win32'&&process.arch==='x64'){
    const v='v'+process.versions.node,name=`node-${v}-win-x64`;mkdirSync(join(temp,'pack',name),{recursive:true});const exe=execFileSync('where.exe',['node']).toString().split(/\r?\n/)[0];copyFileSync(exe,join(temp,'pack',name,'node.exe'))
    execFileSync('C:\\Windows\\System32\\tar.exe',['-a','-cf',join(temp,name+'.zip'),'-C',join(temp,'pack'),name]);const zip=readFileSync(join(temp,name+'.zip'));let sum=createHash('sha256').update(zip).digest('hex'),asked=[],states=new Set()
    const get=async u=>{asked.push(u);return u.endsWith('index.json')?Response.json([{version:v,lts:'X'}]):u.endsWith('.txt')?new Response(`${sum}  ${name}.zip\n`):u.endsWith('.zip')?new Response(zip,{headers:{'content-length':String(zip.length)}}):new Response('',{status:404})}
    const dir=join(temp,'tools'),box=toolbox({dir:()=>dir,get,changed:()=>{for(const j of box?.jobs()??[])states.add(j.state)}}),need='node '+process.versions.node.split('.')[0];assert.equal(box.list(),undefined)
    await box.install([need]);assert.deepEqual(box.jobs(),[]);const t=box.list().find(x=>x.own);assert.equal(t.name,'node');assert.equal(t.version,process.versions.node);assert.equal(t.at,join(dir,'node-'+process.versions.node,'node.exe'));assert.deepEqual(readdirSync(dir),['node-'+process.versions.node]);assert.ok(states.has('loading'))
    assert.ok(asked.every(u=>u.startsWith('https://nodejs.org/')));rmSync(join(dir,'node-'+process.versions.node),{recursive:true});sum='0'.repeat(64);await box.install([need]);assert.match(box.jobs()[0].why,/checksum/);assert.deepEqual(readdirSync(dir),[],'nothing stays of a wrong download')
    box.forget(need);assert.deepEqual(box.jobs(),[]);assert.throws(()=>box.install(['git-lfs']),/cannot install/);assert.throws(()=>box.install(['../x']),/cannot install/);box.close()
  }
  console.log('PASS a missing tool is installed beside the worktrees')

  // The switches of 0.4 become exceptions, and a computer keeps the projects it had.
  const db={network:{port:0},machines:[{id:'m',name:'Laptop',limit:2,facts:{system:'windows',tools:[node]}}],projects:[{id:'p1',name:'One',cwd:repo,objectives:[],machines:['m'],away:true,spots:{QA:'32 gb'}},{id:'p2',name:'Two',cwd:repo,objectives:[]}]};let saves=0;const installed=[]
  const h=hub({ctx:{},dir:temp,db:()=>db,save:()=>{saves++},version:'1',secrets:{get:async()=>'{"m":"x"}'},network:()=>[],bind:'127.0.0.1',kit:{list:()=>[node],jobs:()=>[],refresh:async()=>{},install:x=>installed.push(...x),forget(){}}});await h.begun
  assert.deepEqual(db.machines[0].only,['p1']);assert.deepEqual(db.projects[0].rules.map(({kind,on,role,words})=>[kind,on,role,words]),[['never',[''],undefined,undefined],['only',[],'QA','32 gb']]);assert.equal(db.projects[0].machines,undefined);assert.equal(db.projects[0].spots,undefined);assert.ok(saves)
  let v=h.view();assert.equal(v.fit.p1[''].no,'never');assert.equal(v.fit.p2.m.no,'project');assert.ok(v.fit.p1.m.missing.some(x=>x.need==='godot 4.8 .net'&&x.able));assert.ok(v.fit.p1.m.missing.some(x=>x.need==='git-lfs'&&!x.able&&x.command));assert.deepEqual(v.needs.p1.hints.map(x=>x.label),['Blender'])
  const [one,two]=db.projects,rule=x=>h.action({op:'machineRule',project:'p2',...x});await rule({kind:'never',on:['m']});await rule({kind:'never',on:['']});assert.deepEqual(two.rules.map(r=>[r.kind,r.on]),[['never',['m','']]],'one sentence');await rule({kind:'only',on:['m']});assert.deepEqual(two.rules.map(r=>[r.kind,r.on]),[['never',['']],['only',['m']]],'the opposite word goes')
  await rule({kind:'never',on:['m']});await rule({lift:''});assert.deepEqual(two.rules.map(r=>[r.kind,r.on]),[['never',['m']]],'allowed again');await rule({kind:'never',on:['']});await rule({kind:'only',on:['m']})
  await assert.rejects(rule({kind:'only',on:['x']}),/Unknown/);await assert.rejects(rule({kind:'only'}),/Choose/);await rule({role:'QA',kind:'only',words:'16 GB graphics'});assert.equal(two.rules.at(-1).words,'16 gb graphics');await rule({drop:two.rules.at(-1).id});assert.equal(two.rules.length,2)
  const need=x=>h.action({op:'machineNeeds',project:'p1',...x});await need({add:['Blender 5.2']});assert.ok(needsOf(one).includes('blender 5.2'));assert.deepEqual(h.view().needs.p1.hints,[]);await need({add:['blender 5.3']});assert.deepEqual(one.needs.add,['blender 5.3']);await need({no:['blender 5.3','godot 4.8 .net']});assert.ok(!needsOf(one).some(x=>/blender|godot/.test(x)));await need({add:['godot 4.8 .net']});assert.ok(needsOf(one).includes('godot 4.8 .net'))
  await h.action({op:'machineTools',id:'',project:'p1'});assert.ok(installed.includes('dotnet 10')&&installed.includes('dotnet 8')&&installed.includes('godot 4.8 .net')&&!installed.includes('git-lfs'),installed.join());await assert.rejects(h.action({op:'machineTools',id:'m',project:'p1'}),/not connected/)
  const {room}=await import('../src/machines/facts.js'),d=await room(join(temp,'not','there','yet'));assert.ok(d.space>=d.disk&&d.space>0,'a folder that does not exist yet has a drive already')
  await h.action({op:'machineEdit',id:'m',projects:null});assert.equal(db.machines[0].only,undefined);h.close()
  console.log('PASS settings of 0.4 are carried over')
}finally{rmSync(temp,{recursive:true,force:true})}
process.exit(0)
