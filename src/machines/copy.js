import {existsSync,mkdirSync,copyFileSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {git,plain} from '../engine/isolation.js'

// Project code travels between the main computer and a worker as Git bundles, and only what the other side does not have.
// Everything a bundle brings lands in refs/workstreams/in/ first, so nothing that is open changes by itself.
const sha=/^[a-f0-9]{40,64}$/,ref=/^refs\/heads\/[\w./-]{1,200}$/
export const ok=(yes,message)=>{if(!yes)throw new RangeError(message)}
export const tip=async(cwd,name,kind='commit')=>{const {code,out}=await plain(['-C',cwd,'rev-parse','--verify','--quiet','--end-of-options',name+`^{${kind}}`],'Could not read '+name,30000,[0,1,128]);return code?undefined:out}
export const commons=async cwd=>git(cwd,'rev-parse','--path-format=absolute','--git-common-dir')
/** Newest commits a repository has, so the other side can leave out what they contain. */
export const known=async cwd=>[...new Set((await git(cwd,'for-each-ref','--format=%(objectname)')).split('\n').filter(x=>sha.test(x)))].slice(-300)

/** Writes the refs, {ref: sha}, into a bundle. have: commits of the other side; ones that are unknown here do no harm.
 *  Returns the refs that are in it: Git leaves out a branch whose commits the other side has already, and there it must not be asked for. */
export async function pack(cwd,file,refs,have=[]){
  for(const x of Object.keys(refs))ok(x==='HEAD'||ref.test(x),'Unexpected branch name')
  await plain(['-C',cwd,'bundle','create','-q',file,'--ignore-missing',...Object.keys(refs),...(have.length?['--not',...have.filter(x=>sha.test(x))]:[])],'Git could not pack the project code. Check disk space.',1800000)
  const inside=new Set((await git(cwd,'bundle','list-heads',file)).split('\n').map(x=>x.slice(x.indexOf(' ')+1).trim()))
  return Object.fromEntries(Object.entries(refs).filter(([x])=>inside.has(x)))
}
/** Takes refs from a bundle. want: {ref: sha}. Afterwards each commit is here, under refs/workstreams/in/. */
export async function unpack(cwd,file,want){
  const list=Object.entries(want);for(const [x,s] of list)ok((x==='HEAD'||ref.test(x))&&sha.test(s),'Unexpected branch name')
  await plain(['-C',cwd,'fetch','-q','--no-tags','--no-write-fetch-head','--recurse-submodules=no',file,...list.map(([x,s],i)=>`+${x}:refs/workstreams/in/${s.slice(0,16)}-${i}`)],'Git could not read the project code that arrived.',1800000)
  for(const [,s] of list)ok(await tip(cwd,s)===s,'The project code that arrived is not complete')
}
export const has=async(cwd,s)=>sha.test(s)&&await tip(cwd,s)===s
export const within=async(cwd,a,b)=>(await plain(['-C',cwd,'merge-base','--is-ancestor',a,b],'Could not compare commits',60000,[0,1])).code===0

// Large files that Git LFS keeps outside the commits.
const oid=/^[a-f0-9]{64}$/,spot=(common,x)=>join(common,'lfs','objects',x.slice(0,2),x.slice(2,4),x)
/** Large files of a commit. base: only those that are new since then. */
export async function large(cwd,at,base){
  const {code,out}=await plain(['-C',cwd,'grep','-l','-F','filter=lfs',at,'--',':(glob)**/.gitattributes'],'Could not look for large files',30000,[0,1])
  if(code||!out)return []
  const of=async s=>{const {code,out}=await plain(['-C',cwd,'lfs','ls-files','--long',s],'Git LFS is not installed, but this project needs it',60000,[0]);return code?[]:out.split('\n').map(x=>x.split(' ')[0]).filter(x=>oid.test(x))}
  const old=new Set(base?await of(base):[]);return [...new Set(await of(at))].filter(x=>!old.has(x))
}
export async function lacking(cwd,list){const common=await commons(cwd);return list.filter(x=>oid.test(x)&&!existsSync(spot(common,x)))}
export async function largeAt(cwd,x){ok(oid.test(x),'Unexpected file');const path=spot(await commons(cwd),x);return existsSync(path)?path:undefined}
export async function keepLarge(cwd,x,file){
  ok(oid.test(x),'Unexpected file');const to=spot(await commons(cwd),x);if(existsSync(to))return
  ok(createHash('sha256').update(await readFile(file)).digest('hex')===x,'A large file arrived damaged')
  mkdirSync(dirname(to),{recursive:true});copyFileSync(file,to)
}

/** The project on a worker. It has no files of its own, only the history that its worktrees share. */
const settled=new Map()
export async function repository(cwd,setup={}){
  const all=JSON.stringify(setup);if(settled.get(cwd)===all&&existsSync(join(cwd,'.git')))return cwd
  if(!existsSync(join(cwd,'.git'))){mkdirSync(cwd,{recursive:true});await git(cwd,'init','-q');await git(cwd,'symbolic-ref','HEAD','refs/heads/none')}
  // Same author and line endings as in the project, or the same work would look different.
  for(const [k,v] of Object.entries(setup))if(settings.includes(k)&&typeof v==='string'&&v.length<200)await git(cwd,'config',k,v)
  settled.set(cwd,all);return cwd
}
export const settings=['user.name','user.email','core.autocrlf','core.eol','core.safecrlf']
export async function setupOf(cwd){
  const {out}=await plain(['-C',cwd,'config','--get-regexp','^(user\\.(name|email)|core\\.(autocrlf|eol|safecrlf))$'],'Could not read the Git settings',30000,[0,1])
  return Object.fromEntries(out.split('\n').filter(Boolean).map(l=>{const i=l.indexOf(' ');return i<0?[l,'true']:[l.slice(0,i),l.slice(i+1)]}))
}
/** Commits what was left in a worktree on a worker and keeps it under refs/workstreams/kept/. */
export async function setAside(cwd,name,always){
  const dirty=await git(cwd,'status','--porcelain','--untracked-files=all','--ignore-submodules=none')
  if(dirty){await git(cwd,'add','-A');await plain(['-C',cwd,'-c','commit.gpgSign=false','commit','-q','--no-verify','-m','Left behind when newer work arrived'],'Git could not keep what was left in the worktree.',120000)}
  if(dirty||always)await git(cwd,'update-ref',`refs/workstreams/kept/${name}-${Date.now()}`,'HEAD')
}
/** A commit of a worktree as it is now, for safety. Neither the branch nor the files nor what is staged change, so a session can go on working.
 *  index: a file name for the time being. */
export async function snapshot(cwd,index,again=3){
  const head=await tip(cwd,'HEAD'),clean=async()=>({head,parent:head,tree:await tip(cwd,head,'tree')})
  if(!await git(cwd,'status','--porcelain','--untracked-files=all','--ignore-submodules=none'))return clean()
  const real=await git(cwd,'rev-parse','--path-format=absolute','--git-path','index'),at=async(...args)=>(await plain(['-C',cwd,...args],'Git could not save the unfinished work.',600000,[0],{GIT_INDEX_FILE:index})).out
  try{
    if(existsSync(real))copyFileSync(real,index)
    await at('add','-A');const tree=await at('write-tree')
    // The session committed meanwhile: that commit belongs in the copy.
    if(again&&await tip(cwd,'HEAD')!==head)return await snapshot(cwd,index,again-1)
    if(tree===await tip(cwd,head,'tree'))return clean()
    return {head:await at('-c','commit.gpgSign=false','commit-tree',tree,'-p',head,'-m','Unfinished work, saved while a session was at it'),parent:head,tree}
  }finally{clearFile(index);clearFile(index+'.lock')}
}
/** Brings a worktree on a worker to a commit. Nothing that was in it is thrown away. */
export async function bringTo(cwd,to,name){
  if(await tip(cwd,'HEAD')===to)return
  await setAside(cwd,name,!await within(cwd,await tip(cwd,'HEAD'),to))
  await plain(['-C',cwd,'reset','-q','--hard',to],'Git could not bring the worktree up to date. A program may still use a file in it.',600000)
}
/** Takes finished work from a worker into the objective's own worktree here. Only forward: nothing is merged or overwritten. */
export async function adopt(p,o,to){
  const cwd=o.tree.cwd,now=await tip(cwd,'HEAD');if(now===to)return
  ok(await has(p.cwd,to),'The work of the other computer has not arrived')
  ok(!await git(cwd,'status','--porcelain','--untracked-files=all','--ignore-submodules=none'),'Changes that are not committed in '+cwd+'. Commit or discard them, then try again.')
  ok(await within(cwd,now,to),'The branch of this objective changed here while another computer worked on it.')
  await plain(['-C',cwd,'merge','-q','--ff-only',to],'Git could not take over the work of the other computer.',600000)
}
/** Forgets what arrived, once a branch holds it. */
export async function tidyIn(cwd){for(const x of (await git(cwd,'for-each-ref','--format=%(refname)','refs/workstreams/in/')).split('\n').filter(Boolean))await git(cwd,'update-ref','-d',x)}
export const clearFile=f=>rmSync(f,{force:true})
