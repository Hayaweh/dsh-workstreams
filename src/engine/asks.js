import {randomUUID} from 'node:crypto'
import {check} from './core.js'

// What a worker session is waiting for: an answer to its question, or permission for one action. DSH shows its own card in the
// session. The page (and Discord, for questions) offers the same thing, and whichever is answered first wins.
// Kept outside this copy of the plugin, so that an open question survives an update.
const shared=()=>globalThis[Symbol.for('dsh-workstreams.asks.1')]??=new Map()
const most=20000,cut=s=>s.length>most?{text:s.slice(0,most),cut:true}:{text:s}
// The page asks for the board often, so a long text comes separately, see text().
const brief=x=>({...x,...(x.command?{command:cut(x.command)}:{}),...(x.details?{details:cut(x.details)}:{})})

// A read-only role that builds or tests has to write, but only in its own worktree. Roles that edit may do that anyway, so the
// owner is not asked for it. Anything wider, and any other kind of request, is his to decide.
export const atHome=(step,x)=>step?.access?.sandbox==='read-only'&&x?.rights==='workspace-write'&&/^escalate sandbox to workspace-write: /.test(x.reason)

// The action in full, so that the owner sees exactly what he allows.
export function action(tool,args={}){
  const {command,description,justification,sandbox_permissions:rights,...rest}=args&&typeof args==='object'?args:{}
  const text=typeof command==='string'?command:'',more=Object.entries(rest).filter(([,v])=>v!==undefined)
  const lines=more.map(([k,v])=>k+': '+(typeof v==='string'?v:JSON.stringify(v))).join('\n')
  return {tool,...(text?{command:text}:{}),...(lines?{details:lines}:{}),...(typeof description==='string'&&description?{about:description.slice(0,300)}:{}),...(typeof justification==='string'?{why:justification.slice(0,2000)}:{}),...(typeof rights==='string'?{rights}:{})}
}

