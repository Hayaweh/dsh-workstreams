// Some providers forget a conversation after five minutes, and then the next step pays for all of it again. A session that waits for a
// long test would do that every time. So its last request is sent once more, unchanged, with one token as the answer: that renews the
// memory, costs a twenty-fifth of reading everything new, and adds nothing to the conversation.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'

const due=240000,over=290000,least=30000,day=at=>new Date(at).toISOString().slice(0,10)
/** of(sid): how often a wait of this session may be bridged, 0 for not now, undefined when it is none of ours. file: where the sums are kept. */
export function warmer(ctx,{of,file,now=Date.now,every=15000}){
  const held=new Map(),mine=new WeakSet();let days={},changed=false,closed=false
  try{days=JSON.parse(readFileSync(file,'utf8')).days??{}}catch{ /* The first time, or not readable: it starts from zero. */ }
  const sum=(x,more)=>{const d=days[day(now())]??={},y=d[x.o.provider+'/'+x.o.model]??={};for(const [k,v] of Object.entries(more))if(v)y[k]=(y[k]||0)+v;changed=true}
  // The request of a step. Titles and summaries are not steps. This must never stop a request, whatever happens here.
  const asked=(o,next)=>{
    try{
      if(!mine.has(o)&&o.sessionId&&!o.purpose&&Object.isFrozen(o)&&of(o.sessionId)!==undefined){const x=held.get(o.sessionId);held.set(o.sessionId,{o,at:now(),busy:true,writes:x?.writes,...(x?.sent?{was:{had:x.had,sent:x.sent}}:{})})}
    }catch(e){ctx.logger?.warn('A request was not noted: '+(e?.message??e))}
    return next()
  }
  const heard=(session,e)=>{
    const x=held.get(session?.id);if(!x)return
    if(e?.type==='assistant/message'){
      const u=e.data?.usage;if(!u)return
      x.busy=false;x.had=(u.inputTokens||0)+(u.cacheReadTokens||0)+(u.cacheWriteTokens||0);x.writes||=u.cacheWriteTokens>0
      if(x.was){const ok=(u.cacheReadTokens||0)>=x.was.had*.8;sum(x,ok?{waits:1,kept:x.was.had}:{missed:1});delete x.was}
    }else if(e?.type==='assistant/attempt'||/^compaction\//.test(e?.type))held.delete(session.id)
  }
  async function renew(sid,x){
    x.sending=true;const at=now(),o={...x.o,maxTokens:1,signal:AbortSignal.timeout(45000)};mine.add(o);let u,bad
    try{for await(const c of ctx.llm.stream(o)){if(c.usage)u=c.usage;if(c.type==='finish'&&['error','aborted'].includes(c.reason?.kind))bad=true}}catch{bad=true}
    x.sending=false;if(closed)return
    if(u)sum(x,{n:1,input:u.inputTokens,output:u.outputTokens,read:u.cacheReadTokens,write:u.cacheWriteTokens})
    // Without quota or a memory that answers, it is not worth another try.
    if(bad||!u||(u.cacheReadTokens||0)<x.had*.7||u.outputTokens>200){if(held.get(sid)===x)held.delete(sid);return}
    x.at=at;x.sent=(x.sent||0)+1
  }
  async function look(){
    const list=[];for(const [sid,x] of held){
      if(x.busy||x.sending)continue
      const age=now()-x.at,most=of(sid)
      // Forgotten already, for example because the computer slept: now it would cost the full price.
      if(most===undefined||age>over){held.delete(sid);continue}
      if(age>=due&&x.writes&&x.had>=least&&(x.sent||0)<most)list.push(renew(sid,x))
    }
    await Promise.all(list);keep()
  }
  function keep(){
    if(!changed)return;changed=false
    for(const k of Object.keys(days).sort().slice(0,-60))delete days[k]
    try{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify({days}))}catch(e){ctx.logger?.warn('The sums of waiting sessions were not saved: '+(e?.message??e))}
  }
  const offs=[ctx.on('llm/stream',asked),ctx.on('session/event',heard),ctx.on('agent/disposed',({agent})=>{held.delete(agent?.session?.id)})],timer=setInterval(()=>{look().catch(()=>{})},every);timer.unref?.()
  return {
    look,
    /** The last days in dollars. prices: as in the index of the logs, rate = [input, output, read, write] for a million tokens. */
    sums(prices={},last=7){
      const out={days:last,waits:0,missed:0,cost:0,saved:0},from=day(now()-(last-1)*86400000)
      for(const [d,models] of Object.entries(days))if(d>=from)for(const [k,y] of Object.entries(models)){
        const r=prices[k]?.rate;if(!r)continue
        out.waits+=y.waits||0;out.missed+=y.missed||0;out.cost+=((y.input||0)*r[0]+(y.output||0)*r[1]+(y.read||0)*r[2]+(y.write||0)*r[3])/1e6;out.saved+=(y.kept||0)*(r[3]-r[2])/1e6
      }
      return out
    },
    close(){closed=true;for(const off of offs)off?.();clearInterval(timer);held.clear();keep()}
  }
}
