// How fast work may use up a subscription. Dollars are API list prices: a yardstick to compare steps and percent, not a bill.
// Two ways to hold back: 'steady' follows an even line to the reset, 'budget' hands out an amount per timeframe.
import {account} from './quota.js'
import {kindOf} from './budget.js'
import {nextUp} from '../engine/vet.js'
import {facing,squads} from '../engine/together.js'
const hour=3600000,quarter=900000
export const plain={mode:'off',keep:5,last:0,every:24,at:'08:00'}
export const everies=[1,2,3,4,6,8,12,24]
const sum=x=>Object.values(x).reduce((a,b)=>a+b,0),dollars=n=>'$'+(n<10?Math.max(0,n).toFixed(1):Math.round(n).toLocaleString('en-US'))

const soon=at=>{const d=new Date(Math.ceil(at/600000)*600000);return d.toLocaleString('en-GB',{weekday:'short',...(at-Date.now()>6*24*hour?{day:'numeric',month:'short'}:{}),hour:'2-digit',minute:'2-digit'})}
/** Spend between two moments, from sums per quarter of an hour. until: how far the logs were read; that quarter is still filling. */
export function between(sums,from,to,until=Infinity){
  let n=0
  for(let q=Math.floor(from/quarter);q*quarter<to;q++){
    const x=sums?.get(q);if(!x)continue
    const a=q*quarter,b=Math.max(a+1,Math.min(a+quarter,until)),part=(Math.min(b,to)-Math.max(a,from))/(b-a)
    if(part>0)n+=x*Math.min(1,part)
  }
  return n
}
/** What 1% was worth over the newest 10 points used, or undefined with less than 2. marks: [time, percent left], oldest first. */
export function priceOf(marks,sums,until=Infinity){
  let drop=0,money=0
  for(let i=marks.length-1;i>0&&drop<10;i--){
    const [a,x]=marks[i-1],[b,y]=marks[i];if(b>until||y>x+1)continue
    drop+=x-y;money+=between(sums,a,b,until)
  }
  return drop>=2&&money>0?money/drop:undefined
}
/** Points used since a moment, counted from the last reset if that was later. */
export function usedSince(marks,from,left){
  let start=0;for(let i=1;i<marks.length;i++)if(marks[i][1]>marks[i-1][1]+1)start=i
  const list=marks.slice(start);if(!list.length)return 0
  return Math.max(0,(list.findLast(m=>m[0]<=from)??list[0])[1]-left)
}
/** What will be left at the reset if use goes on: {left, rate per hour, early}. The speed is that of this week plus one day at the speed of the
 *  week before the reset. So the first hours do not decide it, and what was used before counts less from day to day. Hours without use count
 *  too, but not those with an empty quota. early: this week is younger than a day, so most of it comes from before the reset. */
export function outlook(marks,week,now){
  const span=(week.days??7)*24*hour,end=Date.parse(week.resetsAt),day=span/7;let start=end-span,full=100
  if(!(end>now)||start>=now)return
  // A refill in the middle of a week. The normal one lies between two readings, and its time is known.
  for(let i=1;i<marks.length;i++)if(marks[i][1]>marks[i-1][1]+1&&marks[i-1][0]>start&&marks[i][0]<=now){start=marks[i][0];full=marks[i][1]}
  let used=0,time=0;const before=marks.filter(m=>m[0]<start)
  before.forEach(([at,left],i)=>{
    const next=before[i+1],to=next?.[0]??start,part=to-Math.max(at,start-span);if(part<=0||left<=0)return
    time+=part;if(next)used+=next[1]>left+1?100-next[1]:Math.max(0,left-next[1])
  })
  const known=time>=day,spent=Math.max(0,full-week.left),passed=now-start;if(!known&&passed<day)return
  const rate=(spent+(known?used/time*day:0))/(passed+(known?day:0))*hour
  return {left:week.left-rate*(end-now)/hour,rate,early:passed<day}
}
/** The timeframe a moment is in. They start at a time of day and repeat every so many hours, also over a clock change. */
export function frame(now,every,at){
  const [h,m]=at.split(':').map(Number),d=new Date(now),day=n=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,h,m).getTime(),first=day(0)>now?-1:0
  const start=day(first),from=start+Math.floor((now-start)/(every*hour))*every*hour
  return {from,to:Math.min(from+every*hour,day(first+1))}
}
/** What each project may spend: its share, minus what it owes. Nobody goes below 0; what is still owed then stays in rest. */
export function grants(total,shares,owed={}){
  const all=sum(shares),raw=Object.entries(shares).map(([id,w])=>[id,w/all*total-(owed[id]||0)])
  const short=raw.reduce((n,[,x])=>n+Math.max(0,-x),0),rich=raw.reduce((n,[,x])=>n+Math.max(0,x),0),cap={},rest={}
  for(const [id,x] of raw){const cut=x>0&&rich?short*x/rich:0;cap[id]=Math.max(0,x-Math.min(x,cut));rest[id]=x<0?-x:-cut}
  return {cap,rest}
}
/** Who owes whom after a timeframe. What was spent too much makes the next budget smaller, so every project already loses its share of
 *  that. Who caused more than that pays the difference to the others. Spending less than allowed earns nothing. */
