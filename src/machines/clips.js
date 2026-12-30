import {basename,extname} from 'node:path'

// Recordings of a session on another computer. The tool that opens them belongs to the plugin of a provider and is only on the main
// computer, because only that plugin can hand sound to its model. So the session there gets a tool of the same name, its file comes
// here, and the plugin opens it as if the session ran here. A plugin offers this with `away` on its tool, see INTERFACES.md.
/** The tool of this computer that opens files for sessions elsewhere, or nothing. */
export const viewer=ctx=>{try{return (ctx.tools?.getAll?.()??[]).find(t=>typeof t.away?.open==='function'&&Array.isArray(t.away.files))}catch{ /* No tools yet. */ }}
/** What another computer has to know of it. */
export const offered=t=>t&&{name:t.name,description:t.description,parameters:t.parameters,files:t.away.files,most:t.away.most}
const ok=(yes,message)=>{if(!yes)throw new RangeError(message)}

/** The other computer's side: gives the tool to sessions of the main computer, and to no other chat. */
export function player(ctx,{offer,mine,send,log=()=>{}}){
  const kits=new Map(),drop=agent=>{const k=kits.get(agent);kits.delete(agent);try{k?.undo()}catch{ /* The session is gone. */ }}
  const make=t=>({
    name:t.name,parameters:t.parameters,
    description:t.description+' This session runs on another computer than its model, so files are sent there first: only files of this computer, no attachments of the chat, '+Math.floor(t.most/1048576)+' MB at most.',
    output:{schema:{type:'string'},render:(_a,v)=>JSON.parse(v)},
    async execute(a,{agent,signal}={}){
      const sid=agent?.session?.id;ok(mine(sid),'Only sessions of Workstreams can use this here')
      const name=String(a?.path??'');ok(!/^attachment:/.test(name),'Attachments of the chat cannot be opened on this computer. Use the path of a file.')
      ok(t.files.includes(extname(name).slice(1).toLowerCase()),'It opens only these files: '+t.files.join(', '))
      ok(!/^[\\/]{2}/.test(name)&&!name.replace(/^[a-z]:[\\/]/i,'').includes(':'),'Use the path of a file on this computer')
      const fs=ctx.get('fs'),cwd=await ctx.workingDirectory.ensure(agent,signal),at=await fs.resolve(name,{cwd,signal}),x=await fs.stat(at,signal)
      ok(x?.type==='file','There is no such file');ok(!(x.size>t.most),'This file is too large')
      const blocks=await send({sid,name:basename(name),args:{...a,path:basename(name)},data:await fs.readBytes(at,signal,t.most)},signal),out=[]
      for(const b of blocks)out.push(b.type==='image'?{type:'image',attachment:await ctx.get('attachments').saveImage({data:Buffer.from(b.data,'base64'),mediaType:b.mediaType,name:b.name})}:{type:'text',text:String(b.text)})
      return JSON.stringify(out)
    }
  })
  function equip(agent){
    const t=offer(),key=JSON.stringify(t);if(!t||!mine(agent?.session?.id)||!agent.ctx?.tools)return drop(agent)
    if(kits.get(agent)?.key===key)return
    drop(agent);try{kits.set(agent,{key,undo:agent.ctx.tools.register(make(t))})}catch(e){log('A session did not get the tool for recordings: '+(e?.message??e))}
  }
  const look=()=>{for(const agent of ctx.agents.list?.()??[])equip(agent)}
  const offs=[ctx.on?.('agent/created',({agent})=>equip(agent)),ctx.on?.('agent/disposed',({agent})=>{kits.delete(agent)})]
  return {equip,look,close(){for(const f of offs)f?.();for(const agent of [...kits.keys()])drop(agent)}}
}