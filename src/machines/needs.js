import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {git} from '../engine/isolation.js'
import {parts,tidy,needsOf,hints,extras,known,label,packages} from './match.js'

// What a project says about the tools it needs, read from its files. sure: a file names the tool. maybe: it only looks like it.
const text=(cwd,f)=>readFile(join(cwd,f),'utf8').then(s=>s.length<2e6?s.replace(/^\uFEFF/,''):'',()=>''),depth=f=>f.split('/').length
/** What a short session is asked, because files do not say everything. */
export const question=p=>`Find out which tools a computer must have, so that the ordinary work on this project can be done there: building, running, testing, and making its files. Read only. Look at the docs, the build files, the scripts and the tests, and stop as soon as you know. Do not ask anything.

Known already: ${needsOf(p).map(label).join(', ')||'nothing'}.${hints(p).length?' Not decided yet: '+hints(p).map(x=>label(x.need)+' ('+x.why+')').join('; ')+'.':''}${extras(p).length?' An earlier check also found: '+extras(p).map(x=>x.name).join(', ')+'. Name those again that are still right.':''}

Name what is really needed, with the version if the project says one, and whether the known ones are right. Leave out libraries that a package manager fetches, tools that come with another one, and what only a single optional script wants. End with the list in this form, with a short reason for the owner of the project in plain words:
\`\`\`needs
[{"need":"python 3.13","why":"The asset checks are Python scripts"}]
\`\`\`
Write a need like these: godot 4.8 .net, dotnet 10, node 24, python 3.13, blender 5.2, git-lfs, go 1.24, cargo, cmake, ffmpeg, java, docker. Name every other tool as its makers write it, with its version: Vulkan SDK 1.4, LLVM 23.1. None is too special for the list. Hardware counts only when the project cannot work without it: 32 gb, 8 gb graphics.`
// Python packages come with Python, in versions that are kept the same: no tools to ask about.
const fetched=new Set(Object.values(packages))
/** Its answer: [{need,why}], or nothing when there is no list. */
export function answer(text){
  const all=[...String(text).matchAll(/```needs\s*([\s\S]*?)```/g)].at(-1)?.[1];if(!all)return
  try{const list=JSON.parse(all);if(!Array.isArray(list))return;const out=[];for(const x of list.slice(0,60)){if(typeof x?.need!=='string')continue;const name=x.need.trim().replace(/\s+/g,' ').slice(0,60).trim(),tool=parts(name).tool,low=name.toLowerCase(),need=tool?tidy(name):low;if(need&&(tool||!fetched.has(low.split(' ')[0]))&&!out.some(y=>y.need===need))out.push({need,...(known(need)?{}:{name}),why:String(x.why??'').slice(0,200)})}return out}catch{ /* Not a list. */ }
}
export async function scan(cwd){
  const out=await git(cwd,'ls-files','-z'),all=String(out.stdout??out).split('\0').filter(Boolean),sure=new Set(),maybe=[]
  // Samples, studies and copies of other projects say nothing about this one.
  const files=all.filter(f=>!/(^|\/)(node_modules|vendor|third[_-]?party|examples?|samples?|docs?|studies|fixtures|addons|\.[^/]+)\//i.test(f)),named=re=>files.filter(f=>re.test(f)).sort((a,b)=>depth(a)-depth(b))
  const game=named(/(^|\/)project\.godot$/)[0],code=named(/\.(cs|fs|vb)proj$/)
  const sdk=/"version"\s*:\s*"(\d+)\./.exec(await text(cwd,named(/(^|\/)global\.json$/)[0]??'\0'))?.[1],frames=new Set()
  for(const f of [...named(/(^|\/)Directory\.Build\.props$/),...code].slice(0,300)){const s=await text(cwd,f);for(const m of s.matchAll(/<TargetFrameworks?>([^<]+)</g))for(const x of m[1].matchAll(/\bnet(\d+)\.\d+/g))if(Number(x[1])>=5)frames.add(Number(x[1]))}
  if(sdk)frames.add(Number(sdk));for(const n of [...frames].sort((a,b)=>b-a))sure.add('dotnet '+n)
  if(game){const version=/config\/features=PackedStringArray\([^)]*"(\d+\.\d+)"/.exec(await text(cwd,game))?.[1];sure.add('godot'+(version?' '+version:'')+(code.length?' .net':''))}
  const pin=named(/(^|\/)\.(nvmrc|node-version)$/)[0],pack=named(/(^|\/)package\.json$/)[0]
  if(pin||pack){
    let v=/^\s*v?(\d+)/.exec(pin?await text(cwd,pin):'')?.[1];if(!v&&pack)try{v=/(\d+)/.exec(JSON.parse(await text(cwd,pack)).engines?.node??'')?.[1]}catch{ /* Not a file that can be read. */ }
    if(v||pack&&depth(pack)<=2)sure.add('node'+(v?' '+v:''));else maybe.push({need:'node',why:'There is a '+pack})
  }
  const line=named(/(^|\/)\.python-version$/)[0],project=named(/(^|\/)pyproject\.toml$/)[0],scripts=files.filter(f=>f.endsWith('.py'))
  const py=/^\s*(3\.\d+)/.exec(line?await text(cwd,line):'')?.[1]??/requires-python\s*=\s*["'][^"'\d]*(3\.\d+)/.exec(project?await text(cwd,project):'')?.[1]
  if(py||project&&depth(project)===1||files.some(f=>/^requirements[^/]*\.txt$/.test(f)))sure.add('python'+(py?' '+py:''));else if(scripts.length)maybe.push({need:'python',why:scripts.length===1?'There is a Python script':`There are ${scripts.length} Python scripts`})
  let art=files.filter(f=>f.endsWith('.blend')).length,uses=0;const packs=new Set()
  for(const f of scripts.slice(0,400)){const s=await text(cwd,f);if(/^\s*(import|from) bpy\b/m.test(s)){uses++;continue}for(const m of s.matchAll(/^\s*(?:import|from) ([A-Za-z]\w*)/gm)){const k=m[1].toLowerCase();if(Object.hasOwn(packages,k))packs.add(packages[k])}}
  if(uses||art)maybe.push({need:'blender',why:[uses&&(uses===1?'A script uses it':uses+' scripts use it'),art&&(art===1?'there is a .blend file':`there are ${art} .blend files`)].filter(Boolean).join(', ').replace(/^./,c=>c.toUpperCase())})
  if(named(/(^|\/)Cargo\.toml$/).length)sure.add('cargo')
  const mod=named(/(^|\/)go\.mod$/)[0];if(mod){const v=/^go (\d+\.\d+)/m.exec(await text(cwd,mod))?.[1];sure.add('go'+(v?' '+v:''))}
  if(files.some(f=>f==='CMakeLists.txt'))sure.add('cmake')
  // All of them, wherever they are: Git reads every one.
  for(const f of all.filter(f=>/(^|\/)\.gitattributes$/.test(f)).slice(0,50))if(/filter=lfs/.test(await text(cwd,f))){sure.add('git-lfs');break}
  return {sure:[...sure],maybe,packs:[...packs].sort(),...(all.includes('.gitmodules')?{modules:true}:{})}
}
