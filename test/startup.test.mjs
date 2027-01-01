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
    let dispose, routes=0, guards=0;const early=[]
    apply({
      agents:{list:()=>[]}, sessionController:{}, get:()=>undefined,
      effect(fn){dispose=fn()},
      // DSH 0.4 takes options only: with true, DSH's own card would get a request and Workstreams would never see it.
      on(name,fn,options){assert.ok(options===undefined||typeof options==='object',name);if(options?.prepend)early.push(name);guards++;return ()=>guards--},
      webServer:{register(){routes++;return ()=>routes--}}
    })
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual([routes,guards],[2,16])
    for(const name of ['tools/pre-execute','user-questions/request','approval/request'])assert.ok(early.includes(name),name)
    dispose()
    assert.deepEqual([routes,guards],[0,0])
  }
} finally {
  rmSync(temp,{recursive:true,force:true})
}
