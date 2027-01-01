// Tools of DSH that a session of an objective may not use anyway: starting other sessions, schedules, plugins, goals, other worktrees.
// It reads the description of each tool again at every step. In 634 sessions none of these was called, and they were a third of the list.
export const spared='subagent,subagent_fork,workflow,list_subagent_models,list_agents,send_message,schedule_create,schedule_edit,schedule_list,schedule_view,script_automation,plugin_manager,create_goal,get_goal,update_goal,enter_worktree,exit_worktree'.split(',')
/** env: of(sid): whether a session works on an objective, without full access to the computer. */
export function trimmer(ctx,env){
  // Kept outside this copy of the plugin. Giving the tools back during an update would change the list of a session that runs.
  const done=globalThis[Symbol.for('dsh-workstreams.spare.1')]??=new WeakSet()
  function trim(agent){
    if(!agent?.session||!agent.ctx?.tools?.restrict||done.has(agent)||!env.of(agent.session.id))return
    try{
      const names=new Set(ctx.tools.getAll().map(t=>t.name)),deny=spared.filter(x=>names.has(x));if(!deny.length)return
      agent.ctx.tools.restrict({deny});done.add(agent)
    }catch(e){ctx.logger?.warn('A session kept tools that it does not need: '+(e?.message??e))}
  }
  // A session that DSH opens again, for example after a restart. One that is open already keeps its list.
  const off=ctx.on('agent/created',({agent})=>{trim(agent)})
  return {start:sid=>trim(ctx.agents.get(sid)),close(){off?.()}}
}
