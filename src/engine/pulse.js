import {readFileSync,renameSync,writeFileSync} from 'node:fs'
// Remembers when DSH was off, also after a crash, a power cut or sleep: the time is saved often, and a gap means nothing ran.
// born: when this process started. A gap without a new process at the start is only the plugin that was turned off; DSH and its sessions went on.
const gap=120000,keep=500
export function pulse(file,{now=Date.now,born=performance.timeOrigin}={}){
  let at=0,off=[]
  try{const v=JSON.parse(readFileSync(file,'utf8'));if(v.at>0)at=v.at;if(Array.isArray(v.off))off=v.off.filter(x=>x?.to>x?.from)}catch{}
  function beat(fresh){
    const t=now();if(at&&t-at>gap&&(fresh!==true||born>at))off=[...off,{from:at,to:t}].slice(-keep)
    at=t;try{writeFileSync(file+'.tmp',JSON.stringify({at,off}),{mode:0o600});renameSync(file+'.tmp',file)}catch{}
  }
  beat(true)
  return {beat,get off(){return off}}
}
