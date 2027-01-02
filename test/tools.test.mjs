import {pick,needsOf,hints,extras,shortOf,barred,parts,tidy,label,meets,surroundings,said,fixed,versionsOf,strays,shelf} from '../src/machines/match.js'
import {made,within,asks,fitting} from '../src/machines/wheels.js'
import {toolbox,able,command,widen} from '../src/machines/tools.js'
import {scan,answer,question} from '../src/machines/needs.js'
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
  // No list knows every tool: what a session found is shown under the name it gave, stops nothing, and the owner can take it away
  {const list=answer('Text\n```needs\n'+JSON.stringify([{need:'Python 3.13',why:'Scripts'},{need:'Vulkan  SDK 1.4.370',why:'Shaders'},{need:'vulkan sdk 1.4.370',why:'Twice'},{need:'32 GB',why:'Big'},{need:'comfyui',why:'Pictures'},{need:'x'.repeat(90),why:'Long'},{why:'none'}])+'\n```')
    assert.deepEqual(list.map(x=>[x.need,x.name]),[['python 3.13',undefined],['vulkan sdk 1.4.370','Vulkan SDK 1.4.370'],['32 gb',undefined],['comfyui','comfyui'],['x'.repeat(60),'x'.repeat(60)]])
    const q={needs:{sure:['python 3.13'],found:list}};assert.deepEqual(hints(q).map(x=>x.need),['32 gb']);assert.deepEqual(extras(q).map(x=>x.name).slice(0,2),['Vulkan SDK 1.4.370','comfyui']);assert.deepEqual(shortOf(q,{name:'A',facts:{tools:[{name:'python',version:'3.13.1'}]}}),[])
    assert.match(question(q),/earlier check also found: Vulkan SDK 1\.4\.370, comfyui/);q.needs.no=['comfyui'];assert.ok(!extras(q).some(x=>x.need==='comfyui'))}
  console.log('PASS needs are matched with what a computer has')

  // The same version everywhere: only the one from the folder for tools counts, with its packages.
  {
    const kit={blender:'5.3.1','dotnet 10':'10.0.405',python:'3.14.11','#packages':{pillow:'13.0.0',numpy:'2.5.1'}},b=(version,own)=>({name:'blender',version,at:'/b'+version+(own?'/own':''),...(own?{own}:{first:true})}),sys='windows'
    assert.deepEqual(fixed(['blender','git-lfs','python','node 24'],kit,sys),['blender =5.3.1','git-lfs','python =3.14.11 +numpy==2.5.1,pillow==13.0.0','node 24']);assert.deepEqual(fixed(['blender'],kit,'macos'),['blender'],'not where it cannot be installed')
    assert.deepEqual(parts('python =3.14.11 +numpy==2.5.1'),{tool:'python',version:'3.14.11',exact:true,packs:{numpy:'2.5.1'}});assert.equal(label('blender =5.3.1'),'Blender 5.3.1');assert.equal(tidy('blender =5.3.1'),'blender 5.3.1')
    const p={needs:{sure:['blender']}},M=(...tools)=>({facts:{system:sys,tools}});assert.deepEqual(shortOf(p,M(b('5.3.1')),kit),['blender =5.3.1'],'installed elsewhere does not count');assert.deepEqual(shortOf(p,M(b('5.4.0',true)),kit),['blender =5.3.1']);assert.deepEqual(shortOf(p,M(b('5.4.0'),b('5.3.1',true)),kit),[])
    assert.equal(surroundings(['blender'],[b('5.4.0'),b('5.3.1',true)],true,kit).BLENDER,'/b5.3.1/own');assert.match(said(['blender'],[b('5.2')],kit),/Blender 5\.2: \/b5\.2/,'until then what there is');assert.deepEqual(strays(['blender'],[b('5.2')],kit),[{want:'Blender 5.3.1',has:'5.2'}]);assert.deepEqual(strays(['blender','node 24'],[b('5.3.1',true)],kit),[])
    const py=(packs,own=true)=>({name:'python',version:'3.14.11',own,packs,at:'/p'});assert.equal(pick(fixed(['python'],kit,sys),[py({numpy:'2.5.1'})]).missing.length,1);assert.equal(pick(fixed(['python'],kit,sys),[py({numpy:'2.5.1',pillow:'13.0.0',tqdm:'1'})]).missing.length,0)
    const sdk={name:'dotnet',version:'10.0.405',all:['8.0.428','10.0.405'],sdks:[8,10],runs:[8,10],own:true,at:'/d'};assert.equal(pick(fixed(['dotnet 10','dotnet 8'],kit,sys),[sdk]).missing.length,0);assert.deepEqual(pick(fixed(['dotnet 10'],{'dotnet 10':'10.0.500'},sys),[sdk]).missing,['dotnet =10.0.500']);assert.deepEqual(versionsOf('dotnet 8',[sdk]),['8.0.428'])
    assert.deepEqual(versionsOf('blender',[b('5.4.0'),b('5.2.0',true),b('5.3.1',true)]),['5.3.1','5.2.0','5.4.0'],'the folder for tools goes first')
    const f={toolsAt:'/w/tools',tools:[{name:'comfyui',version:'1',other:true,about:'Pictures',at:'/w/tools/comfyui/start'}]};assert.equal(shelf({}),'');assert.match(shelf(f),/comfyui 1: \/w\/tools\/comfyui\/start \(Pictures\).*\n.*goes into \/w\/tools/);assert.ok(!/tool\.json|in a plan/.test(shelf(f)));assert.match(shelf(f,{installs:true}),/tool\.json/);assert.match(shelf(f,{plans:true,others:[{name:'Laptop',facts:{toolsAt:'/l/tools',tools:[]}}]}),/\/l\/tools on Laptop/)
    console.log('PASS all computers use one version, and big tools have one place')
  }

  // Exceptions. A rule for one role goes before one for all.
  const A={name:'A',facts:{system:'linux',memory:32}},q={rules:[{id:'1',kind:'only',on:['a']},{id:'2',role:'QA',kind:'only',on:['']},{id:'3',role:'3D Artist',kind:'never',on:['a']}]}
  assert.deepEqual([barred(q,'Engineer','a',A),barred(q,'Engineer','',A),barred(q,'QA','a',A),barred(q,'QA','',A),barred(q,'3D Artist','a',A)],[undefined,'only','only',undefined,'never'])
  assert.equal(barred({rules:[{id:'1',kind:'only',on:[],words:'64 gb'}]},'QA','a',A),'only');assert.equal(barred({rules:[{id:'1',kind:'never',on:[],words:'linux'}]},'QA','a',A),'never');assert.equal(barred({},'QA','a',A),undefined)
  {// Of a role in all projects. What a project says about that role goes before, and "any" lifts it there.
    const g=[{id:'g',role:'Laptop tester',kind:'only',on:['a']}],own=(...rules)=>({rules}),at=p=>['a',''].map(id=>barred(p,'laptop tester',id,A,g))
    assert.deepEqual(at({}),[undefined,'only']);assert.deepEqual(at(own({role:'Laptop tester',kind:'only',on:['']})),['only',undefined]);assert.deepEqual(at(own({role:'Laptop tester',kind:'any',on:[]})),[undefined,undefined])
    assert.deepEqual(at(own({kind:'only',on:['']})),[undefined,'only'],'a role goes before the whole project');assert.deepEqual(at(own({role:'QA',kind:'never',on:['a']})),[undefined,'only'],'another role changes nothing');assert.equal(barred({},'QA','',A,g),undefined)
  }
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

  {// Python packages: only versions that exist for the agreed Python, and that take each other. Reported from a computer with Python 3.10 and numpy 2.2.6.
    assert.ok(made('numpy-2.2.6-cp313-cp313-win_amd64.whl','3.13.1','win_amd64'));for(const x of ['numpy-2.2.6-cp313-cp313t-win_amd64.whl','numpy-2.2.6-cp313-cp313-win32.whl','numpy-2.2.6-cp312-cp312-win_amd64.whl'])assert.ok(!made(x,'3.13.1','win_amd64'),x)
    assert.ok(made('opencv_python-4.1-cp37-abi3-win_amd64.whl','3.14.1','win_amd64'));assert.ok(made('laspy-2.5-py3-none-any.whl','3.14.1','win_amd64'));assert.ok(made('six-1-py2.py3-none-any.whl','3.14.1','win_amd64'));assert.ok(!made('x-1-py2-none-any.whl','3.14.1','win_amd64'))
    assert.ok(within('2.3.2','>=1.26,<2.5')&&!within('2.5.0','>=1.26,<2.5')&&within('1.4.9','~=1.4.2')&&!within('1.5','~=1.4.2')&&!within('2.1.3','!=2.1.*')&&within('2.10','>2.9'))
    assert.deepEqual(asks(["numpy<2; python_version < '3.9'",'numpy (>=2,<3) ; python_version >= "3.9"',"pytest; extra == 'test'",'Typing_Extensions'],'3.14.1'),[{name:'numpy',spec:'>=2,<3'},{name:'typing-extensions',spec:''}])
    const shop={numpy:{'2.2.6':[10,13],'2.3.2':[11,14],'2.4.0':[11,14],'2.5.0rc1':[11,14]},scipy:{'1.15.3':[10,13],'1.17.0':[11,14]},librosa:{'0.10':[8,12]}},need={'scipy 1.17.0':['numpy<2.4,>=1.26'],'scipy 1.15.3':['numpy<2.5,>=1.23']},seen1=[]
    const json=async(u,accept)=>{seen1.push(u);const [,simple]=/simple\/([^/]+)\/$/.exec(u)??[];if(simple){assert.match(accept,/simple\.v1\+json/);return {files:Object.entries(shop[simple]).flatMap(([v,[a,b]])=>Array.from({length:b-a+1},(_,i)=>({filename:`${simple}-${v}-cp3${a+i}-cp3${a+i}-win_amd64.whl`,'requires-python':'>=3.'+a})))}}const [,k,v]=/pypi\/([^/]+)\/([^/]+)\/json$/.exec(u);return {info:{requires_dist:need[k+' '+v]??null}}}
    assert.deepEqual(await fitting({numpy:'2.2.6'},['3.14.10'],{json}),{packs:{numpy:'2.4.0'},without:{}});assert.deepEqual(await fitting({numpy:'2.2.6'},['3.13.17'],{json}),{packs:{numpy:'2.2.6'},without:{}},'kept where it exists')
    assert.deepEqual(await fitting({numpy:'2.2.6',scipy:'1.15.3',librosa:'0.10'},['3.14.10'],{json}),{packs:{numpy:'2.3.2',scipy:'1.17.0'},without:{librosa:'0.10'}},'not the newest numpy, because scipy does not take it');assert.deepEqual((await fitting({numpy:'2.4.0'},['3.10.2','3.13.1'],{json})).packs,{numpy:'2.2.6'},'one for all versions of Python')
    // The hub: agreed once, checked again when Python changes, and a board from before is put right by itself
    let off=false;const put1=[],forgot=[],jobs1=[],fit=async(w,p)=>{if(off)throw TypeError('fetch failed');return fitting(w,p,{json})},d9={home:temp,network:{port:0},machines:[],projects:[{id:'q',name:'Q',cwd:repo,objectives:[],needs:{head:execFileSync('git',['-C',repo,'rev-parse','HEAD']).toString().trim(),packs:['numpy'],sure:['python']}}]}
    const h9=hub({ctx:{},dir:temp,db:()=>d9,save(){},version:'1',secrets:{get:async()=>'{}'},network:()=>[],bind:'127.0.0.1',every:20,kit:{fit,list:()=>[{name:'python',version:'3.10.11',packs:{numpy:'2.2.6'},first:true,at:'/p'}],jobs:()=>jobs1,refresh:async()=>{},install:x=>put1.push(...x),forget:x=>forgot.push(x),resolve:async(n,v)=>v==='3.10.11'?undefined:v??'3.14.10'}});await h9.begun
    if(process.platform==='win32'){
      await h9.action({op:'machineKit'});assert.deepEqual([d9.kit.python,d9.kit['#packages'],put1.at(-1)],['3.14.10',{numpy:'2.4.0'},'python =3.14.10 +numpy==2.4.0'])
      off=true;await assert.rejects(h9.action({op:'machineKit',need:'python',version:'3.13.17'}),/could not be reached, so nothing was changed/);assert.equal(d9.kit.python,'3.14.10');off=false;d9.kit['#packages'].librosa='0.10';await h9.action({op:'machineKit',need:'python',version:'3.13.17'});assert.deepEqual(d9.kit['#packages'],{numpy:'2.4.0'});assert.deepEqual([h9.view().kit.without,h9.view().kit.python],[['librosa'],'3.13.17'])
      await h9.action({op:'machineKit',need:'python',version:'3.12.9'});assert.equal(d9.kit['#packages'].librosa,'0.10','another Python has it again');assert.equal(h9.view().kit.without,undefined)
      jobs1.push({need:'python =3.14.10 +numpy==2.2.6',state:'failed',why:'x'});d9.kit={python:'3.14.10','#packages':{numpy:'2.2.6'}};for(let i=0;i<50&&!d9.kit['#for'];i++)await new Promise(r=>setTimeout(r,20));assert.deepEqual(d9.kit['#packages'],{numpy:'2.4.0'});assert.deepEqual(forgot,['python =3.14.10 +numpy==2.2.6'],'the old failure is no news any more')
    }
    h9.close();console.log('PASS Python packages that fit')
  }

  // Installing: from the makers' page, only with the right checksum, in one folder, and nothing half done stays. Never from the network here.
  assert.ok(able('node 24'));assert.ok(!able('git-lfs'));assert.ok(!able('headset'));assert.ok(!able('blender','macos'));assert.equal(command('git-lfs','windows'),'winget install GitHub.GitLFS')
  if(process.platform==='win32'&&process.arch==='x64'){
    const v='v'+process.versions.node,name=`node-${v}-win-x64`;mkdirSync(join(temp,'pack',name),{recursive:true});const exe=execFileSync('where.exe',['node']).toString().split(/\r?\n/)[0];copyFileSync(exe,join(temp,'pack',name,'node.exe'))
    execFileSync('C:\\Windows\\System32\\tar.exe',['-a','-cf',join(temp,name+'.zip'),'-C',join(temp,'pack'),name]);const zip=readFileSync(join(temp,name+'.zip'));let sum=createHash('sha256').update(zip).digest('hex'),asked=[],states=new Set()
    const get=async u=>{asked.push(u);return u.endsWith('index.json')?Response.json([{version:v,lts:'X'}]):u.endsWith('.txt')?new Response(`${sum}  ${name}.zip\n`):u.endsWith('.zip')?new Response(zip,{headers:{'content-length':String(zip.length)}}):new Response('',{status:404})}
    const dir=join(temp,'tools'),box=toolbox({dir:()=>dir,get,changed:()=>{for(const j of box?.jobs()??[])states.add(j.state)}}),need='node '+process.versions.node.split('.')[0];assert.equal(box.list(),undefined)
    await box.install([need]);assert.deepEqual(box.jobs(),[]);const t=box.list().find(x=>x.own);assert.equal(t.name,'node');assert.equal(t.version,process.versions.node);assert.equal(t.at,join(dir,'node-'+process.versions.node,'node.exe'));assert.deepEqual(readdirSync(dir),['node-'+process.versions.node]);assert.ok(states.has('loading'))
    assert.ok(asked.every(u=>u.startsWith('https://nodejs.org/')));rmSync(join(dir,'node-'+process.versions.node),{recursive:true});sum='0'.repeat(64);await box.install([need]);assert.match(box.jobs()[0].why,/checksum/);assert.deepEqual(readdirSync(dir),[],'nothing stays of a wrong download')
    box.forget(need);assert.deepEqual(box.jobs(),[]);assert.equal(await box.resolve('node 1',process.versions.node),process.versions.node);assert.equal(await box.resolve('node','9.9.9'),undefined);sum=createHash('sha256').update(zip).digest('hex')
    // Exactly this one, and a big tool that describes itself. What it says about a place outside of its folder is not believed.
    await box.install(['node ='+process.versions.node]);assert.deepEqual(box.jobs(),[]);assert.ok(box.list().some(t=>t.own&&t.version===process.versions.node))
    put('tools/comfyui/tool.json','\uFEFF{"name":"ComfyUI","version":"0.50.0","start":"start.cmd","about":"Pictures"}');put('tools/comfyui/start.cmd');put('tools/evil/tool.json','{"name":"evil","start":"../../x"}');put('tools/node-fake/tool.json','{"name":"node"}');await box.refresh();const big=box.list().filter(t=>t.other).sort((a,b)=>a.name<b.name?-1:1)
    assert.deepEqual(big.map(t=>[t.name,t.version,t.own,t.at]),[['comfyui','0.50.0',true,join(dir,'comfyui','start.cmd')],['evil','',true,join(dir,'evil')]]);assert.ok(!shortOf({needs:{add:['comfyui']}},{name:'A',facts:{tools:big}}).length,'its name works like a tag')
    // Deleting one: only what lies directly in there.
    assert.ok(box.folders().some(x=>x.name==='evil'&&x.since>0));for(const x of ['..','../tools','.new-1','nobody','evil/..'])await assert.rejects(box.remove(x),/not there/);await box.remove('evil');assert.ok(!existsSync(join(dir,'evil')));assert.ok(!box.folders().some(x=>x.name==='evil'));assert.ok(existsSync(join(dir,'comfyui')));assert.throws(()=>box.install(['git-lfs']),/cannot install/);assert.throws(()=>box.install(['../x']),/cannot install/);box.close()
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
  {// The same for a role in every project
    const before=two.rules,every=x=>h.action({op:'machineRule',...x}),put=(p,...r)=>{p.rules=r.map((x,i)=>({id:'x'+i,on:[],...x}))},was=one.rules
    put(one,{role:'Laptop tester',kind:'only',on:['m']},{role:'QA',kind:'only',words:'engine'});put(two,{role:'Laptop tester',kind:'only',on:['']})
    await every({role:'Laptop tester',kind:'only',on:['m']});assert.deepEqual(db.rules.map(r=>[r.role,r.kind,r.on]),[['Laptop tester','only',['m']]]);assert.deepEqual(one.rules.map(r=>r.role),['QA'],'the same words are not kept twice');assert.equal(two.rules.length,1,'other words stay')
    await rule({role:'Laptop tester',kind:'any'});assert.deepEqual(two.rules.map(r=>r.kind),['any']);await rule({role:'Laptop tester',kind:'never',on:['m']});assert.deepEqual(two.rules.map(r=>r.kind),['never'])
    await assert.rejects(every({kind:'only',on:['m']}),/Choose a role/);await assert.rejects(every({role:'QA',kind:'any'}),/Choose/);await every({drop:db.rules[0].id});assert.equal(db.rules.length,0);one.rules=was;two.rules=before
  }
  {let n=0;const g=hub({ctx:{},dir:temp,db:()=>({machines:[],projects:[]}),save(){},version:'1',secrets:{get:async()=>'{}'},network:()=>[],bind:'127.0.0.1',every:5,kit:{list:()=>[],jobs:()=>[],refresh:async()=>{n++},install(){},forget(){}}});await g.begun;await new Promise(r=>setTimeout(r,250));g.close();assert.ok(n>=2,'looks for new tools by itself');const was=n;await new Promise(r=>setTimeout(r,120));assert.equal(n,was)}
  const need=x=>h.action({op:'machineNeeds',project:'p1',...x});one.needs.found=[...(one.needs.found??[]),{need:'vulkan sdk 1.4',name:'Vulkan SDK 1.4',why:'Shaders'}];assert.deepEqual(h.view().needs.p1.more,[{need:'vulkan sdk 1.4',label:'Vulkan SDK 1.4',why:'Shaders'}]);await need({no:['vulkan sdk 1.4']});assert.deepEqual(h.view().needs.p1.more,[]);await need({add:['Blender 5.2']});assert.ok(needsOf(one).includes('blender 5.2'));assert.deepEqual(h.view().needs.p1.hints,[]);await need({add:['blender 5.3']});assert.deepEqual(one.needs.add,['blender 5.3']);await need({no:['blender 5.3','godot 4.8 .net']});assert.ok(!needsOf(one).some(x=>/blender|godot/.test(x)));await need({add:['godot 4.8 .net']});assert.ok(needsOf(one).includes('godot 4.8 .net'))
  await h.action({op:'machineTools',id:'',project:'p1'});assert.ok(installed.includes('dotnet 10')&&installed.includes('dotnet 8')&&installed.includes('godot 4.8 .net')&&!installed.includes('git-lfs'),installed.join());await assert.rejects(h.action({op:'machineTools',id:'m',project:'p1'}),/not connected/)
  const {room}=await import('../src/machines/facts.js'),d=await room(join(temp,'not','there','yet'));assert.ok(d.space>=d.disk&&d.space>0,'a folder that does not exist yet has a drive already')
  {// One button: what a folder for tools has decides, then what is here. Nobody gets what has no source.
    const asked=[];installed.length=0;db.machines[0].facts.tools=[node,{name:'blender',version:'5.3.1',own:true,at:'/b'}];one.needs.add=[...one.needs.add??[],'blender'];one.needs.packs=['numpy','scipy'];delete one.needs.modules
    const h2=hub({ctx:{},dir:temp,db:()=>db,save(){},version:'1',secrets:{get:async()=>'{"m":"x"}'},network:()=>[],bind:'127.0.0.1',kit:{list:()=>[{...node,own:undefined},{name:'python',version:'3.14.6',packs:{numpy:'2.5.1'},first:true,at:'/p'}],jobs:()=>[],refresh:async()=>{},install:x=>installed.push(...x),forget(){},resolve:async(n,v)=>{asked.push([n,v]);return v&&!/^9/.test(v)?v:{python:'3.14.11'}[n]}}});await h2.begun;one.rules=[];if(!needsOf(one).includes('python'))one.needs.add.push('python')
    await h2.action({op:'machineKit'});assert.equal(db.kit.blender,'5.3.1');assert.equal(db.kit.python,'3.14.6');assert.deepEqual(db.kit['#packages'],{numpy:'2.5.1'},'only what is in use somewhere');assert.ok(installed.includes('blender =5.3.1')&&(process.platform!=='win32'||installed.includes('python =3.14.6 +numpy==2.5.1'))&&!installed.some(x=>/git-lfs/.test(x)),installed.join())
    const row=h2.view().kit.rows.find(r=>r.need==='blender');assert.equal(row.want,'5.3.1');assert.deepEqual(row.on.map(x=>[x.id,!!x.same]),[['',false],['m',true]])
    await h2.action({op:'machineKit',need:'blender',version:'v5.4.0'});assert.equal(db.kit.blender,'5.4.0');assert.ok(installed.includes('blender =5.4.0'),'installed at once');await assert.rejects(h2.action({op:'machineKit',need:'blender',version:'9.0'}),/no Blender in version 9\.0/);await assert.rejects(h2.action({op:'machineKit',need:'blender',version:'latest'}),/Write a version/);await assert.rejects(h2.action({op:'machineKit',need:'ruby',version:'3'}),/No project/);
    // A month without use. What a project needs is never on the list, and neither is what is new.
    const month=31*864e5,at=Date.now(),gone=[];let clock=at;const f=(...names)=>names.map(name=>({name,since:at-9*month,size:3.2})),box2={list:()=>[{name:'node',version:'24.1.0',own:true,at:join(temp,'tools','node-24.1.0','node.exe')},{name:'comfyui',other:true,own:true,at:join(temp,'tools','comfyui')}],folders:()=>[...f('node-24.1.0','comfyui','blender-5.2.0'),{name:'new',since:clock-864e5}],jobs:()=>[],refresh:async()=>{},install(){},forget(){},resolve:async()=>undefined,remove:async x=>{gone.push(x)}}
    const db3={home:temp,network:{port:0},machines:[],projects:[{id:'q',name:'Q',cwd:repo,objectives:[],needs:{head:execFileSync('git',['-C',repo,'rev-parse','HEAD']).toString().trim(),packs:[],sure:['node 24']}}]},h3=hub({ctx:{},dir:temp,db:()=>db3,save(){},version:'1',secrets:{get:async()=>'{}'},network:()=>[],bind:'127.0.0.1',now:()=>clock,kit:box2}),idle=()=>h3.view().kit.idle.map(x=>x.name);await h3.begun
    assert.deepEqual(idle(),[],'nothing before it was watched');h3.touch(db3.projects[0],'');assert.equal(db3.use.on['']['node-24.1.0'],at);clock+=month;assert.deepEqual(idle(),['comfyui','blender-5.2.0']);assert.ok(h3.named('',['ComfyUI','other'],clock));assert.ok(!h3.named('',['comfyui'],clock+5),'once a day is enough');assert.deepEqual(idle(),['blender-5.2.0'])
    await h3.action({op:'machineIdle',id:'',name:'blender-5.2.0',keep:true});assert.deepEqual(idle(),[]);clock+=month;await h3.action({op:'machineIdle',id:'',name:'blender-5.2.0'});assert.deepEqual(gone,['blender-5.2.0']);await assert.rejects(h3.action({op:'machineIdle',id:'',name:'node-24.1.0'}),/not on the list/);h3.close();delete db.kit;h2.close()
    console.log('PASS one button agrees on versions and installs them, and unused tools are offered for removal')
  }
  await h.action({op:'machineEdit',id:'m',projects:null});assert.equal(db.machines[0].only,undefined);h.close()
  console.log('PASS settings of 0.4 are carried over')
}finally{rmSync(temp,{recursive:true,force:true})}
process.exit(0)
