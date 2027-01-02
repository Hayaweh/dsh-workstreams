import tls from 'node:tls'
import {createReadStream,createWriteStream,mkdirSync,rmSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

// The connection between two computers. Both know one secret key per worker, and TLS proves it on both sides and encrypts
// everything. So no certificates are needed, and it does not matter whether it runs over Tailscale, a home network or the internet.
// This is the one cipher with such a key that plain Node and the runtime of DSH Desktop both have.
const cipher={ciphers:'ECDHE-PSK-CHACHA20-POLY1305',minVersion:'TLSv1.2',maxVersion:'TLSv1.2'}
const most=48*1024*1024,part=256*1024

/**
 * What two versions of Workstreams have to agree on. `speaks` goes up with every change to what the computers tell each other;
 * the test of machines fails until it does. `hears` is the oldest one that this version still works with. Raise it when an older
 * one would get something wrong. Two that do not fit count as without contact: nothing starts and what runs waits. Only `hello`,
 * `about` and `update` pass then, so they must never change in a way that an older one cannot read.
 */
export const speaks=12,hears=1
export const fits=(x,y={speaks,hears})=>(x?.speaks??1)>=y.hears&&y.speaks>=(x?.hears??x?.speaks??1)
/** For the test that watches what is said. */
export const tap={}
/** An error with a message for the owner that passes to the other side as it is. */
export class Away extends Error{constructor(message){super(message);this.code='machine/away'}}

/** Requests and files over one socket, in both directions. on: {op: async data => answer}. got: (path, about) => answer for a file. */
export function line(socket,{on={},flows={},got,into,ended=()=>{},beat=10000,quiet=35000,now=()=>performance.now()}){
  const asked=new Map(),files=new Map(),streams=new Map(),serving=new Map();let n=0,kept=[],size=0,need=4,heard=now(),open=true
  socket.setNoDelay?.(true);socket.setTimeout?.(0)
  // Frame: length, kind (0 a message, 1 a part of a file), content.
  const put=(kind,body)=>{if(!open)throw new Away('The connection was lost.');const head=Buffer.allocUnsafe(5);head.writeUInt32BE(body.length+1);head[4]=kind;return socket.write(Buffer.concat([head,body]))}
  const fault=x=>{const e=x.range?new RangeError(x.message):new Error(x.message);if(x.code)e.code=x.code;return e},told=e=>({message:String(e?.message??e).slice(0,2000),code:e?.code,range:e instanceof RangeError})
  const say=x=>put(0,Buffer.from(JSON.stringify(x)))
  function close(){
    if(!open)return;open=false;clearInterval(timer);socket.destroy()
    for(const {no} of asked.values())no(new Away('The connection was lost.'));asked.clear()
    for(const s of streams.values())s({error:{message:'The connection was lost.',code:'machine/away'}});streams.clear();for(const c of serving.values())c.abort();serving.clear()
    for(const f of files.values()){f.to.destroy();rmSync(f.path,{force:true})}files.clear();ended()
  }
  const timer=setInterval(()=>{if(now()-heard>quiet)return close();try{say({beat:1})}catch{close()}},beat);timer.unref?.()
  const reply=(id,work)=>Promise.resolve().then(work).then(data=>say({re:id,data}),e=>say({re:id,error:told(e)})).catch(()=>{})
  // An answer that comes in pieces.
  async function serve({flow:id,op,data}){
    const c=new AbortController();serving.set(id,c)
    try{if(!Object.hasOwn(flows,op))throw Error('Unknown request');for await(const v of flows[op](data??{},c.signal)){if(c.signal.aborted)return;say({bit:id,v})}say({bit:id,end:true})}
    catch(e){if(!c.signal.aborted)try{say({bit:id,error:told(e)})}catch{ /* The connection is gone. */ }}finally{serving.delete(id)}
  }
  function message(x){
    if(x.beat)return
    if(x.re!==undefined){
      const q=asked.get(x.re);if(!q)return;asked.delete(x.re)
      if(!x.error)return q.yes(x.data)
      return q.no(fault(x.error))
    }
    if(x.bit!==undefined)return streams.get(x.bit)?.(x)
    if(x.cut!==undefined)return serving.get(x.cut)?.abort()
    if(x.flow!==undefined)return void serve(x)
    if(x.file!==undefined){
      if(!got||!into||!Number.isInteger(x.file)||files.has(x.file)||files.size>16)return reply(x.id,()=>{throw Error('Files are not taken here')})
      mkdirSync(into,{recursive:true,mode:0o700});const path=join(into,randomUUID()),to=createWriteStream(path,{mode:0o600});let wrong
      to.on('error',e=>{wrong=e});return void files.set(x.file,{path,to,id:x.id,about:x.about,bytes:0,size:x.size,wrong:()=>wrong})
    }
    if(x.filed!==undefined){
      const f=files.get(x.filed);if(!f)return;files.delete(x.filed)
      return void reply(f.id,async()=>{
        await new Promise(done=>{f.to.end(done);f.to.once('error',done)})
        try{if(x.failed||f.wrong()||f.bytes!==f.size)throw Error('A file did not arrive whole');return await got(f.path,f.about)}finally{rmSync(f.path,{force:true})}
      })
    }
    if(x.id!==undefined)return void reply(x.id,()=>{const f=Object.hasOwn(on,x.op)&&on[x.op];if(!f)throw Error('Unknown request');return f(x.data??{})})
  }
  function frame(b){
    if(b[0]===0)return message(JSON.parse(b.subarray(1).toString('utf8')))
    const f=files.get(b.readUInt32BE(1));if(!f)return
    f.bytes+=b.length-5;if(f.bytes>f.size)throw Error('Too much')
    if(!f.to.write(Buffer.from(b.subarray(5)))){socket.pause();f.to.once('drain',()=>socket.resume())}
  }
  socket.on('data',d=>{
    heard=now();kept.push(d);size+=d.length
    try{
      // Joined only when the next frame is complete: a long one comes in thousands of pieces.
      if(size<need)return
      let all=kept.length>1?Buffer.concat(kept):kept[0]
      while(all.length>=4){const len=all.readUInt32BE(0);if(len<1||len>most)throw Error('Bad frame');if(all.length<4+len)break;frame(all.subarray(4,4+len));all=all.subarray(4+len)}
      kept=all.length?[all]:[];size=all.length;need=size<4?4:4+all.readUInt32BE(0);if(need>4+most)throw Error('Bad frame')
    }catch{close()}
  })
  socket.on('error',()=>close());socket.on('close',()=>close());socket.on('end',()=>close())
  const ask=(send,ms)=>new Promise((yes,no)=>{
    const id=++n,late=ms&&setTimeout(()=>{asked.delete(id);const e=Error('No answer in time');e.code='machine/slow';no(e)},ms),done=f=>v=>{clearTimeout(late);f(v)}
    asked.set(id,{yes:done(yes),no:done(no)});try{send(id)}catch(e){asked.delete(id);clearTimeout(late);no(e)}
  })
  return {
    close,open:()=>open,
    async call(op,data,ms=15000){const v=await ask(id=>say({id,op,data}),ms);tap.heard?.('call '+op,data,v);return v},
    async* flow(op,data,signal){
      signal?.throwIfAborted();const id=++n,queue=[];let wake;const push=x=>{queue.push(x);wake?.()},stop=()=>push({stop:true})
      streams.set(id,push);signal?.addEventListener('abort',stop,{once:true})
      try{
        say({flow:id,op,data})
        for(;;){while(!queue.length)await new Promise(go=>{wake=go});const x=queue.shift();if(x.stop)signal.throwIfAborted();if(x.error)throw fault(x.error);if(x.end)return;tap.heard?.('flow '+op,data,x.v);yield x.v}
      }finally{signal?.removeEventListener('abort',stop);if(streams.delete(id))try{say({cut:id})}catch{ /* Nobody is there to hear it. */ }}
    },
    // Parts wait for room, so requests pass in between.
    file(path,about,told=()=>{}){
      const bytes=statSync(path).size;tap.heard?.('file '+about.op,about)
      return ask(id=>{
        say({id,file:id,about,size:bytes});let sent=0
        ;(async()=>{
          try{
            for await(const b of createReadStream(path,{highWaterMark:part})){
              const head=Buffer.allocUnsafe(4);head.writeUInt32BE(id)
              if(!put(1,Buffer.concat([head,b])))await new Promise(go=>{const on=()=>{socket.off('drain',on);socket.off('close',on);go()};socket.on('drain',on);socket.on('close',on)})
              sent+=b.length;told(sent,bytes)
            }
            say({filed:id})
          }catch{try{say({filed:id,failed:true})}catch{ /* The connection is gone, and ask() has told so. */ }}
        })()
      })
    }
  }
}

/** Waits for workers. key(name) gives the key of a worker, or nothing. met(name,socket) is called for one that proved it. */
export function listen({port,address,key,met,failed=()=>{}}){
  const names=new WeakMap(),server=tls.createServer({...cipher,handshakeTimeout:10000,pskCallback:(socket,name)=>{const k=key(name);if(!k)return null;names.set(socket,name);return Buffer.from(k,'base64url')}},()=>{})
  // The key was right, so this is the one with that name.
  server.on('secureConnection',socket=>{const name=names.get(socket);if(!name||!key(name))return socket.destroy();met(name,socket)})
  server.on('tlsClientError',()=>{});server.on('error',failed);server.listen(port,address)
  return {port:()=>server.address()?.port,close(){server.close()}}
}
/** Calls the main computer. Tries each address in turn and gives the first socket that proved the key. */
export async function dial({addresses,port,name,key,ms=8000}){
  let last=Error('No address')
  for(const host of addresses)try{
    return await new Promise((yes,no)=>{
      const socket=tls.connect({...cipher,host,port,checkServerIdentity:()=>undefined,pskCallback:()=>({psk:Buffer.from(key,'base64url'),identity:name})})
      const late=setTimeout(()=>{socket.destroy();no(Error('No answer from '+host))},ms)
      socket.once('secureConnect',()=>{clearTimeout(late);yes(socket)});socket.once('error',e=>{clearTimeout(late);no(e)})
    })
  }catch(e){last=e}
  throw last
}
