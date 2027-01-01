// The copy of the code in which a reviewer checks a version while the work on it goes on, see gates.js. It is a Git worktree without a branch
// beside the one of the objective, together with what was built there: finished programs, and whatever else Git ignores.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync,lstatSync,realpathSync} from 'node:fs'
import {cp,copyFile,mkdir,readdir,readFile,rm,stat,statfs} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {git,plain,mostKept,veil} from './isolation.js'

const run=promisify(execFile),win=process.platform==='win32'
export const copyOf=o=>o.tree.cwd+'-check'
export const stageOf=o=>copyOf(o)+'.next'
/** Beyond this, building again is the better way. */
export const mostBuilt=10*1024**3,mostFiles=200000,mostEntries=2000
const leave=/(^|\/)(\.scratch|\.codegraph|graphify-out)(\/|$)/
const inside=async(copy,...args)=>(await plain(['-C',copy.cwd,'--git-dir='+copy.admin,'--work-tree='+copy.cwd,...args],'Git could not update the copy of the code for the reviewer.',600000)).out

// Only a folder of this repository is ever deleted here.
async function mine(cwd,common){
  const at=lstatSync(cwd,{throwIfNoEntry:false});if(!at)return true
  if(!at.isDirectory())return false
  const file=await readFile(join(cwd,'.git'),'utf8').catch(()=>undefined);if(file===undefined)return !(await readdir(cwd)).length
  return file.replace(/\\/g,'/').toLowerCase().includes(join(common,'worktrees').replace(/\\/g,'/').toLowerCase()+'/')
}
/** Removes the copy and what was put aside for it. Throws when a program still uses it. */
export async function drop(p,o){
  const cwd=copyOf(o),admin=o.gates?.copy?.admin
  await rm(stageOf(o),{recursive:true,force:true})
  if(existsSync(cwd)){if(!admin&&!await mine(cwd,o.tree.common))throw new RangeError('There is already a folder '+cwd);await rm(cwd,{recursive:true,force:true})}
  // Git forgets it. A registration that is gone already is no fault.
  if(existsSync(p.cwd))await plain(['-C',p.cwd,'worktree','remove','--force','--',cwd],'',30000,[0,1,128]).catch(()=>{})
}
/** Brings the copy to a version, and makes it the first time. Returns where it is. */
export async function stand(p,o,commit){
  let copy=o.gates.copy
  if(copy&&existsSync(copy.cwd)&&existsSync(copy.admin)){
    await inside(copy,'checkout','-q','--detach','--force',commit);await inside(copy,'clean','-ffdq')
    return {...copy,at:commit}
  }
  await drop(p,o);const cwd=copyOf(o)
  await plain(['-C',p.cwd,'worktree','add','--detach',cwd,commit],'Git could not make a copy of the code for the reviewer. Check disk space and '+cwd,600000)
  const real=realpathSync.native(cwd);return {cwd:real,admin:realpathSync.native(await git(real,'rev-parse','--absolute-git-dir')),at:commit}
}

async function weigh(at,sum){
  for(const e of await readdir(at,{withFileTypes:true})){
    const f=join(at,e.name);if(e.isDirectory())await weigh(f,sum);else if(e.isFile()){sum.files++;sum.size+=(await stat(f)).size}
    if(sum.size>mostBuilt||sum.files>mostFiles)throw new RangeError('too much was built')
  }
}
async function mirror(from,to){
  if(!win){await rm(to,{recursive:true,force:true});return cp(from,to,{recursive:true,preserveTimestamps:true,verbatimSymlinks:true})}
  // Its codes below 8 say what it did. Only what differs from the last time is copied. Links are not followed.
  try{await run(join(process.env.SystemRoot??'C:\\Windows','System32','Robocopy.exe'),[from,to,'/MIR','/MT:8','/R:0','/W:0','/XJ','/NFL','/NDL','/NJH','/NJS','/NP'],{windowsHide:true,timeout:300000,maxBuffer:16*1024*1024})}
  catch(e){if(!(typeof e.code==='number'&&e.code<8))throw new RangeError('a file was in use')}
}
/** Copies what was built, with the logs that are kept. list: what to take, else all that Git ignores. Returns what was copied; throws when it is too much or in use. */
export async function carry(from,to,list){
  list??=(await git(from,'ls-files','--others','--ignored','--exclude-standard','--directory','-z')).split('\0').filter(x=>x&&!leave.test(x))
  if(list.length>mostEntries)throw new RangeError('too much was built')
  const sum={files:0,size:0};for(const x of list){const at=join(from,x),s=lstatSync(at,{throwIfNoEntry:false});if(s?.isDirectory())await weigh(at,sum);else if(s)sum.size+=s.size}
  const disk=await statfs(dirname(to)).catch(()=>undefined);if(disk&&disk.bavail*disk.bsize<sum.size+10*1024**3)throw new RangeError('the drive is nearly full')
  await mkdir(to,{recursive:true})
  for(const x of list){
    const a=join(from,x),b=join(to,x),s=lstatSync(a,{throwIfNoEntry:false});if(!s||s.isSymbolicLink())continue
    await mkdir(dirname(b),{recursive:true});if(s.isDirectory())await mirror(a,b);else if(s.isFile())await copyFile(a,b)
  }
  await keep(from,to);return list
}
/** The logs and notes for later steps, see scratch() in isolation.js. They stay small. */
async function keep(from,to){
  const a=join(from,'.scratch','keep');if(!lstatSync(a,{throwIfNoEntry:false})?.isDirectory())return
  let size=0;const files=[],walk=async d=>{for(const e of await readdir(d,{withFileTypes:true})){const f=join(d,e.name);if(e.isDirectory())await walk(f);else if(e.isFile()){size+=(await stat(f)).size;files.push(f)}}}
  await walk(a);if(size>mostKept*2)return
  for(const f of files){const b=join(to,'.scratch','keep',f.slice(a.length+1));await mkdir(dirname(b),{recursive:true});await copyFile(f,b)}
}
/** What the final review wrote in its copy goes into the worktree of the objective, not committed yet, as if it had worked there. If that is not
 *  possible, it stays there as a patch, because the copy is removed afterwards. */
export async function bring(o){
  const copy=o.gates.copy,tree=o.tree,main=(...a)=>git(tree.cwd,'--git-dir='+tree.admin,'--work-tree='+tree.cwd,...a)
  // Its logs come last: they would count as changes here when a project has a scratch folder of its own.
  const logs=()=>keep(copy.cwd,tree.cwd).catch(()=>{})
  await veil((...a)=>inside(copy,...a),copy.cwd)
  if(!await inside(copy,'status','--porcelain','--untracked-files=all')){await logs();return false}
  await inside(copy,'add','-A')
  try{
    if(await main('rev-parse','HEAD')!==copy.at||await main('status','--porcelain','--untracked-files=all'))throw new RangeError('What the reviewer wrote could not be taken over from '+copy.cwd)
    await main('read-tree','-m','-u','HEAD',await inside(copy,'write-tree'))
  }catch(e){
    const name='.scratch/keep/review-'+copy.at.slice(0,10)+'.patch',at=join(tree.cwd,name);await mkdir(dirname(at),{recursive:true})
    await inside(copy,'diff','--cached','--binary','--output='+at,copy.at);await logs();throw Object.assign(e,{patch:name})
  }
  await logs();return true
}
