// Subscriptions that are used through tools instead of models, such as Higgsfield's credits for pictures, video and sound.
// A session may use them while there is enough left. Otherwise the call waits, and the owner is asked.
const hour=3600000

// Tools that belong to such a subscription, and commands that spend it. A quota source can name more, see docs/INTERFACES.md.
const known={higgsfield:{plan:'Higgsfield',tools:['mcp__higgsfield__'],command:/(?:^|[\s"'\\/&|;(=])(?:higgsfield|higgs|hf)(?:\.(?:exe|cmd|ps1))?["']?\s+(?:generate\s+(?:create|workflow)|product-photoshoot\s+create|marketplace-cards\s+create|marketing-studio\s+dtc-ads\s+(?:create|generate)|soul-id\s+create)\b(?![^|;&\n]*\s--?h(?:elp)?\b)/i}}

// Looking something up, asking for a price, or waiting for a result costs nothing. Anything else may. A tool tells this only by its name.
const first=new Set('get,list,show,search,find,read,check,explore,describe,help,load,view'.split(',')),any=new Set('balance,status,wait,cost,costs,estimate,explore,info,upload,confirm,import'.split(',')),makes=new Set('generate,create,upscale,train,render,run,animate,edit,convert'.split(','))
export function free(name){const words=String(name).replace(/([a-z])([A-Z])/g,'$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);return first.has(words[0])||!words.some(w=>makes.has(w))&&words.some(w=>any.has(w))}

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
  /** What one use takes, in percent: the average of the last 20. 1% while there are fewer than four. */
  function each(id){
    const l=uses(id).slice(-20).filter(u=>Number.isFinite(u.left));if(l.length<4)return 1
    let n=0;for(let i=1;i<l.length;i++)n+=Math.max(0,l[i-1].left-l[i].left)
    return Math.min(10,Math.max(.1,n/(l.length-1)))
  }
  /** The subscription that a call spends, if any. */
  function which({name='',arguments:a}){
    // The owner names the server, so it can have capitals.
    for(const [id,{tools}] of names)for(const t of tools)if(name.toLowerCase().startsWith(t.toLowerCase()))return free(name.slice(t.length))?undefined:id
    if(/^(pwsh|powershell|bash|sh)$/i.test(name)&&typeof a?.command==='string')for(const [id,x] of Object.entries(known))if(x.command.test(a.command))return id
  }
  const round=n=>+n.toFixed(1)
  function why(id,row,now){
    const plan=row?.plan??names.get(id).plan;if(row?.left===undefined)return `How much is left of ${plan} is not known right now.`
    const x=each(id),read=now-(row.age||0)*60000,more=(uses(id).filter(u=>u.at>read).length+1)*x,least=floor(id)
    if(row.left-more<least)return `${plan} has ${round(row.left)}% left, this takes about ${round(x)}%${more>x?`, other uses since the last reading took about ${round(more-x)}%`:''}, and ${least}% is always kept free.`
    return pace.room(id,row,more)
  }
  /** Before a call runs: nothing when it costs nothing or there is enough, which notes it. Otherwise {id,plan,why,note}. far: a session that
   *  works for another computer, whose limits are not known here. So it asks when nothing is known here either. */
  async function charge(exec,far){
    const id=which(exec);if(!id)return
    const list=await rows(),row=list.find(r=>r.account===id)
    // Nobody ever gave a reading, so the owner does not use this.
    if(!row&&!db.uses?.[id]&&!far)return
    const now=clock(),note=()=>{db.uses={...db.uses,[id]:[...uses(id),{at:clock(),...(row?.left===undefined?{}:{left:row.left})}].slice(-50)};commit()},no=why(id,row,now)
    if(no)return {id,plan:row?.plan??names.get(id).plan,why:no,note}
    note()
  }
  return {rows,charge,each,has:id=>names.has(id)}
}