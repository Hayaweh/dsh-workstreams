import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {randomUUID as uid,createHash} from 'node:crypto'
import {reply,hint,questionText,buttons,form} from './replies.js'
import {gateway} from './gateway.js'

// The owner's own Discord bot. It posts, and it reads only replies to its messages and messages that mention it.
export const ref='WORKSTREAMS_DISCORD_TOKEN'
const api='https://discord.com/api/v10',red=0xED4245,orange=0xE67E22,green=0x57F287
const short=(s,n)=>{s=String(s??'').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s}
const title=o=>short(o.goal.trim().split('\n')[0],180)

// What the owner has to act on now, or should know: work that stopped because the quota ran out. Things the owner did (pause, stop) are left out. q: the open question, if any.
export function needs(o,q){
  const at=o.history?.length||0
  if(o.live&&q)return {key:`${o.id}:input:${o.live.sid}:${q.id}`,input:true,q:q.id,head:'Needs your answer',text:`${o.live.role} asks:\n${questionText(q.questions)}`,color:orange}
  if(o.live&&o.input)return {key:`${o.id}:input:${o.live.sid}`,input:true,head:'Needs your decision',text:`${o.live.role} is waiting for you in its session. Open it in DSH.`,color:orange}
  if(o.open?.length&&!(o.state==='blocked'&&o.asks)){const x=o.open[0];return {key:`${o.id}:asks:${x.sid}`,head:'Question for you',text:`${x.role} asks:\n${x.question}`,color:orange}}
  if(o.live&&o.dry&&o.state==='running'){
    const back=Date.parse(o.dry.back)
    return {key:`${o.id}:quota:${o.dry.at}`,patient:!o.dry.low,head:'Waiting for quota',text:`${o.live.role} was cut off: ${o.live.selection.model} ran out of quota.${back?` It resets <t:${Math.floor(back/1000)}:f>.`:''}\nNothing to do. The same session goes on by itself when there is quota again, and other work can use its place meanwhile.`,color:orange}
  }
  if(o.state==='staffing')return {key:`${o.id}:plan:${at}`,head:'Plan ready to approve',text:o.note,color:orange}
  if(o.state==='verification')return {key:`${o.id}:ready:${at}`,head:'Ready to accept',text:o.note||'All assignments are finished.',color:orange}
  if(o.state==='blocked'&&o.asks?.question)return {key:`${o.id}:blocked:${at}`,head:'Needs your decision',text:`${o.asks.role} asks:\n${o.asks.question}${o.asks.team?`\nSuggested team: ${o.asks.team.join(', ')}`:o.asks.misfit?`\nIt also suggests a different team, but ${o.asks.misfit}. Choose the team in Workstreams.`:''}`,color:orange}
  if(o.state==='blocked'&&!/^Stopped\./.test(o.note||''))return {key:`${o.id}:blocked:${at}`,head:'Blocked',text:o.note||'Open it in Workstreams.',color:red}
  if(o.state==='paused'&&/^(Recovered|Monitoring|Prompt receipt)/.test(o.note||''))return {key:`${o.id}:paused:${at}`,head:'Paused, needs a check',text:o.note,color:orange}
}
// A project that cannot be kept the same as its remote. A lost connection often comes back by itself, so that waits longer.
export function unsynced(p){
  const {problem,offline,remote}=p.sync||{};if(!problem||p.autosync===false)return
  return {key:`${p.id}:sync:${offline?'offline':createHash('sha256').update(problem).digest('hex').slice(0,16)}`,patient:!!offline,head:'Not in sync with '+remote,text:problem+'\nSee Repository on the project page.',color:orange}
}
function finished(p,o){
  const up=o.parent&&p.objectives.find(x=>x.id===o.parent),list=up?p.objectives.filter(x=>x.parent===up.id):[]
  return {key:`${o.id}:done:${o.acceptedAt}`,head:up?'Merged into '+up.key:o.milestone?'Milestone accepted':'Accepted',color:green,
    text:up?`${list.filter(x=>x.state==='accepted').length} of ${list.length} objectives done`:o.merged?`Merged into ${o.merged.into}`:''}
}

