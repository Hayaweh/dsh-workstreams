import {delimiter,dirname,join} from 'node:path'
import {lacks,words} from './facts.js'

// What a project needs and what a computer has. A need is a few words: "godot 4.8 .net", "node 24", "git-lfs", "16 gb graphics",
// or a tag of a computer such as "headset".
const names={godot:'Godot',dotnet:'.NET',node:'Node',python:'Python',blender:'Blender','git-lfs':'Git LFS',git:'Git',go:'Go',cargo:'Rust',cmake:'CMake',ninja:'Ninja',java:'Java',ffmpeg:'FFmpeg',docker:'Docker',pnpm:'pnpm',yarn:'Yarn',bun:'Bun',deno:'Deno',ruby:'Ruby',php:'PHP',make:'Make',gcc:'GCC',clang:'Clang'}
const other={'.net':'dotnet','.net sdk':'dotnet','dotnet sdk':'dotnet','node.js':'node',nodejs:'node',rust:'cargo',python3:'python','git lfs':'git-lfs',golang:'go'}
export function parts(need){
  const s=String(need).trim().toLowerCase().replace(/\s+/g,' '),m=/^(.+?)(?: v?(\d+(?:\.\d+){0,3}))?( (?:\.net|mono|c#))?$/.exec(s),said=m?.[1]??s,tool=Object.hasOwn(other,said)?other[said]:said
  return Object.hasOwn(names,tool)?{tool,...(m[2]?{version:m[2]}:{}),...(tool==='godot'&&m[3]?{net:true}:{})}:{tool:''}
}
/** The same need in the same words, however it was typed. */
export function tidy(need){const x=parts(need);return x.tool?x.tool+(x.version?' '+x.version:'')+(x.net?' .net':''):words(need)[0]??''}
export function label(need){const x=parts(need);return x.tool?names[x.tool]+(x.version?' '+x.version:'')+(x.net?' (.NET)':''):need.replace(/\bgb\b/,'GB').replace(/^./,c=>c.toUpperCase())}
/** Godot changes a project when a newer version opens it, so there it has to be the same one. Elsewhere newer is fine within reason. */
export function meets(tool,has,want){
  if(!want)return true;if(!has)return true
  const a=has.split('.').map(Number),b=want.split('.').map(Number);if(tool==='godot')return b.slice(0,2).every((n,i)=>n===(a[i]??0))&&(a[2]??0)>=(b[2]??0)
  if(tool==='python'&&a[0]!==b[0])return false
  for(let i=0;i<b.length;i++)if((a[i]??0)!==b[i])return (a[i]??0)>b[i];return true
}
const best=(a,b)=>!!b.first-!!a.first||!!a.early-!!b.early||!!b.own-!!a.own
/** Which tool of a computer meets which need, and what is missing. */
export function pick(needs,tools){
  const found=[],missing=[],frames=[]
  for(const need of needs){
    const x=parts(need);if(!x.tool)continue;if(x.tool==='dotnet'){frames.push(need);continue}
    const t=tools.filter(t=>t.name===x.tool&&(!x.net||t.net)&&meets(x.tool,t.version,x.version)).sort(best)[0];if(t)found.push({need,tool:t});else missing.push(need)
  }
  // One installation of .NET knows nothing of another one, so all versions have to be in the same.
  if(frames.length){
    const fits=(t,need)=>{const v=parts(need).version?.split('.')[0];return !v||Math.max(0,...t.sdks)>=v&&t.runs.includes(Number(v))},all=tools.filter(t=>t.name==='dotnet').sort(best)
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
/** What the files or a session suggest, and the owner has not decided yet: [{need,why}]. */
export function hints(p){
  const n=p.needs??{},have=needsOf(p),no=new Set(n.no??[]),seen=new Set(),out=[]
  for(const x of [...(n.found??[]),...(n.maybe??[])]){const {tool,version}=parts(x.need);if(no.has(x.need)||have.some(y=>y===x.need||tool&&parts(y).tool===tool&&(tool!=='dotnet'||!version))||seen.has(tool||x.need))continue;seen.add(tool||x.need);out.push(x)}
  return out
}
/** What a computer lacks for a project. One with an older Workstreams does not tell its tools, so there nothing is known to be missing. */
export function shortOf(p,machine){
  const needs=needsOf(p),tools=machine.facts?.tools;return [...(tools?pick(needs,tools).missing:[]),...needs.filter(x=>!parts(x).tool&&lacks(x,machine).length)]
}
/** Whether the owner's exceptions keep a step from a computer ('' is this one): 'never' or 'only', or nothing. A rule for a role goes before one for all. */
export function barred(p,role,id,machine){
  const all=(p.rules??[]).filter(r=>!r.role||r.role===role),hit=r=>r.words?!lacks(r.words,machine).length:r.on.includes(id)
  if(all.some(r=>r.kind==='never'&&hit(r)))return 'never'
  const only=all.filter(r=>r.kind==='only'),own=only.filter(r=>r.role),use=own.length?own:only;return use.length&&!use.some(hit)?'only':undefined
}
/** What the commands of a session get, so that they find its project's tools. shy: only for tools that were installed from here. */
export function surroundings(needs,tools,shy){
  const list=[],out={},key=Object.keys(process.env).find(k=>/^path$/i.test(k))??'PATH'
  for(const {tool:t} of pick(needs,tools).found){
    if(shy&&!t.own)continue
    // Its file is called differently in every version, so a folder in the search path would not help.
    if(t.name==='godot'){if(shy||!process.env.GODOT)out.GODOT=t.at;continue}
    if(t.name==='blender'&&(shy||!process.env.BLENDER))out.BLENDER=t.at
    if(t.first||t.name==='git-lfs')continue
    const dir=dirname(t.at);if(list.includes(dir))continue;list.push(dir)
    if(t.name==='python'&&process.platform==='win32')list.push(join(dir,'Scripts'))
    if(t.name==='dotnet'){out.DOTNET_ROOT=dir;out.DOTNET_CLI_TELEMETRY_OPTOUT='1';out.DOTNET_NOLOGO='1'}
  }
  return list.length?{...out,[key]:[...list,process.env[key]].filter(Boolean).join(delimiter)}:out
}
/** The same for the session to read. */
export function said(needs,tools){
  const {found}=pick(needs,tools),list=found.filter(x=>x.tool.at!=='git lfs').map(({need,tool:t})=>{const v=t.name==='dotnet'?label(need):names[t.name]+(t.version?' '+t.version:'')+(t.early?'-'+t.early:'')+(t.net?' (.NET)':'');return `${v}: ${t.at}`})
  return list.length?`Tools for this project on this computer: ${[...new Set(list)].join('; ')}. Use these when a text names another path.\n`:''
}
