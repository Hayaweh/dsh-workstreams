import {existsSync,lstatSync,readdirSync,mkdirSync,copyFileSync,utimesSync,realpathSync,openSync,readSync,closeSync,rmSync} from 'node:fs'
import {join,dirname,relative,isAbsolute} from 'node:path'
import {scratch,mostKept} from '../engine/isolation.js'

// What a step keeps in .scratch/keep goes along when the next one runs on another computer: logs, pictures, recordings, lists.
// Not programs, and nothing that looks like a key or a password. Files that are the same on both sides stay where they are.
const mostFiles=1000,ok=(yes,message)=>{if(!yes)throw new RangeError(message)}
const programs=/\.(exe|dll|com|scr|cpl|sys|msi|msix|msixbundle|appx|appxbundle|bat|cmd|ps1|psm1|vbs|vbe|wsf|wsh|hta|lnk|url|reg|jar|so|dylib|node|sh|run|appimage|apk)$/i
const secrets=/^\.env(\.|$)|^\.(netrc|npmrc|pypirc|git-credentials)$|^id_(rsa|dsa|ecdsa|ed25519)|\.(pem|key|pfx|p12|kdbx|jks|keystore|ppk)$|(^|[._\- ])(passwords?|passwd|secrets?|credentials?|api[_-]?keys?|(access|auth|refresh)[_-]?tokens?)([._\- ]|$)/i
/** Whether a file may go to another computer, by its name: folders count as well. */
export const goes=name=>!programs.test(name)&&!name.split('/').some(x=>secrets.test(x))
// Programs also start with a mark of their own, whatever they are called: Windows, Linux, macOS.
const runs=f=>{const b=Buffer.alloc(4);let h;try{h=openSync(f,'r');const n=readSync(h,b,0,4,0);return n>1&&b.toString('latin1',0,2)==='MZ'||n===4&&['7f454c46','feedface','feedfacf','cefaedfe','cffaedfe','cafebabe'].includes(b.toString('hex'))}finally{if(h!==undefined)closeSync(h)}}
const plainFolder=f=>{const s=lstatSync(f,{throwIfNoEntry:false});return !!s?.isDirectory()&&!s.isSymbolicLink()}
/** The folder of a worktree, if there is one that is not a link. make: create it where there is none. */
export async function keepOf(cwd,make){
  const at=join(cwd,'.scratch'),keep=join(at,'keep')
  // scratch() empties the rest of the folder, so it is only for a worktree that has none yet: a session may be at work in this one.
  if(make&&!existsSync(at)&&!await scratch(cwd))return
  if(!plainFolder(at)||!existsSync(join(at,'.gitignore')))return
  if(make&&!existsSync(keep))mkdirSync(keep);return plainFolder(keep)?keep:undefined
}
/** Files that may go along, newest first: [{name,size,at}]. Links are never followed. */
export async function kept(cwd,most=mostKept){
  const keep=await keepOf(cwd),all=[];if(!keep)return []
  const walk=(dir,pre)=>{for(const e of readdirSync(dir,{withFileTypes:true})){const f=join(dir,e.name),name=pre+e.name;if(all.length>=mostFiles*5||name.length>300)continue;if(e.isDirectory())walk(f,name+'/');else if(e.isFile()&&goes(name))try{const s=lstatSync(f);if(!runs(f))all.push({name,size:s.size,at:Math.round(s.mtimeMs)})}catch{ /* Gone, or still in use. */ }}}
  walk(keep,'');let sum=0;return all.sort((a,b)=>b.at-a.at).slice(0,mostFiles).filter(x=>(sum+=x.size)<=most)
}
// A copy keeps the time of its file. Two tests at the same moment may well write files of the same size.
const alike=(a,b)=>a.size===b.size&&Math.abs(a.at-b.at)<10
/** The files of a list that this side needs. prefix: a folder for them, so that they replace nothing. Otherwise the newer one counts. */
export function lacks(list,own,prefix=''){
  const here=new Map(own.map(x=>[x.name,x]));return list.filter(x=>{const same=here.get(x.name),y=here.get(prefix+x.name);return !(same&&alike(x,same))&&!(y&&(alike(x,y)||y.at>x.at))})
}
export const fileOf=async(cwd,name)=>{const keep=await keepOf(cwd);if(!keep)return;const f=spot(keep,name),s=lstatSync(f,{throwIfNoEntry:false});return s?.isFile()&&inside(keep,dirname(f))?f:undefined}
const inside=(keep,dir)=>{const x=relative(realpathSync.native(keep),realpathSync.native(dir));return !x.startsWith('..')&&!isAbsolute(x)}
function spot(keep,name){
  ok(typeof name==='string'&&name.length<=360&&name.split('/').every(x=>x&&!/^\.+$|[\\:*?"<>|\0-\x1f]|[. ]$/.test(x)&&!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x))&&goes(name),'Unexpected file');return join(keep,...name.split('/'))
}
/** Takes a file that arrived. */
export async function putKept(cwd,name,file,at){
  const keep=await keepOf(cwd,true);if(!keep)return
  const to=spot(keep,name);ok(Number.isFinite(at)&&!runs(file),'Unexpected file')
  // Folder by folder, so that a link in between is never written through.
  let dir=keep;for(const x of name.split('/').slice(0,-1)){dir=join(dir,x);if(!lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir);ok(plainFolder(dir),'Unexpected folder')}
  const old=lstatSync(to,{throwIfNoEntry:false});if(old&&!old.isFile()&&!old.isSymbolicLink())return
  if(old)rmSync(to,{force:true});copyFileSync(file,to);utimesSync(to,at/1000,at/1000)
}