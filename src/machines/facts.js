import os from 'node:os'
import {execFile} from 'node:child_process'
import {statfs} from 'node:fs/promises'
import {dirname,resolve} from 'node:path'
import {screens} from './screens.js'

// What a computer is, for the page and for the rules that say where work may run.
const names={win32:'windows',darwin:'macos',linux:'linux'},GB=1024**3
const ask=(file,args)=>new Promise(done=>{try{execFile(file,args,{windowsHide:true,timeout:15000},(e,out)=>done(e?'':String(out)))}catch{done('')}})
async function cards(){
  const out=await ask('nvidia-smi',['--query-gpu=name,memory.total','--format=csv,noheader,nounits']),list=out.split('\n').map(x=>x.split(',')).filter(x=>x.length===2&&Number(x[1])>0).map(([name,mb])=>({name:name.trim().slice(0,80),memory:Math.round(Number(mb)/1024)}))
  if(list.length||process.platform!=='win32')return list
  const said=await ask('powershell.exe',['-NoProfile','-NonInteractive','-Command','Get-CimInstance Win32_VideoController | ForEach-Object Name'])
  return said.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/virtual|basic|remote/i.test(x)).slice(0,4).map(name=>({name:name.slice(0,80)}))
}
/** The drive a folder is on, or will be on: GB free, and its size. */
export async function room(dir){
  for(let at=resolve(dir);;at=dirname(at))try{const d=await statfs(at);return {disk:Math.round(d.bavail*d.bsize/GB),space:Math.round(d.blocks*d.bsize/GB)}}catch{if(dirname(at)===at)return {}}
}
/** dir: where the copies of the projects go. */
export async function facts(dir){
  const cpu=os.cpus(),out={system:names[process.platform]??process.platform,release:os.version?.()||os.release(),arch:process.arch,cpu:(cpu[0]?.model??'').trim().slice(0,80),threads:cpu.length,memory:Math.round(os.totalmem()/GB),gpus:await cards(),screens:await screens()}
  return {...out,...await room(dir)}
}
/** Words of a rule: "linux", a tag, "32 GB" of memory or "8 GB graphics". All of them have to be true. */
export const words=s=>[...new Set(String(s??'').toLowerCase().split(/[,;\n]/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean))].slice(0,12)
export function lacks(rule,machine){
  const f=machine.facts??{},own=new Set([f.system,f.arch,machine.name,...(machine.tags??[]),...(f.tools??[]).filter(t=>t.other).map(t=>t.name)].filter(Boolean).map(x=>String(x).toLowerCase()))
  return words(rule).filter(w=>{
    const m=/^(?:at least )?(\d+) ?gb( (?:graphics|vram|gpu)(?: memory)?)?(?: (?:memory|ram))?$/.exec(w)
    return m?Number(m[1])>(m[2]?Math.max(0,...(f.gpus??[]).map(g=>g.memory??0)):(f.memory??0)+1):!own.has(w)
  })
}
