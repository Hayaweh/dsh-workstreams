// What a model provider said when it ended a turn, in its own words. Providers wrap this in JSON, web pages or their own codes.
// full: the conversation has become too long or holds too much. No message gets through to the model any more.
// refused: it does not accept the request itself. Every turn sends the whole conversation again, so going on fails the same way.
export function fault(error){
  const raw=String(error?.message??'').trim(),at=raw.indexOf('{');let said=raw
  if(at>=0)try{const x=JSON.parse(raw.slice(at)),y=x.error??x;said=[y.message,y.detail,y.title].find(s=>typeof s==='string'&&s.trim())??raw}
  catch{said=/"message"\s*:\s*"((?:[^"\\]|\\.)+)/.exec(raw)?.[1]??raw}
  said=said.split(/\r?\n\s*\r?\n/)[0].replace(/^messages\.\d+[\w.]*:\s*/,'').replace(/<[^>]*>/g,' ').replace(/\b(sk-|sess-|eyJ)[\w.-]{8,}/g,'…').replace(/\s+/g,' ').trim()
  if(said.length>260)said=said.slice(0,260).replace(/\s+\S*$/,'')+'…'
  const code=Number(error?.status)||Number(/^(\d{3})\b/.exec(raw)?.[1])||0
  const full=/\b(shorter|new) (conversation|chat)\b|\bcontext (window|length)\b|\b(prompt|input|request|conversation|context)\b.{0,40}\b(too (long|large)|exceed(s|ed)?)\b/i.test(said)
  return {text:said||'no reason given',...(full?{full}:{}),...(error?.code==='INVALID_REQUEST'||[400,413,422].includes(code)?{refused:true}:{})}
}