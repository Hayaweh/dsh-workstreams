import {readFileSync} from 'node:fs'
import {put} from '../store.js'
import {randomUUID as uid,createHash} from 'node:crypto'
import {reply,hint,questionHint,answers,buttons,form,decisive,mayNot,leads,holds,turns} from './replies.js'
import {covered,permissionCard,questionCard,planCard,reportCard,resultCard,gapLine,pages,inFile} from './cards.js'
import {choices,pending,picked} from '../engine/choices.js'
import {outcomes} from '../engine/follow.js'
import {stepsText} from '../engine/steps.js'
import {facing} from '../engine/together.js'
import {gateway} from './gateway.js'
import {compose as daily,gather,quiet,slots,valid} from './report.js'

// The owner's own Discord bot. It posts, and it reads only replies to its messages and messages that mention it.
export const ref='WORKSTREAMS_DISCORD_TOKEN'
const api='https://discord.com/api/v10',red=0xED4245,orange=0xE67E22,green=0x57F287
const short=(s,n)=>{s=String(s??'').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s}
const title=o=>short(o.goal.trim().split('\n')[0],180)
// What the owner has to do before he can answer comes before the question.
const first=(o,x)=>(s=>s?s+'\n\n':'')(stepsText(o,x))

const lead=o=>(s=>s&&'\n\n'+s)(outcomes(o))

// What the owner has to act on now, or should know: work that stopped because the quota ran out. Things the owner did (pause, stop) are left out.
// q: the open request of its session, if any. a: what the owner can approve, and p its project, when somebody may decide in Discord.
// The message then holds what the decision is about: the plan, the command or the last report. Its key changes with it.
export function needs(o,q,a,p,may){
  o=facing(o)
  const at=o.history?.length||0,mark=x=>':'+createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,12)
  if(o.live&&q)return {key:`${o.id}:input:${o.live.sid}:${q.id}`,input:true,q:q.id,color:orange,...(q.permission?{head:'Asks for permission',...permissionCard(q)}:{head:'Needs your answer',...questionCard(o.live.role,q.questions)})}
  if(o.live&&o.input)return {key:`${o.id}:input:${o.live.sid}`,input:true,head:'Needs your decision',text:`${o.live.role} is waiting for you. Answer it in Workstreams.`,color:orange}
  if(o.open?.length&&!(o.state==='blocked'&&o.asks)){const x=o.open[0];return {key:`${o.id}:asks:${x.sid}`,head:'Question for you',text:`${first(o,x)}${x.role} asks:\n${x.question}`,color:orange}}
  if(o.live&&o.dry&&o.state==='running'){
    const back=Date.parse(o.dry.back)
    return {key:`${o.id}:quota:${o.dry.at}`,patient:!o.dry.low,head:'Waiting for quota',text:`${o.live.role} was cut off: ${o.live.selection.model} ran out of quota.${back?` It resets <t:${Math.floor(back/1000)}:f>.`:''}\nNothing to do. The same session goes on by itself when there is quota again, and other work can use its place meanwhile.`,color:orange}
  }
  if(o.state==='queued'&&o.lacks)return {key:`${o.id}:lacks:${o.lacks}`,head:'Needs another model',text:o.note.replace(/^Waiting: /,''),color:orange}
  if(o.state==='staffing'&&a)return {key:`${o.id}:plan:${at}${mark(a)}`,head:'Plan ready to approve',color:orange,...planCard(o,a)}
  if(o.state==='staffing')return {key:`${o.id}:plan:${at}`,head:'Plan ready to approve',text:o.note,color:orange}
  if(o.state==='verification'&&may)return {key:`${o.id}:ready:${at}${mark((o.joined?.head===o.tree?.head?o.joined?.was:o.tree?.head)??'')}`,head:'Ready to accept',color:orange,...resultCard(p,o)}
  if(o.state==='verification')return {key:`${o.id}:ready:${at}`,head:'Ready to accept',text:(o.note||'All assignments are finished.')+(g=>g?`\n\n**${g===1?'1 known gap':g+' known gaps'}** from the reviews.`:'')(o.gaps?.filter(x=>!x.in).length||0),color:orange}
  if(o.state==='blocked'&&may&&o.asks){
    const x=o.asks,r=o.runs.findLast(r=>r.sid===x.sid),team=a?planCard(o,{...a,team:'**Suggested team**'}):null,said=x.question?`${first(o,x)}**${x.role} asks**\n${x.question}${lead(o)}`:reportCard(r).text||o.note
    return {key:`${o.id}:blocked:${at}${a?mark(a):''}`,head:x.changes?'Changes asked for':team?'Another team suggested':'Needs your decision',color:orange,...(team??(r?.reply?{file:{name:'report.md',text:r.reply}}:{})),...Object.fromEntries((team?['calm','text']:['text']).map(k=>[k,short([x.changes&&o.note,said,x.misfit&&`It also suggests a different team, but ${x.misfit}. Choose the team in Workstreams.`,team?.[k]].filter(Boolean).join('\n\n'),3600)]))}
  }
  if(o.state==='blocked'&&o.asks?.question)return {key:`${o.id}:blocked:${at}`,head:'Needs your decision',text:`${first(o,o.asks)}${o.asks.role} asks:\n${o.asks.question}${lead(o)}${o.asks.team?`\nSuggested team: ${o.asks.team.join(', ')}`:o.asks.misfit?`\nIt also suggests a different team, but ${o.asks.misfit}. Choose the team in Workstreams.`:''}`,color:orange}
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
    text:up?`${list.filter(x=>x.state==='accepted').length} of ${list.length} objectives done`:[o.merged&&`Merged into ${o.merged.into}`,gapLine(p,o)].filter(Boolean).join('\n')}
}

