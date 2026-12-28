import {statSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {join,relative,resolve,isAbsolute,extname} from 'node:path'
import {createRequire} from 'node:module'

// Opens what a report links to, on this computer. Reports are written by models, so a file is never run: pictures open
// in their viewer, every other file is shown in its folder.
const pictures=new Set(['.png','.jpg','.jpeg','.webp','.gif','.bmp'])
const kind=path=>{try{return statSync(path).isDirectory()?'folder':'file'}catch{}}
const plain=x=>{try{return decodeURIComponent(x)}catch{return x}}
/** The part of a path below a folder, or undefined when it is not in there. */
const below=(dir,path)=>{const rest=relative(dir,path);return rest.startsWith('..')||isAbsolute(rest)?undefined:rest}
/** Names a folder in a text as it is called on another computer, with either kind of slash. */
export function renamed(text,from,to){
  for(const f of new Map([x=>x,x=>JSON.stringify(x).slice(1,-1),x=>x.replaceAll('\\','/')].map(f=>[f(from),f])).values())text=text.replace(new RegExp(f(from).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w-])',/^[a-z]:/i.test(from)?'gi':'g'),()=>f(to))
  return text
}
// Links can have a slash in front, a line number behind or encoded characters.
function meant(link,win=process.platform==='win32'){
  if(typeof link!=='string'||!link||link.length>2000||/[\0"\r\n]/.test(link))throw new RangeError('This is not a path')
  let path=link.replace(/^file:\/\/\//i,win?'':'/');if(win)path=path.replace(/^\/(?=[a-z]:[\\/])/i,'')
  // No network folders: opening one sends the sign-in of this user to that computer.
  if(win?!/^[a-z]:[\\/]/i.test(path):!isAbsolute(path)||path.startsWith('//'))throw new RangeError('Only files on this computer can be opened')
  const bare=x=>x.replace(/#[^\\/]*$/,'').replace(/(:\d+(-\d+|–\d+)?)+$/,''),tries=[...new Set([path,bare(path),plain(path),bare(plain(path))])].map(x=>resolve(x))
  return tries
}
/** The path a link means. trees: [folder, the one that has the same files]. */
export function locate(link,trees=[]){
  const tries=meant(link)
  for(const x of tries)if(kind(x))return {path:x,kind:kind(x)}
  // A worktree that was cleaned up: the same file in the project.
  for(const [tree,home] of trees)for(const x of tries){
    const rest=below(tree,x);if(rest===undefined)continue
    const y=join(home,rest);if(kind(y))return {path:y,kind:kind(y),moved:true}
  }
  throw new RangeError('This does not exist any more: '+tries.at(-1))
}
/** Finds what a link in a report means, also when the session that wrote it worked on another computer.
 *  fetch(host,{oid,path}) gets one file from there: {path}, or {folder} or nothing. known(host): its name, if it still belongs to this one. */
export async function seek(link,projects,{fetch,known}){
  const tries=meant(link),trees=[];let away
  for(const p of projects)for(const o of p.objectives){
    if(!o.tree?.cwd)continue
    const far=o.runs.filter(r=>r.host&&r.cwd),r=far.findLast(r=>known(r.host));trees.push([o.tree.cwd,p.cwd])
    for(const cwd of new Set(far.map(x=>x.cwd)))trees.push([cwd,o.tree.cwd],[cwd,p.cwd])
    if(!r||away?.sure)continue
    const path=tries.map(x=>below(r.cwd,x)??below(o.tree.cwd,x)).findLast(x=>x!==undefined)
    // Not in a worktree, such as a picture in a folder for temporary files: the one who wrote of it knows where it is.
    if(path!==undefined)away={o,r,path:path.replaceAll('\\','/')||'.',sure:true};else if([r.reply,r.heard].some(x=>x?.includes(link)))away={o,r,path:tries.at(-1)}
  }
  const here=()=>{try{return locate(link,trees)}catch(e){if(!away)throw e}}
  // Work that has not come home yet is newer there.
  const {o,r}=away??{},ahead=away&&!r.home&&!r.left&&r.access?.sandbox!=='read-only'&&r===o.runs.at(-1),mine=here();if(mine&&!ahead)return mine
  try{
    const x=await fetch(r.host,{oid:o.id,path:away.path});if(x.path)return {path:x.path,kind:'file',from:known(r.host)}
    if(mine)return mine
    throw new RangeError(x.folder?`This folder is on ${known(r.host)}. Open a file in it, or wait until the step is done.`:`This does not exist any more, neither here nor on ${known(r.host)}.`)
  }catch(e){
    const why=e?.code==='machine/away'?known(r.host)+' is not connected':e?.code==='machine/slow'?known(r.host)+' does not answer':''
    if(mine)return {...mine,note:'This is the last version that arrived here'+(why?': '+why+'.':'. '+(e instanceof RangeError?e.message:''))}
    throw why?new RangeError(`This file is on ${why.replace(' is not',', which is not').replace(' does not',', which does not')}.`):e
  }
}
const start=(exe,args,more)=>new Promise((done,fail)=>execFile(exe,args,{windowsHide:false,timeout:15000,...more},e=>e&&e.code==='ENOENT'?fail(e):done()))
/** folder: show it in the file manager. picture: open it. Anything else: its folder, with the file selected. */
export async function show({path,kind:what}){
  // On a Mac, some folders are programs.
  const open=what==='folder'&&!(process.platform==='darwin'&&extname(path))||pictures.has(extname(path).toLowerCase())
  if(process.versions.electron&&process.type==='browser'){
    const {shell}=createRequire(import.meta.url)('electron')
    if(!open)return shell.showItemInFolder(path)
    const bad=await shell.openPath(path);if(bad)throw Error(bad)
    return
  }
  if(process.platform==='win32')return start(join(process.env.SystemRoot??'C:\\Windows','explorer.exe'),[open?`"${path}"`:`/select,"${path}"`],{windowsVerbatimArguments:true})
  if(process.platform==='darwin')return start('open',open?[path]:['-R',path])
  return start('xdg-open',[open?path:join(path,'..')])
}