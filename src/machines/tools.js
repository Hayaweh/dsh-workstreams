import {execFile} from 'node:child_process'
import {createHash,randomUUID as uid} from 'node:crypto'
import {createWriteStream,existsSync,mkdirSync,readdirSync,renameSync,statfsSync} from 'node:fs'
import {access,cp,lstat,readdir,readFile,rm,stat} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {basename,delimiter,dirname,isAbsolute,join,parse,relative} from 'node:path'
import os from 'node:os'
import {fitting} from './wheels.js'
import {parts,meets,pick,label,able,packages} from './match.js'
export {able}

// The tools of this computer: which ones it has, and how to get one that is missing. What is installed from here only has to be
// unpacked. It goes into one folder beside the worktrees, needs no administrator, and changes nothing else on the computer.
const win=process.platform==='win32',mac=process.platform==='darwin',arch=process.arch
const ask=(file,args,env)=>new Promise(done=>{try{execFile(file,args,{windowsHide:true,timeout:20000,maxBuffer:4e6,...(env?{env}:{})},(e,out)=>done(e?'':String(out)))}catch{done('')}})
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
  const line=(s,n)=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,n):'',name=line(x?.name,40).toLowerCase();if(!/^[a-z0-9][a-z0-9 .+_-]*$/.test(name)||parts(name).tool)return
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

export function toolbox({dir,changed=()=>{},get=(u,o)=>fetch(u,o),log=()=>{}}){
  let found,looked,shelf=[],closed=false,looking,turn=Promise.resolve();const jobs=new Map(),stopper=new AbortController()
  const fetched=async(u,ms=30000,accept)=>{const r=await get(u,{headers:{'user-agent':'workstreams',...(accept?{accept}:{})},signal:AbortSignal.any([stopper.signal,AbortSignal.timeout(ms)])});if(!r.ok)throw new RangeError(`${new URL(u).host} answered ${r.status}`);return r}
  const net={json:async(u,accept)=>(await fetched(u,30000,accept)).json(),text:async u=>(await fetched(u)).text()}
  // The folders of the tools with their age. Their sizes come later and once a day: a big one has very many files.
  const sizes=new Map();let weighing
  async function stock(){
    const root=dir(),list=(await listed(root)).filter(x=>x.isDirectory()&&!x.name.startsWith('.'));shelf=await Promise.all(list.map(async x=>({name:x.name,since:Math.round((await stat(join(root,x.name)).catch(()=>undefined))?.birthtimeMs||Date.now()),...(sizes.get(x.name)?{size:sizes.get(x.name).size}:{})})))
    weighing??=(async()=>{for(const x of list)if(!closed&&!(sizes.get(x.name)?.at>Date.now()-86400000)){const size=Math.round(await weight(join(root,x.name))/1e8)/10;sizes.set(x.name,{size,at:Date.now()});const on=shelf.find(y=>y.name===x.name);if(on&&on.size!==size){on.size=size;changed()}}})().catch(()=>{}).finally(()=>{weighing=undefined})
  }
  const refresh=()=>looking??=look(dir()).then(async x=>{found=x;looked=Date.now();await stock();changed()}).finally(()=>{looking=undefined})
  async function unpack(file,to){
    mkdirSync(to,{recursive:true});const zip=/\.(zip|nupkg)$/.test(file),[tool,args]=zip&&!win&&!mac?['unzip',['-q',file,'-d',to]]:[win?join(process.env.SystemRoot??'C:\\Windows','System32','tar.exe'):'tar',['-xf',file,'-C',to]]
    await new Promise((yes,no)=>execFile(tool,args,{windowsHide:true,timeout:900000},e=>e?no(new RangeError('The download could not be unpacked')):yes()))
    // Most archives hold one folder with everything in it.
    const list=readdirSync(to);return list.length===1&&!list[0].endsWith('.exe')&&(await listed(to))[0].isDirectory()?join(to,list[0]):to
  }
  // Only ready-made packages: nothing of them is run while they are put in.
  async function packs(at,want,need,job){
    job.state='packages';changed()
    const list=Object.entries(want.packs??{}).map(([k,v])=>k+'=='+v);if(list.length)await new Promise((yes,no)=>execFile(at,['-m','pip','install','--only-binary',':all:','--no-input','--disable-pip-version-check','--no-warn-script-location',...list],{windowsHide:true,timeout:1800000,maxBuffer:16e6,signal:stopper.signal,env:{...process.env,PYTHONNOUSERSITE:'1',PIP_USER:'0',PIP_CONFIG_FILE:os.devNull}},(e,out,err)=>{if(!e)return yes();log('pip: '+String(err).slice(-600));const none=/No matching distribution found for (\S+)/.exec(err)?.[1]?.replace('==',' '),clash=/ResolutionImpossible|conflicting dependencies/.test(err);no(Object.assign(new RangeError(none||clash?`Python ${want.version} is installed, but ${none?none+' is not made for it':'its packages do not go together'}. Let Workstreams find versions that fit, or type another Python version under Tools, such as ${want.version.replace(/^3\.(\d+).*/,(_,n)=>'3.'+(n-1))}`:`Python ${want.version} is installed, but its packages could not be fetched. Check the connection`),{there:true,unfit:!!none||clash}))}))
    found=await look(dir());if(pick([need],found.filter(x=>x.own)).missing.length)throw new RangeError(label(need)+' does not find its packages')
  }
  async function one(need,job){
    const root=dir(),want=parts(need);mkdirSync(root,{recursive:true})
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
  return {
    refresh,
    /** The exact version that an installation of this need would bring, or nothing when its makers do not have it. */
    async resolve(need,version){const x=parts(need);if(!able(need))return;const s=await sources[x.tool](version?{...x,version,exact:true}:x,net);return s?.version.replace(/-net$/,'')},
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
    forget(need){if(jobs.get(need)?.state==='failed'){jobs.delete(need);changed()}},
    close(){closed=true;stopper.abort()}
  }
}
