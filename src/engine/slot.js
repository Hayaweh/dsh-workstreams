// Only a few full test runs at a time on this PC, normally one. Timing tests fail when suites compete for the processor.
// Kept outside the plugin instance, so that reloading the plugin does not hand the slot to a second session.
const key=Symbol.for('workstreams.slot')
// max: how long the slot is kept. count: how many runs may go at once. Both a number or a function.
// Calling take again while holding it starts that time anew, but only when nobody waits: one session cannot keep the others out.
export function slot({wait=240000,max=3600000,count=1,now=Date.now,store=globalThis}={}){
  const s=store[key]??={line:[]},open=new Set(),most=()=>typeof max==='function'?max():max,many=()=>typeof count==='function'?count():count
  // What an older version left behind, and sessions that had their turn before.
  s.holders??=s.holder?[s.holder]:[];delete s.holder;s.had??=new Set()
  for(const h of s.holders)h.seen??=now()
  const mins=at=>Math.max(1,Math.round((now()-at)/60000)),mine=sid=>s.holders.find(h=>h.sid===sid)
  function next(){
    s.holders=s.holders.filter(h=>now()-h.seen<=most())
    // A place in line is kept for a while between two calls, but only a session that is waiting right now can be served.
    s.line=s.line.filter(x=>x.go||now()-x.seen<600000)
    for(let free;(free=many()-s.holders.length)>0;){
      // Whoever had a turn before also lets the places in front pass that are not waiting this very moment.
      const x=s.line.find((y,i)=>y.go&&(i<free||!s.had.has(y.sid)));if(!x)return
      s.line=s.line.filter(y=>y!==x);s.had.add(x.sid);s.holders.push({sid:x.sid,name:x.name,at:now(),seen:now()});x.go('yours')
    }
  }
  const beside=()=>many()>1?` Up to ${many()} full runs may go at once here. If a performance-sensitive test fails, run it again alone before you blame the change.`:''
  async function take(sid,name,signal){
    next()
    const held=mine(sid)
    if(held&&!s.line.length){held.seen=now();return `You have the test slot for ${Math.round(most()/60000)} more minutes. Call done when the run has finished.`}
    if(held)return `${s.line.length} waiting for the test slot, so your time is not extended: ${Math.max(1,Math.ceil((held.seen+most()-now())/60000))} min left for the run that is going. If that run has finished, call done now. For another run, call take after that: it puts you at the back of the line.`
    let x=s.line.find(y=>y.sid===sid);if(!x)s.line.push(x={sid,name})
    x.go?.('again')
    const answer=await new Promise(resolve=>{
      const go=v=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);open.delete(go);if(x.go===go)delete x.go;x.seen=now();resolve(v)}
      const stop=()=>{s.line=s.line.filter(y=>y!==x);go('stopped')},timer=setTimeout(()=>{next();if(open.has(go))go('again')},wait)
      x.go=go;open.add(go);if(signal?.aborted)return stop()
      signal?.addEventListener('abort',stop,{once:true});next()
    })
    if(answer==='yours')return `The test slot is yours for ${Math.round(most()/60000)} minutes, for one full run. Start it now, wait for it in this turn, then call done. For another run, take the slot again.${beside()}`
    const at=s.line.indexOf(x)
    return `Not free yet: ${s.holders.length?s.holders.map(h=>`${h.name} has had it for ${mins(h.at)} min`).join(', '):'it goes first to a session that asked before you'}${at>0?`, and ${at} more in front of you`:''}. You keep your place. Do other useful work or call take again; it waits up to ${Math.round(wait/60000)||1} min.`
  }
  function done(sid){
    s.line=s.line.filter(x=>x.sid!==sid||x.go)
    const had=mine(sid);s.holders=s.holders.filter(h=>h!==had)
    next();return had?'Thanks. The next session can start.':'You did not have the test slot.'
  }
  return {take,done,ended:sid=>{if(mine(sid)||s.line.some(x=>x.sid===sid))done(sid)},close(){for(const go of [...open])go('again')}}
}
export function slotTool(slots,name){
  return {
    name:'test_slot',
    description:'Full test runs take turns on this PC: overlapping suites fail each other\'s timing tests. Call take before a full suite, gate or smoke run and wait until it is yours; call done right after. Each take is for one run; another run goes to the back of the line. It is also given back when your turn ends. Targeted tests need no slot.',
    parameters:{type:'object',additionalProperties:false,required:['op'],properties:{op:{type:'string',enum:['take','done']}}},
    output:{schema:{type:'string'},render:(_a,v)=>[{type:'text',text:v}]},
    async execute({op},exec){
      const session=exec?.agent?.session;if(!session)throw Error('Only a session can take the test slot')
      return op==='done'?slots.done(session.id):slots.take(session.id,name(session),exec.signal)
    }
  }
}