import {execFile} from 'node:child_process'
import {createHash,randomUUID as uid} from 'node:crypto'
import {createReadStream,createWriteStream,existsSync,linkSync,mkdirSync,readdirSync,readFileSync,renameSync,statfsSync,statSync,writeFileSync} from 'node:fs'
import {access,copyFile,cp,lstat,readdir,readFile,rm,stat} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {basename,delimiter,dirname,isAbsolute,join,parse,relative} from 'node:path'
import os from 'node:os'
import {fitting} from './wheels.js'
import {parts,meets,pick,label,able,packages,teach,versionsOf} from './match.js'
import {agrees,fill,flexible,offered,partFor,pattern,sumIn,systemsOf} from './recipes.js'
export {able}

// The tools of this computer: which ones it has, and how to get one that is missing. What is installed from here only has to be
// unpacked. It goes into one folder beside the worktrees, needs no administrator, and changes nothing else on the computer.
const win=process.platform==='win32',mac=process.platform==='darwin',arch=process.arch
const ask=(file,args,env)=>new Promise(done=>{try{execFile(file,args,{windowsHide:true,timeout:20000,maxBuffer:4e6,...(env?{env}:{})},(e,out)=>done(e?'':String(out)))}catch{done('')}})
/** Runs a program and keeps what it printed and how it ended. */
const ask2=(file,args,{cwd,env,timeout})=>new Promise(done=>{try{execFile(file,args,{cwd,env,timeout,windowsHide:true,maxBuffer:64e6},(e,out,err)=>done({code:e?typeof e.code==='number'?e.code:1:0,out:String(out)+String(err)+(e&&typeof e.code!=='number'&&e.message?'\n'+(e.killed?'It took too long':e.message):'')}))}catch(e){done({code:1,out:String(e.message)})}})
const exists=path=>access(path).then(()=>true,()=>false),listed=path=>readdir(path,{withFileTypes:true}).catch(()=>[])
const number=s=>/(\d+(?:\.\d+)+)/.exec(s)?.[1]
const more=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<4;i++)if((x[i]??0)!==(y[i]??0))return (x[i]??0)-(y[i]??0);return 0}
/** An installer adds its folder to the search path, but DSH keeps the one it was started with. The new folders go behind the others here, as
    after a restart, so that sessions and Git find the tool too. Nothing is taken away. */