export function settle(total,shares,owed,spent){
  const {cap,rest}=grants(total,shares,owed),all=sum(shares),over=Math.max(0,sum(spent)-total)
  const above=Object.fromEntries(Object.keys(spent).map(id=>[id,Math.max(0,spent[id]-(cap[id]||0))])),part=over/Math.max(over,sum(above),1e-9)
  // What a project without a share spent too much is nobody's to pay back.
  const mine=Object.keys(shares).reduce((n,id)=>n+(above[id]||0)*part,0),next={}
  for(const id of Object.keys(shares)){const x=rest[id]+(above[id]||0)*part-shares[id]/all*mine;if(Math.abs(x)>=.005)next[id]=x}
  return {over,owed:next,cap}
}

/** running: sessions at work as {p,o}. reads: whether a step judges or looks instead of changing the work. money: what budget.js knows, see ledger() there. */
export function pacer({db,commit,running,reads,money,clock=Date.now}){
  const line=new Map(),cuts=new Map();let noting=false,known
  const cfg=id=>({...plain,...db.pacing?.[id]}),rowOf=(rows,id)=>rows.find(r=>r.account===id&&r.week)??rows.find(r=>r.account===id)
  const projects=()=>db.projects,step=nextUp,choice=o=>step(o)?.selection??o.planner,on=()=>Object.values(db.pacing??{}).some(x=>x.mode&&x.mode!=='off')
  // The part of a paused project goes to the others, as long as there are any.
  const shares=()=>{const set=projects().filter(p=>db.shares?.[p.id]>0),going=set.filter(p=>!p.rest),list=(going.length?going:set).map(p=>[p.id,db.shares[p.id]]);return list.length?Object.fromEntries(list):undefined}
  // Readings of the week and costs of finished steps. Worked out again only when the logs were read again.
  // Not the readings a run notes (quota): those are the lowest of all limits, so often one of a few hours that refills all the time.
  function facts(){
    const led=money?.();if(known&&known.led?.sums===led?.sums&&known.size===size()){known.led=led;return known}
    const marks={},costs=new Map(),steps=new Map(),add=(k,x)=>{if(!costs.has(k))costs.set(k,[]);costs.get(k).push(x)}
    for(const [id,list] of Object.entries(db.marks??{}))marks[id]=[...list]
    const runs=projects().flatMap(p=>p.objectives.flatMap(o=>facing(o).runs.map(r=>({p,o,r})))).filter(({r})=>r.selection?.provider).sort((a,b)=>a.r.at-b.r.at),since=clock()-14*24*hour
    for(const {p,o,r} of runs){
      const id=account(r.selection.provider)
      const x=led?.sessions.get(r.sid);if(!r.endedAt||r.void||!x)continue
      const role=String(r.role).toLowerCase();add([id,p.id,role].join('|'),x);add([id,'',role].join('|'),x);{const item=o.items[r.index];add([id,'',!item||reads(item)].join('|'),x)}
      if(r.at>since&&!/fable/i.test(r.selection.model)){const k=[id,r.selection.model,r.selection.reasoningEffort??'',role].join('|'),s=steps.get(k)??{id,model:r.selection.model,effort:r.selection.reasoningEffort,list:[]};s.role=r.role;s.kind=kindOf(o,r);s.list.push(x);steps.set(k,s)}
    }
    return known={led,marks,costs,steps:[...steps.values()],size:size(),price:{}}
  }
  const size=()=>Object.values(db.marks??{}).reduce((n,x)=>n+x.length,0)
  const totalOf=(led,id)=>led?.totals.get(id),price=id=>{const f=facts();if(!(id in f.price))f.price[id]=priceOf(f.marks[id]??[],totalOf(f.led,id),f.led?.through);return f.price[id]}
  // The average of the last steps like this one: same project and role, then the role anywhere, then any that reads or builds.
  function cost(id,p,item){
    const {costs}=facts(),role=String(item?.role??'Orchestrator').toLowerCase()
    for(const k of [[id,p.id,role],[id,'',role],[id,'',!item||reads(item)]]){const list=costs.get(k.join('|'));if(list?.length>=3){const l=list.slice(-30);return l.reduce((a,b)=>a+b,0)/l.length}}
    return price(id)
  }
  // What running sessions are still expected to spend, per project. One that is over its estimate still counts for something.
  function due(id){
    const {led}=facts(),out={};let n=0
    for(const {p,o} of running())if(account(o.live.selection.provider)===id){n++;const c=cost(id,p,o.live.vets?nextUp(o):o.items[o.live.index]);if(c)out[p.id]=(out[p.id]||0)+Math.max(c-(led?.sessions.get(o.live.sid)||0),c*.2)}
    return {n,out}
  }
  // What the last steps of each model and role cost: up to 30 each, not older than two weeks. mid: half of them cost less.
  const stepsOf=id=>facts().steps.filter(s=>s.id===id&&s.list.length>=3).map(({role,kind,model,effort,list})=>{const l=list.slice(-30),up=[...l].sort((a,b)=>a-b);return {role,kind,model,effort,n:l.length,avg:l.reduce((a,b)=>a+b,0)/l.length,mid:up[up.length>>1],max:up.at(-1)}}).filter(s=>s.avg>0)
  const spentBy=(led,id,from,now)=>Object.fromEntries(projects().map(p=>[p.id,between(led?.sums.get(id)?.get(p.id),from,now,led?.through)]))
  const lifted=(c,week,now)=>!!(c.last&&week&&Date.parse(week.resetsAt)-now<=c.last*hour)
  // An even pace: a straight line from 100% at the start of the week down to the target at the reset. What is above it is to spare, however
  // fast the last hours were. When use falls below it, the line starts again from there: the rest is spread evenly, and nothing is paid twice.
  function even(id,week,keep,now){
    const end=Date.parse(week.resetsAt),start=end-(week.days??7)*24*hour,first=[start,100],x=price(id),{n,out}=due(id),busy=x?sum(out)/x:n;let at=first,last=Infinity
    const line=t=>at[1]<=keep?keep:keep+(at[1]-keep)*Math.max(0,end-t)/Math.max(1,end-at[0])
    for(const [t,y] of [...(facts().marks[id]??[]).filter(m=>m[0]>=start&&m[0]<now),[now,week.left]]){if(y>last+1)at=first;last=y;if(y<line(t))at=[t,y]}
    // after: what is left once the running steps are done. when: the moment the line is down at a number.
    return {line:line(now),after:week.left-busy,when:y=>at[0]+(at[1]-y)/Math.max(.001,at[1]-keep)*(end-at[0])}
  }
  // Whether a project may still get work on this subscription in its timeframe.
  const busy=(p,id)=>squads(p).some(o=>['queued','running','stopping','merging'].includes(o.state)&&(o.live?account(o.live.selection.provider)===id:false)||['queued','running','merging'].includes(o.state)&&o.items.slice(Math.max(0,o.index)).some(x=>x.selection&&account(x.selection.provider)===id))
  // How the budget stands. Use by anything else on this computer makes an automatic budget smaller, because it uses the same quota.
  function tally(id,now){
    const pool=db.pools?.[id];if(!pool?.from)return
    const {led}=facts(),spent=spentBy(led,id,pool.from,now),mine=sum(spent),other=Math.max(0,between(totalOf(led,id),pool.from,now,led?.through)-mine),total=pool.auto?Math.max(0,pool.total-other):pool.total,soon=due(id).out,w=shares()
    const v={pool,spent,other,total,soon,free:total-mine-sum(soon)};if(!w)return v
    const {cap}=grants(total,w,pool.owed),at=id=>(spent[id]||0)+(soon[id]||0),above=id=>Math.max(0,at(id)-(cap[id]||0)),passed=Math.min(1,(now-pool.from)/(pool.to-pool.from))
    // A share nobody asks for is released bit by bit, so that a project that comes back later still finds some of it.
    const spare=projects().reduce((n,p)=>n+(busy(p,id)?0:Math.max(0,(cap[p.id]||0)-at(p.id))*passed),0)
    return {...v,cap,room:pid=>(cap[pid]||0)-at(pid)+spare-(busy(projects().find(p=>p.id===pid),id)?0:Math.max(0,(cap[pid]||0)-at(pid))*passed)-projects().reduce((n,p)=>{const rest=sum(w)-(w[p.id]||0);return n+(p.id===pid||!rest?0:above(p.id)*(w[pid]||0)/rest)},0)}
  }
  /** Why a step has to wait for pacing, or ''. o: the objective it belongs to. */
  function short(p,s,item,row,o){
    const id=account(s.provider),c=cfg(id),now=clock(),week=row.week,w=shares();if(c.mode==='off')return ''
    // A project without a share gets nothing of a paced subscription. It is not in line, so it never holds up the others.
    if(w&&!w[p.id])return `Waiting for pacing: ${p.name} is turned off for paced subscriptions, like ${row.plan}. Turn it on under Quota → Share between projects.`
    if(c.mode==='steady'&&!week||lifted(c,week,now))return ''
    const key=id+(c.mode==='budget'&&w?'/'+p.id:''),first=line.get(key)
    if(first&&first.id!==o?.id&&now-first.at<90000)return `Waiting for pacing: ${first.key} goes first on ${row.plan}.`
    // never: it cannot start before the owner changes something or the next reset. It does not hold up the others.
    const {why='',never}=c.mode==='steady'?slow(id,p,item,row,c,now):dear(id,p,item,row,c,now)
    if(why&&!never&&noting&&o)line.set(key,{id:o.id,key:o.key||'other work',at:now})
    return why&&'Waiting for pacing: '+why
  }
  function slow(id,p,item,row,c,now){
    const x=price(id),more=x?cost(id,p,item)/x:db.each??1,{line,after,when}=even(id,row.week,c.keep,now)
    if(after-more>=line)return {}
    if(row.week.left-more<c.keep)return {never:true,why:`this step would leave ${row.plan} below ${c.keep}%. It can start after the reset.`}
    if(after-more<c.keep)return {why:`${row.plan} has ${row.week.left}% left, and the running steps are expected to need it.`}
    return {why:`an even pace until the reset has room for this step on ${row.plan} around ${soon(when(after-more))}.`}
  }
  /** Why a use of a subscription without models is ahead of its pace, or ''. more: what it takes, in percent. See paid.js. */
  function room(id,row,more){
    const c=cfg(id),now=clock(),{week}=row;if(c.mode!=='steady'||!week||lifted(c,week,now))return ''
    const {line,after,when}=even(id,week,c.keep,now);if(after-more>=line)return ''
    return week.left-more<c.keep?`This would leave ${row.plan} below its target of ${c.keep}% at the reset.`:`${row.plan} has ${+week.left.toFixed(1)}% left. That is ahead of an even pace until the reset, which has room for this around ${soon(when(after-more))}.`
  }
  function dear(id,p,item,row,c,now){
    const {led}=facts();if(!led||now-led.through>30*60000)return {why:'reading what was spent so far.'}
    const v=tally(id,now);if(!v)return {why:Number.isFinite(c.amount)?'the first budget is being set.':`not enough use of ${row.plan} yet to know what 1% is worth. A fixed amount works right away.`}
    const x=cost(id,p,item)??0,room=Math.min(v.free,v.room?v.room(p.id):Infinity);if(x<=room&&room>0)return {}
    const w=shares(),all=Number.isFinite(c.amount)?c.amount:v.total,most=w?all*w[p.id]/sum(w):all
    if(x>most&&v.pool.total>0)return {never:true,why:`a step like this costs about ${dollars(x)}, more than the whole budget${w?' of '+p.name:''} of ${dollars(most)}. Raise it or take a longer timeframe on the Quota page.`}
    return {why:`${w?p.name+' has':'there is'} ${dollars(Math.max(0,room))} of the ${row.plan} budget left, and this step costs about ${dollars(x)}. New budget: ${new Date(v.pool.to).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}.`}
  }
  /** Work that waits for the same paced subscription, in the order it may go on: what the owner moved up, then what began first. */
  function order(queue){
    if(!on())return queue
    const paced=queue.map((x,i)=>({x,i,id:account(choice(x.o)?.provider)})).filter(y=>cfg(y.id).mode!=='off');if(paced.length<2)return queue
    const start=o=>o.runs.find(r=>r.index>=0)?.at??Infinity,now=clock(),w=shares(),lag=new Map()
    // Without timeframes, the project that is furthest behind its share of the last day goes first. That also pays back what a step cost too much.
    const behind=(id,p)=>{
      if(!w||cfg(id).mode!=='steady')return 0
      if(!lag.has(id)){const s=spentBy(facts().led,id,now-24*hour,now),soon=due(id).out;for(const k in s)s[k]+=soon[k]||0;lag.set(id,{s,all:sum(s)})}
      const {s,all}=lag.get(id);return (w[p.id]||0)/sum(w)*all-s[p.id]
    }
    const rank=({x:{p,o},id})=>[o.raised?0:1,-behind(id,p),start(o),o.parent?Math.min(...p.objectives.filter(y=>y.parent===o.parent).map(start)):Infinity,o.queuedAt||0]
    const list=paced.map(y=>({y,k:rank(y)})).sort((a,b)=>{const i=a.k.findIndex((v,j)=>v!==b.k[j]);return i<0?0:a.k[i]-b.k[i]}).map(z=>z.y.x),out=[...queue]
    paced.forEach((y,j)=>{out[y.i]=list[j]});return out
  }
  // Ends a timeframe and works out the next budget. The logs have to be read up to that moment first.
  function roll(id,week,now){
    const c=cfg(id),pool=db.pools?.[id],{led}=facts(),fixed=Number.isFinite(c.amount);if(!led)return false
    const f=frame(now,c.every,c.at),moved=pool?.from&&!fixed&&week&&Date.parse(week.resetsAt)-pool.reset>hour,over=pool?.from&&now>=pool.to,up=lifted(c,week,now)
    if(pool?.from&&!over&&!moved&&!up)return false
    if(up&&!pool?.from)return false
    let {debt=0,owed={},log=[]}=pool??{},from=now
    if(pool?.from){
      const at=over?pool.to:cuts.get(id)??cuts.set(id,now).get(id);if(led.through<at)return false
      cuts.delete(id)
      const spent=spentBy(led,id,pool.from,at),other=Math.max(0,between(totalOf(led,id),pool.from,at,led.through)-sum(spent)),total=pool.auto?Math.max(0,pool.total-other):pool.total,w=shares(),r=w?settle(total,w,owed,spent):{over:Math.max(0,sum(spent)-total),owed:{}}
      log=[{from:pool.from,to:at,total:pool.total,spent,other,over:r.over,owed:r.owed},...log].slice(0,14)
      owed=r.owed;if(!pool.auto)debt+=r.over
      if(over&&f.from-at<1000&&now-at<600000)from=at
    }
    if(up){db.pools={...db.pools,[id]:{debt,owed,log}};return true}
    let total
    if(fixed){total=Math.max(0,c.amount-debt);debt=Math.max(0,debt-c.amount)}
    else{
      const x=price(id);if(!x||!week){if(pool?.from)db.pools={...db.pools,[id]:{debt,owed,log}};return !!pool?.from}
      debt=0;const reset=Date.parse(week.resetsAt);total=Math.max(0,week.left-c.keep)*x*Math.min(1,(f.to-now)/(reset-now))
    }
    db.pools={...db.pools,[id]:{from,to:f.to,total,auto:!fixed,debt,owed,log,...(week?{reset:Date.parse(week.resetsAt)}:{})}};return true
  }
  /** Notes readings that changed and starts new budgets. Called about once a minute. */
  function gauge(rows){
    const now=clock();let changed=false
    for(const id of new Set(rows.map(r=>r.account))){
      const week=rowOf(rows,id)?.week
      if(week){const list=(db.marks??={})[id]??=[];if(list.at(-1)?.[1]!==week.left){list.push([now,week.left]);db.marks[id]=list.slice(-300);changed=true}}
      if(cfg(id).mode==='budget'&&roll(id,week,now))changed=true
    }
    if(changed)commit()
  }
  /** Saves what the owner chose. Another amount changes the running budget; another schedule starts a new one. */
  function change(id,patch){
    const was=cfg(id),c={...was,...patch};if(c.amount==null)delete c.amount
    db.pacing={...db.pacing,[id]:c};const pool=db.pools?.[id];line.clear();if(!pool)return
    if(c.mode!=='budget'){const {[id]:_,...rest}=db.pools;db.pools=rest;return}
    if(pool.from&&!pool.auto&&Number.isFinite(c.amount)&&c.every===was.every&&c.at===was.at)pool.total=Math.max(0,pool.total+c.amount-was.amount)
    else if(['every','at','keep','amount'].some(k=>c[k]!==was[k])&&!(Number.isFinite(c.amount)&&c.keep!==was.keep))db.pools={...db.pools,[id]:{debt:pool.debt,owed:pool.owed,log:pool.log}}
  }
  /** For the page: how every subscription stands. */
  function view(rows){
    const now=clock(),{led}=facts(),w=shares()
    return [...new Set([...rows.map(r=>r.account),...Object.keys(db.pacing??{})])].map(id=>{
      const row=rowOf(rows,id),week=row?.week,c=cfg(id),v=c.mode==='budget'&&tally(id,now),run=week&&even(id,week,c.keep,now)
      return {id,plan:row?.plan,...(row?.tools?{tools:true,left:row.left,age:row.age}:{}),...c,...(week?{left:week.left,resetsAt:week.resetsAt,line:run.line,spare:run.after-run.line,ahead:outlook(facts().marks[id]??[],week,now),perHour:usedSince(facts().marks[id]??[],now-24*hour,week.left)/Math.max(1,Math.min(24,(week.days??7)*24-(Date.parse(week.resetsAt)-now)/hour,(now-(facts().marks[id]?.[0]?.[0]??now))/hour))}:{}),price:price(id),steps:stepsOf(id),lifted:lifted(c,week,now),read:led?.through,
        ...(v?{budget:{from:v.pool.from,to:v.pool.to,total:v.total,other:v.pool.auto?v.other:0,debt:v.pool.debt||0,spent:sum(v.spent),soon:sum(v.soon),last:v.pool.log?.[0],projects:projects().filter(p=>w?.[p.id]||v.spent[p.id]>.005||v.soon[p.id]).map(p=>({id:p.id,name:p.name,cap:v.cap?.[p.id],spent:v.spent[p.id]||0,soon:v.soon[p.id]||0,owes:v.pool.owed?.[p.id]||0}))}}:{})}
    })
  }
  return {short,room,order,gauge,change,view,on,note(yes){noting=yes;if(yes)line.clear()}}
}