// What would make the sessions of the board cheaper, worked out from their own logs without asking a model. For the page Costs.
import {enough} from './efficiency.js'

const DAY=86400000,sum=(list,f)=>list.reduce((n,x)=>n+f(x),0),middle=list=>[...list].sort((a,b)=>a-b)[list.length>>1]
// Below this share of the cost an idea is not worth the trouble. So many sessions have to show that something is not used.
const worth=.03,sessions=20
// Checked against a step by step replay of 355 real sessions. The short way below promised up to a quarter too much, and up to a
// third for another limit, because a summary also has to read what is not in the cache any more. So each idea is a range.
const careful=[.75,1],summing=[.65,.9]
// DSH can keep the last 16% of the window word for word (retainTail), and then refuses to start with a limit that is not above it.
const lowest=.2
// Where DSH summarises by itself since 0.4, and the highest limit worth trying: a tenth of the window stays free, and 32,768 tokens at least.
const top=window=>Math.min(window*.9,window-32768)
const limits=[100,150,200,250,300,350,400,500,600,700,800].map(x=>x*1000)
// Tools of one plugin share the start of their names. Only such groups can be turned off together.
const family=name=>/^mcp__(.+?)__/.exec(name)?.[1]??(name.includes('_')?name.slice(0,name.indexOf('_')):name)
const rate=(price,context)=>price.tiers.filter(t=>t[0]<=context).sort((a,b)=>b[0]-a[0])[0]?.slice(1)??price.rate

/** Plays all sessions once more in short: the same steps, each adding its usual share, with the cost of every request.
 *  fixed and base: tokens fewer in the part that stays in the cache, and in the rest of the start. limit: when a session is summarised. */
function play(list,{limit,growth=1,fixed=()=>0,base=()=>0,waits=true,usual}){
  let cost=0,often=0;const means=list.map((x,i)=>{
    const {h,price}=x,front=x.front-fixed(x),start=h.start-fixed(x)-base(x),each=growth*x.each,cap=Math.max(limit,start+each+1),kept=Math.min(start+x.kept,cap)
    let context=start,all=start,r=rate(price,start),made=x.writes?r[3]:r[0];cost+=(start-front)*made+front*r[2]
    for(let k=1;k<h.steps;k++){
      if(context+each>cap){
        often++;r=rate(price,cap);made=x.writes?r[3]:r[0];cost+=front*r[2]+(cap-front)*(x.cold*made+(1-x.cold)*r[2])+x.said*r[1]
        context=kept;r=rate(price,context);made=x.writes?r[3]:r[0];cost+=(context-front)*made+front*r[2]
      }else{r=rate(price,context);made=x.writes?r[3]:r[0];cost+=context*r[2]+each*made;context+=each}
      all+=context
    }
    // A pause costs the more, the more lies in the context.
    const mean=Math.max(1,all/h.steps-front);r=rate(price,mean+front);made=x.writes?r[3]:r[0]
    cost+=((waits?h.waits[1]:0)+h.waits[3])*(usual?mean/usual[i]:1)*Math.max(0,made-r[2]);return mean
  })
  return {cost:cost/1e6,often,means}
}

const memo=new WeakMap()
/** usage: the index of the session logs. model: as efficiency() chose it. Each check says what it found and whether it is an idea:
 *  state is idea, fine, or early when there is not enough to judge yet. low and high: which part of the cost it saves. */
