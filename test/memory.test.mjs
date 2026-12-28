import {scan,context,sameNotes} from '../src/engine/memory.js'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,realpathSync,rmSync} from 'node:fs'
import {join,dirname,basename} from 'node:path'
import {tmpdir} from 'node:os'
const root=realpathSync(tmpdir()),cwd=mkdtempSync(join(root,'ws-memory-'))
try{
  const p={cwd,brief:'Owner priority',objectives:[]}
  const put=(f,s)=>writeFileSync(join(cwd,f),s)
  mkdirSync(join(cwd,'docs'));put('docs/status.md','# Progress\nFirst milestone')
  put('AGENTS.md','Use focused tests');put('.env','SECRET')
  const a=await scan(p);p.memory=a
  assert.match(a.draft,/First milestone/);assert.doesNotMatch(a.draft,/SECRET/)
  // The same text is the same version, wherever it stands
  assert.ok(sameNotes('Overview · README.md:1\nA\n\nProgress · docs/a.md:2\nB','Progress · docs/a.md:9\nB\n\nOverview · README.md\nA'));assert.ok(!sameNotes('Overview · README.md:1\nA','Overview · README.md:1\nB'));assert.ok(!sameNotes('Overview · README.md:1\nA','Overview · README.txt:1\nA'));assert.ok(!sameNotes('Overview · README.md:1\nAt 10:30','Overview · README.md:1\nAt 10:31'))
  assert.equal(context(p),p.brief);p.approved=a.draft
  assert.match(context(p),/Use focused tests/)
  const b=await scan(JSON.parse(JSON.stringify(p)));assert.equal(b.reads,0);assert.equal(b.listings,0)
  put('docs/status.md','Changed milestone');const c=await scan(p);assert.equal(c.reads,1);assert.match(c.draft,/Changed milestone/)
  assert.doesNotMatch(context(p),/Changed milestone/)
  p.objectives.push({state:'accepted',goal:'Goal',runs:[{reply:'Verified result'}]})
  assert.match(context(p),/Verified result/);assert.equal(p.brief,'Owner priority')
  console.log('PASS incremental cache, changed source, approval boundary, outcomes and owner notes')
}finally{assert.equal(dirname(realpathSync(cwd)),root);assert.match(basename(cwd),/^ws-memory-/);rmSync(cwd,{recursive:true})}
