// Discord sends button presses over a WebSocket. This keeps one open and subscribes to nothing else (intents 0),
// so no messages or members arrive here.
const fatal={4004:'Discord rejected the bot token. Paste a new one.',4010:'Discord refused the connection for buttons.',4011:'Discord refused the connection for buttons.',4012:'Discord no longer supports this connection for buttons.',4013:'Discord refused the connection for buttons.',4014:'Discord refused the connection for buttons.'}
export function gateway({token,on,problem=()=>{},WebSocket=globalThis.WebSocket,url='wss://gateway.discord.gg',retry=n=>Math.min(300000,2000*2**n)}){
  let ws,beat,first,timer,seq=null,session,resume,acked=true,closed=false,ready=false,fails=0
  const send=(op,d)=>{try{ws?.send(JSON.stringify({op,d}))}catch{ /* onclose follows. */ }}
  const quiet=()=>{clearInterval(beat);clearTimeout(first);ready=false}
  // Drops this connection and opens another one. Discord sends what was missed when the session can go on.
  function again(wait){
    quiet();const old=ws;ws=undefined;try{old?.close(4000)}catch{ /* Closed already. */ }
    clearTimeout(timer);if(!closed)timer=setTimeout(open,wait)
  }
  function pulse(){
    if(!acked)return again(1000)
    acked=false;send(1,seq)
  }
  function open(){
    if(closed)return
    let mine;try{mine=ws=new WebSocket((session&&resume||url)+'/?v=10&encoding=json')}catch{return again(retry(fails++))}
    mine.onmessage=({data})=>{
      if(mine!==ws)return
      let m;try{m=JSON.parse(data)}catch{return}
      if(m.s!=null)seq=m.s
      if(m.op===10){
        acked=true;const every=m.d.heartbeat_interval
        first=setTimeout(()=>{pulse();if(ws===mine)beat=setInterval(pulse,every)},every*Math.random())
        if(session)send(6,{token,session_id:session,seq})
        else send(2,{token,intents:0,properties:{os:process.platform,browser:'dsh-workstreams',device:'dsh-workstreams'}})
      }
      if(m.op===11)acked=true
      if(m.op===1){acked=true;pulse()}
      if(m.op===7)again(1000)
      if(m.op===9){if(!m.d){session=undefined;seq=null}again(1000+4000*Math.random())}
      if(m.op!==0)return
      if(m.t==='READY'){session=m.d.session_id;resume=m.d.resume_gateway_url}
      if(m.t==='READY'||m.t==='RESUMED'){ready=true;fails=0;problem('')}
      if(m.t==='INTERACTION_CREATE')on(m.d)
    }
    mine.onclose=({code})=>{
      if(mine!==ws)return
      if(fatal[code]){quiet();closed=true;return problem(fatal[code])}
      if([4007,4009].includes(code)){session=undefined;seq=null}
      if(++fails>5)problem('Buttons do not work: no connection to Discord. Trying again.')
      again(retry(fails))
    }
    mine.onerror=()=>{ /* onclose follows. */ }
  }
  open()
  return {get ready(){return ready},close(){closed=true;clearTimeout(timer);quiet();const old=ws;ws=undefined;try{old?.close(1000)}catch{ /* Closed already. */ }}}
}
