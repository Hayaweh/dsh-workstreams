import {execFile} from 'node:child_process'
import {createHash,randomUUID as uid} from 'node:crypto'
import {createWriteStream,existsSync,mkdirSync,readdirSync,renameSync,statfsSync} from 'node:fs'
import {access,cp,readdir,rm} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {basename,delimiter,dirname,isAbsolute,join,parse} from 'node:path'
import os from 'node:os'
import {parts,meets,pick,label} from './match.js'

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
      let first=true;for(const at of [...path.slice(0,4),...own,...other]){const version=number(await ask(at,['-c','import sys;print("%d.%d.%d"%sys.version_info[:3])']));if(version){add({name:'python',version,at},first&&path.includes(at),own.includes(at));if(path.includes(at))first=false}}
    },
    async()=>{
      const own=inside('dotnet',exe('dotnet')),path=await onPath('dotnet'),usual=win?[join(process.env.ProgramFiles??'C:\\Program Files','dotnet','dotnet.exe')]:['/usr/share/dotnet/dotnet','/usr/local/share/dotnet/dotnet']
      for(const at of [...path.slice(0,2),...own,...usual]){
        if(!await exists(at))continue
        const sdks=[...(await ask(at,['--list-sdks'])).matchAll(/^(\d+\.\d+\.\d+)\S* /gm)].map(m=>m[1]).sort(more),runs=[...(await ask(at,['--list-runtimes'])).matchAll(/^Microsoft\.NETCore\.App (\d+)\./gm)].map(m=>Number(m[1]))
        if(sdks.length)add({name:'dotnet',version:sdks.at(-1),sdks:[...new Set(sdks.map(x=>Number(x.split('.')[0])))],runs:[...new Set(runs)],at},at===path[0],own.includes(at))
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
    async()=>{if((await onPath('git'))[0]){const version=number(await ask('git',['lfs','version']));if(version)add({name:'git-lfs',version,at:'git lfs'},true)}},
    ...plain.map(name=>async()=>{const [at]=await onPath(name);if(at){const version=['git','cargo'].includes(name)?number(await ask(at,['--version'])):name==='go'?number(await ask(at,['version'])):undefined;add({name,...(version?{version}:{}),at},true)}})
  ]
  await Promise.all(jobs.map(f=>f().catch(()=>{})));return out.sort((a,b)=>a.name.localeCompare(b.name)||more(b.version??'0',a.version??'0'))
}