export function ideas(usage,board,{project,model,now=Date.now()}={}){
  // The page asks every few seconds. The answer only changes with the index, the changes and the hour.
  const key=JSON.stringify([project,model,board.tweaks?.map(x=>x.at),board.passed,Math.floor(now/3600000)]),kept=memo.get(usage)??new Map();memo.set(usage,kept)
  if(!kept.has(key))kept.set(key,work(usage,board,project,model,now));return kept.get(key)
}
function work(usage,board,project,model,now){
  const home=new Map(board.projects.filter(p=>!project||p.id===project).flatMap(p=>p.objectives.flatMap(o=>o.runs.map(r=>[r.sid,p.id])))),all=[]
  for(const [key,s] of Object.entries(usage.files)){
    const h=s.habits,p=home.get(key.slice(key.indexOf('/')+1));if(!p||!h?.steps||s.created<now-14*DAY||s.created>now)continue
    const names={},total=[0,0,0,0];for(const [k,n] of Object.entries(s.rows)){const name=k.split('|')[1];names[name]=(names[name]||0)+n[4];n.slice(0,4).forEach((x,i)=>{total[i]+=x})}
    const name=Object.entries(names).sort((a,b)=>b[1]-a[1])[0]?.[0],price=usage.prices?.[name];if(!price||model&&model!=='all'&&name!==model)continue
    // What one character in front of the work was in tokens. Pictures and odd texts must not bend it too far.
    const sent=h.sent[0]+h.sent[1]+h.sent[3],token=Math.min(.7,Math.max(.15,sent?h.start/sent:.3))
    all.push({h,p,at:s.created,price,token,writes:total[3]>total[0],spent:sum(total.map((x,i)=>x*price.rate[i]),x=>x)/1e6,front:Math.min(h.start,(h.sent[0]+h.sent[1])*token),tools:usage.lists?.[h.tools]??{},skills:usage.lists?.[h.skills]??{}})
  }
  all.sort((a,b)=>a.at-b.at)
  // What sessions did before the last change says nothing about how they work now.
  const since=Math.max(0,...(board.tweaks??[]).map(x=>x.at).filter(x=>x<=now)),after=all.filter(x=>x.at>=Math.max(now-7*DAY,since)),steps=sum(after,x=>x.h.steps),ready=steps>=enough.steps&&now-since>=enough.hours*3600000,list=ready?after:all.filter(x=>x.at>=now-7*DAY)
  const early={state:'early',steps,...(since?{hours:(now-since)/3600000}:{})},out=checks=>({since:since||undefined,sessions:list.length,checks:checks.map(x=>({...x,...(board.passed?.[x.id]?{passed:board.passed[x.id]}:{})}))})
  if(!list.length)return out(['limit','tools','skills','waits'].map(id=>({id,...early})))
  // How summaries went. Without any, with the usual sizes.
  const cut=list.filter(x=>x.h.sums[0]),times=sum(cut,x=>x.h.sums[0]),window=Math.max(0,...list.map(x=>x.h.window??0)),highest=top(window),limit=times>4?middle(cut.map(x=>x.h.sums[1]/x.h.sums[0])):Math.max(highest,...list.map(x=>x.h.start+x.h.grown))
  const kept=times?sum(cut,x=>x.h.sums[2]-x.h.sums[0]*x.h.start)/times:60000,said=times?sum(cut,x=>x.h.sums[4])/times:9000,cold=times?Math.min(1,Math.max(0,sum(cut,x=>x.h.sums[6]||x.h.sums[3])/Math.max(1,sum(cut,x=>x.h.sums[1]-x.h.sums[0]*x.front)))):.4
  for(const x of list)Object.assign(x,{kept:x.h.sums[0]?Math.max(0,x.h.sums[2]/x.h.sums[0]-x.h.start):kept,said,cold,each:x.h.grown/Math.max(1,x.h.steps-1-x.h.sums[0])})
  // Trimmed results let a session grow slower than its steps say. The real number of summaries shows by how much.
  let growth=1;if(times>=20){let a=.1,b=2;for(let i=0;i<20;i++){const x=(a+b)/2;if(play(list,{limit,growth:x}).often>times)b=x;else a=x}growth=a}
  const today=play(list,{limit,growth}),whole=Math.max(today.cost,sum(list,x=>x.spent)),saves=(change,[a,b]=careful)=>{const x=(today.cost-play(list,{limit,growth,usual:today.means,...change}).cost)/whole;return {low:Math.max(0,x*a),high:Math.max(0,x*b)}}
  const judged=x=>({state:x.high>=worth?'idea':'fine',...x})

  // The list that new sessions get now, per project. One that was made shorter since then is no idea any more.
  // What any project, model or helper used is needed, whatever is chosen on the page.
  const every=Object.values(usage.files).filter(s=>s.habits&&s.created>=now-14*DAY).map(s=>s.habits),used={tools:new Set(every.flatMap(h=>Object.keys(h.used))),skills:new Set(every.flatMap(h=>Object.keys(h.loaded)))},fresh=all.filter(x=>x.at>=since)
  function unused(kind,idle){
    const newest=fresh.filter(x=>x.h[kind]);if(!newest.length)return {id:kind,state:'early'};if(all.length<sessions)return {id:kind,state:'early',sessions:all.length,least:sessions}
    const last=newest.at(-1),has=x=>newest.findLast(y=>y.p===x.p)??last,spare=idle(Object.keys(last[kind])),tokens=(x,names)=>sum(names.filter(n=>n in x[kind]),n=>x[kind][n])*x.token
    const memo=new Map(),of=x=>{if(!memo.has(x)){const now=has(x);memo.set(x,tokens(x,idle(Object.keys(now[kind]))))}return memo.get(x)}
    return {id:kind,all:Object.keys(last[kind]).length,names:spare,tokens:Math.round(tokens(last,spare)),sizes:n=>Math.round(tokens(last,n)),...(ready?judged(saves({[kind==='tools'?'fixed':'base']:of})):early)}
  }
  const groups=names=>{const m=new Map();for(const n of names)m.set(family(n),[...(m.get(family(n))??[]),n]);return [...m].filter(([,l])=>l.length>2&&!l.some(n=>used.tools.has(n)))}
  const {sizes,names,...tools}=unused('tools',names=>groups(names).flatMap(x=>x[1])),{sizes:_,...skills}=unused('skills',names=>names.filter(n=>!used.skills.has(n)))
  if(names)Object.assign(tools,{unused:names.length,groups:groups(names).map(([name,l])=>({name,count:l.length,tokens:sizes(l)})).sort((a,b)=>b.tokens-a.tokens)})

  // When to summarise. Among limits that save about the same, the smallest: how much a plan counts for reading is not known.
  const parts=sum(list,x=>{const r=rate(x.price,limit);return (x.h.sums[3]*r[0]+x.h.sums[4]*r[1]+x.h.sums[5]*r[2]+(x.h.sums[6]+x.h.sums[7])*r[3])/1e6})/whole,room=Math.max(...list.map(x=>x.h.start))+kept+20000
  const step=Math.min(...list.flatMap(x=>x.price.tiers.map(t=>t[0]).filter(t=>t>=limit*.95)),Infinity),tried=limits.filter(x=>x>=Math.min(room,limit)&&x>=window*lowest&&x<=highest&&(x<=step)).map(at=>({at,...saves({limit:at},summing)})),best=Math.max(0,...tried.map(x=>x.high)),pick=tried.find(x=>x.high>=best-.03)
  const measured=ready?undefined:early
  return out([
    {id:'limit',...(measured??{at:times>4?Math.round(limit):undefined,often:times,part:parts,window,...(new Set(list.map(x=>x.h.window).filter(Boolean)).size>1?{mixed:true}:{}),...(pick&&Math.abs(pick.at/limit-1)>.15?{to:pick.at,...judged({low:pick.low,high:pick.high})}:{state:'fine'})})},
    tools,skills,
    {id:'waits',...(measured??{often:sum(list,x=>x.h.waits[0]),...judged(saves({waits:false}))})}
  ])
}
