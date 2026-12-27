// Sessions on a worker use the models of the main computer. The worker has no accounts for this: each request goes to the main
// computer, which asks the model with its own sign-in and passes the answer on while it comes. So quota and costs stay in one
// place, and nobody else's computer ever holds a key.
const prefix='workstreams-'
export const via=s=>({...s,provider:prefix+s.provider})
export const own=p=>String(p).startsWith(prefix)?p.slice(prefix.length):p
/** What a session on a worker says about its model, in the names of the main computer. */
export const named=x=>{const s=JSON.stringify(x);return s?.includes(`"provider":"${prefix}`)?JSON.parse(s.replaceAll(`"provider":"${prefix}`,'"provider":"')):x}
const most=64,pictures=list=>list.flatMap(m=>Array.isArray(m.content)?m.content.filter(b=>b.type==='image'&&b.attachment&&!b.offloaded).map(b=>b.attachment):[])
const trim=map=>{while(map.size>most)map.delete(map.keys().next().value)}

/** The worker's side. known(): {"provider/model": info}. live(): the models of sessions here. link(signal): the line, once there is contact. */
export function borrowed({known,live,link,picture,file=x=>`[File ${x.name}]`}){
  const sent=new WeakMap(),texts=new WeakMap(),text=m0=>{let s=texts.get(m0),m=m0;if(s===undefined){if(Array.isArray(m.content)&&m.content.some(b=>b.type==='file'))m={...m,content:m.content.map(b=>b.type==='file'?{type:'text',text:file(b.attachment)}:b)};s=JSON.stringify(m.role==='assistant'&&m.source?.provider?.startsWith(prefix)?{...m,source:{...m.source,provider:own(m.source.provider)}}:m);texts.set(m0,s)}return s}
  const about=(provider,id)=>{const x=known()[own(provider)+'/'+id];if(!x){const e=Error('The main computer has not lent this model');e.code='UNKNOWN_MODEL';throw e}return {...x,provider,id}}
  async function* stream({signal,messages,...o}){
    const list=messages.map(text),key=o.sessionId&&o.sessionId+'|'+(o.purpose??'')
    for(let again=0;;){
      // Without contact the session waits here, and goes on by itself.
      const l=await link(signal);let begun=false
      try{
        const refs=new Map(pictures(messages).map(x=>[x.attachmentId,x]))
        if(refs.size)for(const id of await l.call('pictures',[...refs.keys()],30000)){const x=refs.get(id);if(x)await l.file(picture(x),{op:'picture',id,mediaType:x.mediaType,name:x.name})}
        // A conversation grows at its end, so only what is new has to travel.
        if(!sent.has(l))sent.set(l,new Map());const past=sent.get(l),was=key&&past.get(key)||[];let from=0;while(from<was.length&&from<list.length&&was[from]===list[from])from++
        if(key){past.delete(key);past.set(key,list);trim(past)}
        for await(const x of l.flow('model',{...o,provider:own(o.provider),key,from,messages:list.slice(from).map(s=>JSON.parse(s))},signal)){begun=true;yield x}
        return
      }catch(e){
        signal?.throwIfAborted()
        if(e.code==='machine/again'&&!begun&&again++<3){sent.get(l)?.delete(key);continue}
        if(!/^machine\//.test(e.code??''))throw e
        if(!begun)continue
        // Half an answer cannot be continued. DSH asks again, and that waits for contact.
        yield {type:'finish',reason:{kind:'error',failure:{code:'TRANSPORT',message:'The contact with the main computer was lost during an answer.'}}};return
      }
    }
  }
  const resolveModel=async(provider,id)=>about(provider,id)
  return {
    routes:()=>[...new Set(Object.keys(known()).map(k=>prefix+k.slice(0,k.indexOf('/'))))],
    adapter:{
      providerInfo:id=>({id,name:own(id)+' of the main computer'}),providerRetryPolicy:()=>undefined,imageRequestPricing:()=>undefined,
      imageRequestTarget:(_p,_m,x)=>({width:x.width,height:x.height,maxImageBytes:x.bytes,imageTargetBytes:x.bytes}),
      // Only while a session here needs it. Nobody can pick it for a chat of their own.
      listModels:async p=>[...new Map(live().filter(x=>prefix+x.provider===p).map(x=>[x.model,x])).values()].map(({model})=>{const {name,description,inputModalities}=about(p,model);return {provider:p,id:model,name,...(description?{description}:{}),...(inputModalities?{inputModalities}:{})}}),
      resolveModel,stream,prepareCall:async(p,id)=>({model:await resolveModel(p,id),stream})
    }
  }
}

/** The main computer's side, one per worker. allowed(provider,model): whether a session of the board uses it there now. */
export function lender({ctx,allowed}){
  const past=new Map(),shown=new Map()
  return {
    lacking:ids=>ids.filter(id=>!shown.has(id)),
    async picture(id,{data,mediaType,name}){shown.set(id,await ctx.get('attachments').saveImage({data,mediaType,name}))},
    async* stream({key,from,messages,...o},signal){
      if(!allowed(o.provider,o.model))throw new RangeError('The main computer has no session here that uses this model')
      const was=key&&past.get(key)||[];if(from>was.length){const e=Error('Send it all');e.code='machine/again';throw e}
      // Pictures are kept here under the name that this computer gives them.
      const all=[...was.slice(0,from),...messages.map(m=>pictures([m]).length?{...m,content:m.content.map(b=>b.type==='image'&&b.attachment&&!b.offloaded?{...b,attachment:shown.get(b.attachment.attachmentId)}:b)}:m)]
      if(key){past.delete(key);past.set(key,all);trim(past)}
      yield* ctx.llm.stream({...o,messages:all,signal})
    }
  }
}