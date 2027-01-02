import {delimiter,dirname,join} from 'node:path'
import {lacks,words} from './facts.js'

// What a project needs and what a computer has. A need is a few words: "godot 4.8 .net", "node 24", "git-lfs", "16 gb graphics",
// or a tag of a computer such as "headset".
const names={godot:'Godot',dotnet:'.NET',node:'Node',python:'Python',blender:'Blender','git-lfs':'Git LFS',git:'Git',go:'Go',cargo:'Rust',cmake:'CMake',ninja:'Ninja',java:'Java',ffmpeg:'FFmpeg',docker:'Docker',pnpm:'pnpm',yarn:'Yarn',bun:'Bun',deno:'Deno',ruby:'Ruby',php:'PHP',make:'Make',gcc:'GCC',clang:'Clang'}
const other={'.net':'dotnet','.net sdk':'dotnet','dotnet sdk':'dotnet','node.js':'node',nodejs:'node',rust:'cargo',python3:'python','git lfs':'git-lfs',golang:'go'}
// Tools that got a recipe, on top of those above: {tool: {name, names, systems}}. by: who says so. The main computer knows the recipes, and every computer
// reads in its folder for tools what was made from one.
const taught=new Map(),all=()=>[...taught.values()].flat(),ofTool=tool=>all().find(x=>x.tool===tool)
export const teach=(by,list)=>{taught.set(by,list.map(({tool,name,names=[],systems=[]})=>({tool,name,names:names.map(n=>String(n).toLowerCase()),systems})))}
const titled=tool=>Object.hasOwn(names,tool)?names[tool]:ofTool(tool)?.name??tool
export function parts(need){
  const [s,also]=String(need).trim().toLowerCase().replace(/\s+/g,' ').split(' +'),m=/^(.+?)(?: (=?)v?(\d+(?:\.\d+){0,3}))?( (?:\.net|mono|c#))?$/.exec(s),said=m?.[1]??s,tool=Object.hasOwn(other,said)?other[said]:Object.hasOwn(names,said)?said:all().find(x=>x.tool===said||x.names.includes(said))?.tool??said
  return Object.hasOwn(names,tool)||ofTool(tool)?{tool,...(m[3]?{version:m[3]}:{}),...(m[2]?{exact:true}:{}),...(m[2]&&also?{packs:Object.fromEntries(also.split(',').map(x=>x.split('==')))}:{}),...(tool==='godot'&&m[4]?{net:true}:{})}:{tool:''}
}
/** The same need in the same words, however it was typed. */
export function tidy(need){const x=parts(need);return x.tool?x.tool+(x.version?' '+x.version:'')+(x.net?' .net':''):words(need)[0]??''}
export function label(need){const x=parts(need);return x.tool?titled(x.tool)+(x.version?' '+x.version:'')+(x.net?' (.NET)':''):need.replace(/\bgb\b/,'GB').replace(/^./,c=>c.toUpperCase())}
/** Godot changes a project when a newer version opens it, so there it has to be the same one. Elsewhere newer is fine within reason. */
export function meets(tool,has,want){
  if(!want)return true;if(!has)return true
  const a=has.split('.').map(Number),b=want.split('.').map(Number);if(tool==='godot')return b.slice(0,2).every((n,i)=>n===(a[i]??0))&&(a[2]??0)>=(b[2]??0)
  if(tool==='python'&&a[0]!==b[0])return false
  for(let i=0;i<b.length;i++)if((a[i]??0)!==b[i])return (a[i]??0)>b[i];return true
}
const makes=['node','python','godot','dotnet','blender']
/** Whether Workstreams can put this tool on a computer with that system by itself. */
export const able=(need,sys=process.platform==='win32'?'windows':process.platform==='darwin'?'macos':'linux')=>{const {tool}=parts(need);return !!ofTool(tool)?.systems.includes(sys)||makes.includes(tool)&&!(tool==='python'&&sys!=='windows')&&!(['blender','godot'].includes(tool)&&sys==='macos')}
/** The Python packages that are kept the same too: what scripts import, and what it is called where it comes from. No other ones are ever fetched. */
export const packages={numpy:'numpy',scipy:'scipy',pil:'pillow',cv2:'opencv-python',skimage:'scikit-image',sklearn:'scikit-learn',matplotlib:'matplotlib',pandas:'pandas',shapely:'shapely',pyproj:'pyproj',laspy:'laspy',trimesh:'trimesh',soundfile:'soundfile',sounddevice:'sounddevice',librosa:'librosa',imageio:'imageio',requests:'requests',yaml:'pyyaml',psutil:'psutil',networkx:'networkx',tqdm:'tqdm',pytest:'pytest',mutagen:'mutagen',fonttools:'fonttools',lxml:'lxml',openpyxl:'openpyxl'}
/** The same needs, each in the version that all computers agreed on. kit: {need: version}. Such a one only counts from the folder for tools. */
export const fixed=(needs,kit={},sys)=>needs.map(n=>{if(!kit?.[n]||!able(n,sys))return n;const x=parts(n);const also=x.tool==='python'?Object.entries(kit['#packages']??{}).map(([k,v])=>k+'=='+v).sort().join():'';return x.tool+' ='+kit[n]+(x.net?' .net':'')+(also?' +'+also:'')})
/** The versions of a tool that are there and fit the need: those from the folder for tools first, then the newest. */
export function versionsOf(need,tools){
  const x=parts(need),list=tools.filter(t=>t.name===x.tool&&!t.early&&(!x.net||t.net)).flatMap(t=>x.tool==='dotnet'?(t.all??[t.version]).filter(v=>!x.version||v.split('.')[0]===x.version.split('.')[0]).map(version=>({version,own:!!t.own})):t.version&&meets(x.tool,t.version,x.version)?[{version:t.version,own:!!t.own}]:[])
  const newer=(a,b)=>{const m=a.split('.').map(Number),n=b.split('.').map(Number);for(let i=0;i<4;i++)if((m[i]??0)!==(n[i]??0))return (n[i]??0)-(m[i]??0);return 0}
  return [...new Set(list.sort((a,b)=>b.own-a.own||newer(a.version,b.version)).map(t=>t.version))]
}
const best=(a,b)=>!!b.first-!!a.first||!!a.early-!!b.early||!!b.own-!!a.own
/** Which tool of a computer meets which need, and what is missing. */
export function pick(needs,tools){
  const found=[],missing=[],frames=[]
  for(const need of needs){
    const x=parts(need);if(!x.tool)continue;if(x.tool==='dotnet'){frames.push(need);continue}
    const t=tools.filter(t=>t.name===x.tool&&(!x.net||t.net)&&(x.exact?t.own&&t.version===x.version&&Object.entries(x.packs??{}).every(([k,v])=>t.packs?.[k]===v):meets(x.tool,t.version,x.version))).sort(best)[0];if(t)found.push({need,tool:t});else missing.push(need)
  }
  // One installation of .NET knows nothing of another one, so all versions have to be in the same.
  if(frames.length){
    const fits=(t,need)=>{const x=parts(need),v=x.version?.split('.')[0];if(x.exact)return !!t.own&&(t.all??[]).includes(x.version);return !v||Math.max(0,...t.sdks)>=v&&t.runs.includes(Number(v))},all=tools.filter(t=>t.name==='dotnet').sort(best)
    const t=all.find(t=>frames.every(n=>fits(t,n)))??all.map(t=>[t,frames.filter(n=>fits(t,n)).length]).sort((a,b)=>b[1]-a[1])[0]?.[0]
    for(const need of frames)if(t&&fits(t,need))found.push({need,tool:t});else missing.push(need)
  }
  return {found,missing}
}
/** What a project needs: from its files, plus what the owner added, without what he took away. */
export function needsOf(p){
  const n=p.needs??{},add=n.add??[],no=new Set(n.no??[]),named=new Set(add.map(x=>parts(x).tool).filter(x=>x&&x!=='dotnet'))
  return [...new Set([...(n.sure??[]).filter(x=>!named.has(parts(x).tool)),...add])].filter(x=>!no.has(x))
}
// An objective or a milestone can need a tool in another version than its project: o.tools=[{need,label,why,latest,also}]. Its objectives follow the milestone.
// also: beside the version that is there, not instead of it. The first one is the one that commands find.
const joined=(needs,list)=>{let out=[...needs];for(const {need,also} of list){const {tool}=parts(need);if(tool&&tool!=='dotnet'&&!also)out=out.filter(x=>parts(x).tool!==tool);if(!out.includes(need))out.push(need)}return out}
/** What an objective asked for beyond its project, the newest word last. */
export const toolsOf=(p,o)=>{o=o?.main??o;const up=o?.parent&&p.objectives.find(x=>x.id===o.parent);return [...(up?.tools??[]),...(o?.tools??[])]}
/** The project as one objective needs it: the same, or with its own tools. */
export function equipped(p,o){const list=toolsOf(p,o);return list.length?{...p,needs:{...p.needs,sure:[],maybe:[],found:[],no:[],add:joined(needsOf(p),list)}}:p}
/** The project, and once more for every way in which unfinished work needs it differently. */
export const variants=p=>[p,...new Map(p.objectives.filter(o=>o.state!=='accepted'&&o.tools?.length).map(o=>{const x=equipped(p,o);return [needsOf(x).join(),x]})).values()]
/** What a planner or a lead wants, checked: [{need,label,why,latest,pin}]. Nothing for what is there already in that version. firm: latest:false pins what follows the newest version now. */
export function choices(list,have=[],kit,firm){
  const out=new Map();for(const x of (Array.isArray(list)?list:[]).slice(0,12)){
    const said=String(x?.need??'').replace(/\s+/g,' ').trim();if(!said||said.length>60||/ =/.test(said))continue
    const need=tidy(said),now=!!kit?.['#latest']?.[need],pin=firm&&(x.latest===false||x.pin===true);if(have.includes(need)&&!(x.latest===true&&!now)&&!(pin&&now))continue;const why=String(x.why??'').replace(/\s+/g,' ').trim().slice(0,300);out.set(need,{need,label:parts(need).tool?label(need):said,...(why?{why}:{}),...(x.also===true&&have.some(y=>parts(y).tool&&parts(y).tool===parts(need).tool)?{also:true}:{}),...(x.latest===true?{latest:true}:pin?{pin:true}:{})})
  }
  return [...out.values()]
}
/** The tools of a project in words, with the versions that were agreed on. */
export const agreedOn=(p,kit)=>needsOf(p).filter(n=>parts(n).tool).map(n=>label(n)+(kit?.[n]?` (${kit[n]}, ${kit['#latest']?.[n]?'follows the newest':'pinned'})`:'')).join(', ')
/** Whether Workstreams can tell by itself if a computer has it: a tool it knows, or an amount of memory. */
export const known=need=>!!parts(need).tool||/^\d+ gb( graphics)?$/.test(need)
/** What a session found beyond that. There are more tools than any list could hold, so each is shown, and none stops anything: [{need,name,why}]. */
export function extras(p){const no=new Set(p.needs?.no??[]),have=new Set(needsOf(p));return (p.needs?.found??[]).filter(x=>!known(x.need)&&!no.has(x.need)&&!have.has(x.need))}
/** What the files or a session suggest, and the owner has not decided yet: [{need,why}]. */
export function hints(p){
  const n=p.needs??{},have=needsOf(p),no=new Set(n.no??[]),seen=new Set(),out=[]
  for(const x of [...(n.found??[]).filter(x=>known(x.need)),...(n.maybe??[])]){const {tool,version}=parts(x.need);if(no.has(x.need)||have.some(y=>y===x.need||tool&&parts(y).tool===tool&&(tool!=='dotnet'||!version))||seen.has(tool||x.need))continue;seen.add(tool||x.need);out.push(x)}
  return out
}
/** What a computer lacks for a project. One with an older Workstreams does not tell its tools, so there nothing is known to be missing. */
export function shortOf(p,machine,kit){
  const needs=fixed(needsOf(p),kit,machine.facts?.system),tools=machine.facts?.tools;return [...(tools?pick(needs,tools).missing:[]),...needs.filter(x=>!parts(x).tool&&lacks(x,machine).length)]
}
const alike=(a,b)=>String(a??'').toLowerCase()===String(b??'').toLowerCase()
/** The exceptions that count for a role in a project. general: those of roles in all projects. A project that says something of its own about a role replaces them there. */
export const rulesOf=(p,role,general)=>{const own=(p.rules??[]).filter(r=>!r.role||alike(r.role,role));return [...(own.some(r=>r.role)?[]:(general??[]).filter(r=>r.role&&alike(r.role,role))),...own]}
/** Whether the owner's exceptions keep a step from a computer ('' is this one): 'never' or 'only', or nothing. A rule for a role goes before one for all. */
export function barred(p,role,id,machine,general){
  const all=rulesOf(p,role,general),hit=r=>r.words?!lacks(r.words,machine).length:r.on.includes(id)
  if(all.some(r=>r.kind==='never'&&hit(r)))return 'never'
  if(all.some(r=>r.kind==='any'))return undefined
  const only=all.filter(r=>r.kind==='only'),own=only.filter(r=>r.role),use=own.length?own:only;return use.length&&!use.some(hit)?'only':undefined
}
/** What a session uses for each need: the agreed version, or what there is as long as that one is not installed. */
export function used(needs,tools,kit){
  const list=fixed(needs,kit),miss=new Set(pick(list,tools).missing.filter(n=>parts(n).exact)),net=list.some(n=>miss.has(n)&&parts(n).tool==='dotnet')
  return pick(list.map((n,i)=>miss.has(n)||net&&parts(n).tool==='dotnet'?needs[i]:n),tools).found
}
/** What the commands of a session get, so that they find its project's tools. shy: only for tools that were installed from here. */
export function surroundings(needs,tools,shy,kit){
  const list=[],out={},key=Object.keys(process.env).find(k=>/^path$/i.test(k))??'PATH'
  for(const {tool:t} of used(needs,tools,kit)){
    if(shy&&!t.own)continue
    // Its file is called differently in every version, so a folder in the search path would not help.
    if(t.name==='godot'){if(shy||!process.env.GODOT)out.GODOT??=t.at;continue}
    if(t.name==='blender'&&(shy||!process.env.BLENDER))out.BLENDER??=t.at
    if(t.first||t.name==='git-lfs')continue
    // One from a recipe says itself what belongs to it.
    if(t.made){for(const x of t.path??[])if(!list.includes(x))list.push(x);for(const [k,v] of Object.entries(t.env??{}))out[k]??=v;continue}
    const dir=dirname(t.at);if(list.includes(dir))continue;list.push(dir)
    if(t.name==='python'&&process.platform==='win32')list.push(join(dir,'Scripts'))
    if(t.name==='dotnet'){out.DOTNET_ROOT=dir;out.DOTNET_CLI_TELEMETRY_OPTOUT='1';out.DOTNET_NOLOGO='1'}
  }
  return list.length?{...out,[key]:[...list,process.env[key]].filter(Boolean).join(delimiter)}:out
}
/** The same for the session to read. */
export function said(needs,tools,kit){
  const list=used(needs,tools,kit).filter(x=>x.tool.at!=='git lfs').map(({need,tool:t})=>{const v=t.name==='dotnet'?label(need):titled(t.name)+(t.version?' '+t.version:'')+(t.early?'-'+t.early:'')+(t.net?' (.NET)':'');return `${v}: ${t.at}`})
  return list.length?`Tools for this project on this computer: ${[...new Set(list)].join('; ')}. Use these when a text names another path.\n`:''
}
/** The tools of a project that a session has in another version than all computers agreed on: [{want, has}]. */
export function strays(needs,tools,kit){
  const list=fixed(needs,kit),miss=new Set(pick(list,tools).missing);return needs.flatMap((n,i)=>miss.has(list[i])&&parts(list[i]).exact?[{want:label(list[i]),has:versionsOf(n,tools)[0]??''}]:[])
}
/** The folder that a tool of the folder for tools lies in. */
export const folderOf=(t,f)=>{if(t?.folder)return t.folder;const root=(f?.toolsAt??'').replace(/\\/g,'/').toLowerCase()+'/',at=String(t?.at).replace(/\\/g,'/');return t?.own&&root.length>1&&at.toLowerCase().startsWith(root)?at.slice(root.length).split('/')[0]:undefined}
const big=f=>(f.tools??[]).filter(t=>t.other).map(t=>`${t.name}${t.version?' '+t.version:''}: ${t.at}${t.about?` (${t.about})`:''}`)
/** The one place for tools, for the session to read. f: the facts of its computer. plans: it plans or checks a plan, others: [{name,facts}] of the other
 *  computers. installs: its step is there to install something. */
export function shelf(f,{plans,installs,others=[]}={}){
  if(!f?.toolsAt)return ''
  const here=big(f)
  return (here.length?`Also installed here, for all projects: ${here.join('; ')}. Nobody changes them by using them: give them folders in your worktree for output, temporary files and caches.\n`:'')+
    `A tool that is missing goes into ${f.toolsAt}, into a folder named after the tool. This is the owner's rule for every computer, also when an assignment or an older text names another place.\n`+
    (plans?`So in a plan, name no other place for tools, for the models of AI tools or for what they need to run${others.length?'. On the other computers it is '+others.map(x=>`${x.facts.toolsAt} on ${x.name}${big(x.facts).length?` (there: ${big(x.facts).join('; ')})`:''}`).join(', ')+', and whatever several of them need gets the same version on each':''}.\n`:'')+
    (installs?`Installing: the folder belongs to the tool and not to an objective, so that all later work uses the same one, such as comfyui with its Python and its models inside. Downloads and caches that stay go in there too. Look first whether the tool is there already, and add to it instead of installing it twice. Other sessions may only read there, so a start script takes the folders for output, temporary files and caches from whoever calls it. At the end write a file tool.json into the folder of the tool: {"name":"comfyui","version":"0.50.0","start":"start.cmd","about":"what it is for and how to call it, in one line"}. Workstreams then tells all sessions about it. Node, Python, .NET, Godot and Blender for a project are installed by the owner with a button on the page Machines. Leave what is in an older place where it is, unless your assignment says otherwise, and name it in your report.\n`:'')
}
