import {statSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {join,relative,resolve,isAbsolute,extname} from 'node:path'
import {createRequire} from 'node:module'

// Opens what a report links to, on this computer. Reports are written by models, so a file is never run: pictures open
// in their viewer, every other file is shown in its folder.
const pictures=new Set(['.png','.jpg','.jpeg','.webp','.gif','.bmp'])
const kind=path=>{try{return statSync(path).isDirectory()?'folder':'file'}catch{}}
const plain=x=>{try{return decodeURIComponent(x)}catch{return x}}
/** The path a link means. Links can have a slash in front, a line number behind or encoded characters. */
export function locate(link,trees=[],win=process.platform==='win32'){
  if(typeof link!=='string'||!link||link.length>2000||/[\0"\r\n]/.test(link))throw new RangeError('This is not a path')
  let path=link.replace(/^file:\/\/\//i,win?'':'/');if(win)path=path.replace(/^\/(?=[a-z]:[\\/])/i,'')
  // No network folders: opening one sends the sign-in of this user to that computer.
  if(win?!/^[a-z]:[\\/]/i.test(path):!isAbsolute(path)||path.startsWith('//'))throw new RangeError('Only files on this computer can be opened')
  const bare=x=>x.replace(/#[^\\/]*$/,'').replace(/(:\d+(-\d+|–\d+)?)+$/,''),tries=[...new Set([path,bare(path),plain(path),bare(plain(path))])].map(x=>resolve(x))
  for(const x of tries)if(kind(x))return {path:x,kind:kind(x)}
  // A worktree that was cleaned up: the same file in the project.
  for(const [tree,home] of trees)for(const x of tries){
    const rest=relative(tree,x);if(rest.startsWith('..')||isAbsolute(rest))continue
    const y=join(home,rest);if(kind(y))return {path:y,kind:kind(y),moved:true}
  }
  throw new RangeError('This does not exist any more: '+tries.at(-1))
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