// The daily report: what was finished since the last one, what it cost, and what waits for the owner.
const minute=60000,green=0x57F287,grey=0x5B616E,blue=0x528FF2,orange=0xE67E22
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

// How long a session worked in a period: without pauses, waiting for quota and the times DSH was off.
function worked(r,live,from,to,off){
  const start=Math.max(r.at,from),end=Math.min(live?to:r.endedAt??r.at,to);if(!(end>start))return 0
  let list=[[start,end]]
  for(const [a,b] of [...off.map(x=>[x.from,x.to]),...(r.waits||[]).filter(w=>['quota','rest','still'].includes(w.why)).map(w=>[w.at,w.end??to])])
    list=list.flatMap(([x,y])=>b<=x||a>=y?[[x,y]]:[[x,a],[b,y]].filter(([p,q])=>q>p))
  return list.reduce((n,[a,b])=>n+b-a,0)
}
/** Counts per project between from and to. need: what the owner has to do for an objective, or nothing. */
export function gather({projects,off=[],from,to,need=()=>undefined}){
  const inside=at=>at>from&&at<=to
  return projects.map(p=>{
    const done=p.objectives.filter(o=>o.state==='accepted'&&inside(o.acceptedAt)).sort((a,b)=>!!b.milestone-!!a.milestone||a.acceptedAt-b.acceptedAt)
    const runs=p.objectives.flatMap(o=>o.runs.map(r=>({o,r}))),ended=runs.filter(({o,r})=>o.live?.sid!==r.sid&&inside(r.endedAt))
    return {id:p.id,name:p.name,done,milestones:done.filter(o=>o.milestone).length,objectives:done.filter(o=>!o.milestone).length,
      steps:ended.filter(({r})=>r.passed&&r.index>=0).length,back:ended.filter(({r})=>/CHANGES_NEEDED\W*$/.test(r.reply||'')).length,
      time:runs.reduce((n,{o,r})=>n+worked(r,o.live?.sid===r.sid,from,to,off),0),
      live:p.objectives.filter(o=>o.live&&!o.dry).length,
      needs:p.objectives.flatMap(o=>{const e=need(o);return e&&e.head!=='Waiting for quota'?[{o,head:e.head}]:[]})}
  })
}
// A field of an embed holds 1,024 characters.
function fill(lines,most){
  let out='',n=0
  for(const x of lines){if((out+'\n'+x).length>most-24)break;out+=(n++?'\n':'')+x}
  return out+(n<lines.length?(n?'\n':'')+`… and ${lines.length-n} more`:'')
}
/** The message. spent: what budget.js says about the period, or undefined when it could not be read. plans: [{plan,left,back}]. */
export function compose({rows,spent,plans=[],from,to,zone,paused}){
  const clock=(at,more)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,...more}).format(at),when=at=>clock(at,{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const sum=k=>rows.reduce((n,x)=>n+x[k],0),field=(name,value,inline=true)=>({name:short(name,250),value:String(value),inline})
  const price=o=>{const x=spent?.objectives[o.id];return x?' · '+money(x):''},live=sum('live'),wait=rows.flatMap(x=>x.needs.map(y=>({...y,p:x.name})))
  const build=most=>{
    const busy=rows.filter(x=>x.done.length||x.steps||x.time>=minute),out=[{
      title:'Daily report · '+clock(to,{weekday:'long',day:'numeric',month:'long'}),color:sum('steps')||sum('milestones')+sum('objectives')?green:grey,
      description:`${when(from)} – ${when(to)} (${lasted(to-from)})${busy.length?'':'\n\nNothing was worked on in this time.'}`,
      fields:!busy.length?[]:[field('Milestones',sum('milestones')),field('Objectives',sum('objectives')),field('Steps',sum('steps')),field('Working time',lasted(sum('time'),false)),field('Sent back by reviews',sum('back')),field('Cost',spent?money(spent.total):'not known'),
        ...busy.slice(0,8).map(x=>field(x.name,`${[x.milestones&&many(x.milestones,'milestone'),x.objectives&&many(x.objectives,'objective'),many(x.steps,'step'),lasted(x.time,false),spent?.own[x.id]&&money(spent.own[x.id])].filter(Boolean).join(' · ')}`+
          (x.done.length?'\n'+fill(x.done.map(o=>`${o.milestone?'🏁':'✅'} **${o.key}** ${title(o)}${price(o)}`),most):''),false))]
    }]
    if(spent?.total>0){
      const list=x=>Object.entries(x).filter(([,n])=>n>=.01).sort((a,b)=>b[1]-a[1]),names=new Map(rows.map(x=>[x.id,x.name])),of=(all,name=k=>k)=>fill(all.map(([k,n])=>`${name(k)}: **${money(n)}**`),most)||'–'
      const more=spent.before>0?Math.round((spent.total/spent.before-1)*100):null
      out.push({title:'Cost · '+money(spent.total),color:blue,
        description:[more!==null&&`${more===0?'About the same as':Math.abs(more)+'% '+(more>0?'more':'less')+' than'} in the same time before (${money(spent.before)}).`,'At API list prices. What your subscriptions cover is included, so this is not your bill. The amount behind an objective is all it used until now, also before this report.',spent.unpriced&&`${many(spent.unpriced,'call')} without a known price ${spent.unpriced===1?'is':'are'} missing.`].filter(Boolean).join('\n'),
        fields:[field('By project',of([...list(spent.own),...(spent.other>=.01?[['',spent.other]]:[])],k=>names.get(k)??'Everything else in DSH')),field('By model',of(list(spent.models)))]})
    }
    const left=plans.map(x=>`${x.plan}: **${x.left}%**${x.back?`, back <t:${Math.floor(Date.parse(x.back)/1000)}:R>`:''}`)
    out.push({title:wait.length?`Waiting for you · ${wait.length}`:'Nothing waits for you',color:wait.length?orange:green,
      ...(wait.length?{description:fill(wait.map(x=>`**${x.o.key}** ${x.head} · ${title(x.o)}`),most*2)}:{}),
      fields:[field('Working now',paused?'Paused':live?many(live,'session'):'Nobody'),...(left.length?[field('Quota left',fill(left,most))]:[])],footer:{text:'Workstreams · Daily report'}})
    return out
  }
  // One message holds 6,000 characters in all.
  const size=list=>list.reduce((n,e)=>n+e.title.length+(e.description||'').length+(e.footer?.text||'').length+e.fields.reduce((n,f)=>n+f.name.length+f.value.length,0),0)
  for(const most of [1000,800,600,400,250,150]){const out=build(most);if(size(out)<=5800)return out}
  return build(60)
}