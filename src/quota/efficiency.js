import {resolve} from 'node:path'
import {cost} from './budget.js'
import {quarter,under} from './usage-scan.mjs'

const DAY=86400000
// So many steps, finished objectives and reviews say something. With fewer the page shows the number, but pale and without a verdict.
export const enough={steps:300,objectives:5,reviews:10}
const median=list=>{if(!list.length)return;const a=[...list].sort((x,y)=>x-y),i=a.length>>1;return a.length%2?a[i]:(a[i-1]+a[i])/2}
const sum=(list,k)=>list.reduce((n,x)=>n+x[k],0)
// The start of each column, oldest first. Local time, so a day with a clock change has its real length.
function columns(by,now){
  const d=new Date(now),[y,m,n,h]=[d.getFullYear(),d.getMonth(),d.getDate(),d.getHours()],monday=n-(d.getDay()+6)%7
  const [count,at]={hour:[48,i=>new Date(y,m,n,h-i)],week:[26,i=>new Date(y,m,monday-7*i)]}[by]??[30,i=>new Date(y,m,n-i)]
  return Array.from({length:count},(_,i)=>at(count-1-i).getTime())
}
/** What the work of the board costs, for the page Costs. A step is one request to a model. Sessions that helped in the worktree of an objective count for it.
 *  board: {projects,tweaks,versions}. project: only this one. model: only its steps; without it the one that did most in the last week, 'all' for every one.
 *  Prices are today's for all times, so a new price does not look like a change. */
