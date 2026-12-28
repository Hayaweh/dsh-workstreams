import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,realpathSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {locate,renamed,seek} from '../src/open.js'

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

  // The same folder is called differently on the computer where a session worked.
  const far='W:\\Far\\w-1\\K-1',near='D:\\Trees\\K-1'
  assert.equal(renamed('[a](<W:/far/w-1/K-1/docs/a.md>) W:\\Far\\w-1\\K-1\\b '+JSON.stringify(far+'\\c')+' W:/Far/w-1/K-10/d',far,near),'[a](<D:/Trees/K-1/docs/a.md>) D:\\Trees\\K-1\\b '+JSON.stringify(near+'\\c')+' W:/Far/w-1/K-10/d')
  assert.equal(renamed('/a/b/c.md /a/bc','/a/b','/a/b/x'),'/a/b/x/c.md /a/bc')
  const there=join(dir,'far','K-1'),got=[],r={sid:'s',host:'m',cwd:there,home:true},o={id:'o',tree:{cwd:tree},runs:[r]},all=[{cwd:home,objectives:[o]}];mkdirSync(tree);writeFileSync(join(tree,'look.png'),'old')
  let answer=async()=>({path:'copy'});const find=x=>seek(x,all,{fetch:(id,a)=>{got.push([id,a.oid,a.path]);return answer()},known:id=>id==='m'?'Laptop':undefined})
  // It came home with the finished step.
  assert.deepEqual(await find(slash(join(there,'look.png'))),{path:join(tree,'look.png'),kind:'file',moved:true});assert.equal((await find(join(there,'a b.md'))).path,file);assert.deepEqual(got,[])
  // Git ignores it, so it stayed there. The report names it as it would be called here.
  assert.deepEqual(await find(join(tree,'build','x.png')),{path:'copy',kind:'file',from:'Laptop'});assert.deepEqual(got.pop(),['m','o','build/x.png'])
  // The step still works there: that version is newer.
  delete r.home;o.live=r;assert.equal((await find(join(there,'look.png'))).path,'copy');assert.deepEqual(got.pop(),['m','o','look.png'])
  answer=async()=>{throw Object.assign(Error('x'),{code:'machine/away'})};const old=await find(join(there,'look.png'));assert.equal(old.path,join(tree,'look.png'));assert.match(old.note,/last version that arrived here: Laptop is not connected/);await assert.rejects(find(join(there,'new.png')),/on Laptop, which is not connected/)
  answer=async()=>({folder:true});await assert.rejects(find(join(there,'pictures')),/This folder is on Laptop/);answer=async()=>({});await assert.rejects(find(join(there,'gone.png')),/neither here nor on Laptop/)
  // Outside of every worktree only what a session there wrote about.
  got.length=0;const loose=join(dir,'temp','shot.png');await assert.rejects(find(loose),/does not exist any more/);assert.deepEqual(got,[]);r.heard='See [it](<'+loose+'>)';answer=async()=>({path:'copy'});assert.equal((await find(loose)).path,'copy');assert.deepEqual(got,[['m','o',loose]])
  r.host='gone';await assert.rejects(find(loose),/does not exist any more/)
  console.log('PASS links to files on another computer')
}finally{rmSync(dir,{recursive:true})}
