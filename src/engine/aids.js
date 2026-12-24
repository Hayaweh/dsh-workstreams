import {existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'

// Tools of other plugins that answer questions about the code: `graphify` (a graph of code and documents) and
// `codegraph` (an index of symbols). A rule in the system prompt was hardly ever followed, so each role gets one
// step at the moment the answer matters. Only in projects that have the data, and only while the tool is there.
export function aids(ctx,root){
  const has=(tool,...path)=>!!ctx.tools?.get(tool)&&existsSync(join(root,...path))
  let graph=has('graphify','graphify-out','graph.json')
  if(!graph&&ctx.tools?.get('graphify'))try{graph=readdirSync(root,{withFileTypes:true}).some(e=>e.isDirectory()&&!e.name.startsWith('.')&&existsSync(join(root,e.name,'graphify-out','graph.json')))}catch{}
  return {graph,index:has('codegraph','.codegraph','codegraph.db')}
}
const reach=index=>index?'the codegraph tool (op impact, Type.Method)':'the graphify tool (op affected, depth 1, Type.Method())'
/** The step for a role. kind: plan, edit, review or research. */
export function aidStep({graph,index},kind){
  if(!graph&&!index)return ''
  if(kind==='edit')return `Before you rename or remove a method or class that other files use, or change how it behaves, ask ${reach(index)} what depends on it, and take care of every caller it lists. New code and code that only its own file uses need no such check. `
  if(kind==='review')return `For each method or class in the diff that other files use and that was renamed, removed or changed in behaviour, ask ${reach(index)} what depends on it, and check that no caller was missed. Search for the old name of a renamed or removed one with grep. Name the ones you checked in your report. `
  if(!graph)return ''
  return kind==='plan'?`Before you plan work that touches existing code, ask the graphify tool (op query, with names from the request) which parts of the project and which documents it concerns. That counts as a targeted check. Use the answer to divide the work, and name the files and documents that matter in the assignments. `:
    `If your question is how parts of the project fit together, ask the graphify tool (op query) before you read files one by one. `
}
