// Subscriptions that are used through tools instead of models, such as Higgsfield's credits for pictures, video and sound.
// A session may use them while there is enough left. Otherwise the call waits, and the owner is asked.
const hour=3600000

// Tools that belong to such a subscription, and commands that spend it. A quota source can name more, see docs/INTERFACES.md.
// spends: what costs credits there, from its list of 308 tools on 1 January 2027. Of the others, only a name with one of the verbs does.
// always: asked however much is left. A function looks at what the tool is called with.
const rent='This rents a computer, which takes credits every second until it is stopped.'
const known={higgsfield:{plan:'Higgsfield',tools:['mcp__higgsfield__'],verbs:/(?:^|_)(?:generate|upscale|train|animate|invoke|execute)(?:_|$)/,
  spends:new Set('build_ai_influencer,canvas_run,create_voice_from_confirmed_audio,edit_image_objects,marketing_studio_v2_create,motion_control,outpaint_image,reframe,remove_background,separate_stems,video_analysis_create,virality_predictor,voice_change'.split(',')),
  always:{gpu_rent:rent,gpu_job_start:rent,gpu_generate:a=>a?.session_id?undefined:'If no rented computer with this model is running, this rents one, which takes credits every second until it is stopped.'},
  command:/(?:^|[\s"'\\/&|;(=])(?:higgsfield|higgs|hf)(?:\.(?:exe|cmd|ps1))?["']?\s+(?:generate\s+(?:create|workflow)|product-photoshoot\s+create|marketplace-cards\s+create|marketing-studio\s+dtc-ads\s+(?:create|generate)|soul-id\s+create)\b(?![^|;&\n]*\s--?h(?:elp)?\b)/i}}

// Looking something up, asking for a price, or waiting for a result costs nothing. Anything else may. A tool tells this only by its name.
const first=new Set('get,list,show,search,find,read,check,explore,describe,help,load,view'.split(',')),any=new Set('balance,status,wait,cost,costs,estimate,explore,info,upload,confirm,import'.split(',')),makes=new Set('generate,create,upscale,train,render,run,animate,edit,convert'.split(','))
export function free(name){const words=String(name).replace(/([a-z])([A-Z])/g,'$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);return first.has(words[0])||!words.some(w=>makes.has(w))&&words.some(w=>any.has(w))}

// Real money. No limit and no answer of the owner allows these, in any session: tools of MCP servers that buy, subscribe or renew, and some
// of Higgsfield's whose names do not say it: links to a checkout, one that does not say what it does, and paid ads.
const money=/(?:^|_)(?:billing|purchases?|checkout|payments?|pay|buy|subscribe|top_?up|(?:auto_?)?refill|renew(?:al)?)(?:_|$)/,doors=new Set('use_higgsfield,show_plans_and_credits,get_account_overview,schedule_trial_downgrade,meta_ads_write'.split(','))
const flat=s=>String(s??'').replace(/([a-z0-9])([A-Z])/g,'$1_$2').toLowerCase().replace(/[^a-z0-9]+/g,'_')
/** Whether a call could charge the owner's payment method. Cancelling a renewal stops a charge. */
export function pays(name,args){
  const x=flat(/^mcp__.+?__(.+)$/.exec(String(name??''))?.[1])
  return !!x&&x!=='cancel_trial_auto_renewal'&&(money.test(x)||doors.has(x)||x==='apps_invoke'&&money.test(flat(args?.action)))
}
const must=(id,name,a)=>{const x=known[id]?.always?.[name];return typeof x==='function'?x(a):x}
/** Whether a call of a tool costs nothing. id: whose tool it is. a: what it is called with. */
function costless(id,name,a={}){
  // Asking for the price of something, or trying what would happen
  if([a,a.params].some(x=>x?.get_cost===true)||name==='canvas_run'&&a.confirm===false)return true
  const k=known[id];if(!k?.spends)return free(name)
  // It shows trained characters, and trains them
  if(name==='show_characters')return ![a.action,a.params?.action].includes('train')
  return !k.spends.has(name)&&!k.always[name]&&!k.verbs.test(name)
}
/** How many results one call makes: 12 pictures cost 12 times as much as one. */
export function times(a){
  const p=a?.params,lists=[a,p].filter(x=>x&&typeof x==='object').flatMap(x=>Array.isArray(x)?[x]:Object.entries(x).filter(([k,v])=>k!=='medias'&&Array.isArray(v)&&v.some(y=>y&&typeof y==='object')).map(([,v])=>v))
  const one=x=>Math.max(1,Math.trunc(Number(x?.count??x?.batch_size??x?.params?.count??x?.params?.batch_size))||1),n=lists.length?Math.max(...lists.map(l=>l.reduce((s,x)=>s+one(x),0))):one(a)
  return Math.min(100,Math.max(1,n))
}

const before=at=>{const d=new Date(at),n=d.getUTCDate();d.setUTCDate(0);d.setUTCDate(Math.min(n,d.getUTCDate()));return +d}
/** The readings of these subscriptions. plans: what the quota source says. models: providers that have models, which are paced by steps instead. */
export function accounts(plans,models=[],now=Date.now()){
  return (plans??[]).filter(p=>p&&!models.includes(p.provider)&&p.active!==false&&(Array.isArray(p.tools)&&p.tools.length||Object.hasOwn(known,p.provider))).map(p=>{
    const list=p.windows??[],fresh=!p.stale&&!p.error&&p.measuredMinutesAgo<=15&&list.length>0&&list.every(w=>Number.isFinite(w.leftPct)&&(w.resetsAt===undefined||Date.parse(w.resetsAt)>now))
    const long=w=>/^\d+d/.test(w.window)?parseInt(w.window):/^month/i.test(w.window)?(Date.parse(w.resetsAt)-before(Date.parse(w.resetsAt)))/24/hour:undefined,each=w=>w.leftPct/(Date.parse(w.resetsAt)-now)
    const [week]=fresh?list.filter(w=>w.resetsAt&&long(w)).sort((a,b)=>each(a)-each(b)):[]
    return {account:p.provider,plan:p.label??known[p.provider]?.plan??p.provider,tools:p.tools?.map(String)??known[p.provider].tools,age:p.measuredMinutesAgo,...(fresh?{left:Math.min(...list.map(w=>w.leftPct))}:{}),...(week?{week:{left:week.leftPct,resetsAt:week.resetsAt,days:long(week)}}:{})}
  })
}

/** read: asks the quota source and gives accounts() of it. floor: how much of a subscription always stays free. pace: see pacer() in pace.js. */
export function purse({read,db,commit,floor,pace,clock=Date.now}){
  const names=new Map(Object.entries(known).map(([id,x])=>[id,{plan:x.plan,tools:x.tools}]))
  // db.uses: when something was spent, and what was left before it. It says what one use takes, and what the last reading cannot know yet.
  const uses=id=>db.uses?.[id]??[]
  async function rows(){const list=await read().catch(()=>[]);for(const r of list){names.set(r.account,r);if(!db.uses?.[r.account]){db.uses={...db.uses,[r.account]:[]};commit()}}return list}
  const sum=l=>l.reduce((s,u)=>s+(u.n??1),0)
  /** What one use takes, in percent: the average of the last 20. 1% while there are fewer than four. */
  function each(id){
    const l=uses(id).slice(-20).filter(u=>Number.isFinite(u.left));if(l.length<4)return 1
    let n=0;for(let i=1;i<l.length;i++)n+=Math.max(0,l[i-1].left-l[i].left)
    return Math.min(10,Math.max(.1,n/sum(l.slice(0,-1))))
  }
  /** The subscription that a call spends, if any: {id,always}. */
  function which({name='',arguments:a}){
    // The owner names the server, so it can have capitals.
    for(const [id,{tools}] of names)for(const t of tools)if(name.toLowerCase().startsWith(t.toLowerCase())){const x=name.slice(t.length);return costless(id,x,a)?undefined:{id,always:must(id,x,a)}}
    if(/^(pwsh|powershell|bash|sh)$/i.test(name)&&typeof a?.command==='string')for(const [id,x] of Object.entries(known))if(x.command.test(a.command))return {id}
  }
  const round=n=>+n.toFixed(1)
  function why(id,row,now,n){
    const plan=row?.plan??names.get(id).plan;if(row?.left===undefined)return `How much is left of ${plan} is not known right now.`
    const x=each(id)*n,read=now-(row.age||0)*60000,others=sum(uses(id).filter(u=>u.at>read))*each(id),more=x+others,least=floor(id)
    if(row.left-more<least)return `${plan} has ${round(row.left)}% left, this takes about ${round(x)}%${others?`, other uses since the last reading took about ${round(others)}%`:''}, and ${least}% is always kept free.`
    return pace.room(id,row,more)
  }
  /** Before a call runs: nothing when it costs nothing or there is enough, which notes it. Otherwise {id,plan,why,note}. far: a session that
   *  works for another computer, whose limits are not known here. So it asks when nothing is known here either. */
  async function charge(exec,far){
    const hit=which(exec);if(!hit)return
    const {id,always}=hit,n=times(exec.arguments)
    const list=await rows(),row=list.find(r=>r.account===id)
    // Nobody ever gave a reading, so the owner does not use this.
    if(!always&&!row&&!db.uses?.[id]&&!far)return
    const now=clock(),note=()=>{db.uses={...db.uses,[id]:[...uses(id),{at:clock(),...(n>1?{n}:{}),...(row?.left===undefined?{}:{left:row.left})}].slice(-50)};commit()},no=always??why(id,row,now,n)
    if(no)return {id,plan:row?.plan??names.get(id).plan,why:no,note:always?()=>{}:note}
    note()
  }
  return {rows,charge,each,has:id=>names.has(id)}
}