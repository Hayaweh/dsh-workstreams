import assert from 'node:assert/strict'
import {aids,aidStep} from '../src/engine/aids.js'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const root=mkdtempSync(join(realpathSync(tmpdir()),'workstreams-aids-')),all={tools:{get:()=>({})}},put=(...path)=>{mkdirSync(join(root,...path.slice(0,-1)),{recursive:true});writeFileSync(join(root,...path),'x')}
try{
  assert.deepEqual(aids(all,root),{graph:false,index:false});assert.equal(aidStep(aids(all,root),'plan'),'')
  // The graph may belong to a folder of the project
  put('Game','graphify-out','graph.json');assert.deepEqual(aids(all,root),{graph:true,index:false})
  put('.codegraph','codegraph.db');assert.deepEqual(aids(all,root),{graph:true,index:true})
  assert.deepEqual(aids({tools:{get:k=>k==='codegraph'?{}:undefined}},root),{graph:false,index:true},'the tool has to be there too')
  assert.deepEqual(aids({},root),{graph:false,index:false});assert.deepEqual(aids(all,join(root,'gone')),{graph:false,index:false})
  const both={graph:true,index:true},graph={graph:true,index:false},index={graph:false,index:true}
  assert.match(aidStep(both,'plan'),/graphify tool \(op query/);assert.match(aidStep(both,'research'),/graphify/)
  for(const kind of ['edit','review']){assert.match(aidStep(both,kind),/codegraph tool \(op impact/);assert.match(aidStep(graph,kind),/graphify tool \(op affected/);assert.doesNotMatch(aidStep(both,kind),/graphify/)}
  for(const kind of ['plan','research'])assert.equal(aidStep(index,kind),'')
  console.log('PASS code tools: found per project, one step per kind of role')
}finally{rmSync(root,{recursive:true,maxRetries:5,retryDelay:200})}
