import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {dirname,join,relative,isAbsolute,basename} from 'node:path'
import {realpathSync,lstatSync,existsSync,mkdirSync,readdirSync,readFileSync,statSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import {rm,rename,readdir,open,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {blend,isDoc,mergeArgs} from './blend.js'

const exec=promisify(execFile)
function requireSafe(ok,message){if(!ok)throw new RangeError(message)}
// Exit codes in ok are answers, not failures.
async function call(args,message,timeout=30000,ok=[0],more){
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)))
  env.GIT_TERMINAL_PROMPT='0';env.GCM_INTERACTIVE='never';Object.assign(env,more)
  try{
    const {stdout}=await exec('git',['--no-optional-locks','-c','core.hooksPath='+(process.platform==='win32'?'NUL':'/dev/null'),'-c','core.fsmonitor=false',...args],{env,windowsHide:true,timeout,maxBuffer:64*1024*1024})
    return {code:0,out:stdout.trimEnd()}
  }catch(e){
    if(ok.includes(e.code)&&typeof e.stdout==='string')return {code:e.code,out:e.stdout.trimEnd()}
    throw new RangeError(message)
  }
}
const run=async(...a)=>(await call(...a)).out
// -C, never a spawn cwd: Windows would look for git.exe in a folder the worker can write to.
const git=(cwd,...args)=>run(['-C',cwd,...args],'Git check failed. Verify the repository, HEAD and worktree registration. No direct checkout fallback.')
export {git,call as plain}
const real=realpathSync.native
// One call for all answers: starting a program is what takes time, above all on a busy computer.
async function checkout(cwd,...more){
  requireSafe(real(cwd)===cwd,'Choose the Git checkout root, not a subdirectory.')
  const [top,common,...rest]=(await git(cwd,'rev-parse','--show-toplevel','--path-format=absolute','--git-common-dir',...more)).split('\n')
  requireSafe(top&&common&&rest.length===more.filter(x=>x!=='--symbolic-full-name').length&&real(top)===cwd,'Choose the Git checkout root, not a subdirectory.')
  return [real(common),...rest]
}
const root=async cwd=>(await checkout(cwd))[0]
// A worktree: the repository it belongs to, its own folder in there, and the branch that is open.
const seat=async cwd=>{const [common,admin,ref]=await checkout(cwd,'--absolute-git-dir','--symbolic-full-name','HEAD');return {common,admin:real(admin),ref}}
// The branch that finished work goes to, if the owner chose one: p.trunk. Without it, it is the one open in the project folder.
// Work that has begun stays with the branch it came from (tree.trunk), also when he chooses another one later.
const trunkOf=(p,o)=>(p.objectives?.find(x=>x.id===o?.parent)??o)?.tree?.trunk??p.trunk
/** The newest version of the project, for an objective or for new work, as a name that Git knows. */
export const baseOf=(p,o)=>{const t=trunkOf(p,o);return t?'refs/heads/'+t:'HEAD'}
const openIn=async cwd=>(await call(['-C',cwd,'symbolic-ref','--short','-q','HEAD'],'Could not read the open branch.',30000,[0,1])).out
// The folder that has a branch open: the project folder, or another worktree of the owner. Nothing if none has.
async function seatOf(cwd,branch){
  if(await openIn(cwd)===branch)return cwd
  for(const x of (await git(cwd,'worktree','list','--porcelain','-z')).split('\0\0')){const l=x.split('\0'),at=l.find(y=>y.startsWith('worktree '))?.slice(9);if(at&&l.includes('branch refs/heads/'+branch)&&existsSync(at))return real(at)}
}
// Merges into a branch that no folder has open. No files change. Git refuses if the branch moved meanwhile.
async function mergeAway(cwd,ref,head,target,message){
  const failed='Git could not merge into '+ref.slice(11)+'. Check Git identity and disk space.',tree=(await run(['-C',cwd,'merge-tree','--write-tree','--no-messages',head,target],failed,60000)).trim()
  requireSafe(/^[0-9a-f]{40,64}$/.test(tree),failed)
  await moveTo(cwd,ref,head,(await run(['-C',cwd,'-c','commit.gpgSign=false','commit-tree',tree,'-p',head,'-p',target,'-m',message],failed,60000)).trim(),message)
}
const moveTo=(cwd,ref,head,to,why)=>run(['-C',cwd,'update-ref','-m',why,ref,to,head],'The branch '+ref.slice(11)+' changed just now. Try again.',60000)
/** The branches a project can have as its main branch, and the one open in its folder. */
export async function trunks(cwd){
  const open=await openIn(cwd),list=(await git(cwd,'for-each-ref','--sort=-committerdate','--format=%(refname:lstrip=2)','refs/heads/')).split('\n').filter(x=>x&&!x.startsWith('workstreams/')),top=[open,'main','master'].filter(x=>list.includes(x))
  return {open,list:[...new Set([...top,...list])].slice(0,500)}
}
/** Creates the shared worktree folder if needed and returns its real path. */
export async function folder(path){
  let near=path;while(!existsSync(near)&&dirname(near)!==near)near=dirname(near)
  const {code}=await call(['-C',near,'rev-parse','--git-dir'],'Could not check the worktree folder.',30000,[0,128])
  requireSafe(code,'The worktree folder is inside a Git repository. Choose one outside your projects: '+path)
  try{mkdirSync(path,{recursive:true});return real(path)}
  catch{throw new RangeError('Cannot use the worktree folder '+path+'. Check that the drive is available, or choose another folder in Settings.')}
}
// Before a session can run a command, DSH changes the permissions of its folder. On Windows that needs the right to change
// permissions and owner, which "Modify" does not include. Tried on a new file, which gets the folder's permissions.
// false: the right is missing. undefined: could not be determined.
const probe=`$f=Join-Path $env:WS_PROBE ('.workstreams-'+$env:WS_PROBE_ID)
try{[IO.File]::WriteAllText($f,'')}catch{'unknown';exit}
try{([IO.FileStream]::new($f,[IO.FileMode]::Open,[Security.AccessControl.FileSystemRights]'ChangePermissions,TakeOwnership',[IO.FileShare]'ReadWrite,Delete',8,[IO.FileOptions]::None)).Dispose();'yes'}
catch{if($_.Exception.InnerException -is [UnauthorizedAccessException]){'no'}else{'unknown'}}
finally{[IO.File]::Delete($f)}`
export async function controllable(path){
  if(process.platform!=='win32')return
  const exe=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
  try{
    const {stdout}=await exec(exe,['-NoProfile','-NonInteractive','-Command',probe],{env:{...process.env,WS_PROBE:path,WS_PROBE_ID:randomUUID()},windowsHide:true,timeout:20000})
    return {yes:true,no:false}[stdout.trim()]
  }catch{ /* No PowerShell here. */ }
}
// Folder and branch of an objective. An existing worktree stays where it was made: tree.home, or next to the
// project if it is older than the shared folder. Work from before objectives had IDs keeps its long names.
export function place(p,o,home){
  const dir=o.tree?o.tree.home??dirname(p.cwd):home
  requireSafe(dir,'No worktree folder is set')
  const old={cwd:join(dir,'ws-'+o.id),branch:'workstreams/'+o.id}
  if(!o.key||o.tree?.cwd===old.cwd)return old
  requireSafe(/^[A-Z][A-Z0-9]{1,5}-[1-9]\d{0,5}$/.test(o.key),'Invalid objective ID')
  return {cwd:join(dir,o.key),branch:'workstreams/'+o.key}
}
/** First number after last whose folder and branch are both unused. Branches outlive removed projects. */
export async function nextNumber(p,last,home){
  const refs=await git(p.cwd,'for-each-ref','--format=%(refname)','refs/heads/workstreams/').catch(()=>''),used=new Set(refs.split('\n'))
  let n=(last||0)+1
  while(used.has(`refs/heads/workstreams/${p.key}-${n}`)||lstatSync(join(home,`${p.key}-${n}`),{throwIfNoEntry:false}))n++
  return n
}
// m: the milestone this objective belongs to. Its branch, not the project, is the starting point.
export async function workspace(p,o,commit,home,m){
  requireSafe(/^[a-f0-9-]{36}$/.test(o.id),'Invalid objective identity')
  if(!o.tree)home=await folder(home)
  const {cwd,branch}=place(p,o,home),common=await root(p.cwd)
  if(!o.tree){
    requireSafe(!o.runs.length,'Legacy objective: start a new isolated objective.')
    requireSafe(m||!p.trunk||await tip(p.cwd,baseOf(p)),`The main branch ${p.trunk} is not there any more. Choose another one under Project settings → General.`)
    let base=await git(p.cwd,'rev-parse','--verify',(m?branchOf(m):baseOf(p))+'^{commit}'),head
    if(o.branch){
      // Continue earlier work: start at its last commit and count everything since it left the project as this objective's.
      const last=await tip(p.cwd,o.branch);requireSafe(last,'The branch to continue no longer exists: '+short1(o.branch))
      const fork=await run(['-C',p.cwd,'merge-base',base,last],'The branch to continue shares no history with this project: '+short1(o.branch))
      if(fork!==last){base=fork;head=last}
    }
    requireSafe(/^[a-f0-9]{40,64}$/.test(base),'Missing base commit')
    requireSafe(!lstatSync(cwd,{throwIfNoEntry:false}),'Worktree destination already exists')
    o.tree={cwd,home,branch,base,...(head?{head}:{}),common,...(p.trunk&&!m?{trunk:p.trunk}:{}),preparing:true};commit()
    await run(['-C',p.cwd,'worktree','add','--no-track','-b',branch,cwd,head??base],'Git could not create the worktree. Check disk space and '+cwd,600000)
  }
  const tree=o.tree
  requireSafe(tree.cwd===cwd&&tree.branch===branch&&tree.common===common&&!tree.removed&&!tree.removing&&lstatSync(cwd,{throwIfNoEntry:false})?.isDirectory(),'Worktree missing or replaced. Inspect it manually.')
  const {admin,...now}=await seat(cwd)
  requireSafe(now.common===common&&now.ref==='refs/heads/'+branch,'Unexpected worktree repository or branch')
  requireSafe(dirname(admin)===join(common,'worktrees')&&(!tree.admin||tree.admin===admin),'Worktree registration changed')
  if(tree.preparing){
    requireSafe(await git(cwd,'rev-parse','HEAD')===(tree.head??tree.base)&&!await status(cwd),'Incomplete worktree setup. Inspect before continuing.')
    tree.admin=admin;tree.preparing=false;commit()
  }
  return cwd
}
const status=cwd=>git(cwd,'status','--porcelain','--ignored','--untracked-files=all','--ignore-submodules=none')
const short1=ref=>ref.replace(/^refs\/(heads|remotes)\//,'')
/** Branches with commits the project does not have yet, newest first. A remote copy of a local branch is left out. */
export async function branches(cwd,base='HEAD'){
  const out=await git(cwd,'for-each-ref','--no-merged='+base,'--sort=-committerdate','--format=%(refname) %(objectname) %(committerdate:short) %(symref)','refs/heads/','refs/remotes/')
  const all=out.split('\n').filter(Boolean).map(l=>l.split(' ')).filter(x=>!x[3]&&!x[0].startsWith('refs/heads/workstreams/')).map(([ref,sha,date])=>({ref,sha,date,name:short1(ref)}))
  return all.filter(x=>x.ref.startsWith('refs/heads/')||!all.some(y=>y.ref.startsWith('refs/heads/')&&y.sha===x.sha)).slice(0,300).map(({ref,name,date})=>({ref,name,date}))
}
/** The files that differ between a commit and the newest one. */
export const since=async(cwd,base)=>(await git(cwd,'diff','--name-only','--no-renames','-z',base,'HEAD')).split('\0').filter(Boolean)
/** Files with certain endings that one commit changed. */
export const touched=async(cwd,sha,like)=>(await git(cwd,'diff-tree','--no-commit-id','--name-only','-r','-z',sha)).split('\0').filter(f=>like.test(f))
/** What later steps still need, such as logs, stays in .scratch/keep as long as the worktree. Of too much, the oldest files go. */
export const mostKept=200*1024*1024
function thin(at,most){
  const files=[],walk=d=>{for(const e of readdirSync(d,{withFileTypes:true})){const f=join(d,e.name);if(e.isDirectory())walk(f);else{const s=lstatSync(f);files.push({f,size:s.size,at:s.mtimeMs})}}};walk(at)
  let sum=0;for(const x of files.sort((a,b)=>b.at-a.at)){sum+=x.size;if(sum>most)try{rmSync(x.f,{force:true})}catch{ /* Still in use. */ }}
}
/** The folder for throwaway copies and builds of the current step, empty except for what is kept. It hides itself from Git, and the dot hides it from most
 *  build tools. A project that has one of its own keeps it, and this one is then not there. */
export async function scratch(cwd,most=mostKept){
  try{
    const at=join(cwd,'.scratch');if(!existsSync(cwd)||lstatSync(at,{throwIfNoEntry:false})?.isSymbolicLink()||await git(cwd,'ls-files','-z','--','.scratch'))return false
    mkdirSync(at,{recursive:true})
    // Made anew, so that a link which a session left there is not written through.
    const hide=join(at,'.gitignore');rmSync(hide,{recursive:true,force:true});writeFileSync(hide,'*\n',{flag:'wx'})
    // A link in its place is not followed, but cleared like everything else.
    const keep=join(at,'keep'),kept=lstatSync(keep,{throwIfNoEntry:false})?.isDirectory();if(kept)thin(keep,most)
    const old=readdirSync(at).filter(n=>n!=='.gitignore'&&!(kept&&n==='keep'))
    if(!old.length){mkdirSync(keep,{recursive:true});return true}
    // Big builds take a while to delete, so that goes on beside everything else. What a program still holds goes the next time.
    const to=join(at,'.old-'+Date.now());mkdirSync(to);for(const n of old)try{renameSync(join(at,n),join(to,n))}catch{ /* Still in use. */ }
    if(!existsSync(keep))mkdirSync(keep)
    rm(to,{recursive:true,force:true,maxRetries:3,retryDelay:500}).catch(()=>{});return true
  }catch{return false}
}
/** Hides the scratch folder from Git again when a session cleared it away with everything in it. What was recorded from it meanwhile leaves the work, but
 *  stays on the disk. base: the version the work started from; a folder that is in there belongs to the project. at: runs Git in cwd. */
export async function veil(at,cwd,base){
  const dir=join(cwd,'.scratch');if(!lstatSync(dir,{throwIfNoEntry:false})?.isDirectory())return
  const tracked=await at('ls-files','-z','--','.scratch');if(tracked&&(!base||await at('ls-tree','-r','--name-only',base,'--','.scratch')))return
  if(!lstatSync(join(dir,'.gitignore'),{throwIfNoEntry:false}))writeFileSync(join(dir,'.gitignore'),'*\n',{flag:'wx'})
  if(tracked)await at('rm','-r','-q','--cached','--force','--','.scratch')
}
// Workers cannot write the shared .git directory, so the Host records their work.
// Returns the new commit, or nothing when the assignment changed no files. Safe to repeat.
// gate: only recorded in between, see gates.js. Then the session goes on, so nothing of it is cleared away.
export async function save(p,o,r,gate){
  const cwd=await workspace(p,o),tree=o.tree,merge=o.items[r.index]?.merge
  // Name the verified Git directory: the worktree's own .git file is writable by the worker.
  const at=(...args)=>run(['-C',cwd,'--git-dir='+tree.admin,'--work-tree='+cwd,...args],'Could not commit the changes. Check Git identity, file locks and disk space.',120000)
  await veil(at,cwd,tree.base);if(!gate)await scratch(cwd);await at('add','-A')
  const staged=await at('diff','--cached','--raw','--no-renames','--ignore-submodules=none')
  requireSafe(!/^:\d+ 160000 /m.test(staged),'A nested Git repository or submodule changed. Resolve it before committing.')
  const merging=existsSync(join(tree.admin,'MERGE_HEAD'))
  if(merge){
    requireSafe(merging,'The merge was ended outside Workstreams. Cancel it and resolve again.')
    const left=await call(['--literal-pathspecs','-C',cwd,'--git-dir='+tree.admin,'--work-tree='+cwd,'grep','--cached','-l','-I','-E','^(<<<<<<<|>>>>>>>)( |$)','--',...merge.files],'Could not check the merged files.',30000,[0,1])
    requireSafe(!left.out,'Conflict markers remain in '+left.out.split('\n').slice(0,5).join(', ')+'.')
  }
  // After merging the project in, only what differs from it is this objective's work.
  const joined=merge&&!merge.id?await at('rev-parse','MERGE_HEAD'):undefined
  if(staged||merging){
    const task=gate??(o.items[r.index]?.task??'').split('\n')[0]
    const subject=r.access?.sandbox==='read-only'?`Changes present after read-only ${r.role}`:`${r.role}: ${task}`
    await at('-c','commit.gpgSign=false','commit','-q','--no-verify','-m',subject.length>72?subject.slice(0,71)+'…':subject,'-m',`Workstreams-Objective: ${o.key?o.key+' ':''}${o.id}\nWorkstreams-Session: ${r.sid}`)
  }
  const head=await at('rev-parse','HEAD')
  if(head===(tree.head??tree.base))return
  if(joined)tree.base=joined
  return tree.head=head
}
/** Puts what a test changed here aside, because it is not part of the work: a commit of its own that no branch holds. Returns it with the names of some files. */
export async function aside(p,o,r){
  const cwd=await workspace(p,o),tree=o.tree,at=(...args)=>run(['-C',cwd,'--git-dir='+tree.admin,'--work-tree='+cwd,...args],'Could not put the changes of a test aside. Check file locks and disk space.',600000)
  await scratch(cwd);const was=tree.head??tree.base;if(!await changes(cwd)&&await at('rev-parse','HEAD')===was)return
  await at('add','-A');const files=(await at('diff','--cached','--name-only','--no-renames','-z',was)).split('\0').filter(Boolean),head=await at('-c','commit.gpgSign=false','commit-tree',await at('write-tree'),'-p',was,'-m',`Changed during a test of ${r.role}, not part of the work`,'-m',`Workstreams-Objective: ${o.key?o.key+' ':''}${o.id}\nWorkstreams-Session: ${r.sid}`)
  await at('update-ref','refs/workstreams/aside/'+r.sid,head);await at('reset','-q','--hard',was)
  return {head,files:files.slice(0,20)}
}
/** Commits what a step left here without a commit of its own, such as the notes of a QA that sent the work back. Returns the newest commit. */
export async function gather(p,o){
  const cwd=await workspace(p,o),at=(...args)=>run(['-C',cwd,'--git-dir='+o.tree.admin,'--work-tree='+cwd,...args],'Could not commit what was left in the worktree. Check Git identity, file locks and disk space.',120000)
  await scratch(cwd);if(!existsSync(join(o.tree.admin,'MERGE_HEAD'))&&await changes(cwd)){
    await at('add','-A');const staged=await at('diff','--cached','--raw','--no-renames','--ignore-submodules=none')
    requireSafe(!/^:\d+ 160000 /m.test(staged),'A nested Git repository or submodule changed. Resolve it before committing.')
    if(staged)await at('-c','commit.gpgSign=false','commit','-q','--no-verify','-m','What the last step left in the worktree','-m',`Workstreams-Objective: ${o.key?o.key+' ':''}${o.id}`)
  }
  return at('rev-parse','HEAD')
}
/** Joins the finished work of another computer with what changed here meanwhile. All or nothing: files that contradict each other are named. */
export async function join2(p,o,to){
  const cwd=await workspace(p,o),was=o.tree.head
  await call(['-C',cwd,'-c','merge.conflictStyle=zdiff3','merge','--no-commit','--no-ff',to],'Git could not start the merge.',600000,[0,1])
  requireSafe(existsSync(join(o.tree.admin,'MERGE_HEAD')),'Git could not start the merge. Check for files in use in '+cwd)
  const {left}=await ease(p,o,'the other computer')
  if(left.length){await cancelMerge(p,o);throw new RangeError(`These files changed here too while another computer worked on them, and both do not fit together: ${left.slice(0,5).join(', ')}${left.length>5?' and '+(left.length-5)+' more':''}. Merge commit ${to.slice(0,12)} in ${cwd}, then try again.`)}
  // Its step gets this commit as its own, so what counts as the last one stays.
  await endMerge(p,o,true,'Join the work of another computer',()=>{});o.tree.head=was
}
async function idle(o,api){
  for(const {sid,host} of o.runs){
    if(host)continue // It worked in a copy on another computer, not in this folder.
    const s=await api.state({sessionId:sid},AbortSignal.timeout(5000)).catch(e=>{if(e?.code!=='session/not-found')throw e})
    // Context notices wait for the next prompt and start nothing.
    requireSafe(!s||!s.running&&!s.pendingInput.length&&!s.queue?.some(x=>x.placement!=='context'),'A session is still busy')
  }
}
const ignoredIn=async cwd=>(await git(cwd,'ls-files','--others','--ignored','--exclude-standard','--directory','-z')).split('\0').filter(x=>x&&!x.startsWith('.scratch/'))
const short=list=>list.length>100?[...list.slice(0,100),`… and ${list.length-100} more`]:list
// Checks that a worktree holds nothing but committed and Git-ignored files. Returns the ignored ones.
export async function removable(p,o,api,commit){
  const tree=o.tree
  requireSafe(!o.live&&tree&&!tree.removed&&/^[a-f0-9-]{36}$/.test(o.id)&&tree.cwd===place(p,o).cwd,'This worktree cannot be removed')
  await idle(o,api)
  if(!existsSync(p.cwd)){
    requireSafe(!existsSync(tree.cwd),'The project folder is missing, so its worktree cannot be checked. Delete it yourself first: '+tree.cwd)
    return []
  }
  if(tree.removing||!existsSync(tree.cwd))return []
  const cwd=await workspace(p,o,commit)
  requireSafe(!await git(cwd,'status','--porcelain','--untracked-files=all','--ignore-submodules=none'),'Changes that are not committed in '+cwd+'. Commit or discard them first.')
  requireSafe(!existsSync(join(tree.admin,'locked'))&&!existsSync(join(tree.admin,'modules')),'Worktree is locked or has submodules. Remove it yourself: '+cwd)
  return short(await ignoredIn(cwd))
}
/** What would be lost by deleting these objectives: files that were never committed, ignored files, and commits
 *  that are on no other branch. Changes nothing. Refuses a folder or branch it cannot identify as theirs. */
export async function losses(p,list,api){
  const files=[],ignored=[],own=[],here=existsSync(p.cwd)
  for(const o of list)if(o.tree){
    const tree=o.tree,at=place(p,o),name=list.length>1?o.key+': ':''
    requireSafe(!o.live&&/^[a-f0-9-]{36}$/.test(o.id)&&tree.cwd===at.cwd&&tree.branch===at.branch,'The worktree of '+o.key+' is not where it was created. Inspect it manually: '+tree.cwd)
    await idle(o,api)
    if(!here){requireSafe(!existsSync(tree.cwd),'The project folder is missing, so its worktree cannot be checked. Delete it yourself first: '+tree.cwd);continue}
    own.push(tree.branch)
    if(tree.removed||tree.removing||!existsSync(tree.cwd))continue
    const common=await root(p.cwd),cwd=tree.cwd
    const {admin,...now}=await seat(cwd)
    requireSafe(tree.common===common&&now.common===common&&now.ref==='refs/heads/'+tree.branch,'Unexpected worktree repository or branch: '+cwd)
    requireSafe(dirname(admin)===join(common,'worktrees')&&(!tree.admin||tree.admin===admin),'Worktree registration changed: '+cwd)
    requireSafe(!existsSync(join(admin,'locked'))&&!existsSync(join(admin,'modules')),'Worktree is locked or has submodules. Remove it yourself: '+cwd)
    tree.admin=admin // Missing if setup was interrupted. discard() needs it.
    files.push(...(await git(cwd,'status','--porcelain','-z','--no-renames','--untracked-files=all','--ignore-submodules=none')).split('\0').filter(Boolean).map(x=>name+x.slice(3)))
    ignored.push(...(await ignoredIn(cwd)).map(x=>name+x))
  }
  if(!own.length)return {files:[],ignored:[],commits:0,branches:[],unmerged:[]}
  const refs=(await git(p.cwd,'for-each-ref','--format=%(refname:lstrip=2)%09%(worktreepath)','refs/heads/workstreams/')).split('\n').map(x=>x.split('\t')).filter(([b])=>own.includes(b))
  for(const [b,at] of refs)requireSafe(!at||!existsSync(at)||list.some(o=>o.tree?.branch===b&&o.tree.cwd===real(at)),`The branch ${b} is open in ${at}. Switch that folder to another branch first.`)
  const branches=refs.map(([b])=>b)
  const count=async(...of)=>Number(await git(p.cwd,'rev-list','--count',...of.map(b=>'refs/heads/'+b),'--not','HEAD',...branches.map(b=>'--exclude='+b),'--branches','--remotes','--tags'))
  const unmerged=[];for(const b of branches)if(await count(b))unmerged.push(b)
  return {files:short(files),ignored:short(ignored),commits:unmerged.length?await count(...unmerged):0,branches,unmerged}
}
/** Call only after losses() and discard(). */
export async function deleteBranch(p,branch){
  requireSafe(/^workstreams\/[\w-]+$/.test(branch),'Invalid branch')
  await run(['-C',p.cwd,'branch','-q','-D',branch],'Could not delete the branch '+branch+'. Check that no other folder has it open.')
}
// Whether a program runs from this folder. Windows locks its files against writing, yet lets the folder be renamed.
// Opening for writing changes nothing. Links are not followed.
async function running(dir){
  for(const e of await readdir(dir,{withFileTypes:true})){
    const at=join(dir,e.name)
    if(e.isDirectory()){if(await running(at))return true}
    else if(e.isFile()&&/\.(exe|dll|node|pyd)$/i.test(e.name))try{await (await open(at,'r+')).close()}catch(x){if(['EBUSY','ETXTBSY'].includes(x.code))return true}
  }
  return false
}
// Call only after removable() or losses(). Deletes the folder before the registration: "git worktree remove" can
// report success yet leave the folder behind (junctions, long paths). rm never follows links.
// whole: delete nothing if a program uses the folder. Windows refuses to rename a folder with open files, so that is tried first.
export async function discard(p,o,commit,whole){
  const tree=o.tree,again=tree.removing,aside=tree.cwd+'.removing'
  requireSafe(again||!whole||!existsSync(aside),'There is already a folder '+aside)
  requireSafe(again||!whole||!existsSync(tree.cwd)||!await running(tree.cwd),'A program is using '+tree.cwd)
  tree.removing=true;commit()
  if(whole&&existsSync(tree.cwd))try{await rename(tree.cwd,aside)}catch{
    if(!again){delete tree.removing;commit();throw new RangeError('A program is using '+tree.cwd)}
  }
  // One retry for a brief antivirus lock. rm's own maxRetries multiplies per folder level and can hang.
  const wipe=async()=>{for(const at of whole||again?[aside,tree.cwd]:[tree.cwd])await rm(at,{recursive:true,force:true})}
  try{await wipe().catch(()=>new Promise(r=>setTimeout(r,500)).then(wipe))}
  catch{throw new RangeError('Some files are in use, so removal is not finished. Close Godot, editors and terminals using this folder, then remove again. Committed work is safe on its branch: '+tree.cwd)}
  if(tree.admin&&existsSync(tree.admin))await git(p.cwd,'worktree','remove','--',tree.cwd)
  tree.removed=true;delete tree.removing;delete tree.ignored;delete tree.kept;commit()
}
export async function permissions(api,sid,scope,cwd,cursor){
  const page=await api.events({address:{kind:'session',sessionId:sid},maxMessages:1},AbortSignal.timeout(5000))
  const snapshot=await api.projections({sessionId:sid},AbortSignal.timeout(5000))
  const v=snapshot?.values
  requireSafe(snapshot?.kind==='sequenced'&&v?.workingDirectory===cwd&&!!cwd&&Number.isInteger(cursor)&&page.cursor===cursor&&snapshot.asOfSeq===cursor&&page.hasMore===false,'Session directory or cursor changed. Check session before retrying.')
  const events=page.records.map(x=>x.event).sort((a,b)=>a.seq-b.seq)
  requireSafe(events.length===cursor+1&&events.every((e,i)=>e.seq===i&&e.type!=='turn/start'&&!e.type.endsWith('/message')),'Session changed. Authorize a fresh session instead.')
  const sandbox=events.findLast(e=>e.type==='sandbox/mode')?.data?.mode
  const approval=events.findLast(e=>e.type==='approval/policy')?.data?.policy
  const modes=scope==='read only'?['read-only']:scope==='workspace edits'?['workspace-write']:scope==='full access'?['danger-full-access']:['read-only','workspace-write']
  requireSafe(modes.includes(sandbox)&&(approval==='ask'||scope==='full access'&&approval==='never')&&v.permissions?.currentValue===sandbox,`This session needs ${modes.join(' or ')} with Ask approval. Set that and then recheck. No prompt sent.`)
  return {sandbox,approval}
}

export async function preflight(ctx,sid,scope,cwd){
  await scratch(cwd);const api=ctx.sessionController
  async function idle(){
    const state=await api.state({sessionId:sid},AbortSignal.timeout(5000))
    // A notice about the move to the worktree waits for the first prompt. It starts nothing by itself.
    requireSafe(!state.running&&!state.pendingInput.length&&!state.queue?.some(x=>x.placement!=='context'),'Session busy')
    return state.cursor
  }
  let cursor=await idle()
  // DSH's own preset: no sandbox and, as a rule, no questions.
  const wide='danger-full-access',session=ctx.agents.get(sid)?.session,presets=ctx.permissionPresets
  const offer=name=>{try{return presets?.resolve(name)}catch{}},here=()=>session?.id===sid&&ctx.workingDirectory.get(session)===cwd
  // Call only after permissions(): it makes sure that nothing was said in this session yet.
  async function narrow(from,to){
    const spec=offer(to)
    requireSafe(here()&&presets?.current(session)===from&&spec?.sandbox===to&&spec.approval==='ask',`Cannot safely restrict this session to ${to==='read-only'?'Read-only':'Workspace-write'} + Ask.`)
    presets.set(session,to);cursor=await idle()
  }
  if(scope==='full access'){
    requireSafe(here()&&offer(wide)?.sandbox===wide,'DSH does not offer full access here. Give this role other rights, or add that permission preset to DSH.')
    if(presets.current(session)!==wide){await permissions(api,sid,'inherit',cwd,cursor);presets.set(session,wide);cursor=await idle()}
  }
  else if(session&&presets?.current(session)===wide){
    // New chats in DSH may start with full access. Here only a role gives it, so this session gives it up.
    await permissions(api,sid,'full access',cwd,cursor);await narrow(wide,scope==='read only'?'read-only':'workspace-write')
  }
  else if(scope==='read only'&&(await permissions(api,sid,'inherit',cwd,cursor)).sandbox==='workspace-write')await narrow('workspace-write','read-only')
  return {cursor,access:await permissions(api,sid,scope,cwd,cursor)}
}

/** Checks that a session still works where and as it was started, before it is told to go on. */
export function unchanged(ctx,r){
  const session=ctx.agents.get(r.sid)?.session,presets=ctx.permissionPresets
  requireSafe(session&&ctx.workingDirectory.get(session)===r.cwd,'This session no longer works in its worktree.')
  requireSafe(presets.current(session)===r.access.sandbox&&presets.resolve(r.access.sandbox)?.approval===(r.access.approval??'ask'),'The permissions of this session were changed.')
}
/** Whether a worktree holds nothing that is not committed. */
export const untouched=async(p,o)=>!await changes(await workspace(p,o))

const tip=async(cwd,ref)=>(await call(['-C',cwd,'rev-parse','--verify','--quiet','--end-of-options',ref+'^{commit}'],'Could not read '+ref,30000,[0,1])).out
export const tipOf=async(p,o)=>(await tip(p.cwd,baseOf(p,o))).slice(0,10)
const branchOf=o=>'refs/heads/'+o.tree.branch
const within=async(cwd,a,b)=>(await call(['-C',cwd,'merge-base','--is-ancestor',a,b],'Could not compare branches',30000,[0,1])).code===0
// Trial merge in memory: writes no files and moves no branches.
async function compare(cwd,a,b){
  const {code,out}=await call(['-C',cwd,'merge-tree','--write-tree','--name-only','--no-messages','-z',a,b],'Could not compare branches',60000,[0,1])
  const [tree,...files]=out.split('\0').filter(Boolean)
  // Exit 1 also means a bad revision, so require the result tree.
  requireSafe(/^[0-9a-f]{40,64}$/.test(tree??''),'Could not compare branches')
  if(code)return {conflict:true,files}
  const changed=async(x,y)=>(await git(cwd,'diff','--name-only','-z',x+'...'+y)).split('\0').filter(Boolean)
  const mine=new Set(await changed(b,a))
  return {conflict:false,files:(await changed(a,b)).filter(f=>mine.has(f))}
}
const changes=cwd=>git(cwd,'status','--porcelain','--untracked-files=all','--ignore-submodules=none')
const clean=async cwd=>requireSafe(!await changes(cwd),'Changes that are not committed in '+cwd+'. Commit or discard them first.')
/** Moves a worktree without any work in it to the latest version. Returns the version it had, if it moved. */
export async function update(p,o,m,commit){
  const cwd=await workspace(p,o),tree=o.tree,was=tree.base,target=await tip(p.cwd,m?branchOf(m):baseOf(p,o))
  if(!target||target===was||tree.head||await git(cwd,'rev-parse','HEAD')!==was||await changes(cwd))return
  await run(['-C',cwd,'reset','-q','--hard',target],'Could not update the worktree to the latest version. Close programs using '+cwd,600000)
  tree.base=target;commit()
  return was
}
// Merges into a milestone's own worktree. Only Workstreams works there, so a leftover merge is its own.
async function mergeInto(m,cwd,target,message,...flags){
  const merge=(...args)=>['-C',cwd,'-c','commit.gpgSign=false','merge',...args]
  const abort=()=>call(merge('--abort'),'Could not undo the merge in '+cwd,120000)
  if(existsSync(join(m.tree.admin,'MERGE_HEAD')))await abort()
  await clean(cwd)
  if((await compare(cwd,'HEAD',target)).conflict)return false
  try{await run(merge('-q','--no-verify','--no-edit',...flags,'-m',message,target),'Git could not merge in '+cwd+'. Check Git identity, disk space and files in use.',600000)}
  catch(e){await abort().catch(()=>{});throw e}
  return true
}
/** Brings an objective up to date with the project, or with the milestone it belongs to. Returns false if that
 *  conflicts, which is left for the owner. */
export async function sync(p,m,commit,up){
  const cwd=await workspace(p,m),target=await tip(p.cwd,up?branchOf(up):baseOf(p,m))
  if(!target||await within(cwd,target,'HEAD'))return true
  if(!await mergeInto(m,cwd,target,`Update ${m.key} to ${up?up.key:'the latest project version'}`))return false
  const at=await git(cwd,'rev-parse','HEAD');m.tree.base=target
  if(at!==target)m.tree.head=at
  commit();return true
}
/** Merges a finished objective into its milestone. Returns the conflicting files, if any. Safe to repeat. */
export async function land(p,m,o,commit){
  const cwd=await workspace(p,m),target=await tip(p.cwd,branchOf(o))
  requireSafe(target,'The branch of '+o.key+' no longer exists')
  if(!await within(cwd,target,'HEAD')&&!await mergeInto(m,cwd,target,`${o.key}: ${o.goal.trim().split('\n')[0].slice(0,60)}`,'--no-ff'))return (await compare(cwd,'HEAD',target)).files
  const at=await git(cwd,'rev-parse','HEAD');if(at!==m.tree.base)m.tree.head=at
  commit()
}
/** Merges accepted work into the project's main branch and returns its name, or nothing if it conflicts. If no folder has
 *  that branch open, no files change. Git refuses, changing nothing, when local edits are in the way. Never pushes.
 *  approved: the commit whose changed hook files the owner accepted. */
export async function deliver(p,o,approved){
  const trunk=trunkOf(p,o),seat1=trunk?await seatOf(p.cwd,trunk):p.cwd,message=`${o.key??'Workstreams'}: ${o.goal.trim().split('\n')[0].slice(0,60)}`
  const cwd=seat1??p.cwd,common=await root(cwd),into=trunk||await git(cwd,'symbolic-ref','--short','HEAD'),target=await tip(cwd,branchOf(o)),ref=seat1?'HEAD':'refs/heads/'+trunk,head=await tip(cwd,ref)
  requireSafe(head,`The main branch ${trunk} is not there any more. Choose another one under Project settings → General.`)
  const pending=join(real(await git(cwd,'rev-parse','--absolute-git-dir')),'MERGE_HEAD')
  requireSafe(target,'The branch '+o.tree.branch+' no longer exists')
  requireSafe(!seat1||!existsSync(pending),'A merge is already in progress in the project folder. Finish it first.')
  if(await within(cwd,target,head))return into
  if((await compare(cwd,head,target)).conflict)return
  const own=await hooked(cwd,common),merge=(...args)=>[...own,'merge',...args]
  const files=approved===target?[]:await selfRunning(cwd,own,target,head)
  if(files.length)throw Object.assign(new RangeError(`This changes files that Git hooks run by themselves, outside the sandbox and with your full rights: ${files.slice(0,5).join(', ')}${files.length>5?` and ${files.length-5} more`:''}. Check them, then merge from the objective's page.`),{files,target})
  if(!seat1){await mergeAway(cwd,ref,head,target,message);return into}
  try{await run(merge('-q','--no-ff','--no-edit','-m',message,target),'Git could not merge into the project folder. Commit or discard local changes to the same files, then try again.',600000)}
  catch(e){if(existsSync(pending))await call(merge('--abort'),'The merge stopped halfway. Check the project folder.',120000);throw e}
  return into
}
// Compares an objective with the place where it will be merged: the project's main branch (id null), or its milestone.
// Other unfinished work is left out. It may still change, and what is merged first is part of that place afterwards.
export async function clashes(p,o){
  const cwd=p.cwd,up=o.parent&&p.objectives.find(x=>x.id===o.parent),head=await tip(cwd,up?branchOf(up):baseOf(p,o)),mine=await tip(cwd,branchOf(o))
  if(!mine||await within(cwd,mine,head))return []
  const r=await compare(cwd,mine,head);return r.conflict||r.files.length?[{id:up?up.id:null,...r}]:[]
}
// Starts a real merge in the objective's own worktree and leaves the conflicts for a session to resolve.
export async function beginMerge(p,o,other,commit){
  const cwd=await workspace(p,o,commit)
  // Only Workstreams can start a merge here, and it does so in a clean worktree. This one was cut off before its session got it.
  if(existsSync(join(o.tree.admin,'MERGE_HEAD')))await cancelMerge(p,o)
  await clean(cwd)
  const target=await tip(p.cwd,other?branchOf(other):baseOf(p,o))
  requireSafe(target,'The other branch no longer exists')
  await call(['-C',cwd,'-c','merge.conflictStyle=zdiff3','merge','--no-commit','--no-ff',target],'Git could not start the merge.',120000,[0,1])
  requireSafe(existsSync(join(o.tree.admin,'MERGE_HEAD')),'Git could not start the merge. Check for files in use in '+cwd)
}
// Text exactly as it is, or nothing when it is not text. call() above trims its output.
async function exact(args,ok){
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)));let out
  try{out=(await exec('git',['--no-optional-locks',...args],{env,windowsHide:true,timeout:30000,maxBuffer:64*1024*1024,encoding:'buffer'})).stdout}
  catch(e){if(!ok(e.code)||!Buffer.isBuffer(e.stdout))throw new RangeError('Could not compare the texts');out=e.stdout}
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(out)}catch{}
}
/** Right after beginMerge: combines the documents in which both sides only added text or changed different sentences.
 *  Returns {left,joined}: the files that still conflict, and the documents that are done. Code is never touched. */
