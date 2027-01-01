import {randomUUID as uid} from 'node:crypto'
import {copyFileSync,mkdirSync,writeFileSync,readdirSync,statSync,rmSync} from 'node:fs'
import {join} from 'node:path'

// Files the owner gives to an objective, and goals that are too long for a prompt. They stay on this computer, next to the
// board: never in a worktree, so they cannot end up in a commit. Each has its own folder, so equal names do not clash.
export const largest=25e6,many=100
const check=(ok,msg)=>{if(!ok)throw new RangeError(msg)}
function safe(name){
  const s=String(name).split(/[\\/]/).at(-1).replace(/[<>:"|?*\x00-\x1f\x7f]/g,'_').replace(/[. ]+$/,'').trim()||'file',dot=s.lastIndexOf('.'),end=dot>0?s.slice(dot).slice(0,12):''
  return (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)?'_':'')+s.slice(0,dot>0?dot:s.length).slice(0,80)+end
}
export const sized=n=>n<1000?n+' bytes':n<1e6?Math.round(n/1000)+' KB':(n/1e6).toFixed(1)+' MB'
export function shelf(dir){
  const at=id=>{check(typeof id==='string'&&/^[\w-]{1,64}$/.test(id),'Unknown file');return join(dir,id)}
  const put=(id,name,data)=>{mkdirSync(at(id),{recursive:true,mode:0o700});const path=join(at(id),name);writeFileSync(path,data,{mode:0o600});return path}
  return {
    add(name,data){
      check(data.length>0,'This file is empty');check(data.length<=largest,'A file can be up to 25 MB')
      const x={id:uid(),name:safe(name),size:data.length};put(x.id,x.name,data);return x
    },
    // The page sends which files belong to the work. Name and size come from the disk.
    take(list){
      check(Array.isArray(list)&&list.length<=many,`Attach up to ${many} files`)
      return [...new Set(list.map(x=>x?.id))].map(id=>{
        const folder=at(id);let name;try{[name]=readdirSync(folder)}catch{}
        check(name,'An attached file is gone. Attach it again.');return {id,name,size:statSync(join(folder,name)).size}
      })
    },
    path:x=>join(at(x.id),x.name),
    // Work that gets a file of the lead has its own copy, so deleting one leaves the other.
    copy(x){const id=uid();mkdirSync(at(id),{recursive:true,mode:0o700});copyFileSync(join(at(x.id),x.name),join(at(id),x.name));return {...x,id}},
    // Tools show only part of a very long line, so lines are kept short. No word is lost.
    text:(id,text)=>put(id,'description.txt',text.split('\n').map(l=>l.length>160?l.replace(/(.{1,160})(\s+|$)/g,'$1\n').trimEnd():l).join('\n')+'\n'),
    drop(ids){for(const id of ids)try{rmSync(at(id),{recursive:true,force:true})}catch{ /* Open in another program. sweep() removes it later. */ }},
    // What nothing refers to any more, for example files of a goal that was never sent.
    sweep(used,age=86400000){
      let list=[];try{list=readdirSync(dir)}catch{}
      for(const id of list)try{if(!used.has(id)&&Date.now()-statSync(at(id)).mtimeMs>age)this.drop([id])}catch{}
    }
  }
}