// hold: how long something must need the owner before it is posted, so a quick answer posts nothing.
// run and action change the board; replies older than stale are not carried out.
export function notifier({file,board,credentials,run=fn=>fn(),action:change,fetch=globalThis.fetch,connect=gateway,hold=20000,patience=900000,stale=600000,now=Date.now}){
  const blank=()=>({projects:{},seen:[],people:[],posts:{},cursors:{}})
  let cfg={},closed=false,busy=false,nextAt=0,fails=0,readAt=0,readFails=0,sendProblem='',readProblem='',line,lineAt=0,lineProblem=''
  try{cfg=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  cfg={...blank(),...cfg}
  const first=new Map(),asked=new Map(),told=new Set()
  const open=o=>o.live&&[...asked.values()].find(q=>q.sid===o.live.sid),need=o=>needs(o,open(o))
  const channels=()=>[...new Set([cfg.attention,cfg.progress,...Object.values(cfg.projects)].filter(Boolean))]
  const hangUp=()=>{line?.close();line=undefined;lineProblem=''}
  const reset=()=>{sendProblem=readProblem='';nextAt=fails=readAt=readFails=0}
  function save(){
    if(closed)return
    const tmp=file+'.'+uid();writeFileSync(tmp,JSON.stringify(cfg),{mode:0o600,flush:true});renameSync(tmp,file)
  }
  const store=()=>{const c=credentials();if(!c)throw new RangeError('DSH credential storage is not available');return c}
  const secret=async()=>(await credentials()?.resolve(ref).catch(()=>undefined))?.value?.trim()
  async function call(path,{token,body,method=body?'POST':'GET'}={}){
    token??=await secret();if(!token)throw new RangeError('Add the bot token first')
    let res
    try{res=await fetch(api+path,{method,signal:AbortSignal.timeout(10000),...(body?{body:JSON.stringify(body)}:{}),
      headers:{authorization:'Bot '+token,'user-agent':'DiscordBot (https://localhost/dsh-workstreams, 1.0)',...(body?{'content-type':'application/json'}:{})}})}
    catch{throw new RangeError('Discord could not be reached')}
    if(res.ok)return res.status===204?undefined:res.json()
    const wait=Number(res.headers?.get?.('retry-after'))
    throw Object.assign(new RangeError({401:'Discord rejected the bot token. Paste a new one.',403:`The bot may not ${body?'post in':'read'} this channel. Give it View Channel, Send Messages, Embed Links and Read Message History there.`,404:'This channel no longer exists, or the bot cannot see it.',429:'Discord asked for a pause. Trying again later.'}[res.status]||`Discord answered with error ${res.status}`),{status:res.status,wait})
  }
  const nonce=s=>createHash('sha256').update(s).digest('hex').slice(0,24)
  // Discord drops a repeated nonce, so a retry after a lost answer does not post twice. Only an attention message tags anyone.
  async function send(channel,p,o,e,tag){
    const users=tag?cfg.people.filter(x=>x.tag).map(x=>x.id):[],tip=tag&&o&&!e.input&&cfg.people.some(x=>x.reply)?hint(o):''
    // Buttons only while presses can arrive.
    const keys=tag&&o&&line?.ready&&cfg.people.some(x=>x.reply)?buttons(o,e,asked.get(e.q)?.questions):[]
    const m=await call(`/channels/${channel}/messages`,{body:{...(keys.length?{components:keys}:{}),...(users.length?{content:users.map(id=>`<@${id}>`).join(' ')}:{}),
      embeds:[{title:short(`${o?.key?o.key+' · ':''}${e.head}`,250),description:short([o&&`**${title(o)}**`,e.text].filter(Boolean).join('\n'),e.q?3900:1500)+(tip&&!keys.length?'\n\n'+tip:keys.length&&o.milestone&&o.state==='staffing'?'\n\n_Approve it in Workstreams._':''),color:e.color,footer:{text:p?.name?`Workstreams · ${p.name}`:'Workstreams'}}],
      allowed_mentions:{parse:[],users},nonce:nonce(channel+e.key),enforce_nonce:true}})
    if(o){cfg.posts[m.id]={key:e.key,o:o.id,...(e.input?{input:true,q:e.q}:{})};const ids=Object.keys(cfg.posts);if(ids.length>200)delete cfg.posts[ids.sort((a,b)=>BigInt(a)<BigInt(b)?-1:1)[0]]}
  }
  async function status(){
    const base={token:!!await secret(),attention:cfg.attention||'',progress:cfg.progress||'',projects:cfg.projects,people:cfg.people,problem:sendProblem||readProblem||lineProblem,channels:[]}
    if(!base.token)return base
    try{
      const app=await call('/applications/@me');base.bot=app.name
      if(app.owner&&!app.team)base.owner={id:app.owner.id,name:app.owner.global_name||app.owner.username}
      // View Channel + Send Messages + Embed Links + Read Message History.
      base.invite=`https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(app.id)}&scope=bot&permissions=84992`
      for(const g of (await call('/users/@me/guilds')).slice(0,10))
        for(const c of (await call(`/guilds/${g.id}/channels`)).filter(c=>[0,5].includes(c.type)).sort((a,b)=>a.position-b.position))base.channels.push({id:c.id,name:`#${c.name} · ${g.name}`})
    }catch(e){base.problem=e instanceof RangeError?e.message:'Discord could not be read'}
    return base
  }
  const channel=v=>{if(!/^(\d{5,25})?$/.test(v))throw new RangeError('Choose a channel from the list');return v}
  async function action(a){
    let found
    if(a.op==='discordToken'){
      const token=String(a.token??'').trim()
      if(!/^[\w.-]{40,120}$/.test(token))throw new RangeError('This does not look like a bot token. Copy it from the Bot page in the Discord developer portal.')
      const me=await call('/users/@me',{token});await store().set(ref,token);cfg.me=me.id;hangUp();reset();save()
    }
    if(a.op==='discordRemove'){await store().unset(ref);cfg=blank();hangUp();reset();save()}
    if(a.op==='discordChannels'){
      if(a.attention!==undefined){
        const v=channel(a.attention)
        if(v&&!cfg.attention)cfg.since=now() // Earlier results are not news. Open requests are still posted.
        cfg.attention=v
      }
      if(a.progress!==undefined)cfg.progress=channel(a.progress)
      if(a.project!==undefined){
        if(!board().projects.some(p=>p.id===a.project))throw new RangeError('Project no longer available')
        const v=channel(a.channel);if(v)cfg.projects[a.project]=v;else delete cfg.projects[a.project]
      }
      const used=channels();for(const c of Object.keys(cfg.cursors))if(!used.includes(c))delete cfg.cursors[c]
      reset();save()
    }
    if(a.op==='discordFind'){
      const q=String(a.query??'').trim().slice(0,60);if(!q)throw new RangeError('Enter a name')
      found=[]
      for(const g of (await call('/users/@me/guilds')).slice(0,10))
        for(const {user,nick} of await call(`/guilds/${g.id}/members/search?limit=10&query=${encodeURIComponent(q)}`))if(!user.bot&&!found.some(x=>x.id===user.id))found.push({id:user.id,name:nick||user.global_name||user.username,user:user.username})
      if(!found.length)throw new RangeError('Nobody in the bot\'s servers has a name that starts with this')
    }
    if(a.op==='discordPerson'){
      if(!/^\d{5,25}$/.test(a.id))throw new RangeError('Choose a person from the list')
      const old=cfg.people.find(x=>x.id===a.id)
      if(a.remove)cfg.people=cfg.people.filter(x=>x!==old)
      else if(old){if(typeof a.tag==='boolean')old.tag=a.tag;if(typeof a.reply==='boolean')old.reply=a.reply}
      else{
        if(cfg.people.length>=10)throw new RangeError('Up to 10 people')
        // Replying can steer agents, so that is a separate choice.
        cfg.people.push({id:a.id,name:short(a.name,80)||a.id,tag:true,reply:false})
      }
      // Start from now again when someone is allowed to reply later.
      if(!cfg.people.some(x=>x.reply))cfg.cursors={}
      told.clear();reset();save()
    }
    if(a.op==='discordTest'){
      if(!cfg.attention)throw new RangeError('Choose a channel first')
      for(const c of channels())await send(c,null,null,{key:'test'+uid(),head:'Test message',text:'Workstreams can post here.',color:green},c===cfg.attention)
      // Without this permission Discord returns an empty list instead of an error.
      if(cfg.people.some(x=>x.reply))for(const c of channels())if(!(await call(`/channels/${c}/messages?limit=1`)).length)throw new RangeError('The bot can post but not read replies. Give it Read Message History.')
      reset()
    }
    return {...await status(),...(found?{found}:{})}
  }
  const failed=(e,n)=>now()+Math.max(e.wait>0?e.wait*1000:0,Math.min(300000,15000*2**n))
  async function post(){
    if(!cfg.attention||now()<nextAt)return
    try{
      const current=new Set(),due=[],seen=new Set(cfg.seen),broken=new Map()
      const alert=(p,o,e)=>{
        if(!e)return
        current.add(e.key);if(!first.has(e.key))first.set(e.key,now())
        if(!seen.has(e.key)&&now()-first.get(e.key)>=(e.patient?patience:hold))due.push([cfg.attention,p,o,e,true])
      }
      for(const p of board().projects)alert(p,null,unsynced(p))
      const denied=board().denied;if(denied)alert(null,null,{key:'folder:'+createHash('sha256').update(denied.path).digest('hex').slice(0,16),head:'No session can start',text:`DSH does not have full control of the worktree folder ${denied.path}. Workstreams shows how to fix it.`,color:red})
      for(const p of board().projects)for(const o of p.objectives){
        alert(p,o,need(o))
        // It tried again a moment ago. If that is refused too, it is still the same wait and not posted twice.
        const cut=o.live&&!o.dry&&o.live.cuts?.at(-1);if(cut?.why==='quota'&&now()-cut.at<1800000)current.add(`${o.id}:quota:${cut.since}`)
        if(o.state==='accepted'&&o.acceptedAt>=cfg.since){
          const d=finished(p,o);current.add(d.key)
          if(!seen.has(d.key))due.push([cfg.projects[p.id]||cfg.progress||cfg.attention,p,o,d])
        }
      }
      for(const k of first.keys())if(!current.has(k))first.delete(k)
      // Forget what is over, so a second question from the same session is posted again.
      const kept=cfg.seen.filter(k=>current.has(k));if(kept.length!==cfg.seen.length){cfg.seen=kept;save()}
      if(!due.length)return
      if(!await secret())return
      for(const [c,p,o,e,tag] of due){
        if(closed)return
        if(broken.has(c))continue
        // One unusable channel must not hold up the others.
        try{await send(c,p,o,e,tag)}catch(x){if(![403,404].includes(x.status))throw x;broken.set(c,x);continue}
        cfg.seen.push(e.key);save()
      }
      if(broken.size)throw [...broken.values()][0]
      sendProblem='';fails=0
    }catch(e){
      sendProblem=e instanceof RangeError?e.message:'Could not send to Discord'
      nextAt=failed(e,fails++)
    }
  }
  async function handle(c,m){
    if(m.author?.bot||m.webhook_id||![0,19].includes(m.type))return
    const to=m.message_reference&&!m.message_reference.type?m.message_reference.message_id:null
    if(!(to&&(cfg.posts[to]||m.referenced_message?.author?.id===cfg.me))&&!m.mentions?.some(x=>x.id===cfg.me))return
    const say=content=>call(`/channels/${c}/messages`,{body:{content:short(content,1900),message_reference:{message_id:m.id,fail_if_not_exists:false},allowed_mentions:{parse:[]},nonce:nonce('reply'+m.id),enforce_nonce:true}})
    if(!cfg.people.some(x=>x.reply&&x.id===m.author.id)){
      if(told.has(m.author.id))return
      told.add(m.author.id);return say('Only people allowed under Workstreams → Settings can use replies here.')
    }
    if(!(now()-Date.parse(m.timestamp)<=stale))return say('Workstreams was not reading when you sent this, so nothing was done. Send it again if it still applies.')
    const text=String(m.content??'').replace(new RegExp(`<@!?${cfg.me}>`,'g'),'').trim()
    if(!text)return say('I got no text. When you reply, keep the ping (@ ON) turned on, or mention me. Discord hides the text from bots otherwise.')
    let out
    try{out=await reply({text,post:to&&cfg.posts[to],board,asked,needs:need,run,action:change})}
    catch(e){out=e instanceof RangeError?e.message:'That did not work. Check it in Workstreams.'}
    return say(out)
  }
  // Buttons do what a text reply does, through the same checks. Discord waits three seconds, so it is told first that the
  // answer comes later. The first press wins: afterwards the message is no longer about the current state.
  async function press(d){
    if(closed||![3,5].includes(d.type)||!/^ws:/.test(d.data?.custom_id||''))return
    const user=d.member?.user??d.user,post=cfg.posts[d.message?.id],[,word,pick]=d.data.custom_id.split(':'),none={parse:[]}
    const back=body=>call(`/interactions/${d.id}/${d.token}/callback`,{body}),whisper=content=>back({type:4,data:{content,flags:64,allowed_mentions:none}})
    if(!cfg.people.some(x=>x.reply&&x.id===user?.id))return whisper('Only people allowed under Workstreams → Settings can use these buttons.')
    if(!post)return whisper('This message is too old. Open it in Workstreams.')
    const o=board().projects.flatMap(p=>p.objectives).find(x=>x.id===post.o),q=post.q&&asked.get(post.q)
    const strip=()=>call(`/channels/${d.channel_id??d.message.channel_id}/messages/${d.message.id}`,{method:'PATCH',body:{components:[]}}).catch(()=>{})
    if(!o||post.input&&!q||!post.input&&need(o)?.key!==post.key){await whisper('This is already settled or has changed. Nothing was done.');return strip()}
    if(d.type===3&&['answer','feedback','more'].includes(word))return back({type:9,data:form(word,o,q?.questions)})
    const typed=(d.data.components||[]).flatMap(x=>x.components??[x.component]).map(x=>String(x?.value??'').trim())
    const text=d.type===5?(q?typed.map(x=>x.replace(/\s*\n\s*/g,' ')).join('\n'):word+' '+typed[0]):word==='pick'?pick:word
    await back({type:5})
    let out;try{out=await reply({text,post,board,asked,needs:need,run,action:change})}
    catch(e){out=e instanceof RangeError?e.message:'That did not work. Check it in Workstreams.'}
    const who=cfg.people.find(x=>x.id===user.id)?.name
    await call(`/webhooks/${d.application_id}/${d.token}/messages/@original`,{method:'PATCH',body:{content:short(`**${who}:** ${out}`,1900),allowed_mentions:none}})
    if(post.input?!asked.has(post.q):need(o)?.key!==post.key)await strip()
  }
  // Connected only while somebody may use the buttons.
  async function listen(){
    const want=!closed&&cfg.attention&&cfg.people.some(x=>x.reply)&&globalThis.WebSocket&&await secret()
    if(!want)return hangUp()
    if(!line)lineAt=now()
    line??=connect({token:want,on:d=>{press(d).catch(()=>{})},problem:x=>{lineProblem=x}})
  }
  async function read(){
    if(!cfg.attention||!cfg.me||!cfg.people.some(x=>x.reply)||now()<readAt||!await secret())return
    let bad
    try{
      for(const c of channels()){
        try{
          if(!cfg.cursors[c]){const [m]=await call(`/channels/${c}/messages?limit=1`);cfg.cursors[c]=m?.id||'0';save();continue}
          const list=(await call(`/channels/${c}/messages?limit=50&after=${cfg.cursors[c]}`)).sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1)
          // Remember it before acting, so nothing is ever carried out twice.
          for(const m of list){if(closed)return;cfg.cursors[c]=m.id;save();await handle(c,m)}
        }catch(e){if(![403,404].includes(e.status))throw e;bad=e}
      }
      if(bad)throw bad
      readProblem='';readFails=0
    }catch(e){
      readProblem=e instanceof RangeError?e.message:'Could not read replies from Discord'
      readAt=failed(e,readFails++)
    }
  }
  async function tick(){
    if(busy||closed)return
    busy=true
    try{
      await listen()
      // Right after a start the first messages wait a moment, so that they get their buttons.
      if(!line||line.ready||lineProblem||now()-lineAt>=15000)await post()
      await read()
    }finally{busy=false}
  }
  // Offers a worker's question in Discord next to DSH's own card. Whichever is answered first wins.
  // Plan reviews and permission approvals carry an intent, or never come this way, and stay in DSH.
  function question(request,next){
    const sid=request.agent?.id,o=!closed&&cfg.attention&&cfg.people.some(x=>x.reply)&&sid&&!request.questions.some(q=>q.intent)&&board().projects.flatMap(p=>p.objectives).find(o=>o.live?.sid===sid)
    if(!o)return next()
    const id=uid(),card=new AbortController()
    request.signal=request.signal?AbortSignal.any([request.signal,card.signal]):card.signal
    return new Promise((resolve,reject)=>{
      asked.set(id,{id,sid,role:o.live.role,questions:request.questions,answer(v){if(!asked.delete(id))return false;resolve(v);card.abort(new Error('Answered in Discord'));return true}})
      const inDsh=(async()=>next())()
      inDsh.finally(()=>asked.delete(id)).then(resolve,reject)
    })
  }
  return {action,status,tick,question,press,close(){closed=true;hangUp()}}
}