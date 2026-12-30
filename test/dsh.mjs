import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'

// A made-up DSH for tests with two computers: sessions with a log, models and permissions, but no model behind them.
const now=Date.now
// fresh: the permissions that new chats start with in this DSH.
export function dsh(letter,home,models,fresh='workspace-write'){
  const asks=mode=>mode==='danger-full-access'?'never':'ask'
  const sessions=new Map(),started=[],cancelled=[],asked=[],lent=new Map();let n=0,answer=async function*(){yield {type:'text-delta',index:0,text:'Hi'};yield {type:'finish',reason:{kind:'stop'}}};const S=id=>{const s=sessions.get(id);if(!s){const e=Error('unknown');e.code='session/not-found';throw e}return s},log=(s,type,data={})=>s.log.push({seq:s.log.length,type,data})
  const soon=new Date(now()+90*3600000).toISOString(),st=s=>({cursor:s.log.length-1,running:!!s.running,pendingInput:s.asks??[],queue:[]})
  return {asked,lent,saved:[],answer(f){answer=f},start(mode){fresh=mode},sessions,started,cancelled,S,log,ctx:{
    tools:{get:k=>k==='plan_quota'?{execute:()=>JSON.stringify({providers:['anthropic','openai'].map(provider=>({provider,measuredMinutesAgo:1,windows:[{window:'7d',leftPct:90,resetsAt:soon}]}))})}:undefined},
    llm:{listProviders:()=>Object.keys(models).map(id=>({id})),listModels:async p=>[{id:models[p]}],resolveModelInfo:async(provider,id)=>({provider,id,name:id.toUpperCase(),reasoning:{efforts:[{id:'high',name:'High'}]}}),fileRequestText:x=>'at '+x.name,stream(o){asked.push(o);return answer(o)},
      registerAdapter(routes,a){const set=list=>{lent.clear();for(const r of list){assert.equal(a.providerInfo(r).id,r);lent.set(r,a)}};set(routes);return Object.assign(()=>lent.clear(),{replace:set})}},
    get:k=>k==='attachments'?{imageHostPath:x=>x.file,saveImage:async x=>({attachmentId:'here:'+x.data,mediaType:x.mediaType})}:undefined,
    workspaceRegistry:{create:async path=>{assert(existsSync(path));return {id:path}},archiveSession:async()=>{}},
    workingDirectory:{get:s=>S(s.id).cwd,set:async(a,path)=>{S(a.session.id).cwd=path}},
    agents:{get:id=>sessions.has(id)?{session:{id,header:{cwd:home}},model:{select(m){S(id).model=m}}}:undefined},
    permissionPresets:{resolve:name=>({sandbox:name,approval:asks(name)}),current:s=>S(s.id).mode,set:(s,mode)=>{S(s.id).mode=mode;log(S(s.id),'sandbox/mode',{mode});log(S(s.id),'approval/policy',{policy:asks(mode)})}},
    sessionController:{
      create:async()=>{const sessionId=letter+n++,s={cwd:home,mode:fresh,log:[]};sessions.set(sessionId,s);log(s,'sandbox/mode',{mode:s.mode});log(s,'approval/policy',{policy:asks(fresh)});return {sessionId}},
      resolveAgent:async()=>({}),cancel:async({sessionId})=>{cancelled.push(sessionId);const s=S(sessionId);if(s.running){log(s,'turn/end',{reason:{kind:'aborted'}});s.running=false}},
      state:async({sessionId})=>st(S(sessionId)),
      prompt:async a=>{const s=S(a.sessionId);if((s.seen??=new Set()).has(a.requestId))return;s.seen.add(a.requestId);started.push([a.sessionId,a.content[0].text]);log(s,'turn/start');s.running=true},
      events:async({address:{sessionId}})=>({cursor:S(sessionId).log.length-1,hasMore:false,records:S(sessionId).log.map(event=>({event}))}),
      projections:async({sessionId})=>{const s=S(sessionId);return {kind:'sequenced',asOfSeq:s.log.length-1,values:{workingDirectory:s.cwd,permissions:{currentValue:s.mode}}}},
      wait:async({sessionId,afterSeq})=>{const s=S(sessionId);return {state:st(s),reason:s.running?'timeout':'idle',output:{records:s.log.filter(e=>e.type==='assistant/message'&&e.seq>afterSeq).map(event=>({event}))}}}
    }}}
}
export const vault=()=>{let v;return {get:async()=>v,set:async x=>{v=x},unset:async()=>{v=undefined}}}
