import {readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {basename,dirname,join} from 'node:path'
import {randomUUID as uid} from 'node:crypto'

// Windows does not replace a file while any other program has it open, not even one that only reads it, such as a
// backup or a virus scanner. That usually takes a moment, so it is worth a few short waits.
const held=e=>['EPERM','EACCES','EBUSY'].includes(e?.code),cell=new Int32Array(new SharedArrayBuffer(4))
export function replace(tmp,file,tries=8){
  for(let i=1;;i++)try{return renameSync(tmp,file)}catch(e){if(!held(e)||i>=tries)throw e;Atomics.wait(cell,0,0,5*i)}
}
/** Writes a file as a whole or not at all. */
export function put(file,text){
  const tmp=file+'.'+uid();try{writeFileSync(tmp,text,{mode:0o600,flush:true});replace(tmp,file)}catch(e){rmSync(tmp,{force:true});throw e}
}
/**
 * A JSON file with a rising `rev` that is never lost to a program that keeps it open. What could not take its place yet
 * lies whole beside it. It is moved there later, and it is what counts after a restart until then.
 */
export function store(file){
  let late
  const move=tries=>{if(!late)return true;try{replace(late,file,tries);late=undefined;return true}catch(e){if(held(e))return false;throw e}}
  return {
    /** undefined when there is no file yet. */
    load(){
      let best;try{best=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code==='ENOENT')return;throw e}
      const start=basename(file)+'.',near=readdirSync(dirname(file)).filter(n=>n.startsWith(start)&&/^[0-9a-f-]{36}$/.test(n.slice(start.length))).map(n=>join(dirname(file),n))
      for(const at of near)try{const x=JSON.parse(readFileSync(at,'utf8'));if(x?.rev>(best?.rev??0)){best=x;late=at}}catch{ /* Cut off while it was written. */ }
      for(const at of near)if(at!==late)rmSync(at,{force:true})
      move();return best
    },
    /** Throws only when it could not be written at all. */
    save(text){
      const tmp=file+'.'+uid(),old=late;try{writeFileSync(tmp,text,{mode:0o600,flush:true})}catch(e){rmSync(tmp,{force:true});throw e}
      late=tmp;if(old)try{rmSync(old,{force:true})}catch{ /* Its rev is lower, so it does no harm. */ }
      return move(old?1:undefined)
    },
    flush:()=>move(1)
  }
}