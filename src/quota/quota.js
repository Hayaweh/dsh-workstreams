import {accounts} from './paid.js'

// Which models can start now, and what is left of each subscription. Only this file knows where the numbers come from.
// docs/INTERFACES.md describes how to supply them.

// Routes that draw on the same subscription.
const same={'codex-runtime':'openai'},known={openai:'ChatGPT',anthropic:'Claude'}
export const account=provider=>same[provider]??provider
const planOf=(plans,provider)=>plans?.find(x=>x.provider===provider)??plans?.find(x=>x.provider===account(provider))
// A window can cover some models only: listed in models, or named after a model family as in "7d · Fable".
const only=w=>w.models??(/fable/i.test(w.window)?['fable']:null)
function limits(plans,provider,model){
  const p=planOf(plans,provider)
  if(!p||p.active===false||p.stale||p.error||!(p.measuredMinutesAgo<=15)||!p.windows?.length)return null
  const name=model.toLowerCase(),windows=p.windows.filter(w=>!only(w)||only(w).some(x=>name.includes(String(x).toLowerCase())))
  if(name.includes('fable')&&!windows.some(only))return null
  if(!windows.some(w=>!only(w)||w.models)||windows.some(w=>!Number.isFinite(w.leftPct)||!(Date.parse(w.resetsAt)>Date.now())))return null
  return windows
}
// When a model that is nearly empty has quota again: the last reset among its empty windows.
const refilled=(plans,provider,model,floor)=>(limits(plans,provider,model)||[]).filter(w=>!(w.leftPct>floor)).map(w=>w.resetsAt).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]
export function quota(plans,provider,model){const w=limits(plans,provider,model);return w&&Math.min(...w.map(x=>x.leftPct))}
// What is left at the reset if use goes on as it has so far. Windows of a few hours are not paced: they refill soon enough.
export function forecast(plans,provider,model){
  const [w]=(limits(plans,provider,model)||[]).filter(x=>/^\d+d/.test(x.window)&&Number.isFinite(x.projectedLeftAtResetPct)).sort((a,b)=>a.projectedLeftAtResetPct-b.projectedLeftAtResetPct)
  return w&&{window:w.window,left:Math.round(w.projectedLeftAtResetPct),used:100-w.leftPct,resetsAt:w.resetsAt}
}
// The limit that pacing works with: the one of days that leaves the least per hour. Limits for some models only do not count.
export function week(plans,provider,model){
  const now=Date.now(),each=w=>w.leftPct/(Date.parse(w.resetsAt)-now),[w]=(limits(plans,provider,model)||[]).filter(x=>/^\d+d/.test(x.window)&&(!only(x)||x.models)).sort((a,b)=>each(a)-each(b))
  return w&&{left:w.leftPct,resetsAt:w.resetsAt,days:parseInt(w.window)}
}
/** Where quota comes from: another plugin's service, a tool, or nowhere. */
export function supplier(ctx){
  const service=ctx.get?.('workstreamsQuota');if(service)return {kind:'service',read:()=>service.read()}
  const tool=ctx.tools?.get('plan_quota');if(tool)return {kind:'tool',read:()=>tool.execute({})}
}
async function read(ctx){
  const from=supplier(ctx);if(!from)return
  const v=await from.read(),{providers}=typeof v==='string'?JSON.parse(v):v
  if(!Array.isArray(providers))throw Error('The quota source did not return a list of providers')
  return providers
}
/** Which of these accounts nobody can use now: their source says that there is no active plan, or no provider that is on belongs to them.
 *  viaTools(id): it is used through tools, so it needs no provider. Without an answer of the source, an account is not judged by its plan. */
export async function unusable(ctx,ids,{allowed,viaTools=()=>false}={}){
  const plans=await read(ctx).catch(()=>undefined)??[],on=new Set(ctx.llm.listProviders().map(x=>x.id).filter(x=>!allowed||allowed.includes(x)).map(account))
  return ids.filter(id=>{const own=plans.filter(p=>p&&account(p.provider)===id);return own.length>0&&own.every(p=>p.active===false)||!viaTools(id)&&!on.has(id)})
}
/** Subscriptions that are used through tools, see paid.js. */
export const paid=async ctx=>accounts(await read(ctx),ctx.llm.listProviders().map(x=>x.id))
// allowed: the only providers to use, or undefined for all of them. unmetered: whether to offer models without a reading;
// those have left:null.
// floor: how much of an account has to be left before anything starts on it.
// empty: also list models of an active plan that cannot start now, with empty:true and back, the time of their reset if known. Work for them can be planned.
export async function catalog(ctx,{allowed,unmetered=false,empty=false,floor=()=>5}={}){
  const plans=await read(ctx),rows=[]
  for(const {id:provider} of ctx.llm.listProviders()){
    if(allowed&&!allowed.includes(provider))continue
    const p=planOf(plans,provider);if(!p&&!unmetered)continue
    for(const {id:model} of await ctx.llm.listModels(provider).catch(()=>[])){
      const left=p?quota(plans,provider,model):null
      const least=floor(account(provider)),out=!!p&&!(left>least);if(out&&!(empty&&p.active!==false))continue
      try{
        const info=await ctx.llm.resolveModelInfo(provider,model),back=out&&refilled(plans,provider,model,least),pace=p&&forecast(plans,provider,model),days=p&&week(plans,provider,model)
        rows.push({provider,model,left,...(p?{age:p.measuredMinutesAgo}:{}),...(out?{empty:true}:{}),...(back?{back}:{}),account:account(provider),plan:p?.label??known[account(provider)]??provider,...(pace?{pace}:{}),...(days?{week:days}:{}),efforts:info.reasoning?.efforts.map(e=>e.id)??[],...(info.inputModalities?{sees:info.inputModalities.includes('image')}:{})})
      }catch{ /* Unresolved routes are not eligible. */ }
    }
  }
  return rows
}