const system=win?'win':mac?'osx':'linux'
// Where a tool comes from: its makers' own pages, always with the checksum they publish.
const sources={
  async node({version},{json,text}){
    const all=await json('https://nodejs.org/dist/index.json'),v=all.find(x=>version?meets('node',x.version.slice(1),version)&&x.version.split('.')[0]==='v'+version.split('.')[0]:x.lts)?.version;if(!v)return
    const file=`node-${v}-${win?'win':mac?'darwin':'linux'}-${arch}.${win?'zip':'tar.gz'}`,line=(await text(`https://nodejs.org/dist/${v}/SHASUMS256.txt`)).split('\n').find(x=>x.endsWith('  '+file));if(!line)return
    return {version:v.slice(1),url:`https://nodejs.org/dist/${v}/${file}`,algo:'sha256',sum:line.split(' ')[0]}
  },
  async python({version},{json}){
    if(!win)return
    const id=arch==='arm64'?'pythonarm64':'python',all=(await json(`https://api.nuget.org/v3-flatcontainer/${id}/index.json`)).versions.filter(x=>/^3\.\d+\.\d+$/.test(x)).sort(more),lines=[...new Set(all.map(x=>x.split('.').slice(0,2).join('.')))]
    // Without a wish the line before the newest one: packages are there for it.
    const line=version?version.split('.').length>1?version.split('.').slice(0,2).join('.'):lines.at(-2):lines.at(-2)??lines.at(-1),v=all.filter(x=>x.startsWith(line+'.')).at(-1);if(!v)return
    const entry=await json((await json(`https://api.nuget.org/v3/registration5-gz-semver2/${id}/${v}.json`)).catalogEntry)
    return {version:v,url:`https://api.nuget.org/v3-flatcontainer/${id}/${v}/${id}.${v}.nupkg`,algo:'sha512',sum:Buffer.from(entry.packageHash,'base64').toString('hex')}
  },
  async godot({version,net},{json}){
    const all=await json('https://api.github.com/repos/godotengine/godot/releases?per_page=100'),r=all.filter(x=>/^\d+\.\d+(\.\d+)?-stable$/.test(x.tag_name)&&(!version||meets('godot',x.tag_name.split('-')[0],version))).sort((a,b)=>more(b.tag_name.split('-')[0],a.tag_name.split('-')[0]))[0];if(!r)return
    const end=win?arch==='arm64'?net?'mono_windows_arm64':'windows_arm64.exe':net?'mono_win64':'win64.exe':mac?'':net?`mono_linux_${arch==='arm64'?'arm64':'x86_64'}`:`linux.${arch==='arm64'?'arm64':'x86_64'}`,file=r.assets.find(a=>end&&a.name===`Godot_v${r.tag_name}_${end}.zip`);if(!/^sha256:/.test(file?.digest??''))return
    return {version:r.tag_name.split('-')[0]+(net?'-net':''),url:file.browser_download_url,algo:'sha256',sum:file.digest.slice(7)}
  },
  async dotnet({version},{json}){
    const major=(version??'').split('.')[0]||(await json('https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json'))['releases-index'].find(x=>x['support-phase']==='active'&&x['release-type']==='lts')['channel-version'].split('.')[0]
    const r=(await json(`https://builds.dotnet.microsoft.com/dotnet/release-metadata/${major}.0/releases.json`)).releases[0],file=r.sdk.files.find(f=>f.rid===`${system}-${arch}`&&f.name===`dotnet-sdk-${system}-${arch}.${win?'zip':'tar.gz'}`);if(!file)return
    return {version:r.sdk.version,url:file.url,algo:'sha512',sum:file.hash}
  },
  async blender({version},{text}){
    if(mac)return
    const root='https://download.blender.org/release/',lines=[...new Set([...(await text(root)).matchAll(/Blender(\d+\.\d+)\//g)].map(m=>m[1]))].sort(more),line=version?version.split('.').slice(0,2).join('.'):lines.at(-1);if(!lines.includes(line))return
    const at=root+`Blender${line}/`,end=win?`windows-${arch==='arm64'?'arm64':'x64'}.zip`:'linux-x64.tar.xz',v=[...new Set([...(await text(at)).matchAll(/blender-(\d+\.\d+\.\d+)-/g)].map(m=>m[1]))].sort(more).at(-1),file=`blender-${v}-${end}`,sum=(await text(at+`blender-${v}.sha256`)).split('\n').find(x=>x.trim().endsWith(file));if(!v||!sum)return
    return {version:v,url:at+file,algo:'sha256',sum:sum.trim().split(/\s+/)[0]}
  }
}
/** Whether Workstreams can put this tool on a computer with that system by itself. */
export const able=(need,sys=win?'windows':mac?'macos':'linux')=>{const {tool}=parts(need);return tool in sources&&!(tool==='python'&&sys!=='windows')&&!(['blender','godot'].includes(tool)&&sys==='macos')}
const web={windows:{'git-lfs':'winget install GitHub.GitLFS',git:'winget install Git.Git',cargo:'winget install Rustlang.Rustup',go:'winget install GoLang.Go',cmake:'winget install Kitware.CMake',ninja:'winget install Ninja-build.Ninja',java:'winget install Microsoft.OpenJDK.21',ffmpeg:'winget install Gyan.FFmpeg',docker:'winget install Docker.DockerDesktop',pnpm:'winget install pnpm.pnpm',bun:'winget install Oven-sh.Bun',deno:'winget install DenoLand.Deno',php:'winget install PHP.PHP.8.4'},
  macos:{'git-lfs':'brew install git-lfs',git:'brew install git',cargo:'brew install rustup',go:'brew install go',cmake:'brew install cmake',ninja:'brew install ninja',java:'brew install openjdk',ffmpeg:'brew install ffmpeg',docker:'brew install --cask docker',pnpm:'brew install pnpm',bun:'brew install oven-sh/bun/bun',deno:'brew install deno',php:'brew install php',python:'brew install python',blender:'brew install --cask blender',godot:'brew install --cask godot'}}
/** The command that installs a tool by hand, if there is one. */
export const command=(need,sys)=>{const {tool,net}=parts(need);return tool==='godot'&&net&&sys==='macos'?'brew install --cask godot-mono':web[sys]?.[tool]}

export function toolbox({dir,changed=()=>{},get=(u,o)=>fetch(u,o),log=()=>{}}){
  let found,looked,closed=false,looking,turn=Promise.resolve();const jobs=new Map(),stopper=new AbortController()
  const fetched=async(u,ms=30000)=>{const r=await get(u,{headers:{'user-agent':'workstreams'},signal:AbortSignal.any([stopper.signal,AbortSignal.timeout(ms)])});if(!r.ok)throw new RangeError(`${new URL(u).host} answered ${r.status}`);return r}
  const net={json:async u=>(await fetched(u)).json(),text:async u=>(await fetched(u)).text()}
  const refresh=()=>looking??=look(dir()).then(x=>{found=x;looked=Date.now();changed()}).finally(()=>{looking=undefined})
  async function unpack(file,to){
    mkdirSync(to,{recursive:true});const zip=/\.(zip|nupkg)$/.test(file),[tool,args]=zip&&!win&&!mac?['unzip',['-q',file,'-d',to]]:[win?join(process.env.SystemRoot??'C:\\Windows','System32','tar.exe'):'tar',['-xf',file,'-C',to]]
    await new Promise((yes,no)=>execFile(tool,args,{windowsHide:true,timeout:900000},e=>e?no(new RangeError('The download could not be unpacked')):yes()))
    // Most archives hold one folder with everything in it.
    const list=readdirSync(to);return list.length===1&&!list[0].endsWith('.exe')&&(await listed(to))[0].isDirectory()?join(to,list[0]):to
  }
  async function one(need,job){
    const root=dir(),want=parts(need);mkdirSync(root,{recursive:true})
    const free=statfsSync(root);if(free.bavail*free.bsize<3*1024**3)throw new RangeError('Less than 3 GB are free there')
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
    found=await look(root);if(pick([need],found.filter(x=>x.own)).missing.length)throw new RangeError(label(need)+' was unpacked but does not start there')
  }
  return {
    refresh,
    /** undefined until they were looked for. */
    list:()=>found,
    /** When that was. */
    looked:()=>looked,
    /** What is being installed, and what went wrong. */
    jobs:()=>[...jobs.values()].map(({need,state,got,total,why})=>({need,state,...(total?{part:Math.round(got/total*20)*5}:{}),...(why?{why}:{})})),
    install(needs){
      for(const need of needs){
        if(typeof need!=='string'||need.length>60||!able(need))throw new RangeError('Workstreams cannot install '+String(need).slice(0,60)+' by itself')
        if(jobs.has(need)&&jobs.get(need).state!=='failed')continue
        const job={need,state:'waiting',got:0,total:0};jobs.set(need,job)
        turn=turn.then(async()=>{if(closed)return;job.state='loading';changed();try{await one(need,job);jobs.delete(need)}catch(e){job.state='failed';job.why=e instanceof RangeError?e.message:'The download was interrupted';log(`${need}: ${e.message}`)}changed()})
      }
      changed();return turn
    },
    forget(need){if(jobs.get(need)?.state==='failed'){jobs.delete(need);changed()}},
    close(){closed=true;stopper.abort()}
  }
}
