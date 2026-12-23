import {realpathSync} from 'node:fs'
import {relative,isAbsolute} from 'node:path'

// Optional: rules for the Godot editor tools of https://github.com/hi-godot/godot-ai. Without that MCP server this never runs.
// Its tools act on whichever editor is active, and DSH's file sandbox does not cover them.
const prefix='mcp__godot-ai__'
// These act on the shared active editor, every client, or the owner's machine, whatever session_id says.
const shared=new Set(['session_activate','client_manage','editor_reload_plugin','custom_manage'])
const reads=new Set(['editor_state','logs_read','editor_screenshot','scene_get_hierarchy','node_get_properties','node_find','api_manage'])
function inside(dir,tree){
  try{const r=relative(realpathSync.native(tree),realpathSync.native(dir));return !isAbsolute(r)&&!/^\.\.([\\/]|$)/.test(r)}catch{return false}
}
async function editors(ctx,signal){
  const {results}=await ctx.tools.execute({calls:[{type:'tool-call',id:'workstreams-editors',name:prefix+'session_manage',arguments:'{"op":"list"}'}],signal:signal??AbortSignal.timeout(10000)})
  const {isError,content}=results[0].result
  if(isError)throw Error('unavailable')
  const {sessions}=JSON.parse(content.map(x=>x.text??'').join(''))
  if(!Array.isArray(sessions))throw Error('unavailable')
  return sessions
}
export async function godot({ctx,exec,tree,readOnly}){
  const {name,arguments:a={}}=exec
  if(name==='read_mcp_resource'&&a.server==='godot-ai')return 'This reads whichever Godot editor is active. Use the Godot tools with a session_id for this worktree.'
  if(!name.startsWith(prefix))return
  const tool=name.slice(prefix.length)
  if(tool==='session_manage')return
  if(shared.has(tool)||tool.startsWith('custom_'))return 'This Godot tool affects editors outside this worktree.'
  if(readOnly&&(!reads.has(tool)||a.save_to))return 'This role is read-only. Only Godot inspection tools are available.'
  let list
  try{list=await editors(ctx,exec.signal)}catch{return 'Could not check which project the Godot editor has open. No call was made.'}
  const mine=list.filter(x=>x?.session_id&&x.project_path&&inside(x.project_path,tree))
  if(!mine.length)return `No Godot editor is open on this worktree. If the task needs one, report BLOCKED and ask the owner to open the project in ${tree} with Godot.`
  if(!mine.some(x=>x.session_id===a.session_id))return `Pass session_id for this worktree's editor: ${mine.map(x=>x.session_id).join(', ')}`
}