// hold: how long something must need the owner before it is posted, so a quick answer posts nothing.
// asked: open requests of the sessions, see engine/asks.js. Plan reviews and permission requests are guarded: only people who may decide can answer them.
// offer: what the owner can approve for an objective, see engine/core.js. give: answers a question, with files if there are any.
// attach: puts a file next to the board.
// run and action change the board; replies older than stale are not carried out.
// off, spent, tests and quotas are for the daily report: when DSH was off, what a period cost (nothing while that is still being read), when sessions tested, and what is left.
export function notifier({file,asked=new Map(),offer=()=>undefined,give,attach,board,credentials,run=fn=>fn(),action:change,off=()=>[],spent=()=>undefined,tests=()=>({}),quotas=async()=>[],fetch=globalThis.fetch,connect=gateway,hold=20000,step=1000,patience=900000,stale=600000,now=Date.now}){
  // What the channel shows: 'details' leaves out commands, plans and files, 'all' leaves only the ID and the kind, 'off' shows everything.
  const levels=['details','all','off'],blank=()=>({hush:'details',projects:{},seen:[],people:[],posts:{},cursors:{}})
  let cfg={},closed=false,busy=false,nextAt=0,fails=0,readAt=0,readFails=0,sendProblem='',readProblem='',reportProblem='',reportAt=0,reportFails=0,line,lineAt=0,lineProblem=''
  try{cfg=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  cfg={...blank(),...cfg};if(!levels.includes(cfg.hush))cfg.hush=cfg.hush===false?'off':'details'
  const first=new Map(),told=new Set(),started=now(),laid=new Map() // laid: per message, how many pages of its file are posted
  const may=()=>cfg.people.some(x=>x.reply&&x.decide),answered=new Map() // answered: per request, the answers given so far
  const open=o=>(o=facing(o)).live&&cfg.people.some(x=>x.reply)&&[...asked.values()].find(q=>q.sid===o.live.sid&&(!q.guarded||may()))
  const need=o=>may()?needs(o,open(o),offer(o),board().projects.find(p=>p.objectives.includes(o)),true):needs(o,open(o))
  const channels=()=>[...new Set([cfg.attention,cfg.progress,...Object.values(cfg.projects)].filter(Boolean))]
  const hangUp=()=>{line?.close();line=undefined;lineProblem=''}
  const reset=()=>{sendProblem=readProblem='';nextAt=fails=readAt=readFails=0}
  function save(){
    if(closed)return
    put(file,JSON.stringify(cfg))
  }
  const store=()=>{const c=credentials();if(!c)throw new RangeError('DSH credential storage is not available');return c}
  const secret=async()=>(await credentials()?.resolve(ref).catch(()=>undefined))?.value?.trim()
  async function call(path,{token,body,file:extra,method=body?'POST':'GET'}={}){
    token??=await secret();if(!token)throw new RangeError('Add the bot token first')
    let res,data=body&&JSON.stringify(body)
    if(extra){data=new FormData();data.append('payload_json',JSON.stringify(body));data.append('files[0]',new Blob([extra.text],{type:'text/plain; charset=utf-8'}),extra.name)}
    try{res=await fetch(api+path,{method,signal:AbortSignal.timeout(extra?30000:10000),...(body?{body:data}:{}),
      headers:{authorization:'Bot '+token,'user-agent':'DiscordBot (https://localhost/dsh-workstreams, 1.0)',...(body&&!extra?{'content-type':'application/json'}:{})}})}
    catch{throw new RangeError('Discord could not be reached')}
    if(res.ok)return res.status===204?undefined:res.json()
    const wait=Number(res.headers?.get?.('retry-after'))
    throw Object.assign(new RangeError({401:'Discord rejected the bot token. Paste a new one.',403:`The bot may not ${body?'post in':'read'} this channel. Give it View Channel, Send Messages, Embed Links and Read Message History there.`,404:'This channel no longer exists, or the bot cannot see it.',429:'Discord asked for a pause. Trying again later.'}[res.status]||`Discord answered with error ${res.status}`),{status:res.status,wait})
  }
  // The message itself. Its buttons are there only while presses can arrive. above: how many messages before it hold its file.
  function compose(p,o,e,tag,whole=true,above=0,mine=may()){
    if(e.covered)whole=false
    const q=e.q&&asked.get(e.q),done=answered.get(e.q??e.key)||[],a=mine&&o?offer(o):undefined,reads=tag&&o&&cfg.people.some(x=>x.reply)
    const keys=reads&&line?.ready?withShow(buttons(o,e,q,{done,may:mine,a,whole}),e):[],text=q&&done.length?questionCard(q.role,e.covered?q.questions.map(({detail,...x})=>x):q.questions,done).text:keys.some(x=>x.components.some(y=>/^ws:(say|then)/.test(y.custom_id)))?turn(o,e.text,done,e.covered):whole&&!above?e.text:e.text.replace(inFile,'')
    const seen=above?`⬆️ All of it is in the ${above>1?above+' messages':'message'} above.\n-# To get it as one file, give the bot the right Attach Files in this channel.`:'',hints=e.covered?`🔒 ${e.covered[0].toUpperCase()+e.covered.slice(1)} is private. ${keys.length?'Press the button, and only you will see it.':'Open it in Workstreams.'}`:!whole?'⚠️ Discord cannot show all of it here, so decide it in Workstreams.':!reads||keys.length?keys.length&&o.state==='staffing'&&!a&&(o.milestone||o.items[o.index]?.plan)?'_Approve it in Workstreams._':'':q?.permission?'_Reply `allow` to allow this once, or `refuse`._':q?questionHint(q.questions):e.input?'':hint(o,mine,a),tip=[seen,hints].filter(Boolean).join('\n\n')
    return {keys,embeds:[{title:short(`${o?.key?o.key+' · ':''}${e.head}`,250),description:short([o&&`**${title(o)}**`,text].filter(Boolean).join('\n\n'),3900-tip.length)+(tip?'\n\n'+tip:''),color:e.color,footer:{text:p?.name?`Workstreams · ${p.name}`:'Workstreams'}}]}
  }
  // Several questions in one report are answered one after another, so the message says which one the buttons are for.
  function turn(o,said,done,hidden){
    const list=choices(pending(o)),k=done.length
    if(done.settled&&hidden)return said+'\n\n**What should follow your answer?** Nothing was sent yet.'
    if(done.settled)return [...done.map((v,i)=>`✅ ${list.length>1?i+1+'. ':''}${short(v,500)}`),...done.typed?[`✅ ${short(done.typed,1000)}`]:[],'',`**What should follow?** Nothing was sent yet.`,...turns(o,done.may).map(([,w])=>`- **${w.label}:** ${w.says}.`)].join('\n')
    if(list.length<2)return said
    return `${said}\n\n${done.map((v,i)=>`✅ ${i+1}. ${short(v,200)}\n`).join('')}**Question ${k+1} of ${list.length}:** ${short(list[k].question,500)}`
  }
  // The button for what is left out comes first.
  function withShow(rows,e){
    if(!e.covered)return rows
    const show={type:2,style:1,label:e.covered==='all of it'?'Show all of it':'Show '+e.covered,custom_id:'ws:show'},at=rows.find(x=>x.components.length<5&&x.components.every(y=>y.type===2))
    if(at)at.components.unshift(show);else rows.unshift({type:1,components:[show]});return rows
  }
  // Kept private (cfg.hush 'all'): the channel where the owner is needed only gets the ID and what it is about. Whoever may reply sees the rest
  // after a press, in an answer that Discord shows to nobody else. Such a message has no `whole`, so nothing can be approved unseen.
  const veil=(o,e)=>{const keys=o&&line?.ready&&cfg.people.some(x=>x.reply)&&need(o)?.key===e.key?[{type:1,components:[{type:2,style:1,label:'Show it to me',custom_id:'ws:show'}]}]:[]
    return {keys,embeds:[{title:short(`${o?.key?o.key+' · ':''}${e.head}`,250),description:keys.length?'Only you will see it.':'Open it in Workstreams.',color:e.color,footer:{text:'Workstreams'}}]}}
  const remember=(id,x)=>{cfg.posts[id]=x;const ids=Object.keys(cfg.posts);if(ids.length>200)delete cfg.posts[ids.sort((a,b)=>BigInt(a)<BigInt(b)?-1:1)[0]]}
  const nonce=s=>createHash('sha256').update(s).digest('hex').slice(0,24)
  // Discord drops a repeated nonce, so a retry after a lost answer does not post twice. Only an attention message tags anyone.
  async function send(channel,p,o,e,tag){
    if(cfg.hush==='details'&&channel===cfg.attention&&!e.open)e=covered(e)
    const hidden=cfg.hush==='all'&&channel===cfg.attention&&!e.open,users=tag?cfg.people.filter(x=>x.tag).map(x=>x.id):[],put=(whole,file,plain,above)=>{
      const {keys,embeds}=hidden?veil(o,e):plain?{keys:[],embeds:[{title:short(`${o?.key?o.key+' · ':''}${e.head}`,250),description:'Open it in Workstreams.',color:e.color}]}:compose(p,o,e,tag,whole,above)
      return call(`/channels/${channel}/messages`,{file,body:{...(keys.length?{components:keys}:{}),...(users.length?{content:users.map(id=>`<@${id}>`).join(' ')}:{}),
      embeds,
        allowed_mentions:{parse:[],users},nonce:nonce(channel+e.key+(hidden?':veil':e.covered?':calm':plain?':plain':above?':pages':whole?'':':cut')),enforce_nonce:true}}).then(m=>({m,keys}))
    }
    // Without the right to attach files, what a decision needs goes out as messages of its own before the one with the buttons, so
    // these never come without it. After a pause it goes on where it was. Far too long, and the message does not offer to approve.
    const lay=async()=>{
      const list=e.needed?pages(e.file):[],id=channel+e.key,what=/^command/.test(e.file.name)?'The whole command':'The whole text'
      for(let i=laid.get(id)||0;i<list.length;i++){
        await call(`/channels/${channel}/messages`,{body:{embeds:[{title:short(`${o?.key?o.key+' · ':''}${what}${list.length>1?`, ${i+1} of ${list.length}`:''}`,250),description:list[i],color:e.color}],allowed_mentions:{parse:[]},nonce:nonce(id+':page'+i),enforce_nonce:true}})
        laid.set(id,i+1)
      }
      return list.length
    }
    let whole=!hidden&&!e.covered,out
    try{out=await put(true,hidden?undefined:e.file)}catch(x){
      // One message that Discord does not take must not hold up all others.
      if(x.status===400&&o){whole=false;out=await put(false,undefined,true)}
      else{
        if(!e.file||x.status!==403)throw x
        const above=await lay().catch(y=>{if(y.status!==400)throw y;return 0});whole=!e.needed||above>0;out=await put(whole,undefined,false,above)
        laid.delete(channel+e.key)
      }
    }
    const {m,keys}=out
    if(o)remember(m.id,{key:e.key,o:o.id,...(whole&&!e.blind?{whole}:{}),...(e.covered?{calm:true}:{}),...(keys.length?{at:channel}:{}),...(e.input?{input:true,q:e.q}:{})})
  }
  // The answer to that press: everything the message in the channel would hold, with its file and its buttons.
  async function unveil(d,o,post,user){
    const hook=`/webhooks/${d.application_id}/${d.token}`,first1=hook+'/messages/@original',none={parse:[]},p=board().projects.find(p=>p.objectives.includes(o)),e=need(o),mine=decides(user)
    await call(`/interactions/${d.id}/${d.token}/callback`,{body:{type:5,data:{flags:64}}})
    const full=(whole,above)=>{const {embeds,keys}=compose(p,o,e,true,whole,above,mine);return {embeds,components:keys,allowed_mentions:none}}
    let whole=true,m
    try{m=await call(first1,{method:'PATCH',body:full(true),file:e.file})}
    catch(x){
      if(![400,403,413].includes(x.status)){await call(first1,{method:'PATCH',body:{content:'It could not be shown. Open it in Workstreams.'}}).catch(()=>{});throw x}
      // Without the right to attach files: page by page, and the message with the buttons last.
      const list=e.file&&e.needed&&x.status===403?pages(e.file):[];whole=x.status===403&&(!e.needed||list.length>0)
      for(let i=0;i<list.length;i++){const body={embeds:[{title:short(`${o.key} · ${i+1} of ${list.length}`,250),description:list[i],color:e.color}],allowed_mentions:none};if(i)await call(hook,{body:{...body,flags:64}});else await call(first1,{method:'PATCH',body})}
      const body=full(whole,list.length);m=list.length?await call(hook,{body:{...body,flags:64}}):await call(first1,{method:'PATCH',body})
    }
    if(m?.id){remember(m.id,{key:e.key,o:o.id,from:d.message.id,...(whole&&!e.blind?{whole}:{}),...(e.input?{input:true,q:e.q}:{})});save()}
  }
  // Takes the buttons off messages about something that is settled by now, here or elsewhere.
  async function tidy(current){
    for(const [id,x] of Object.entries(cfg.posts).filter(([,x])=>x.at&&!current.has(x.key)).slice(0,5)){
      const at=x.at;delete x.at;save();await call(`/channels/${at}/messages/${id}`,{method:'PATCH',body:{components:[]}}).catch(()=>{})
    }
    for(const id of answered.keys())if(!asked.has(id)&&!current.has(id))answered.delete(id)
  }
  async function status(){
    const base={token:!!await secret(),hush:cfg.hush,attention:cfg.attention||'',progress:cfg.progress||'',projects:cfg.projects,people:cfg.people,problem:sendProblem||readProblem||reportProblem||lineProblem,channels:[],report:cfg.report?{channel:cfg.report.channel,time:cfg.report.time,zone:cfg.report.zone,next:cfg.report.channel?slots(cfg.report.time,cfg.report.zone,now()).next:undefined}:{}}
    if(!base.token)return base
    try{
      const app=await call('/applications/@me');base.bot=app.name
      if(app.owner&&!app.team)base.owner={id:app.owner.id,name:app.owner.global_name||app.owner.username}
      // View Channel + Send Messages + Embed Links + Attach Files + Read Message History.
      base.invite=`https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(app.id)}&scope=bot&permissions=117760`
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
      if(a.hush!==undefined){if(!levels.includes(a.hush))throw new RangeError('Choose what the channel shows');cfg.hush=a.hush}
      if(a.project!==undefined){
        if(!board().projects.some(p=>p.id===a.project))throw new RangeError('Project no longer available')
        const v=channel(a.channel);if(v)cfg.projects[a.project]=v;else delete cfg.projects[a.project]
      }
      const used=channels();for(const c of Object.keys(cfg.cursors))if(!used.includes(c))delete cfg.cursors[c]
      reset();save()
    }
    if(a.op==='discordReport'){
      const old=cfg.report||{},v={channel:a.channel===undefined?old.channel||'':channel(a.channel),time:a.time??old.time??'09:00',zone:a.zone??old.zone??Intl.DateTimeFormat().resolvedOptions().timeZone}
      if(!valid(v.time,v.zone))throw new RangeError('Choose a time and a time zone')
      // From now on: a new time earlier today is for tomorrow. Without a channel the next report starts anew.
      cfg.report={...v,set:now(),...(v.channel&&old.last?{last:old.last}:{})};reportProblem='';reportAt=reportFails=0;save()
    }
    if(a.op==='discordReportNow'){
      if(!cfg.report?.channel)throw new RangeError('Choose a channel first')
      const to=now(),from=to-86400000;let costs
      // The logs are read first. The very first time that can take minutes, and a report without costs is no use.
      for(let i=0;i<300&&!closed&&!(costs=price(from,to,false));i++)await new Promise(r=>setTimeout(r,step))
      if(!costs)throw new RangeError('The session logs are still being read. Try again in a few minutes.')
      await deliver(from,to,costs,'now'+uid());reportProblem='';reportAt=reportFails=0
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
      else if(old){if(typeof a.tag==='boolean')old.tag=a.tag;if(typeof a.reply==='boolean')old.reply=a.reply;if(typeof a.decide==='boolean')old.decide=a.decide;if(!old.reply)delete old.decide}
      else{
        if(cfg.people.length>=10)throw new RangeError('Up to 10 people')
        // Replying can steer agents, and deciding can run commands and change the project, so those are separate choices.
        cfg.people.push({id:a.id,name:short(a.name,80)||a.id,tag:true,reply:false})
      }
      // Start from now again when someone is allowed to reply later.
      if(!cfg.people.some(x=>x.reply))cfg.cursors={}
      told.clear();reset();save()
    }
    if(a.op==='discordTest'){
      if(!cfg.attention)throw new RangeError('Choose a channel first')
      for(const c of channels())await send(c,null,null,{key:'test'+uid(),open:true,head:'Test message',text:'Workstreams can post here.',color:green},c===cfg.attention)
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
      const halt=board().stopped;if(halt)alert(null,null,{key:'stopped:'+halt.at,head:'Workstreams stopped',text:`The board could not be saved (${halt.code}). Sessions that run go on, but nothing new starts. Workstreams shows what to do.`,color:red})
      const denied=board().denied;if(denied)alert(null,null,{key:'folder:'+createHash('sha256').update(denied.path).digest('hex').slice(0,16),head:'No session can start',text:`DSH does not have full control of the worktree folder ${denied.path}. Workstreams shows how to fix it.`,color:red})
      for(const p of board().projects)for(const o of p.objectives){
        if(!quiet(p))alert(p,o,need(o))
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
      if(!await secret())return
      await tidy(current)
      if(!due.length)return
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
  const accepted=(from,to)=>board().projects.flatMap(p=>p.objectives.filter(o=>o.state==='accepted'&&o.acceptedAt>from&&o.acceptedAt<=to).map(o=>({o,all:o.milestone?[o,...p.objectives.filter(x=>x.parent===o.id)]:[o]})))
  const price=(from,to,late)=>spent(from,to,accepted(from,to),late)
  async function deliver(from,to,costs,key){
    // Models of one plan can have limits of their own. The plan has as much as its best model.
    const plans=new Map();for(const x of await quotas().catch(()=>[]))if(typeof x.left==='number'&&!(plans.get(x.plan)?.left>=x.left))plans.set(x.plan,x)
    const {projects,rest,rests=[]}=board(),breaks=[...rests,...(rest?[{from:rest.at,to}]:[])],rows=gather({projects,off:off(),rests:breaks,tests:tests(),from,to,need:o=>needs(o,open(o))})
    await call(`/channels/${cfg.report.channel}/messages`,{body:{embeds:daily({rows,spent:costs,plans:[...plans.values()],rests:breaks,from,to,zone:cfg.report.zone,paused:!!rest?.now}),allowed_mentions:{parse:[]},nonce:nonce('report'+key),enforce_nonce:true}})
  }
  // Once a day, also when DSH was off at that time: then as soon as it runs again, and for the whole time since the last report.
  async function report(){
    const r=cfg.report;if(!r?.channel||now()<reportAt)return
    const {last:to}=slots(r.time,r.zone,now());if(to<=r.set||to<=(r.last||0))return
    try{
      if(!await secret())return
      const from=Math.max(r.last||to-86400000,to-35*86400000),late=now()-Math.max(to,started)>=900000,costs=price(from,to,late);if(!costs&&!late)return
      await deliver(from,to,costs,r.channel+to)
      if(cfg.report===r){r.last=to;save()}reportProblem='';reportFails=0
    }catch(e){reportProblem='Daily report: '+(e instanceof RangeError?e.message:'it could not be sent');reportAt=failed(e,reportFails++)}
  }
  // Files somebody sent. Only from Discord's own file servers, and without the bot token.
  async function bring(list){
    const out=[]
    for(const x of list.slice(0,10)){
      const name=short(String(x.filename??'file'),80),bad=why=>{throw new RangeError(`${name} ${why}, so nothing was sent.`)}
      if(x.size>25e6)bad('is larger than 25 MB')
      let u;try{u=new URL(x.url)}catch{bad('could not be loaded')}
      if(u.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname))bad('could not be loaded')
      let data;try{const res=await fetch(u.href,{redirect:'error',signal:AbortSignal.timeout(30000)});if(res.ok)data=Buffer.from(await res.arrayBuffer())}catch{}
      if(!data)bad('could not be loaded');if(!data.length)bad('is empty');if(data.length>25e6)bad('is larger than 25 MB')
      out.push(attach(String(x.filename??'file'),data))
    }
    return out
  }
  const decides=id=>cfg.people.some(x=>x.id===id&&x.reply&&x.decide)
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
    const files=m.attachments||[]
    if(!text&&!(files.length&&cfg.posts[to]?.q))return say(files.length?'Write `answer` or `feedback` and a few words with your files, so that it is clear what they are for. Nothing was done.':'I got no text. When you reply, keep the ping (@ ON) turned on, or mention me. Discord hides the text from bots otherwise.')
    if(cfg.hush==='all'&&c===cfg.attention&&/^status$/i.test(text))return say('What is said here stays private, so the list is only in Workstreams.')
    let out
    try{out=await reply({text,post:to&&cfg.posts[to],board,asked,needs:need,run,action:change,offer,may:decides(m.author.id),files,bring,...(give?{give}:{})})}
    catch(e){out=e instanceof RangeError?e.message:'That did not work. Check it in Workstreams.'}
    return say(out)
  }
  // Buttons do what a text reply does, through the same checks. Discord waits three seconds, so it is told first that the
  // answer comes later. The first press wins: afterwards the message is no longer about the current state.
  async function press(d){
    if(closed||![3,5].includes(d.type)||!/^ws:/.test(d.data?.custom_id||''))return
    const user=d.member?.user??d.user,post=cfg.posts[d.message?.id],[,word,step,pick]=d.data.custom_id.split(':'),none={parse:[]}
    const back=body=>call(`/interactions/${d.id}/${d.token}/callback`,{body}),whisper=content=>back({type:4,data:{content,flags:64,allowed_mentions:none}})
    if(!cfg.people.some(x=>x.reply&&x.id===user?.id))return whisper('Only people allowed under Workstreams → Settings can use these buttons.')
    if(!post)return whisper('This message is too old. Open it in Workstreams.')
    const o=board().projects.flatMap(p=>p.objectives).find(x=>x.id===post.o),q=post.q&&asked.get(post.q)
    const strip=()=>{const main=post.from?cfg.posts[post.from]:post,to=main?.at||(d.channel_id??d.message.channel_id);if(main)delete main.at;save();return call(`/channels/${to}/messages/${post.from??d.message.id}`,{method:'PATCH',body:{components:[]}}).catch(()=>{})}
    if(!o||post.input&&!q||!post.input&&need(o)?.key!==post.key){await whisper('This is already settled or has changed. Nothing was done.');return strip()}
    if(word==='show')return unveil(d,o,post,user.id)
    if((decisive(word)||q?.guarded)&&!decides(user.id))return whisper(mayNot)
    // A private copy keeps what its reader may do, and whether all of it was there to read.
    const anew=()=>{const e=post.calm?covered(need(o)):need(o),{embeds,keys}=compose(board().projects.find(p=>p.objectives.includes(o)),o,e,true,!post.from||!!post.whole||!!e.blind,0,post.from?decides(user.id):undefined);return {embeds,components:keys}}
    let done=answered.get(post.q??post.key)||[];const list=q?.questions,k=Number(step),x=list?.[k]
    // A second press on a question that was just answered must not answer the next one.
    if(list&&(!x||k!==done.length))return whisper('This question was just answered.')
    if(d.type===3&&['answer','feedback','more'].includes(word))return back({type:9,data:form(word,o,x,k,done)})
    if(word==='undo'||word==='then'&&!done.settled){answered.delete(post.key);return back({type:7,data:anew()})}
    const fields=(d.data.components||[]).flatMap(x=>x.components??[x.component]).filter(Boolean),typed=String(fields.find(x=>x.value!==undefined)?.value??'').trim()
    let files=fields.flatMap(x=>x.type===19?x.values||[]:[]).map(id=>d.data.resolved?.attachments?.[id]).filter(Boolean),hook=`/webhooks/${d.application_id}/${d.token}`
    let text=d.type===5?word+' '+typed:word,then
    // Options from a report. The answers to several questions go out together.
    const own=!post.input&&choices(pending(o))||[]
    if(word==='say'){
      const mine=!done.settled&&k===done.length&&own[k]?.options[pick-1]?.value;if(!mine)return whisper('This question was just answered.')
      const all=[...done,mine];if(all.length<own.length){
        answered.set(post.key,all);return back({type:7,data:anew()})
      }
      text='answer '+picked(own,all);done=all
    }else if(word==='then'){
      if(!turns(o,decides(user.id)).some(([x])=>x===step))return whisper(mayNot)
      then=step;text='answer '+[done.length?picked(own,done):'',done.typed].filter(Boolean).join('\n');files=done.files??[]
    }else if(word==='agree')text='answer Agreed. Do what you recommend.'
    else if(word==='answer'&&d.type===5&&!list&&done.length)text='answer '+picked(own,done)+'\n'+typed
    // An answer whose next step is not known waits for one more press, instead of a guess.
    if(!list&&!then&&/^answer /.test(text)&&holds(o)){
      const mine=word==='say'?'':word==='agree'?text.slice(7):typed;then=leads(o,done.map((v,i)=>own[i]?.options.findIndex(y=>y.value===v)))
      if(!then){answered.set(post.key,Object.assign([...done],{settled:true,may:decides(user.id),...(mine?{typed:mine}:{}),files}));return back({type:7,data:anew()})}
    }
    if(list){
      let mine;try{[mine]=answers([x],d.type===5?typed:pick??(d.data.values||[]).join(','))}catch(e){if(!(e instanceof RangeError))throw e;return whisper(e.message)}
      const all=[...done,mine]
      if(all.length<list.length){
        if(files.length){
          await back({type:6})
          try{mine.files=await bring(files)}catch(e){return call(hook,{body:{content:e instanceof RangeError?e.message:'The files could not be loaded.',flags:64,allowed_mentions:none}})}
          if(!asked.has(post.q)||(answered.get(post.q)||[]).length!==k)return
        }
        answered.set(post.q,all)
        return files.length?call(hook+'/messages/@original',{method:'PATCH',body:anew()}):back({type:7,data:anew()})
      }
      text=all
    }
    await back({type:post.from?6:5})
    let out;try{out=await reply({text,then,post,board,asked,needs:need,run,action:change,offer,may:decides(user.id),files,bring,...(give?{give}:{})})}
    catch(e){out=e instanceof RangeError?e.message:'That did not work. Check it in Workstreams.'}
    if(list?!asked.has(post.q):need(o)?.key!==post.key)answered.delete(post.q??post.key)
    const who=cfg.people.find(x=>x.id===user.id)?.name,over=post.input?!asked.has(post.q):need(o)?.key!==post.key
    // In a private copy the result takes its place. If nothing came of it, the copy stays as it is and the reason comes below.
    if(post.from)await (over?call(hook+'/messages/@original',{method:'PATCH',body:{content:short(out,1900),embeds:[],components:[],attachments:[],allowed_mentions:none}}):call(hook,{body:{content:short(out,1900),flags:64,allowed_mentions:none}}))
    else await call(hook+'/messages/@original',{method:'PATCH',body:{content:short(`**${who}:** ${out}`,1900),allowed_mentions:none}})
    if(over)await strip()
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
      await report()
      await read()
    }finally{busy=false}
  }
  return {action,status,tick,press,close(){closed=true;hangUp()}}
}