export async function widen(){
  const said=!win?'':await new Promise(done=>{try{execFile('cmd.exe',['/d','/c','chcp 65001>nul & reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" /v Path & reg query HKCU\\Environment /v Path'],{cwd:join(process.env.SystemRoot??'C:\\Windows','System32'),windowsHide:true,windowsVerbatimArguments:true,timeout:15000},(e,out)=>done(String(out??'')))}catch{done('')}})
  const plain=x=>x.trim().replace(/^"|"$/g,'').replace(/(?<=[^:])[\\/]+$/,''),same=x=>win?plain(x).toLowerCase():plain(x),had=(process.env.PATH??'').split(delimiter).filter(Boolean),known=new Set(had.map(same)),fresh=[]
  const dirs=[...said.matchAll(/^\s+Path\s+REG_\w+\s+(.+)$/gim)].flatMap(m=>m[1].split(';')).map(x=>plain(x.replace(/%([^%;]+)%/g,(all,k)=>process.env[k]??all))).filter(Boolean)
  for(const x of [...dirs,join(os.homedir(),'.cargo','bin'),...(mac?['/opt/homebrew/bin','/usr/local/bin']:[])])if(isAbsolute(x)&&!known.has(same(x))&&await exists(x)){known.add(same(x));fresh.push(x)}
  if(fresh.length)process.env.PATH=[...had,...fresh].join(delimiter)
}
async function onPath(name){
  const out=[];for(const dir of (process.env.PATH??'').split(delimiter).filter(Boolean))for(const end of win?['.exe','.cmd']:['']){const at=join(dir.replace(/^"|"$/g,''),name+end);if(!out.includes(at)&&await exists(at))out.push(at)}
  return out
}
const engine=/^Godot_v(\d+\.\d+(?:\.\d+)?)-([a-z0-9]+)(_mono)?_(?:win64|win32|windows_arm64|linux[._]x86_64|linux[._]arm64)(_console)?(?:\.exe)?$/i
async function engines(dir,depth=2){
  const out=[];for(const x of await listed(dir)){
    if(x.isDirectory()){if(depth>0&&/godot/i.test(x.name))out.push(...await engines(join(dir,x.name),depth-1));continue}
    const m=engine.exec(x.name);if(m)out.push({name:'godot',version:m[1],...(m[2].toLowerCase()==='stable'?{}:{early:m[2]}),...(m[3]?{net:true}:{}),console:!!m[4],at:join(dir,x.name)})
  }
  // The console one of the two waits for the engine and shows what it prints.
  return win?out.filter(x=>x.console||!out.some(y=>y.console&&dirname(y.at)===dirname(x.at)&&y.version===x.version)).map(({console:_,...x})=>x):out.map(({console:_,...x})=>x)
}
// What a Python is, and which of the named packages it finds.
const tell='import sys\nprint("%d.%d.%d"%sys.version_info[:3])\ntry:\n import importlib.metadata as m\n for n in sys.argv[1:]:\n  try:print(n+"=="+m.version(n))\n  except Exception:pass\nexcept Exception:pass'
/** A tool that a session installed: it describes itself in tool.json. Nothing of it is run here. */
async function described(at){
  const file=join(at,'tool.json');if(!((await stat(file).catch(()=>undefined))?.size<8192))return
  let x;try{x=JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''))}catch{return}
  const line=(s,n)=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,n):'',name=line(x?.name,40).toLowerCase();if(!/^[a-z0-9][a-z0-9 .+_-]*$/.test(name))return
  // Made from a recipe: the folder says everything that sessions and the page have to know. What lies outside counts as long as it is there.
  if(x.made){const root=line(x.outside,400)||at,here=p=>{const y=join(root,String(p));return y}
    if(!/^\d+(\.\d+){0,3}$/.test(x.version)||!await exists(root))return
    return {name,version:x.version,own:true,made:true,label:line(x.label,60)||name,names:(Array.isArray(x.names)?x.names:[]).map(n=>line(n,60)).slice(0,12),about:line(x.about,200),at:x.start?here(x.start):root,folder:basename(at),path:(x.path??[]).slice(0,8).map(here),env:Object.fromEntries(Object.entries(x.env??{}).map(([k,v])=>[k,String(v).replaceAll('{dir}',root)]))}}
  if(Object.hasOwn(web.windows,name)||Object.hasOwn(sources,name))return
  const start=line(x.start,200),to=start&&join(at,start),away=to&&relative(at,to);return {name,version:line(x.version,40),about:line(x.about,200),other:true,at:to&&!away.startsWith('..')&&!isAbsolute(away)&&await exists(to)?to:at}
}
async function weight(dir){let n=0;for(const x of await listed(dir)){const at=join(dir,x.name);if(x.isSymbolicLink())continue;n+=x.isDirectory()?await weight(at):(await lstat(at).catch(()=>undefined))?.size??0}return n}
const plain=['git','go','cargo','cmake','ninja','java','ffmpeg','docker','pnpm','yarn','bun','deno','ruby','php','make','gcc','clang']
/** All tools found, for the page and for the rules. first: this is what its name runs on this computer. own: it was installed by Workstreams. */
export async function look(dir){
  await widen().catch(()=>{})
  const out=[],mine=(await listed(dir)).filter(x=>x.isDirectory()&&!x.name.startsWith('.')).map(x=>x.name),add=(x,first,own)=>{if(!out.some(y=>y.at.toLowerCase()===x.at.toLowerCase()))out.push({...x,...(first?{first:true}:{}),...(own?{own:true}:{})})}
  const inside=(name,...rest)=>mine.filter(x=>x===name||x.startsWith(name+'-')).map(x=>join(dir,x,...rest)),exe=name=>name+(win?'.exe':'')
  const jobs=[
    async()=>{
      const own=inside('node',...(win?[exe('node')]:['bin','node'])),path=await onPath('node')
      for(const at of [...path.slice(0,3),...own]){const version=number(await ask(at,['--version']));if(version)add({name:'node',version,at},at===path[0],own.includes(at))}
    },
    async()=>{
      const own=inside('python','tools',exe('python')),path=(await onPath('python')).concat(win?[]:await onPath('python3')),other=win?[...(await ask('py',['-0p'])).matchAll(/([A-Z]:\\.+?python\.exe)\s*$/gim)].map(m=>m[1]):[]
      // Windows has a "python" that only opens its shop. It says nothing here, so it does not count.
      let first=true;for(const at of [...path.slice(0,4),...own,...other]){const all=await ask(at,['-c',tell,...new Set(Object.values(packages))]),version=number(all.split('\n')[0]);if(version){const packs=Object.fromEntries([...all.matchAll(/^([\w-]+)==(\S+?)\r?$/gm)].map(m=>[m[1],m[2]]));add({name:'python',version,...(Object.keys(packs).length?{packs}:{}),at},first&&path.includes(at),own.includes(at));if(path.includes(at))first=false}}
    },
    async()=>{
      const own=inside('dotnet',exe('dotnet')),path=await onPath('dotnet'),usual=win?[join(process.env.ProgramFiles??'C:\\Program Files','dotnet','dotnet.exe')]:['/usr/share/dotnet/dotnet','/usr/local/share/dotnet/dotnet']
      for(const at of [...path.slice(0,2),...own,...usual]){
        if(!await exists(at))continue
        const sdks=[...(await ask(at,['--list-sdks'])).matchAll(/^(\d+\.\d+\.\d+)\S* /gm)].map(m=>m[1]).sort(more),runs=[...(await ask(at,['--list-runtimes'])).matchAll(/^Microsoft\.NETCore\.App (\d+)\./gm)].map(m=>Number(m[1]))
        if(sdks.length)add({name:'dotnet',version:sdks.at(-1),all:[...new Set(sdks)],sdks:[...new Set(sdks.map(x=>Number(x.split('.')[0])))],runs:[...new Set(runs)],at},at===path[0],own.includes(at))
      }
    },
    async()=>{
      const own=(await Promise.all(inside('godot').map(x=>engines(x)))).flat(),set=['GODOT','GODOT4','GODOT_PATH'].map(k=>process.env[k]).filter(Boolean),path=(await onPath('godot')).concat(await onPath('godot4'))
      for(const at of [...path.slice(0,2),...set]){if(!await exists(at))continue;const m=engine.exec(basename(at)),said=m?'':await ask(at,['--headless','--version']),version=m?.[1]??number(said);if(version)add({name:'godot',version,...((m?m[3]:said.includes('mono'))?{net:true}:{}),at},path.includes(at))}
      for(const x of own)add(x,false,true)
      const spots=new Set([os.homedir(),join(os.homedir(),'Downloads'),join(os.homedir(),'Applications'),...(win?[process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'Programs'),process.env.ProgramFiles,parse(os.homedir()).root,parse(dir).root]:['/opt','/Applications'])].filter(Boolean))
      for(const at of spots)for(const x of await engines(at))add(x)
    },
    async()=>{
      const own=inside('blender',exe('blender')),path=await onPath('blender'),base=join(process.env.ProgramFiles??'C:\\Program Files','Blender Foundation'),other=win?(await listed(base)).filter(x=>x.isDirectory()).map(x=>join(base,x.name,'blender.exe')):mac?['/Applications/Blender.app/Contents/MacOS/Blender']:[]
      for(const at of [...path.slice(0,1),...own,...other])if(await exists(at)){const version=number(basename(dirname(at)))??number(await ask(at,['--version']));if(version)add({name:'blender',version,at},at===path[0],own.includes(at))}
    },
    async()=>{for(const x of mine){const t=await described(join(dir,x));if(t)add(t,false,true)}},
    async()=>{if((await onPath('git'))[0]){const version=number(await ask('git',['lfs','version']));if(version)add({name:'git-lfs',version,at:'git lfs'},true)}},
    ...plain.map(name=>async()=>{const [at]=await onPath(name);if(at){const version=['git','cargo'].includes(name)?number(await ask(at,['--version'])):name==='go'?number(await ask(at,['version'])):undefined;add({name,...(version?{version}:{}),at},true)}})
  ]
  await Promise.all(jobs.map(f=>f().catch(()=>{})));return out.sort((a,b)=>a.name.localeCompare(b.name)||more(b.version??'0',a.version??'0'))
}

