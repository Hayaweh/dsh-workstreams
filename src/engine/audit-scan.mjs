// What sessions really ran with, from their own logs: models with their effort, and rights. A process of its own, because unpacking is heavy.
// Usage: audit-scan.mjs <folders with sessions, as JSON> <session ids, as JSON>. Prints {sid:{models,access,tools}}. A session without a log is left out.
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {zstdDecompressSync} from 'node:zlib'
import os from 'node:os'

const magic=Buffer.from([0x28,0xb5,0x2f,0xfd])
/** The text of a log. The last frame of a session that still runs can be incomplete, and is left out. */
export function unpack(buf){
  let out='',i=0
  while(i<buf.length){
    let j=i,part
    while(!part){j=buf.indexOf(magic,j+4);if(j<0)j=buf.length;try{part=zstdDecompressSync(buf.subarray(i,j))}catch{if(j===buf.length)return out}}
    out+=part.toString('utf8');i=j
  }
  return out
}
/** The names and the rights in a log. Only what DSH writes down itself counts, not what a session says about itself. */
export function seen(text){
  const models=new Set(),tools=new Set();let access=new Set(),began=false
  for(const line of text.split('\n')){
    const type=/"type":"([a-z/-]+)"/.exec(line.slice(0,400))?.[1]
    // The header of a request also holds every tool, so only its start is read.
    if(type==='request/header'){const m=/"config":(\{[^{}]*\})/.exec(line.slice(0,3000));try{const c=JSON.parse(m[1]);if(c.model)models.add([c.provider?.replace(/^workstreams-/,''),c.model,c.reasoningEffort??''].join('|'))}catch{ /* Another form of log. */ }}
    else if(type==='permission/preset')try{const p=JSON.parse(line),x=(p.event??p).data?.preset;if(x)access=began?access.add(x):new Set([x])}catch{ /* Cut off. */ }
    // DSH opens a session with its usual rights, and Workstreams sets the right ones before the first message.
    else if(type==='turn/start')began=true
    // Folders beside the worktrees that a command names, for the question which tools are still used.
    else if(type==='tool/call')for(const m of line.matchAll(/(?:[\\/]tools|WORKSTREAMS_TOOLS[}"'%]*)[\\/]+([\w.+-]{1,60})(?=[\\/])/g))if(tools.size<200)tools.add(m[1])
  }
  return {models:[...models],access:[...access],...(tools.size?{tools:[...tools]}:{})}
}
if(process.argv[2]&&process.argv[1]?.endsWith('audit-scan.mjs')){
  try{os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{ /* Not allowed here. */ }
  const list=d=>{try{return readdirSync(d)}catch{return []}},groups=JSON.parse(process.argv[2]).flatMap(d=>list(d).map(x=>join(d,x))),out={}
  for(const sid of JSON.parse(process.argv[3]))for(const g of groups){const file=join(g,sid,'session.v4.jsonl.zstd');if(!existsSync(file))continue;try{out[sid]=seen(unpack(readFileSync(file)))}catch{ /* The next look tries again. */ }break}
  process.stdout.write(JSON.stringify(out))
}