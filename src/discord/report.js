// The daily report: what was finished since the last one, what it cost, and what waits for the owner.
import {kindOf} from '../quota/budget.js'
import {squad} from '../engine/together.js'
const minute=60000,green=0x57F287,grey=0x5B616E,blue=0x528FF2,orange=0xE67E22,violet=0x7C5FD3
const short=(s,n)=>{s=String(s??'').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s}
const title=o=>short(o.goal.trim().split('\n')[0],70).replace(/([\\*_~`|>#[\]])/g,'\\$1')
const many=(n,word)=>`${n} ${word}${n===1?'':'s'}`
export const lasted=(ms,days=true)=>{const m=Math.round(ms/minute);return m<60?m+' min':m<2880||!days?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):Math.floor(m/1440)+' d'+(Math.floor(m%1440/60)?' '+Math.floor(m%1440/60)+' h':'')}
const money=n=>n>0&&n<.01?'<$0.01':n>=100?'$'+Math.round(n).toLocaleString('en-US'):'$'+n.toFixed(2)

// The clock of a time zone. Its difference to UTC changes with summer time, so it is looked up for the very moment.
function local(at,zone){const o={};for(const x of new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}).formatToParts(at))o[x.type]=Number(x.value);return o}
/** When the clock in zone shows time ("09:00"), this many days after the day of now. */
export function moment(time,zone,now,days=0){
  const [h,m]=time.split(':').map(Number),d=local(now,zone),want=Date.UTC(d.year,d.month-1,d.day+days,h,m);let at=want
  for(let i=0;i<2;i++){const l=local(at,zone);at=want-(Date.UTC(l.year,l.month-1,l.day,l.hour,l.minute,l.second)-Math.floor(at/1000)*1000)}
  return at
}
/** The last time the report was due, and the next time. */
export function slots(time,zone,now){
  const list=[-1,0,1,2].map(d=>moment(time,zone,now,d));return {last:list.findLast(x=>x<=now),next:list.find(x=>x>now)}
}
export const valid=(time,zone)=>{try{new Intl.DateTimeFormat('en',{timeZone:zone})}catch{return false}return typeof zone==='string'&&zone!==''&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)}

// Where the time of a period went. Each moment of a session counts once, in this order: DSH off, paused, waiting, tests, other
// long commands, and the rest is the work itself. The Timeline on the page counts the same way.
const works=['plan','edit','review','test','cmd'],waits=['you','quota','slot','line'],zero=()=>Object.fromEntries([...works,...waits].map(k=>[k,0]))
function pour(sum,free,list,kind){
  for(const [a,b] of list){
    if(!(b>a))continue
    free=free.flatMap(([x,y])=>{if(b<=x||a>=y)return [[x,y]];if(kind)sum[kind]+=Math.min(b,y)-Math.max(a,x);return [[x,a],[b,y]].filter(([p,q])=>q>p)})
  }
  return free
}
function session(sum,o,r,from,to,off,tests,longest){
  const live=o.live?.sid===r.sid,start=Math.max(r.at,from),end=Math.min(live?to:r.endedAt??r.at,to);if(!(end>start))return
  const w=(...why)=>(r.waits||[]).filter(x=>why.includes(x.why)).map(x=>[x.at,x.end??to]),t=k=>tests.filter(x=>x[2]===k).map(([a,b])=>[a,b??to])
  let free=pour(sum,[[start,end]],[...off,...w('rest','still','gate')])
  free=pour(sum,free,w('quota'),'quota');free=pour(sum,free,w(undefined),'you')
  for(const [a,b,k,what] of tests)if(k!==1){const n=Math.min(b??to,end)-Math.max(a,start);if(n>=minute)longest.push({o,what:what||(k?'Command':'Tests'),time:n})}
  free=pour(sum,free,t(0),'test');free=pour(sum,free,t(2),'cmd');free=pour(sum,free,t(1),'line')
  sum[kindOf(o,r)]+=free.reduce((n,[a,b])=>n+b-a,0)
}
// Between sessions: what the owner had to do, and the queue.
function between(sum,p,o,from,to,off){
  const runs=o.runs.map(r=>[r.at,o.live?.sid===r.sid?to:r.endedAt??r.at]),h=o.history
  h.forEach((e,i)=>{
    const a=Math.max(e.at,from),b=Math.min(h[i+1]?.at??to,to);if(!(b>a))return
    const put=(x,y,kind)=>{if(y>x)pour(sum,pour(sum,[[x,y]],[...off,...runs]),[[x,y]],kind)}
    if(['staffing','verification','blocked'].includes(e.state))put(a,b,'you')
    if(e.state!=='queued')return
    // Waiting for another objective is not a wait for a place.
    const before=o.parent||o.milestone?[]:[].concat(o.after??[]).map(id=>p.objectives.find(x=>x.id===id)).filter(Boolean),ready=Math.max(a,...before.map(x=>x.state==='accepted'?x.acceptedAt||0:to)),dry=Math.min(b,Math.max(ready,e.quota??b))
    put(ready,dry,'slot');put(dry,b,'quota')
  })
}
const add=(list,k)=>list.reduce((n,x)=>n+x.time[k],0)
/** A paused project whose sessions have stopped. Nothing in it asks for the owner now. */
export const quiet=p=>!!p.rest&&!p.objectives.some(o=>o.live&&!o.live.rested&&!o.dry&&!(p.rest.now&&o.input))
/** Counts per project between from and to. need: what the owner has to do for an objective, or nothing. tests: per session, from budget.js. */
export function gather({projects,off=[],rests=[],tests={},from,to,need=()=>undefined}){
  const inside=at=>at>from&&at<=to,away=[...off,...rests].map(x=>[x.from,x.to])
  return projects.map(p=>{
    const done=p.objectives.filter(o=>o.state==='accepted'&&inside(o.acceptedAt)).sort((a,b)=>!!b.milestone-!!a.milestone||a.acceptedAt-b.acceptedAt)
    const runs=p.objectives.flatMap(o=>o.runs.map(r=>({o,r}))),ended=runs.filter(({o,r})=>o.live?.sid!==r.sid&&inside(r.endedAt)),time=zero(),longest=[]
    for(const {o,r} of runs)session(time,o,r,from,to,off.map(x=>[x.from,x.to]),tests[r.sid]??[],longest)
    for(const o of p.objectives)between(time,p,o,from,Math.min(to,p.rest?.at??to),away)
    return {id:p.id,name:p.name,done,milestones:done.filter(o=>o.milestone).length,objectives:done.filter(o=>!o.milestone).length,
      steps:ended.filter(({r})=>r.passed&&r.index>=0).length,back:ended.filter(({r})=>/CHANGES_NEEDED\W*$/.test(r.reply||'')).length,
      time,longest,work:works.reduce((n,k)=>n+time[k],0),wait:waits.reduce((n,k)=>n+time[k],0),
      live:quiet(p)?0:p.objectives.flatMap(squad).filter(o=>o.live&&!o.dry).length,
      needs:quiet(p)?[]:p.objectives.flatMap(o=>{const e=need(o);return e&&e.head!=='Waiting for quota'?[{o,head:e.head}]:[]})}
  })
}
// A field of an embed holds 1,024 characters.
function fill(lines,most){
  let out='',n=0
  for(const x of lines){if((out+'\n'+x).length>most-24)break;out+=(n++?'\n':'')+x}
  return out+(n<lines.length?(n?'\n':'')+`… and ${lines.length-n} more`:'')
}
const kinds={plan:['🟪','Planning'],edit:['🟦','Building'],review:['🟩','Reviewing'],test:['🟨','Testing'],cmd:['🟫','Other long commands']},stops={you:'For you',quota:'For quota',slot:'For a free session',line:'For a turn to test'}
const part=(n,all)=>{const x=n/all*100;return x>0&&x<1?'<1%':Math.round(x)+'%'}
// A bar of 20 squares. Every kind with a share gets at least one, and the largest gives up what is too much.
function bar(list){
  const all=list.reduce((n,x)=>n+x[1],0),out=list.filter(x=>x[1]>0).map(([c,n])=>[c,Math.max(1,Math.round(n/all*20))]);if(!out.length)return ''
  const most=out.reduce((a,b)=>b[1]>a[1]?b:a);most[1]+=20-out.reduce((n,x)=>n+x[1],0);return out.map(([c,n])=>c.repeat(Math.max(0,n))).join('')
}
/** The message. spent: what budget.js says about the period, or undefined when it could not be read. plans: [{plan,left,back}]. */
export function compose({rows,spent,plans=[],rests=[],from,to,zone,paused}){
  const clock=(at,more)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,...more}).format(at),when=at=>clock(at,{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const sum=k=>rows.reduce((n,x)=>n+x[k],0),field=(name,value,inline=true)=>({name:short(name,250),value:String(value),inline}),hours=n=>lasted(n,false)
  const price=o=>{const x=spent?.objectives[o.id];return x?' · '+money(x):''},live=sum('live'),wait=rows.flatMap(x=>x.needs.map(y=>({...y,p:x.name})))
  const work=sum('work'),waited=sum('wait'),off=rests.reduce((n,x)=>n+Math.max(0,Math.min(x.to,to)-Math.max(x.from,from)),0)
  const build=most=>{
    const busy=rows.filter(x=>x.done.length||x.steps||x.work>=minute),out=[{
      title:'Daily report · '+clock(to,{weekday:'long',day:'numeric',month:'long'}),color:sum('steps')||sum('milestones')+sum('objectives')?green:grey,
      description:`${when(from)} – ${when(to)} (${lasted(to-from)})${busy.length?'':'\n\nNothing was worked on in this time.'}`,
      fields:!busy.length?[]:[field('Milestones',sum('milestones')),field('Objectives',sum('objectives')),field('Steps',sum('steps')),field('Worked',hours(work)),field('Waited',hours(waited)),field('Spent',spent?money(spent.total):'not known'),
        ...busy.slice(0,8).map(x=>field(x.name,`${[x.milestones&&many(x.milestones,'milestone'),x.objectives&&many(x.objectives,'objective'),many(x.steps,'step'),x.back&&x.back+' sent back by reviews'].filter(Boolean).join(' · ')}`+
          (x.done.length?'\n'+fill(x.done.map(o=>`${o.milestone?'🏁':'✅'} **${o.key}** ${title(o)}${price(o)}`),most):''),false))]
    }]
    if(work>=minute||waited>=minute){
      const w=works.map(k=>[k,add(rows,k)]).filter(x=>x[1]>=minute),v=waits.map(k=>[k,add(rows,k)]).filter(x=>x[1]>=minute),long=rows.flatMap(x=>x.longest).sort((a,b)=>b.time-a.time).slice(0,3)
      out.push({title:`Time · ${hours(work)} of work`,color:violet,description:[bar(w.map(([k,n])=>[kinds[k][0],n])),'All sessions added up. They run side by side, so this can be more than the day has.'].filter(Boolean).join('\n'),fields:[
        ...(w.length?[field('Work',w.map(([k,n])=>`${kinds[k].join(' ')}: **${hours(n)}** · ${part(n,work)}`).join('\n'))]:[]),
        field('Waiting',[...v.map(([k,n])=>`${stops[k]}: **${hours(n)}**`),off>=minute&&`All work paused: **${hours(off)}** of the day`].filter(Boolean).join('\n')||'None'),
        ...(busy.length>1?[field('By project',fill(busy.map(x=>`**${short(x.name,60)}** worked ${hours(x.work)}, of it ${hours(x.time.test)} testing · waited ${hours(x.wait)}`),most),false)]:[]),
        ...(long.length?[field('Longest tests and commands',fill(long.map(x=>`**${x.o.key}** ${short(x.what,70).replace(/([\\*_~`|])/g,'\\$1')} · ${hours(x.time)}`),most),false)]:[])]})
    }
    if(!spent&&busy.length)out.push({title:'Spending · not known',color:orange,description:'The session logs could not be read in time. Costs on the Workstreams page shows it when they are.',fields:[]})
    if(spent?.total>0){
      const list=x=>Object.entries(x).filter(([,n])=>n>=.01).sort((a,b)=>b[1]-a[1]),names=new Map(rows.map(x=>[x.id,x.name])),of=(all,name=k=>k)=>fill(all.map(([k,n])=>`${name(k)}: **${money(n)}** · ${part(n,spent.total)}`),most)||'–'
      const more=spent.before>0?Math.round((spent.total/spent.before-1)*100):null
      out.push({title:'Spending · '+money(spent.total),color:blue,
        description:[more!==null&&(more===0?'About the same as in the same time before':`${more>0?'▲':'▼'} **${Math.abs(more)}% ${more>0?'more':'less'}** than in the same time before`)+` (${money(spent.before)}).`,'At API list prices. What your subscriptions cover is included, so this is not your bill. The amount behind an objective is all it used until now, also before this report.',spent.unpriced&&`${many(spent.unpriced,'call')} without a known price ${spent.unpriced===1?'is':'are'} missing.`].filter(Boolean).join('\n'),
        fields:[field('By project',of([...list(spent.own),...(spent.other>=.01?[['',spent.other]]:[])],k=>names.get(k)??'Everything else in DSH')),field('By model',of(list(spent.models))),
          field('By kind of work',of(list(spent.kinds),k=>kinds[k]?.[1]??'Other sessions')),field('Last 7 days',money(spent.week)),field('This month',money(spent.month))]})
    }
    const left=plans.map(x=>`${x.plan}: **${x.left}%**${x.back?`, back <t:${Math.floor(Date.parse(x.back)/1000)}:R>`:''}`)
    out.push({title:wait.length?`Waiting for you · ${wait.length}`:'Nothing waits for you',color:wait.length?orange:green,
      ...(wait.length?{description:fill(wait.map(x=>`**${x.o.key}** ${x.head} · ${title(x.o)}`),most*2)}:{}),
      fields:[field('Working now',paused?'Paused':live?many(live,'session'):'Nobody'),...(left.length?[field('Quota left',fill(left,most))]:[])],footer:{text:'Workstreams · Daily report'}})
    return out
  }
  // One message holds 6,000 characters in all.
  const size=list=>list.reduce((n,e)=>n+e.title.length+(e.description||'').length+(e.footer?.text||'').length+e.fields.reduce((n,f)=>n+f.name.length+f.value.length,0),0)
  for(const most of [1000,800,600,450,300,200,120]){const out=build(most);if(size(out)<=5800)return out}
  return build(60)
}