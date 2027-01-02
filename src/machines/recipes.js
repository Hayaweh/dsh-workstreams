import {createHash} from 'node:crypto'
import {parts} from './match.js'

// How a tool that Workstreams does not know gets onto a computer. A session writes that down once, as a recipe; carrying it out needs no model.
// Most of it is data: where its makers keep the files, their checksums, where things are in them and how to ask for the version. A script is for what
// data cannot say. No I/O here: tools.js downloads and runs, hub.js keeps the recipes and asks the owner.

const systems=['windows','macos','linux'],builtIn=['node','python','godot','dotnet','blender']
const line=(s,n)=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,n):'',number=/^\d+(\.\d+){0,3}$/
const more=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<4;i++)if((x[i]??0)!==(y[i]??0))return (x[i]??0)-(y[i]??0);return 0}
/** A path inside of the tool: no way out of its folder. */
const inner=s=>{const x=line(s,300).replaceAll('\\','/').replace(/^\.\//,'');return !x||/^([a-z]:|\/)/i.test(x)||x.split('/').includes('..')||/[<>"|?*\0]/.test(x)?'':x}
const web=s=>{try{const u=new URL(line(s,600));return u.protocol==='https:'&&!u.username?line(s,600):''}catch{return ''}}
const fail=(tool,why)=>{throw new RangeError((tool?tool+': ':'')+why)}

/** Puts a version into an address or a path: {version}, {major}, {minor}, {patch}, {build}. */
export const fill=(s,version)=>{const v=version.split('.');return String(s).replace(/\{(version|major|minor|patch|build)\}/g,(_,k)=>k==='version'?version:v[['major','minor','patch','build'].indexOf(k)]??'0')}
/** A pattern that a session wrote runs here, over a page from the net. Repeats inside of repeats could run for ever. */
export function pattern(s,flags='g'){const x=line(s,300);if(!x||/\([^()]*[+*}][^()]*\)\s*[+*{]/.test(x))return;try{return new RegExp(x,flags)}catch{/* Not a pattern. */}}
/** The versions that a page of the makers names, newest first. */
export const offered=(text,find)=>{const re=pattern(find);return re?[...new Set([...String(text).slice(0,4e6).matchAll(re)].map(m=>m[1]??m[0]).filter(x=>number.test(x)))].sort((a,b)=>more(b,a)):[]}
/** The checksum that a page of the makers gives for a file: on its line, or behind its name as on the release pages of GitHub. */
export function sumIn(text,file){
  const hex=s=>/\b([a-f\d]{128}|[a-f\d]{96}|[a-f\d]{64})\b/i.exec(s)?.[1].toLowerCase(),t=String(text).slice(0,4e6),name=decodeURIComponent(file)
  const own=t.split('\n').find(l=>l.length<2000&&(l.includes(name)||l.includes(file))&&hex(l)),at=t.indexOf('"'+name+'"'),all=[...t.matchAll(/\b[a-f\d]{64,128}\b/gi)]
  const x=own?hex(own):at>=0?hex(t.slice(at,at+4000)):all.length===1?hex(t):undefined;return x&&algo(x)+':'+x
}
const algo=hex=>({64:'sha256',96:'sha384',128:'sha512'})[hex.length]

/** What a computer with that system needs to know, or nothing when the recipe says nothing about it. */
export const partFor=(recipe,system)=>recipe?.[system]
export const systemsOf=recipe=>systems.filter(s=>recipe[s])
/** Whether its addresses work for other versions too. */
export const flexible=(recipe,system)=>!!recipe[system]&&(recipe[system].files.length?recipe[system].files.every(f=>/\{(version|major)\}/.test(f.url)):!!recipe[system].script&&/TOOL_VERSION/.test(recipe[system].script))

/** One recipe as a session wrote it, checked. Throws a RangeError that says what is wrong, for the session. */
export function checked(x){
  const tool=line(x?.tool,60).toLowerCase(),name=line(x?.name,60)
  if(!/^[a-z\d][a-z\d+-]{0,39}$/.test(tool))fail(name||tool,'"tool" has to be a short name of small letters, digits and hyphens, without a version')
  if(builtIn.includes(tool))fail(tool,'Workstreams installs this one already')
  if(!name)fail(tool,'"name" is missing')
  const version=line(x.version,40);if(!number.test(version))fail(tool,'"version" has to be one to four numbers with dots, such as 1.4.370. What else belongs to it goes into the addresses')
  const out={tool,name,about:line(x.about,200),version,names:[...new Set([tool,tool.replaceAll('-',' '),name.toLowerCase(),...(Array.isArray(x.names)?x.names:[]).map(n=>line(n,60).toLowerCase())].filter(n=>n&&!/ \d+(\.\d+)*$/.test(n)))].slice(0,12)}
  if(x.latest){const url=web(x.latest.url);if(!url||!pattern(x.latest.find))fail(tool,'"latest" needs an https address and a pattern "find" with one group, without repeats inside of repeats');out.latest={url,find:line(x.latest.find,300)}}
  for(const s of systems)if(x[s])out[s]=forSystem(tool,x[s],s)
  if(!systemsOf(out).length)fail(tool,'It says nothing for windows, macos or linux')
  return out
}
function forSystem(tool,x,system){
  const files=(Array.isArray(x.files)?x.files:[]).slice(0,60).map(f=>{
    const url=web(f?.url);if(!url)fail(tool,'Every file needs an https address')
    const sum=line(f.sum,160).toLowerCase(),hex=sum.replace(/^sha\d+:/,'');if(sum&&!/^([a-f\d]{64}|[a-f\d]{96}|[a-f\d]{128})$/.test(hex))fail(tool,'"sum" has to be a SHA-256, SHA-384 or SHA-512 in hex')
    if(f.sumAt&&!web(f.sumAt))fail(tool,'"sumAt" has to be an https address')
    const as=inner(f.as),to=inner(f.to);if(f.as&&!as||f.to&&!to)fail(tool,'"as" and "to" have to stay inside of the folder of the tool')
    return {url,...(sum?{sum:algo(hex)+':'+hex}:{}),...(f.sumAt?{sumAt:web(f.sumAt)}:{}),...(as?{as}:{}),...(to?{to}:{}),...(f.whole?{whole:true}:{}),...(f.unpack===false?{unpack:false}:{}),...(f.setup?{setup:true}:{})}
  })
  const script=Array.isArray(x.script)?x.script.map(String).join('\n'):typeof x.script==='string'?x.script:'';if(script.length>30000)fail(tool,'The script is longer than 30,000 characters')
  if(!files.length&&!script.trim())fail(tool,'There is nothing to download and no script')
  const outside=line(x.outside,300).replaceAll('\\','/');if(outside&&(!/^([a-z]:\/|\/|%\w+(\(x86\))?%\/)/i.test(outside)||outside.split('/').includes('..')))fail(tool,'"outside" has to be a full path')
  if(x.admin&&!script.trim())fail(tool,'"admin" is for a script')
  if(x.admin&&!outside)fail(tool,'What is installed with administrator rights lies outside of the folder for tools. Say where in "outside"')
  const start=inner(x.start),run=Array.isArray(x.check?.run)?x.check.run.map(y=>line(y,300)).filter(Boolean).slice(0,12):[],exists=inner(x.check?.exists)
  if(x.start&&!start)fail(tool,'"start" has to be a path inside of the tool')
  if(!run.length&&!exists)fail(tool,'"check" is missing: a command that tells the version, or a file whose path names it')
  if(run.length&&(!inner(run[0])||!pattern(x.check.find,'')))fail(tool,'"check" needs "run" with a program inside of the tool first, and a pattern "find" with one group for the version')
  if(exists&&!run.length&&!/\{(version|major|minor)\}/.test(exists+outside))fail(tool,'The path in "exists" or "outside" has to contain the version, or nothing proves which one it is')
  const path=(Array.isArray(x.path)?x.path:[]).slice(0,8).map(p=>p==='.'?'.':inner(p));if(path.some(p=>!p))fail(tool,'"path" has folders inside of the tool')
  const env=Object.fromEntries(Object.entries(x.env??{}).slice(0,20).map(([k,v])=>{if(!/^[A-Z_][A-Z\d_]{1,60}$/i.test(k)||/^(path|pathext|comspec|systemroot|windir|home|userprofile|node_options|ld_preload|dyld_.*|workstreams_.*)$/i.test(k))fail(tool,k+' cannot be set for sessions');return [k,line(v,300)]}))
  return {files,...(script.trim()?{script}:{}),...(x.admin?{admin:true}:{}),...(outside?{outside}:{}),...(start?{start}:{}),check:{...(run.length?{run,find:line(x.check.find,300)}:{}),...(exists?{exists}:{})},...(path.length?{path}:{}),...(Object.keys(env).length?{env}:{})}
}
/** Where its files come from, for the owner. On a site that everybody can use, the account belongs to it. */
export const origins=recipe=>[...new Set(systemsOf(recipe).flatMap(s=>recipe[s].files.map(f=>{const u=new URL(f.url.replace(/[{}]/g,'')),shared=/(^|\.)(github\.com|githubusercontent\.com|gitlab\.com|huggingface\.co|sourceforge\.net|bitbucket\.org|codeberg\.org)$/.test(u.hostname);return u.hostname+(shared?'/'+u.pathname.split('/').filter(Boolean).slice(0,2).join('/'):'')})))].sort()
/** What the owner agreed to. As long as it stays the same, a corrected recipe needs no new word of his. */
export const pledge=recipe=>createHash('sha256').update(JSON.stringify([recipe.tool,origins(recipe),systemsOf(recipe).map(s=>[s,recipe[s].script??'',!!recipe[s].admin])])).digest('hex')

/** What came back: {recipes, wrong: what is missing or not right, for the session}. asked: [{need,label}]. Nothing when there is no list at all. */
export function written(text,asked){
  const all=[...String(text).matchAll(/```recipes\s*([\s\S]*?)```/g)].at(-1)?.[1];if(!all)return
  let list;try{list=JSON.parse(all)}catch(e){return {recipes:[],wrong:['The list is no valid JSON: '+line(e.message,200)]}}
  if(!Array.isArray(list))return {recipes:[],wrong:['The list has to start with [']}
  const recipes=[],wrong=[],none=[]
  for(const a of asked){
    const x=list.find(y=>line(y?.need,80).toLowerCase()===a.need.toLowerCase());if(!x){wrong.push(a.need+' is not in the list');continue}
    if(x.cannot){none.push({need:a.need,why:line(x.cannot,400)});continue}
    try{const r=checked(x),plain=a.need.toLowerCase().replace(/ v?\d+(\.\d+)*$/,'').trim();r.names=[...new Set([...r.names,plain])].filter(Boolean);const double=recipes.find(y=>y.recipe.tool===r.tool);if(double)fail(r.tool,'Two tools have the same short name');recipes.push({need:a.need,recipe:r})}catch(e){if(!(e instanceof RangeError))throw e;wrong.push(a.need+': '+e.message)}
  }
  return {recipes,wrong,none}
}

const format=`\`\`\`recipes
[{"need":"ninja","tool":"ninja","name":"Ninja","about":"Small build system","version":"1.13.1",
  "latest":{"url":"https://api.github.com/repos/ninja-build/ninja/releases","find":"\\"tag_name\\":\\\\s*\\"v(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)\\""},
  "windows":{"files":[{"url":"https://github.com/ninja-build/ninja/releases/download/v{version}/ninja-win.zip","sumAt":"https://api.github.com/repos/ninja-build/ninja/releases/tags/v{version}"}],
    "start":"ninja.exe","check":{"run":["ninja.exe","--version"],"find":"(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)"},"path":["."]}}]
\`\`\``
/** What the session is asked. tools: [{need,label,why,here:[paths],old}], computers: ["windows x64"]. */
export const request=(tools,computers,folder)=>`Write down how ${tools.length===1?'one tool gets':'these tools get'} onto a computer, so that Workstreams can install, check and update ${tools.length===1?'it':'them'} on every computer without a model. You only read and look things up: download, install and change nothing yourself. Workstreams tries each recipe in an empty folder and tells you what failed. Do not ask anything.

The tools:
${tools.map(t=>`- ${t.need}${t.label&&t.label.toLowerCase()!==t.need?` (${t.label})`:''}${t.why?': '+t.why:''}${t.here?.length?` It was installed by hand in ${t.here.join(' and ')}. Look how it is set up there and read its tool.json if there is one. That copy stays as it is.`:''}${t.old?' Its present recipe may be wrong or out of date: '+t.old:''}`).join('\n')}

Look in this project first: a list of tools, a setup script or the docs may already name the address, the version and the checksum. Otherwise take them from the pages of the makers, never from a mirror or a shop for downloads. Fetch the pages and check that the address is right for this version.

The computers: ${computers.join(', ')}. Each system gets its own part, called windows, macos or linux. Write only parts that these computers need.

How a recipe is carried out:
1. Every file in "files" is downloaded and compared with its checksum. "sum" is the one of this version ("sha256:…"). "sumAt" is a page of the makers that gives it for any version; prefer it, so that updates work. With neither, the sum of the first download counts for all computers. {version}, {major}, {minor}, {patch} and {build} in an address are filled in.
2. Archives (zip, tar.gz, tar.xz, 7z, nupkg) are unpacked into the folder of the tool, without the single folder that most of them start with ("whole": true keeps it). "to" is a folder inside of it. Other files are put there, as "as". "unpack": false keeps an archive as it is. "setup": true puts a file only into TOOL_FILES, for the script.
3. "script", a list of lines, is only for what this cannot do, such as running an installer silently or making a Python environment. PowerShell 5.1 on Windows, sh elsewhere. It starts in the folder of the tool and gets TOOL_DIR, TOOL_VERSION, TOOL_FILES (the downloads for it) and TOOLS (the folder of all tools, ${folder}). It must not ask anything, stop with an exit code other than 0 when something fails, and keep everything inside of TOOL_DIR. The owner reads it before it runs, so keep it short and plain.
4. Prefer a download that only has to be unpacked. If there is none and an installer needs administrator rights: "admin": true, and "outside" is the full path where it ends up, with %ProgramFiles% and so on, {version}, and * for a part of a name that differs. The other paths then count from there.
5. "check" proves the version: "run" starts a program of the tool, and "find" takes the number out of what it prints. Without such a program, "exists" is a file whose path has the version in it.
6. "start" is the program that sessions call, "path" the folders that belong into PATH ("." is the tool itself), and "env" variables for sessions, such as {"VULKAN_SDK":"{dir}"}.
7. "latest" is a page that lists the versions, and a pattern whose group is one version, without "v" and without previews. Leave it out when there is no reliable one.

"version" is one to four numbers with dots. Take the version that the project asks for, and the newest stable one if it asks for none. "about" says in one line what the tool is for and how to call it. "need" repeats the words above.
Is a tool not something to install, such as a graphics card, or can nobody install it without a licence or an account? Then write {"need":"…","cannot":"the reason in plain words"}.

End with all recipes in this form:
${format}`
/** What the session is told when something did not work. */
export const correction=list=>`${list.length===1?'One recipe does':'These recipes do'} not work yet:\n${list.map(x=>'- '+x).join('\n')}\n\nFind out why, correct it, and end with the complete list again, also with those that were right.`
/** Whether two versions are the same as far as the shorter one goes. Programs often print fewer numbers than their makers use. */
export const agrees=(said,version)=>{const a=String(said).split('.').map(Number),b=version.split('.').map(Number),n=Math.min(a.length,b.length);return n>0&&a.slice(0,n).every((x,i)=>x===b[i])&&(n>1||a.length===b.length)}
/** The versions that fit a need, newest first. */
export const fitFor=(need,versions,versionsOf)=>versionsOf(need,versions.map(version=>({name:parts(need).tool,version})))