export function efficiency(usage,board,{by='day',project,model,now=Date.now()}={}){
  const starts=columns(by,now),points=starts.map(at=>({at,steps:0,carried:0,written:0,output:0,context:0}))
  // An hour has one or two reviews, which says nothing about quality. So that goes by days at least.
  const judging=by==='hour'?columns('day',now):starts,quality=judging.map(at=>({at,passed:0,returned:0,finished:0,first:0,rework:0}))
  const within=(from,list)=>t=>t<from[0]||t>now?undefined:list[from.findLastIndex(x=>x<=t)],into=within(starts,points),judge=within(judging,quality),fine=Math.max(usage.fine||0,now-34*DAY)
  const chosen=board.projects.filter(p=>!project||p.id===project),known=new Set(board.projects.flatMap(p=>p.objectives.flatMap(o=>o.runs.map(r=>r.sid))))
  // The sessions of each objective, and those its sessions started for help.
  const files=new Map(),helpers=new Map(),trees=chosen.flatMap(p=>p.objectives.flatMap(o=>o.tree?.cwd?[[resolve(o.tree.cwd).toLowerCase(),o.id]]:[])),push=(m,k,x)=>m.has(k)?m.get(k).push(x):m.set(k,[x]),places=new Map()
  const placed=cwd=>{if(!places.has(cwd)){const at=cwd?resolve(cwd).toLowerCase():'';places.set(cwd,trees.find(([top])=>under(at,top))?.[1])}return places.get(cwd)}
  for(const [key,s] of Object.entries(usage.files)){const sid=key.slice(key.indexOf('/')+1);if(known.has(sid))push(files,sid,s);else{const id=placed(s.cwd);if(id)push(helpers,id,s)}}
  const lately=new Map(),models=new Map(),steps=[],reviews=[],done=[];let partial=0
  for(const p of chosen)for(const o of p.objectives){
    const back=o.runs.findIndex(r=>r.returned),since=back<0?Infinity:o.runs[back].endedAt??o.runs[back].at,x={id:o.id,project:p.id,at:o.acceptedAt,first:0,rework:0,steps:0},sessions=(helpers.get(o.id)??[]).map(s=>[s,s.created>=since]);let whole=true
    o.runs.forEach((r,i)=>{
      // Only a review of work. A plan review has no version in front of it.
      if(r.target&&r.endedAt&&(r.passed||r.returned)){reviews.push({at:r.endedAt,returned:!!r.returned});const c=judge(r.endedAt);if(c)c[r.returned?'returned':'passed']++}
      const list=files.get(r.sid);if(!list)whole=false;else for(const s of list)sessions.push([s,back>=0&&i>back])
    })
    for(const [s,again] of sessions)for(const [unit,rows] of [['day',s.rows],['quarter',s.fine??{}]])for(const [key,n] of Object.entries(rows)){
      const [at,name,size]=key.split('|'),price=usage.prices?.[name];if(!price)continue
      // Noon stands for the day.
      const t=unit==='day'?Math.min(now,new Date(at+'T12:00').getTime()):Number(at)*quarter,money=cost(price,Number(size),n)
      if(unit==='day'){x[again?'rework':'first']+=money;x.steps+=n[4];models.set(name,(models.get(name)||0)+n[4]);if(t>now-7*DAY)lately.set(name,(lately.get(name)||0)+n[4])}
      steps.push({t,unit,name,cost:money,n:n[4],row:n,part:(...n)=>cost(price,Number(size),n)})
    }
    if(o.state==='accepted'&&!o.milestone&&o.acceptedAt&&o.runs.length){
      if(!whole){partial++;continue}
      done.push(x);const c=judge(x.at);if(c){c.finished++;c.first+=x.first;c.rework+=x.rework}
    }
  }
  const most=m=>[...m].sort((a,b)=>b[1]-a[1])[0]?.[0],of=model==='all'?'all':models.has(model)?model:most(lately)??most(models),own=of==='all'?steps:steps.filter(x=>x.name===of)
  for(const x of own)if(x.unit===(by==='hour'?'quarter':'day')){
    const c=into(x.t);if(!c)continue
    const [input,output,read,write]=x.row;c.steps+=x.n;c.context+=input+read+write;c.carried+=x.part(0,0,read,0);c.written+=x.part(input,0,0,write);c.output+=x.part(0,output,0,0)
  }
  done.sort((a,b)=>a.at-b.at)
  function between(from,to,unit){
    const used=own.filter(x=>x.unit===unit&&x.t>=from&&x.t<to),ended=done.filter(x=>x.at>=from&&x.at<to),judged=reviews.filter(x=>x.at>=from&&x.at<to),again=sum(ended,'rework'),spent=again+sum(ended,'first')
    return {from,to,steps:sum(used,'n'),cost:sum(used,'cost'),objectives:ended.length,median:median(ended.map(x=>x.first+x.rework)),...(spent?{rework:again/spent}:{}),reviews:judged.length,returned:judged.filter(x=>x.returned).length}
  }
  // How far apart stretches of as many steps were in the two weeks before. A short time swings more than a long one, so only equal ones compare.
  function usual(to,size,unit){
    const list=[];let n=0,spent=0;for(const x of own.filter(x=>x.unit===unit&&x.t<to&&x.t>=to-14*DAY).sort((a,b)=>a.t-b.t)){n+=x.n;spent+=x.cost;if(n>=size){list.push(spent/n);n=spent=0}}
    return list.length>4?{low:Math.min(...list),high:Math.max(...list),stretches:list.length}:undefined
  }
  // Up to a week on both sides, but not past the change before or after it. The quarter of an hour of the change itself counts for neither side.
  const marks=[...(board.tweaks??[])].sort((a,b)=>a.at-b.at),tweaks=marks.map(({id,at,text,hope},i)=>{
    const daily=at-quarter<fine,midnight=(t,next)=>new Date(t).setHours(next?24:0,0,0,0),low=daily?midnight(at):Math.floor(at/quarter)*quarter,high=daily?midnight(at,true):Math.ceil(at/quarter)*quarter
    const from=Math.max(at-7*DAY,marks[i-1]?.at??0,daily?0:fine),to=Math.min(at+7*DAY,marks[i+1]?.at??now,now),unit=daily?'day':'quarter',after=between(high,Math.max(high,to),unit),range=after.steps<enough.steps?undefined:usual(low,after.steps,unit)
    return {id,at,text,...(hope?{hope}:{}),before:between(from,low,unit),after,...(range?{usual:range}:{})}
  })
  const cut=(list,used)=>{const i=list.findIndex(used);return i<0?[]:list.slice(Math.min(i,list.length-7))},shown=cut(points,x=>x.steps),costs=done.map(x=>x.first+x.rework)
  return {by,model:of,enough,points:shown,quality:cut(quality,x=>x.passed||x.returned||x.finished),recent:between(now-7*DAY,now+1,'day'),objectives:done.map((x,i)=>({...x,median:median(costs.slice(Math.max(0,i-8),i+1))})).slice(-60),finished:done.length,partial,tweaks,
    versions:(board.versions??[]).filter(x=>x.at>=(shown[0]?.at??Infinity)),models:[...models].sort((a,b)=>b[1]-a[1]).map(x=>x[0])}
}