export async function ease(p,o,name='the other version'){
  const cwd=await workspace(p,o),at=(...args)=>run(['-C',cwd,'--git-dir='+o.tree.admin,'--work-tree='+cwd,...args],'Could not prepare the merge',120000)
  // One line per version of a file: mode, blob, stage, path.
  const found=new Map();for(const x of (await at('ls-files','-u','-z')).split('\0').filter(Boolean)){const [,mode,,stage,path]=x.match(/^(\d+) ([0-9a-f]+) (\d)\t([\s\S]*)$/);if(!found.has(path))found.set(path,{});found.get(path)[stage]=mode}
  const left=[],joined=[],dir=await mkdtemp(join(tmpdir(),'workstreams-merge-'))
  const merge=async(...texts)=>{const files=texts.map((_,i)=>join(dir,String(i)));await Promise.all(files.map((f,i)=>writeFile(f,texts[i])));return exact(mergeArgs(files),code=>code>0&&code<128)}
  try{
    for(const [path,modes] of found){
      const file=join(cwd,path)
      if(!isDoc(path)||![1,2,3].every(k=>modes[k]==='100644')||!lstatSync(file,{throwIfNoEntry:false})?.isFile()){left.push(path);continue}
      const [a,b,c]=await Promise.all([2,1,3].map(k=>exact(['-C',cwd,'--git-dir='+o.tree.admin,'cat-file','blob',`:${k}:${path}`],()=>false)))
      const r=[a,b,c].some(x=>x===undefined)?undefined:await blend(a,b,c,merge,['this objective',name]);if(!r){left.push(path);continue}
      const crlf=(await readFile(file,'utf8')).includes('\r\n');await writeFile(file,crlf?r.text.replace(/\r?\n/g,'\r\n'):r.text)
      if(r.left)left.push(path);else{await at('--literal-pathspecs','add','--',path);joined.push(path)}
    }
  }finally{await rm(dir,{recursive:true,force:true}).catch(()=>{})}
  return {left,joined}
}
/** Commits a merge that has no conflicts left. other: the milestone it takes in, or nothing for the project. */
export async function endMerge(p,o,other,message,commit){
  const cwd=await workspace(p,o),at=(...args)=>run(['-C',cwd,'--git-dir='+o.tree.admin,'--work-tree='+cwd,...args],'Could not commit the merge. Check Git identity, file locks and disk space.',120000)
  const joined=await at('rev-parse','MERGE_HEAD');await at('-c','commit.gpgSign=false','commit','-q','--no-verify','-m',message,'-m',`Workstreams-Objective: ${o.key?o.key+' ':''}${o.id}`)
  if(!other)o.tree.base=joined
  o.tree.head=await at('rev-parse','HEAD');commit()
}
// The worktree was clean before the merge, so this drops only the merge attempt. Ignored files stay.
export async function cancelMerge(p,o){
  const cwd=await workspace(p,o),at=(...args)=>run(['-C',cwd,'--git-dir='+o.tree.admin,'--work-tree='+cwd,...args],'Could not cancel the merge. Close programs using '+cwd,120000)
  await at('reset','-q','--hard','HEAD');await at('clean','-fdq')
}
// Git in the project folder with the owner's own hooks, as if done by hand. Git LFS uploads its files in one.
async function hooked(cwd,common){
  let hooks='';for(const scope of ['--local','--global'])hooks||=(await call(['-C',cwd,'config',scope,'--get','core.hooksPath'],'Could not read the Git settings.',30000,[0,1])).out
  return ['-C',cwd,'-c','core.hooksPath='+(hooks||join(common,'hooks')),'-c','commit.gpgSign=false']
}
// Hook tools read what to run from a file in the project.
const setups=/^(\.?lefthook(-local)?\.|\.pre-commit-config\.|\.?lint-?staged|\.huskyrc|husky\.config\.|\.?simple-git-hooks\.|\.overcommit\.|captainhook\.|\.lfsconfig$)/
const runners=[[/\b(npm|npx|pnpm|pnpx|yarn|bunx?|husky|node_modules)\b/,/^package\.json$/],[/\bg?make\b/,/^(gnu)?makefile$/],[/\bjust\b/,/^\.?justfile$/],[/\bcomposer\b/,/^composer\.json$/]]
// Files this merge would change that the project's Git hooks run: the hooks themselves when they are kept among the project
// files, scripts that a hook names, and the setup of hook tools. Hooks run outside DSH's sandbox, so an agent's change to
// one needs the owner. What those scripts load in turn is not followed.
async function selfRunning(cwd,own,target,head){
  const failed='Could not check the Git hooks. Nothing was merged.',tree=(await run(['-C',cwd,'merge-tree','--write-tree','--no-messages',head,target],failed,60000)).trim()
  requireSafe(/^[0-9a-f]{40,64}$/.test(tree),failed)
  const changed=(await run(['-C',cwd,'diff-tree','-r','--name-only','--no-renames','-z',head,tree],failed,60000)).split('\0').filter(Boolean)
  const dir=await run([...own,'rev-parse','--path-format=absolute','--git-path','hooks'],failed)
  // Relative to the project, or undefined when outside it or in .git.
  const inside=path=>{const r=relative(cwd,path).replaceAll('\\','/').toLowerCase();return isAbsolute(r)||r==='..'||r.startsWith('../')||/^\.git(\/|$)/.test(r)?undefined:r}
  let folders=[dir],texts=[];const linked=new Set()
  try{
    if(existsSync(dir))folders.push(real(dir))
    // Husky keeps its own files in "_" and the project's hooks beside it.
    folders.push(...folders.filter(x=>basename(x)==='_').map(dirname))
    folders=[...new Set(folders)]
    for(const f of folders)if(existsSync(f))for(const name of readdirSync(f)){
      const at=join(f,name);if(name.endsWith('.sample')||!statSync(at).isFile())continue
      const rel=inside(real(at));if(rel)linked.add(rel)
      texts.push(readFileSync(at,'latin1').slice(0,200000),readFileSync(at,'utf8').slice(0,200000))
    }
  }catch{throw new RangeError(failed)}
  const kept=folders.map(inside).filter(x=>x!==undefined),text=texts.join('\n').toLowerCase()
  const named=name=>{for(let i=text.indexOf(name);i>=0;i=text.indexOf(name,i+1))if(!/[\w.-]/.test(text[i-1]??' ')&&!/[\w-]/.test(text[i+name.length]??' '))return true;return false}
  return changed.filter(f=>{
    const path=f.toLowerCase(),name=path.slice(path.lastIndexOf('/')+1)
    return linked.has(path)||kept.some(k=>!k||path===k||path.startsWith(k+'/'))||texts.length>0&&(setups.test(name)||named(name)||runners.some(([tool,file])=>file.test(name)&&tool.test(text)))
  })
}
/** Where the main branch is kept online, or undefined if nowhere. Without a choice it is the one open in the folder. No network. */
export async function link(cwd,trunk){
  const ask=async(...args)=>(await call(['-C',cwd,...args],'Could not read the Git settings.',30000,[0,1])).out
  await root(cwd)
  const branch=trunk||await ask('symbolic-ref','--short','-q','HEAD');if(!branch)return
  const mine=trunk?'refs/heads/'+trunk:'HEAD',head=await tip(cwd,mine);if(trunk&&!head)return
  // The last value of a setting counts, as it does for Git itself.
  const all=new Map((await ask('config','-z','--get-regexp','^(branch|remote)\\.')).split('\0').filter(Boolean).map(x=>{const i=x.indexOf('\n');return i<0?[x,'']:[x.slice(0,i),x.slice(i+1)]})),config=k=>all.get(k)||''
  const set=config(`branch.${branch}.remote`),remote=set||'origin',url=config(`remote.${remote}.url`)
  // A separate place to push to is a fork setup. That is the owner's to handle.
  const other=config(`branch.${branch}.pushremote`)||config('remote.pushdefault')
  if(!url||other&&other!==remote||!/^[\w.-]+$/.test(remote))return
  const ref=set&&config(`branch.${branch}.merge`)||'refs/heads/'+branch;if(!ref.startsWith('refs/heads/'))return
  const track=`refs/remotes/${remote}/${ref.slice(11)}`,known=await tip(cwd,track)
  const [ahead,behind]=known?(await git(cwd,'rev-list','--left-right','--count',mine+'...'+track)).split('\t').map(Number):[0,0]
  return {branch,remote,ref,track,known:!!known,ahead,behind,head,url:url.replace(/\/\/[^/@]*@/,'//')}
}
export const fetchRemote=(cwd,l)=>run(['-C',cwd,'fetch','-q','--no-tags','--recurse-submodules=no',l.remote,`+${l.ref}:${l.track}`],`Could not reach ${l.remote} or sign in.`,30000)
/** Brings the fetched commits into the project folder. Local edits stay; if they are in the way, nothing changes. */
export async function pull(at,l){
  const seat1=await seatOf(at,l.branch),cwd=seat1??at,ref='refs/heads/'+l.branch,head=await tip(cwd,ref),target=await tip(cwd,l.track),common=await root(cwd),name=l.remote+'/'+l.ref.slice(11)
  if(!target||await within(cwd,target,head))return
  const pending=join(real(await git(cwd,'rev-parse','--absolute-git-dir')),'MERGE_HEAD')
  requireSafe(!seat1||!existsSync(pending),'A merge is already in progress in the project folder. Finish it first.')
  const ahead=!await within(cwd,head,target),message=`Merge ${name} into ${l.branch}`
  requireSafe(!ahead||!(await compare(cwd,head,target)).conflict,`Your local commits conflict with newer ones on ${name}. Merge them yourself first.`)
  if(!seat1)return ahead?mergeAway(cwd,ref,head,target,message):moveTo(cwd,ref,head,target,message)
  const own=await hooked(cwd,common)
  try{await run([...own,'merge','-q','--ff','--no-edit','-m',message,target],`There are newer commits on ${name}, but local edits in the project folder are in the way. Commit or discard those edits first.`,600000)}
  catch(e){if(existsSync(pending))await call([...own,'merge','--abort'],'The merge stopped halfway. Check the project folder.',120000);throw e}
}
/** Sends one commit, never by force. Returns false if the remote has newer commits. */
export async function push(cwd,l,sha){
  requireSafe(/^[a-f0-9]{40,64}$/.test(sha),'Nothing to push')
  const own=await hooked(cwd,await root(cwd))
  const {code,out}=await call([...own,'push','--porcelain','--no-follow-tags',l.remote,`${sha}:${l.ref}`],`Could not reach ${l.remote} or sign in.`,1200000,[0,1])
  if(!code)return true
  if(/\[rejected\]/.test(out))return false
  const e=new RangeError(`${l.remote} did not accept the push${(out.match(/\[remote rejected\] \((.{1,200})\)/)||[,''])[1].replace(/^/,': ').replace(/^: $/,'. A Git hook may have stopped it')}.`);e.final=true;throw e
}
