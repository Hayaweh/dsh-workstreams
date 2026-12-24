import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,realpathSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {locate} from '../src/open.js'

const root=realpathSync(tmpdir()),dir=mkdtempSync(join(root,'workstreams-open-')),win=process.platform==='win32',home=join(dir,'project'),tree=join(dir,'tree')
try{
  mkdirSync(join(home,'my pictures'),{recursive:true});const file=join(home,'a b.md');writeFileSync(file,'x')
  const slash=x=>x.replaceAll('\\','/')
  assert.deepEqual(locate(join(home,'my pictures')),{path:join(home,'my pictures'),kind:'folder'})
  for(const x of [file,slash(file),(win?'/':'')+slash(file)+'#L10-L20',slash(file)+':258',slash(file)+':3:7',slash(file).replaceAll(' ','%20'),'file://'+(win?'/':'')+slash(file).replaceAll(' ','%20')])assert.deepEqual(locate(x),{path:file,kind:'file'},x)
  // The worktree is gone, the file is in the project
  assert.deepEqual(locate(join(tree,'a b.md')+':4',[[join(dir,'other'),dir],[tree,home]]),{path:file,kind:'file',moved:true})
  assert.throws(()=>locate(join(tree,'gone.md'),[[tree,home]]),/does not exist any more/);assert.throws(()=>locate(join(dir,'treehouse','a b.md'),[[tree,home]]),/does not exist/)
  for(const x of ['','docs/a.md','\\\\server\\share','//server/share','https://e.x/','a\0b',home+'"',7,undefined,'x'.repeat(3000)])assert.throws(()=>locate(x),RangeError)
  console.log('PASS links to files and folders on this computer')
}finally{rmSync(dir,{recursive:true})}