// live: the running step of a worker session, or nothing for any other session. hand: keeps files for it and says where they are.
// over: called when one was answered. One that ends without an answer, as when DSH stops, does not count.
export function asks({live,hand=()=>[],over=()=>{},open=shared(),now=Date.now}){
  const calls=new Map()
  // Questions from before a restart belong to the copy of the plugin that brought them back.
  for(const [id,x] of open)if(x.kept)open.delete(id)
  function saw(exec){
    const sid=String(exec.agent?.id??'');if(!exec.callId||!live(sid))return
    calls.set(exec.callId,{name:exec.name,args:exec.arguments});if(calls.size>200)calls.delete(calls.keys().next().value)
  }
  function hold(request,next,what){
    const sid=String(request.agent?.id??''),step=sid&&live(sid);if(!step)return next()
    const id=randomUUID(),card=new AbortController(),own=request.signal
    try{request.signal=own?AbortSignal.any([own,card.signal]):card.signal}catch{return next()}
    return new Promise((resolve,reject)=>{
      open.set(id,{id,sid,role:step.role,at:now(),...what(),answer(v){if(!open.delete(id))return false;over(sid,id);resolve(v);card.abort(new Error('Answered in Workstreams'));return true}})
      own?.addEventListener('abort',()=>open.delete(id),{once:true})
      const inDsh=(async()=>next())()
      inDsh.then(v=>{if(open.delete(id)&&(Array.isArray(v?.answers)||/^(allowed|rejected)/.test(v)))over(sid,id);resolve(v)},e=>{open.delete(id);reject(e)})
    })
  }
  // An answer can only be text, so files go along as paths that the session opens itself.
  function give(q,list){
    if(!open.has(q.id))return false
    return q.answer({answers:list.map(({files,...a},i)=>{
      if(!files?.length)return a
      const many=q.questions[i].multiSelect,said=a.custom||!many&&a.selected[0]||(many&&a.selected.length?'':'See the attached files.')
      return {...a,selected:many?a.selected:[],custom:[said,'Files from the owner with this answer, on this computer. Open them with your tools and leave them where they are:\n'+hand(q.sid,files).map(x=>`- ${x.path} (${x.size})`).join('\n')].filter(Boolean).join('\n\n')}
    })})
  }
  return {
    open,saw,give,
    // What a session waits for now, short enough to be saved with the board.
    of:sid=>[...open.values()].filter(x=>x.sid===sid&&!x.kept).map(({id,at,guarded,questions,permission})=>({id,at,...(guarded?{guarded}:{}),...(questions?{questions}:{}),...(permission?{permission:{tool:permission.tool}}:{})})),
    // A question that DSH lost in a restart. It has the same ID, so a message about it in Discord still works. DSH has no call
    // that waits for it any more, so the answer goes to done.
    restore(sid,role,x,done){if(!open.has(x.id))open.set(x.id,{...x,sid,role,kept:true,answer(v){if(!open.delete(x.id))return false;done(v);return true}})},
    drop(id){if(open.get(id)?.kept)open.delete(id)},
    question:(request,next)=>hold(request,next,()=>({questions:request.questions,...(request.questions.some(q=>q.intent)?{guarded:true}:{})})),
    // Something that spends a subscription without room for it, see quota/paid.js. DSH knows nothing of this question, so its session shows no
    // card. Gives whether the owner allows it. sid: the session that waits. x: {plan, why}.
    spend(sid,exec,x){
      const step=live(sid),signal=exec.signal;if(!step||signal?.aborted)return Promise.resolve(false)
      const {rights,why,about,...what}=action(exec.name,exec.arguments),id=randomUUID()
      return new Promise(resolve=>{
        const end=()=>{if(open.delete(id))resolve(false)}
        open.set(id,{id,sid,role:step.role,at:now(),guarded:true,permission:{...what,paid:x.plan,reason:x.why,...(why||about?{about:why||about}:{})},answer(v){if(!open.delete(id))return false;signal?.removeEventListener('abort',end);over(sid,id);resolve(v==='allowed-once');return true}})
        signal?.addEventListener('abort',end,{once:true})
      })
    },
    permission(request,next){
      const c=calls.get(request.callId),x={reason:String(request.reason??'').slice(0,2000),...action(request.toolName,c?.name===request.toolName?c.args:undefined)}
      return atHome(live(String(request.agent?.id??'')),x)?Promise.resolve('allowed-once'):hold(request,next,()=>({guarded:true,permission:x}))
    },
    // For the page. answer stays here.
    list:()=>[...open.values()].map(({answer,...x})=>x.permission?{...x,permission:brief(x.permission)}:x),
    // The whole request, however long.
    text(id){const x=open.get(id)?.permission;check(x,'This was already answered, or the session no longer waits for it');return {command:x.command,details:x.details}},
    settle({prompt,answers,allow}){
      const q=open.get(prompt);check(q,'This was already answered, or the session no longer waits for it')
      if(q.permission){check(typeof allow==='boolean','Choose whether to allow this');q.answer(allow?'allowed-once':'rejected');return}
      check(Array.isArray(answers),'Answer every question')
      const list=q.questions.map(x=>{
        const a=answers.find(y=>y?.id===x.id),labels=(x.options||[]).map(o=>o.label),custom=typeof a?.custom==='string'?a.custom.trim():'',files=Array.isArray(a?.files)?a.files:[]
        let selected=[...new Set(Array.isArray(a?.selected)?a.selected:[])];if(custom&&!x.multiSelect)selected=[]
        check(selected.every(s=>labels.includes(s))&&(x.multiSelect||selected.length<2),'Choose one of the options')
        check(!custom||x.intent?.kind!=='approval','Choose one of the options');check(!files.length||x.intent?.kind!=='approval','This question takes no files');check(custom.length<=20000,'Keep the answer under 20,000 characters')
        check(selected.length||custom||files.length,'Answer every question')
        return {id:x.id,selected,...(custom?{custom}:{}),...(files.length?{files}:{})}
      })
      give(q,list)
    }
  }
}