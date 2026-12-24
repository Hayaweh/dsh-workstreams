import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pulse} from '../src/engine/pulse.js'
// When DSH was off is known afterwards, however it stopped.
const dir=mkdtempSync(join(tmpdir(),'workstreams-pulse-')),file=join(dir,'pulse.json'),m=60000;let t=1000*m;const now=()=>t
try{
  let p=pulse(file,{now,born:t});assert.deepEqual(p.off,[],'the first start is no gap')
  for(let i=0;i<4;i++){t+=m/2;p.beat()}assert.deepEqual(p.off,[])
  const from=t;t+=480*m;p=pulse(file,{now,born:t-1});assert.deepEqual(p.off,[{from,to:t}],'a new process after a gap')
  t+=m;p=pulse(file,{now,born:t-1});assert.equal(p.off.length,1,'a quick restart is not worth showing')
  t+=30*m;p=pulse(file,{now,born:5});assert.equal(p.off.length,1,'only the plugin was off')
  const slept=t;t+=60*m;p.beat();assert.deepEqual(p.off.at(-1),{from:slept,to:t},'the PC slept while DSH ran');assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),{at:t,off:p.off})
  t-=30*m;p.beat();assert.equal(p.off.length,2,'a clock that is set back');writeFileSync(file,'{broken');p=pulse(file,{now,born:t});assert.deepEqual(p.off,[])
  console.log('PASS times when DSH was off')
}finally{rmSync(dir,{recursive:true,force:true})}
