import assert from 'node:assert/strict'
import {mkdtempSync, rmSync} from 'node:fs'
import {homedir, tmpdir} from 'node:os'
import {join} from 'node:path'

// Run in a dedicated Node process. Never use the operator's board.
const temp=mkdtempSync(join(tmpdir(),'workstreams-boot-'))
try {
  process.env.USERPROFILE=process.env.HOME=temp
  assert.equal(homedir(),temp)
  const {apply}=await import('../src/index.js')
  for(let i=0;i<2;i++){
    let dispose, routes=0, guards=0
    apply({
      agents:{list:()=>[]}, sessionController:{}, get:()=>undefined,
      effect(fn){dispose=fn()},
      on(){guards++;return ()=>guards--},
      webServer:{register(){routes++;return ()=>routes--}}
    })
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual([routes,guards],[1,10])
    dispose()
    assert.deepEqual([routes,guards],[0,0])
  }
} finally {
  rmSync(temp,{recursive:true,force:true})
}