const system=win?'win':mac?'osx':'linux'
// Where a tool comes from: its makers' own pages, always with the checksum they publish.
const sources={
  async node({version,exact},{json,text}){
    const all=await json('https://nodejs.org/dist/index.json'),v=all.find(x=>exact?x.version==='v'+version:version?meets('node',x.version.slice(1),version)&&x.version.split('.')[0]==='v'+version.split('.')[0]:x.lts)?.version;if(!v)return
    const file=`node-${v}-${win?'win':mac?'darwin':'linux'}-${arch}.${win?'zip':'tar.gz'}`,line=(await text(`https://nodejs.org/dist/${v}/SHASUMS256.txt`)).split('\n').find(x=>x.endsWith('  '+file));if(!line)return
    return {version:v.slice(1),url:`https://nodejs.org/dist/${v}/${file}`,algo:'sha256',sum:line.split(' ')[0]}
  },
  async python({version,exact},{json}){
    if(!win)return
    const id=arch==='arm64'?'pythonarm64':'python',all=(await json(`https://api.nuget.org/v3-flatcontainer/${id}/index.json`)).versions.filter(x=>/^3\.\d+\.\d+$/.test(x)).sort(more),lines=[...new Set(all.map(x=>x.split('.').slice(0,2).join('.')))]
    // Without a wish the line before the newest one: packages are there for it.
    const line=version?version.split('.').length>1?version.split('.').slice(0,2).join('.'):lines.at(-2):lines.at(-2)??lines.at(-1),v=exact&&version.split('.').length>2?all.find(x=>x===version):all.filter(x=>x.startsWith(line+'.')).at(-1);if(!v)return
    const entry=await json((await json(`https://api.nuget.org/v3/registration5-gz-semver2/${id}/${v}.json`)).catalogEntry)
    return {version:v,url:`https://api.nuget.org/v3-flatcontainer/${id}/${v}/${id}.${v}.nupkg`,algo:'sha512',sum:Buffer.from(entry.packageHash,'base64').toString('hex')}
  },
  async godot({version,net,exact},{json}){
    const all=await json('https://api.github.com/repos/godotengine/godot/releases?per_page=100'),r=all.filter(x=>/^\d+\.\d+(\.\d+)?-stable$/.test(x.tag_name)&&(!version||(exact?x.tag_name===version+'-stable':meets('godot',x.tag_name.split('-')[0],version)))).sort((a,b)=>more(b.tag_name.split('-')[0],a.tag_name.split('-')[0]))[0];if(!r)return
    const end=win?arch==='arm64'?net?'mono_windows_arm64':'windows_arm64.exe':net?'mono_win64':'win64.exe':mac?'':net?`mono_linux_${arch==='arm64'?'arm64':'x86_64'}`:`linux.${arch==='arm64'?'arm64':'x86_64'}`,file=r.assets.find(a=>end&&a.name===`Godot_v${r.tag_name}_${end}.zip`);if(!/^sha256:/.test(file?.digest??''))return
    return {version:r.tag_name.split('-')[0]+(net?'-net':''),url:file.browser_download_url,algo:'sha256',sum:file.digest.slice(7)}
  },
  async dotnet({version,exact},{json}){
    const major=(version??'').split('.')[0]||(await json('https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json'))['releases-index'].find(x=>x['support-phase']==='active'&&x['release-type']==='lts')['channel-version'].split('.')[0]
    const r=(await json(`https://builds.dotnet.microsoft.com/dotnet/release-metadata/${major}.0/releases.json`)).releases,sdk=exact?r.flatMap(x=>[x.sdk,...(x.sdks??[])]).find(x=>x?.version===version):r[0].sdk,file=sdk?.files.find(f=>f.rid===`${system}-${arch}`&&f.name===`dotnet-sdk-${system}-${arch}.${win?'zip':'tar.gz'}`);if(!file)return
    return {version:sdk.version,url:file.url,algo:'sha512',sum:file.hash}
  },
  async blender({version,exact},{text}){
    if(mac)return
    const root='https://download.blender.org/release/',lines=[...new Set([...(await text(root)).matchAll(/Blender(\d+\.\d+)\//g)].map(m=>m[1]))].sort(more),line=version?version.split('.').slice(0,2).join('.'):lines.at(-1);if(!lines.includes(line))return
    const at=root+`Blender${line}/`,end=win?`windows-${arch==='arm64'?'arm64':'x64'}.zip`:'linux-x64.tar.xz',v=[...new Set([...(await text(at)).matchAll(/blender-(\d+\.\d+\.\d+)-/g)].map(m=>m[1]))].sort(more).filter(x=>!exact||x===version).at(-1),file=`blender-${v}-${end}`,sum=v&&(await text(at+`blender-${v}.sha256`)).split('\n').find(x=>x.trim().endsWith(file));if(!v||!sum)return
    return {version:v,url:at+file,algo:'sha256',sum:sum.trim().split(/\s+/)[0]}
  }
}
const web={windows:{'git-lfs':'winget install GitHub.GitLFS',git:'winget install Git.Git',cargo:'winget install Rustlang.Rustup',go:'winget install GoLang.Go',cmake:'winget install Kitware.CMake',ninja:'winget install Ninja-build.Ninja',java:'winget install Microsoft.OpenJDK.21',ffmpeg:'winget install Gyan.FFmpeg',docker:'winget install Docker.DockerDesktop',pnpm:'winget install pnpm.pnpm',bun:'winget install Oven-sh.Bun',deno:'winget install DenoLand.Deno',php:'winget install PHP.PHP.8.4'},
  macos:{'git-lfs':'brew install git-lfs',git:'brew install git',cargo:'brew install rustup',go:'brew install go',cmake:'brew install cmake',ninja:'brew install ninja',java:'brew install openjdk',ffmpeg:'brew install ffmpeg',docker:'brew install --cask docker',pnpm:'brew install pnpm',bun:'brew install oven-sh/bun/bun',deno:'brew install deno',php:'brew install php',python:'brew install python',blender:'brew install --cask blender',godot:'brew install --cask godot'}}
/** The command that installs a tool by hand, if there is one. */
export const command=(need,sys)=>{const {tool,net}=parts(need);return tool==='godot'&&net&&sys==='macos'?'brew install --cask godot-mono':web[sys]?.[tool]}

export function toolbox({dir,changed=()=>{},get=(u,o)=>fetch(u,o),log=()=>{},run=ask2}){
  const made=new Map()
  let found,looked,shelf=[],closed=false,looking,turn=Promise.resolve();const jobs=new Map(),stopper=new AbortController()
  const fetched=async(u,ms=30000,accept)=>{const r=await get(u,{headers:{'user-agent':'workstreams',...(accept?{accept}:{})},signal:AbortSignal.any([stopper.signal,AbortSignal.timeout(ms)])});if(!r.ok)throw new RangeError(`${new URL(u).host} answered ${r.status}`);return r}
  const net={json:async(u,accept)=>(await fetched(u,30000,accept)).json(),text:async u=>(await fetched(u)).text()}
  // The folders of the tools with their age. Their sizes come later and once a day: a big one has very many files.
  const sizes=new Map();let weighing
  async function stock(){
    const root=dir(),list=(await listed(root)).filter(x=>x.isDirectory()&&!x.name.startsWith('.'));shelf=await Promise.all(list.map(async x=>({name:x.name,since:Math.round((await stat(join(root,x.name)).catch(()=>undefined))?.birthtimeMs||Date.now()),...(sizes.get(x.name)?{size:sizes.get(x.name).size}:{})})))
    weighing??=(async()=>{for(const x of list)if(!closed&&!(sizes.get(x.name)?.at>Date.now()-86400000)){const size=Math.round(await weight(join(root,x.name))/1e8)/10;sizes.set(x.name,{size,at:Date.now()});const on=shelf.find(y=>y.name===x.name);if(on&&on.size!==size){on.size=size;changed()}}})().catch(()=>{}).finally(()=>{weighing=undefined})
  }
  const refresh=()=>looking??=look(dir()).then(async x=>{found=x;heed();looked=Date.now();await stock();changed()}).finally(()=>{looking=undefined})
  async function unpack(file,to,whole){
    mkdirSync(to,{recursive:true});const zip=/\.(zip|nupkg)$/.test(file),[tool,args]=zip&&!win&&!mac?['unzip',['-q',file,'-d',to]]:[win?join(process.env.SystemRoot??'C:\\Windows','System32','tar.exe'):'tar',['-xf',file,'-C',to]]
    await new Promise((yes,no)=>execFile(tool,args,{windowsHide:true,timeout:900000},e=>e?no(new RangeError('The download could not be unpacked')):yes()))
    // Most archives hold one folder with everything in it.
    const list=readdirSync(to);return !whole&&list.length===1&&!list[0].endsWith('.exe')&&(await listed(to))[0].isDirectory()?join(to,list[0]):to
  }
  // Only ready-made packages: nothing of them is run while they are put in.
  async function packs(at,want,need,job){
    job.state='packages';changed()
    const list=Object.entries(want.packs??{}).map(([k,v])=>k+'=='+v);if(list.length)await new Promise((yes,no)=>execFile(at,['-m','pip','install','--only-binary',':all:','--no-input','--disable-pip-version-check','--no-warn-script-location',...list],{windowsHide:true,timeout:1800000,maxBuffer:16e6,signal:stopper.signal,env:{...process.env,PYTHONNOUSERSITE:'1',PIP_USER:'0',PIP_CONFIG_FILE:os.devNull}},(e,out,err)=>{if(!e)return yes();log('pip: '+String(err).slice(-600));const none=/No matching distribution found for (\S+)/.exec(err)?.[1]?.replace('==',' '),clash=/ResolutionImpossible|conflicting dependencies/.test(err);no(Object.assign(new RangeError(none||clash?`Python ${want.version} is installed, but ${none?none+' is not made for it':'its packages do not go together'}. Let Workstreams find versions that fit, or type another Python version under Tools, such as ${want.version.replace(/^3\.(\d+).*/,(_,n)=>'3.'+(n-1))}`:`Python ${want.version} is installed, but its packages could not be fetched. Check the connection`),{there:true,unfit:!!none||clash}))}))
    found=await look(dir());if(pick([need],found.filter(x=>x.own)).missing.length)throw new RangeError(label(need)+' does not find its packages')
  }
  async function one(need,job){
    const root=dir(),want=parts(need);mkdirSync(root,{recursive:true})
    if(made.has(want.tool))return cook(made.get(want.tool),want.version,job)
    const free=statfsSync(root);if(free.bavail*free.bsize<3*1024**3)throw new RangeError('Less than 3 GB are free there')
    // The right one is there, but without the packages that the scripts need.
    const there=want.tool==='python'&&want.exact&&found?.find(t=>t.name==='python'&&t.own&&t.version===want.version);if(there)return packs(there.at,want,need,job)
    const s=await sources[want.tool](want,net);if(!s)throw new RangeError('There is no download of it for this computer')
    const temp=join(root,'.new-'+uid().slice(0,8)),file=join(temp,basename(new URL(s.url).pathname));mkdirSync(temp)
    try{
      const r=await fetched(s.url,3600000),sum=createHash(s.algo);job.total=Number(r.headers.get('content-length'))||0;let told=Date.now()
      await pipeline(r.body,async function*(all){for await(const c of all){sum.update(c);job.got+=c.length;if(Date.now()-told>2000){told=Date.now();changed()}yield c}},createWriteStream(file))
      if(sum.digest('hex')!==String(s.sum).toLowerCase())throw new RangeError('The download does not have the checksum that its makers publish, so it was thrown away')
      job.state='unpacking';changed();const from=await unpack(file,join(temp,'out'))
      if(want.tool==='dotnet'){
        // Several versions share one folder. The starter of the newest one runs them all.
        const to=join(root,'dotnet'),had=found?.find(x=>x.name==='dotnet'&&x.own)?.version,newer=!had||more(s.version,had)>0
        mkdirSync(to,{recursive:true});for(const x of await listed(from))if(x.isDirectory())await cp(join(from,x.name),join(to,x.name),{recursive:true,force:true});else if(newer)await cp(join(from,x.name),join(to,x.name),{force:true})
        // It prepares itself in the home folder on its first run. Sessions may not write there.
        await ask(join(to,'dotnet'+(win?'.exe':'')),['new','list','console'],{...process.env,DOTNET_NOLOGO:'1',DOTNET_CLI_TELEMETRY_OPTOUT:'1',DOTNET_GENERATE_ASPNET_CERTIFICATE:'false'})
      }else{const to=join(root,want.tool+'-'+s.version);if(existsSync(to))await rm(to,{recursive:true,force:true});renameSync(from,to)}
    }finally{await rm(temp,{recursive:true,force:true}).catch(()=>{})}
    if(want.packs)return packs(join(root,'python-'+s.version,'tools','python.exe'),want,need,job)
    found=await look(root);if(pick([need],found.filter(x=>x.own)).missing.length)throw new RangeError(label(need)+' was unpacked but does not start there')
  }
  const heed=()=>teach('folder',(found??[]).filter(t=>t.made).map(t=>({tool:t.name,name:t.label,names:t.names})))
  const mySystem=win?'windows':mac?'macos':'linux'
  // Big downloads are kept until the tool is in place, so that the trial and the installation fetch them once.
  const store=()=>join(dir(),'.files'),cached=(url,name)=>join(store(),createHash('sha1').update(url).digest('hex').slice(0,16)+'-'+name.slice(-80).replace(/[^\w.+-]/g,'_'))
  const nameOfUrl=url=>{const s=new URL(url).pathname.split('/').filter(Boolean).at(-1)??'file';try{return decodeURIComponent(s)}catch{return s}}
  const hashed=async(file,algos)=>{const all=algos.map(a=>createHash(a));for await(const c of createReadStream(file))for(const h of all)h.update(c);return Object.fromEntries(algos.map((a,i)=>[a,all[i].digest('hex')]))}
  async function download(url,job,sum,tool){
    const name=nameOfUrl(url),file=cached(url,name),algo=sum?.split(':')[0]??'sha256';mkdirSync(store(),{recursive:true})
    const right=async f=>{const x=(await hashed(f,[algo]))[algo];return !sum||sum===algo+':'+x?{file,sum:algo+':'+x,size:statSync(f).size}:undefined}
    if(existsSync(file)){const x=await right(file);if(x)return x;await rm(file,{force:true})}
    const r=await fetched(url,7200000).catch(e=>{throw new RangeError(e instanceof RangeError?e.message+' for '+url:'No answer from '+url)}),size=Number(r.headers.get('content-length'))||0
    // Another version of the tool here often has the same big files. They are taken from there and not fetched again.
    if(sum&&size>2e7&&tool)for(const f of await alike(tool,name,size))if(await right(f).catch(()=>undefined)){await r.body?.cancel().catch(()=>{});try{linkSync(f,file)}catch{await copyFile(f,file)}return {file,sum,size}}
    const free=statfsSync(dir());if(size&&free.bavail*free.bsize<size*2.5+2*1024**3){await r.body?.cancel().catch(()=>{});throw new RangeError('Not enough space is free for '+name)}
    job.total=(job.total||0)+size;job.state='loading';let told=Date.now();const part=file+'.part'
    try{await pipeline(r.body,async function*(all){for await(const c of all){job.got=(job.got||0)+c.length;if(Date.now()-told>2000){told=Date.now();changed()}yield c}},createWriteStream(part))}catch(e){await rm(part,{force:true}).catch(()=>{});throw new RangeError('The download of '+name+' was interrupted')}
    const x=await right(part);if(!x){await rm(part,{force:true});throw new RangeError(name+' does not have the checksum that was written down for it, so it was thrown away')}
    renameSync(part,file);return x
  }
  async function alike(tool,name,size){
    const out=[],seek=async(at,depth)=>{for(const x of await listed(at)){const f=join(at,x.name);if(x.isDirectory()&&depth)await seek(f,depth-1);else if(x.isFile()&&x.name===name&&(await stat(f).catch(()=>undefined))?.size===size)out.push(f)}}
    for(const x of await listed(dir()))if(x.isDirectory()&&(x.name===tool||x.name.startsWith(tool+'-')))await seek(join(dir(),x.name),6);return out
  }
  async function weigh(recipe,version,job={}){
    const part=partFor(recipe,mySystem),out={...recipe.sums?.[version]};for(const s of systemsOf(recipe))for(const f of recipe[s].files){
      const url=fill(f.url,version);if(out[url])continue
      if(f.sum&&version===recipe.version&&!f.sumAt){out[url]={sum:f.sum};continue}
      const at=f.sumAt&&fill(f.sumAt,version),told=at&&sumIn(await net.text(at).catch(()=>{throw new RangeError('The page with the checksum could not be read: '+at)}),nameOfUrl(url))
      if(told){if(f.sum&&version===recipe.version&&f.sum.split(':')[0]===told.split(':')[0]&&f.sum!==told)throw new RangeError('The page of the makers names another checksum for '+nameOfUrl(url)+' than the recipe');out[url]={sum:told};continue}
      if(f.sum&&version===recipe.version){out[url]={sum:f.sum};continue}
      // Nobody publishes it. Of other systems only the address is known, and their own computer measures it.
      if(recipe[s]!==part)continue
      const x=await download(url,job);out[url]={sum:x.sum,size:x.size}
    }
    return out
  }
  async function choose(recipe,need,version){
    const part=partFor(recipe,mySystem)??recipe[systemsOf(recipe)[0]],mine=versionsOf(need,[{name:recipe.tool,version:recipe.version}])[0]
    if(version){if(version===recipe.version||recipe.sums?.[version])return version;return systemsOf(recipe).every(s=>flexible(recipe,s))&&await answers(recipe,part,version)?version:undefined}
    if(!recipe.latest||!systemsOf(recipe).every(s=>flexible(recipe,s)))return mine
    const list=offered(await net.text(recipe.latest.url),recipe.latest.find);for(const v of versionsOf(need,list.map(version=>({name:recipe.tool,version}))).slice(0,3))if(v===recipe.version||await answers(recipe,part,v))return v
    return mine
  }
  // The makers announce a version before all of its files are there.
  async function answers(recipe,part,version){for(const f of part.files){const r=await get(fill(f.url,version),{method:'HEAD',headers:{'user-agent':'workstreams'},signal:AbortSignal.any([stopper.signal,AbortSignal.timeout(20000)])}).catch(()=>undefined);if(!r?.ok)return false}return true}
  // "%ProgramFiles%/Tool/*/bin": what is there, newest name first.
  async function places(path){
    const whole=path.replace(/%([^%]+)%/g,(x,k)=>process.env[k]??x).replaceAll('\\','/'),[first,...rest]=whole.split('/');let now=[first===''?'/':first+'/']
    for(const s of rest){if(!s.includes('*')){now=now.map(x=>join(x,s));continue}const re=RegExp('^'+s.split('*').map(x=>x.replace(/[.+?^$(){}|[\]\\]/g,'\\$&')).join('.*')+'$','i'),next=[];for(const at of now)for(const x of await listed(at))if(x.isDirectory()&&re.test(x.name))next.push(join(at,x.name));now=next.reverse()}
    const out=[];for(const x of now)if(await exists(x))out.push(x);return out
  }
  // Which version is there, by the recipe's own way to tell. Nothing when it is another one, or none.
  async function proves(recipe,part,root,version){
    const {check}=part;if(check.exists&&!await exists(join(root,fill(check.exists,version))))return {why:'There is no '+fill(check.exists,version)}
    if(!check.run)return {version}
    const file=join(root,fill(check.run[0],version));if(!await exists(file))return {why:'There is no '+fill(check.run[0],version)}
    const env={...process.env,...Object.fromEntries(Object.entries(part.env??{}).map(([k,v])=>[k,fill(v,version).replaceAll('{dir}',root)])),PATH:[...(part.path??[]).map(p=>join(root,fill(p,version))),process.env.PATH].join(delimiter)}
    const x=await run(file,check.run.slice(1).map(y=>fill(y,version)),{cwd:root,env,timeout:120000}),said=pattern(check.find,'')?.exec(x.out)?.[1];if(!said)return {why:check.run.join(' ')+' did not tell its version. It printed: '+(x.out.trim().slice(-500)||'nothing')+(x.code?' (exit code '+x.code+')':'')}
    return agrees(said,version)?{version}:{why:`It is version ${said} and not ${version}`}
  }
  async function script(recipe,part,at,files,version,temp){
    const vars={TOOL_DIR:at,TOOL_VERSION:version,TOOL_FILES:files,TOOLS:dir()},env={...process.env,...vars};for(const k of Object.keys(env))if(/^(WORKSTREAMS_|ELECTRON_RUN_AS_NODE$)/.test(k))delete env[k]
    if(!win){if(part.admin)throw new RangeError('Workstreams can ask for administrator rights on Windows only');const f=join(temp,'recipe.sh');writeFileSync(f,part.script+'\n');return run('sh',[f],{cwd:at,env,timeout:7200000})}
    const shell=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),f=join(temp,'recipe.ps1'),said=join(temp,'said.txt'),quote=s=>"'"+String(s).replaceAll("'","''")+"'"
    writeFileSync(f,'\uFEFF$ErrorActionPreference="Stop"\r\n'+Object.entries(vars).map(([k,v])=>`$env:${k}=${quote(v)}`).join('\r\n')+`\r\nSet-Location -LiteralPath ${quote(at)}\r\n`+part.script.replace(/\r?\n/g,'\r\n')+'\r\n')
    const args=['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass'];if(!part.admin)return run(shell,[...args,'-File',f],{cwd:at,env,timeout:7200000})
    // Windows asks the owner. What is started like this cannot print here, so it writes into a file.
    const inner=`& ${quote(f)} *> ${quote(said)}; exit $LASTEXITCODE`,x=await run(shell,[...args,'-Command',`try{$p=Start-Process -FilePath ${quote(shell)} -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${Buffer.from(inner,'utf16le').toString('base64')}';exit $p.ExitCode}catch{Write-Output 'NOT_ALLOWED';exit 1}`],{cwd:temp,env,timeout:7200000})
    if(x.out.includes('NOT_ALLOWED'))throw Object.assign(new RangeError('Windows asked for administrator rights and did not get them'),{owner:true})
    return {code:x.code,out:await readFile(said).then(b=>b[0]===0xff?b.toString('utf16le'):b.toString(),()=>x.out)}
  }
  async function cook(recipe,version,job,trial){
    const root=dir(),part=partFor(recipe,mySystem);if(!part)throw new RangeError('The recipe of '+recipe.name+' says nothing for this system')
    const id=recipe.tool+'-'+version,target=join(root,trial?'.try-'+uid().slice(0,8):id),temp=join(root,'.new-'+uid().slice(0,8)),files=join(temp,'files'),out=join(temp,'out');mkdirSync(files,{recursive:true});mkdirSync(out)
    const note=at=>{const to=p=>fill(p,version);writeFileSync(join(target,'tool.json'),JSON.stringify({name:recipe.tool,made:true,version,label:recipe.name,names:recipe.names,about:recipe.about,...(at?{outside:at}:{}),...(part.start?{start:to(part.start)}:{}),...(part.path?{path:part.path.map(to)}:{}),...(part.env?{env:Object.fromEntries(Object.entries(part.env).map(([k,v])=>[k,to(v)]))}:{})},null,1))}
    const there=async()=>{for(const at of await places(fill(part.outside,version)))if(!(await proves(recipe,part,at,version)).why)return at}
    let old,begun=false
    try{
      // Outside of the folder for tools it may be there already, by hand or from before.
      if(part.outside){const at=await there();if(at){if(!trial){mkdirSync(target,{recursive:true});note(at);await mark2()}return {at,had:true}}}
      const sums={...await weigh(recipe,version,job)}
      for(const f of part.files){
        const url=fill(f.url,version),got=await download(url,job,sums[url]?.sum,recipe.tool),name=f.as?fill(f.as,version):nameOfUrl(url);sums[url]??={sum:got.sum,size:got.size}
        if(f.setup){mkdirSync(dirname(join(files,name)),{recursive:true});await put1(got.file,join(files,name));continue}
        const to=join(out,f.to?fill(f.to,version):'');mkdirSync(to,{recursive:true})
        if(f.unpack!==false&&/\.(zip|nupkg|7z|tar|tgz|tbz2|txz|tar\.\w+)$/i.test(nameOfUrl(url))){
          job.state='unpacking';changed();const raw=join(temp,'raw-'+uid().slice(0,6)),from=await unpack(got.file,raw,f.whole);for(const x of await listed(from)){const end=join(to,x.name);if(existsSync(end))await cp(join(from,x.name),end,{recursive:true,force:true});else renameSync(join(from,x.name),end)}
        }else{mkdirSync(dirname(join(to,name)),{recursive:true});await put1(got.file,join(to,name))}
      }
      if(existsSync(target)){old=join(root,'.old-'+uid().slice(0,8));try{renameSync(target,old)}catch{old=undefined;throw new RangeError('A program still uses '+recipe.name+'. Close it and try again')}}
      renameSync(out,target);begun=true
      if(part.script){job.state='setup';changed();const x=await script(recipe,part,target,files,version,temp);if(x.code&&x.code!==3010)throw new RangeError(`The script ended with exit code ${x.code}: `+(x.out.trim().slice(-1500)||'it printed nothing'))}
      const at=part.outside?await there():target,x=at&&await proves(recipe,part,at,version);if(!at)throw new RangeError('After the installation nothing of that version was found in '+fill(part.outside,version));if(x.why)throw new RangeError(x.why)
      if(part.start&&!await exists(join(at,fill(part.start,version))))throw new RangeError('There is no '+fill(part.start,version))
      for(const p of part.path??[])if(!await exists(join(at,fill(p,version))))throw new RangeError('There is no folder '+fill(p,version))
      note(part.outside?at:undefined)
      if(!trial){const was=old;old=undefined;if(was)await rm(was,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});await rm(store(),{recursive:true,force:true}).catch(()=>{});await mark2();if(!found.some(t=>t.made&&t.name===recipe.tool&&t.version===version))throw new RangeError(recipe.name+' was installed but is not found there')}
      return {at,sums}
    }catch(e){
      if(begun&&!trial)await rm(target,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});if(old&&!existsSync(target))try{renameSync(old,target)}catch{/* It stays beside it. */}
      throw e
    }finally{await rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});if(trial)await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{})}
  }
  // Inside of the folder for tools one copy on the disk is enough.
  const put1=async(from,to)=>{try{linkSync(from,to)}catch{await copyFile(from,to)}},mark2=async()=>{found=await look(dir());heed()}
  return {
    refresh,
    /** The exact version that an installation of this need would bring, or nothing when its makers do not have it. */
    async resolve(need,version){const x=parts(need);if(!able(need))return;if(made.has(x.tool))return choose(made.get(x.tool),need,version);const s=await sources[x.tool](version?{...x,version,exact:true}:x,net);return s?.version.replace(/-net$/,'')},
    /** The versions of Python packages that exist for these versions of Python and go together: {packs, without}. */
    fit:(want,pythons)=>fitting(want,pythons,{...net,plat:win&&arch==='arm64'?'win_arm64':'win_amd64'}),
    /** undefined until they were looked for. */
    list:()=>found,
    /** When that was. */
    looked:()=>looked,
    /** What is in the folder for tools: [{name, since, size in GB}]. */
    folders:()=>shelf,
    /** Deletes one of them. Only a folder that lies directly in there. */
    async remove(name){
      const x=(await listed(dir())).find(x=>x.name===name&&x.isDirectory()&&!x.isSymbolicLink()&&!x.name.startsWith('.'));if(!x||basename(name)!==name)throw new RangeError('This tool is not there any more')
      if([...jobs.values()].some(j=>j.state!=='failed'))throw new RangeError('Something is being installed there. Try again when that is done')
      // Renamed first: if a program still uses it, nothing is half deleted.
      const at=join(dir(),name),gone=join(dir(),'.old-'+uid().slice(0,8));try{renameSync(at,gone)}catch{throw new RangeError('A program still uses '+name+'. Close it and try again')}
      sizes.delete(name);await rm(gone,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});await refresh()
    },
    /** What is being installed, and what went wrong. */
    jobs:()=>[...jobs.values()].map(({need,state,got,total,why,there,unfit})=>({need,state,...(there?{there}:{}),...(unfit?{unfit}:{}),...(total?{part:Math.round(got/total*20)*5}:{}),...(why?{why}:{})})),
    install(needs){
      for(const need of needs){
        if(typeof need!=='string'||need.length>1000||!able(need))throw new RangeError('Workstreams cannot install '+String(need).slice(0,60)+' by itself')
        if(jobs.has(need)&&jobs.get(need).state!=='failed')continue
        const job={need,state:'waiting',got:0,total:0};jobs.set(need,job)
        turn=turn.then(async()=>{if(closed)return;job.state='loading';changed();try{await one(need,job);jobs.delete(need);await stock()}catch(e){job.state='failed';job.why=e instanceof RangeError?e.message:'The download was interrupted';Object.assign(job,{there:!!e.there,unfit:!!e.unfit});log(`${need}: ${e.message}`)}changed()})
      }
      changed();return turn
    },
    /** The recipes that hold now. They come from the main computer. */
    learn(list){for(const r of list)made.set(r.tool,r);teach('recipes',[...made.values()].map(r=>({...r,systems:systemsOf(r)})))},
    recipes:()=>[...made.values()],
    /** The checksums of a version: {address: {sum,size}}. What the makers do not publish is measured once, and then counts for all computers. */
    weigh,
    /** Carries a recipe out in a folder of its own, which goes away again. Throws with why it did not work. */
    trial(recipe,job={}){const go=turn.then(()=>cook(recipe,recipe.version,Object.assign(job,{got:0}),true));turn=go.catch(()=>{});return go},
    forget(need){if(jobs.get(need)?.state==='failed'){jobs.delete(need);changed()}},
    close(){closed=true;stopper.abort()}
  }
}
