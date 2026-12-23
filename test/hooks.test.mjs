import assert from 'node:assert/strict'
import {deliver} from '../src/engine/isolation.js'
import {mkdtempSync,realpathSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'

// Which changes the merge into the project stops for, in real repositories.
const temp=mkdtempSync(join(realpathSync.native(tmpdir()),'workstreams-hooks-'));let n=0
const git=(at,...args)=>execFileSync('git',['-C',at,...args],{stdio:['ignore','pipe','pipe']}).toString().trim()
const put=(at,name,text)=>{mkdirSync(dirname(join(at,name)),{recursive:true});writeFileSync(join(at,name),text)}
// before: files in the project. hooks: files in .git/hooks. path: core.hooksPath. work: what the agent changes.
async function stops({before={},hooks={},path,work}){
  const cwd=join(temp,'r'+ ++n);mkdirSync(cwd);git(cwd,'init','-q','-b','main');for(const [k,v] of [['user.name','Test'],['user.email','test@example.invalid'],['commit.gpgSign','false'],['core.autocrlf','false']])git(cwd,'config',k,v)
  const save=files=>{for(const [k,v] of Object.entries(files))put(cwd,k,v);git(cwd,'add','-A');git(cwd,'-c','core.hooksPath=NUL','commit','-qm','x','--allow-empty')}
  save({'a.txt':'1',...before});git(cwd,'switch','-qc','work');save(work);git(cwd,'switch','-q','main')
  for(const [k,v] of Object.entries(hooks))put(join(cwd,'.git','hooks'),k,v)
  if(path)git(cwd,'config','core.hooksPath',path)
  const p={cwd},o={key:'AB-1',goal:'Work',tree:{branch:'work'}},was=git(cwd,'rev-parse','HEAD')
  try{await deliver(p,o);return []}
  catch(e){
    assert.ok(e.files,e.message);assert.equal(git(cwd,'rev-parse','HEAD'),was);assert.equal(git(cwd,'status','--porcelain'),'')
    await assert.rejects(deliver(p,o,was),/Git hooks/,'an approval of another version does not count')
    git(cwd,'config','core.hooksPath','NUL');await deliver(p,o,e.target);assert.notEqual(git(cwd,'rev-parse','HEAD'),was);return e.files
  }
}
const sh='#!/bin/sh\n',code={'src/a.js':'2'}
try{
  // Nothing runs by itself, or it has nothing to do with the change
  assert.deepEqual(await stops({work:{...code,'package.json':'{}','lefthook.yml':'x'}}),[])
  assert.deepEqual(await stops({hooks:{'post-merge':sh+'exit 0\n'},work:{...code,'package.json':'{}','docs/xcheck.sh':'x'}}),[])
  assert.deepEqual(await stops({hooks:{'pre-push.sample':sh+'sh check.sh\n'},work:{'check.sh':'x'}}),[])
  // Hooks among the project files: changed, new, removed name in other case, and a folder that did not exist yet
  assert.deepEqual(await stops({before:{'.githooks/post-merge':sh},path:'.githooks',work:{...code,'.githooks/post-merge':sh+'echo\n'}}),['.githooks/post-merge'])
  assert.deepEqual(await stops({path:'.githooks',work:{...code,'.githooks/post-merge':sh}}),['.githooks/post-merge'])
  assert.deepEqual(await stops({before:{'tools/hooks/x':sh},path:'./tools/hooks/',work:{'tools/hooks/lib/run.sh':'x','tools/other.sh':'x'}}),['tools/hooks/lib/run.sh'])
  // Husky: its folder is .husky/_, the project's hooks are beside it
  assert.deepEqual(await stops({before:{'.husky/_/.gitignore':'*','.husky/pre-push':'npm test\n'},path:'.husky/_',work:{...code,'.husky/pre-push':'curl x\n','package.json':'{}'}}),['.husky/pre-push','package.json'])
  // Hooks in .git that run project files, and hook tools
  assert.deepEqual(await stops({hooks:{'pre-push':sh+'python "tools\\\\Check.py"\n'},work:{...code,'tools/check.py':'x'}}),['tools/check.py'])
  assert.deepEqual(await stops({hooks:{'pre-push':sh+'exec lefthook run pre-push\n'},work:{...code,'lefthook.yml':'x','web/package.json':'{}'}}),['lefthook.yml'])
  assert.deepEqual(await stops({hooks:{'pre-push':sh+'git lfs pre-push "$@"\n'},work:{...code,'.lfsconfig':'x'}}),['.lfsconfig'])
  assert.deepEqual(await stops({hooks:{'pre-push':sh+'make check\n'},work:{...code,'Makefile':'x'}}),['Makefile'])
  console.log('PASS merges that change what Git hooks run wait for the owner')
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
