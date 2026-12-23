// One full test run at a time on this PC. Timing tests fail when two suites compete for the processor.
// Kept outside the plugin instance, so that reloading the plugin does not hand the slot to a second session.
const key=Symbol.for('workstreams.slot')
// max: how long the slot is kept, as a number or a function. Calling take again while holding it starts that time anew.
export function slot({wait=240000,max=3600000,now=Date.now,store=globalThis}={}){
  const s=store[key]??={holder:null,line:[]},open=new Set(),most=()=>typeof max==='function'?max():max
  // Someone who had it before a reload may have started under a longer limit.
  if(s.holder&&!s.holder.seen)s.holder.seen=now()
  const mins=at=>Math.max(1,Math.round((now()-at)/60000))
  function next(){
    if(s.holder&&now()-(s.holder.seen??s.holder.at)>most())s.holder=null
    // A place in line is kept for a while between two calls, but only a session that is waiting right now can be served.
    s.line=s.line.filter(x=>x.go||now()-x.seen<600000)
    if(s.holder)return
    const x=s.line.find(y=>y.go);if(!x)return
    s.line=s.line.filter(y=>y!==x);s.holder={sid:x.sid,name:x.name,at:now()};x.go('yours')
  }
  async function take(sid,name,signal){
    if(s.holder?.sid===sid){s.holder.seen=now();return `You have the test slot for ${Math.round(most()/60000)} more minutes. Call done when the run has finished.`}
    let x=s.line.find(y=>y.sid===sid);if(!x)s.line.push(x={sid,name})
    x.go?.('again')
    const answer=await new Promise(resolve=>{
      const go=v=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);open.delete(go);if(x.go===go)delete x.go;x.seen=now();resolve(v)}
      const stop=()=>{s.line=s.line.filter(y=>y!==x);go('stopped')},timer=setTimeout(()=>go('again'),wait)
      x.go=go;open.add(go);if(signal?.aborted)return stop()
      signal?.addEventListener('abort',stop,{once:true});next()
    })
    if(answer==='yours')return `The test slot is yours for ${Math.round(most()/60000)} minutes. Run the full suite now, wait for it in this turn, then call done. If it takes longer, call take again before the time is up.`
    const at=s.line.indexOf(x)
    return `Not free yet: ${s.holder?`${s.holder.name} has had it for ${mins(s.holder.at)} min`:'it is changing hands'}${at>0?`, and ${at} more in front of you`:''}. You keep your place. Do other useful work or call take again; it waits up to ${Math.round(wait/60000)||1} min.`
  }
  function done(sid){
    s.line=s.line.filter(x=>x.sid!==sid||x.go)
    const mine=s.holder?.sid===sid;if(mine)s.holder=null
    next();return mine?'Thanks. The next session can start.':'You did not have the test slot.'
  }
  return {take,done,ended:sid=>{if(s.holder?.sid===sid||s.line.some(x=>x.sid===sid))done(sid)},close(){for(const go of [...open])go('again')}}
}
export function slotTool(slots,name){
  return {
    name:'test_slot',
    description:'One full test run at a time on this PC: overlapping suites fail each other\'s timing tests. Call take before a full suite, gate or smoke run and wait until it is yours; call done right after. It is also given back when your turn ends. Targeted tests need no slot.',
    parameters:{type:'object',additionalProperties:false,required:['op'],properties:{op:{type:'string',enum:['take','done']}}},
    output:{schema:{type:'string'},render:(_a,v)=>[{type:'text',text:v}]},
    async execute({op},exec){
      const session=exec?.agent?.session;if(!session)throw Error('Only a session can take the test slot')
      return op==='done'?slots.done(session.id):slots.take(session.id,name(session),exec.signal)
    }
  }
}