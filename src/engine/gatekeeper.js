// Gives a session that is checked while it builds the tool to report a gate, see gates.js.
/** env: of(sid): whether a session has the tool; report(sid,gate,note): what the engine makes of a call. */
export function gatekeeper(ctx,env){
  const kits=new Map()
  const tool={
    name:'gate_ready',
    description:'Reports that all points of a gate hold, so that the reviewer checks them while you go on. Your files are recorded as a commit during this call, and what you built is copied for the reviewer. Do not wait for the result: findings reach you as a message.',
    parameters:{type:'object',additionalProperties:false,required:['gate','note'],properties:{
      gate:{type:'integer',minimum:1,description:'Number of the gate, as your assignment lists them.'},
      note:{type:'string',description:'What to look at first, how to run it, and what you know is not done yet. Under 150 words.'}}},
    output:{schema:{type:'string'},render:(_a,v)=>[{type:'text',text:v}]},
    async execute(a,exec){return env.report(exec?.agent?.session?.id,a.gate,String(a.note??''))}
  }
  const drop=agent=>{const off=kits.get(agent);kits.delete(agent);try{off?.()}catch{ /* The session is gone. */ }}
  function equip(agent){
    if(!agent?.session||!agent.ctx?.tools)return
    const wanted=env.of(agent.session.id);if(!wanted)return kits.has(agent)?drop(agent):undefined
    if(!kits.has(agent))try{kits.set(agent,agent.ctx.tools.register(tool))}catch(e){ctx.logger?.warn('A session did not get the tool gate_ready: '+(e?.message??e))}
  }
  const offs=[ctx.on('agent/created',({agent})=>{equip(agent)}),ctx.on('agent/disposed',({agent})=>{kits.delete(agent)})]
  /** A session that starts now, or all that are open. */
  const look=sid=>{if(sid)equip(ctx.agents.get(sid));else for(const agent of ctx.agents.list())equip(agent)}
  look()
  return {look,close(){for(const f of offs)f?.();for(const agent of [...kits.keys()])drop(agent)}}
}
