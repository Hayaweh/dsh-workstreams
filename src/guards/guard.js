import {existsSync} from 'node:fs'
import {godot} from './godot.js'

// Rules for tools that DSH's file sandbox does not cover. Each gets {ctx,exec,tree,readOnly,worker} and returns the reason
// to refuse a call, or nothing. docs/INTERFACES.md shows how to add one, also from another plugin.
const rules=[
  ({exec,readOnly})=>readOnly&&exec.name==='obsidian_create_note'?'This role is read-only. Put notes in your report.':undefined,
  // Only the worker itself: DSH's background skill review runs in a child session and must keep learning.
  ({exec,readOnly,worker})=>readOnly&&worker&&exec.name==='skill_manage'&&!['list','view'].includes(exec.arguments?.action)?'This role is read-only. Put suggested skill changes in your report.':undefined,
  godot
]
// DSH returns a session to the folder it was created in when its current folder is gone. For a worker that is
// the real project, which it could then edit. path is null when DSH only checks the current folder.
export function stay(find,session,path){
  const own=find(session)
  if(!own?.worker)return
  if(!existsSync(own.tree))throw Error('The worktree of this Workstreams session is gone. Start a new session to continue.')
  if(path!==null&&path!==own.tree)throw Error('Workstreams sessions stay in their worktree.')
}
// find(session) gives {tree, worker} for sessions in an objective's worktree.
export async function refuse(ctx,find,exec){
  const session=exec.agent?.session,own=session&&find(session)
  if(!own)return
  const readOnly=ctx.sandboxPolicy.resolve({session}).mode==='read-only'
  for(const rule of rules){const reason=await rule({ctx,exec:{...exec,arguments:exec.arguments??{}},tree:own.tree,worker:own.worker,readOnly});if(reason)return reason}
}
