// When a session ran tests, and when it stood still waiting for its turn to test. Read from its log by usage-scan.mjs.
// s.tests: finished stretches as [from,to,kind,what], kind 0 = a test ran, 1 = waited, 2 = another command of a minute
// or longer, such as a build. s.going: commands that still run.
// s.asked: the last shell command announced. s.slot: a request for the test slot. s.held: the slot was taken by hand.
const shells=/^(pwsh|bash|shell|cmd|powershell)$/
// Parts of a command that only look at files or build something. Their paths often have "test" in them.
const looks=/^\s*(?:\$[\w:]+\s*[+]?=\s*)?(?:[@(]*\s*)?(git|gh|gc|gci|gi|sls|select|sort|measure-\w+|robocopy|cat|type|ls|dir|cp|mv|rm|rg|grep|findstr|sed|head|tail|wc|echo|find|mkdir|test-path|select-string|get-\w+|set-\w+|copy-\w+|move-\w+|remove-\w+|new-\w+|out-\w+|write-\w+|start-sleep|where-object|select-object|foreach-object|cd|pushd|msbuild|dotnet\s+(?:build|restore|publish|new|add|format|clean)|npm\s+(?:i|install|ci)\b)/i
const given=/^\s*\$[\w:]+\s*=\s*(['"])[^'"]*\1\s*$/
const named=/(^|[^a-z])(tests?|specs?|smoke|gates?|suites?|e2e|ci|bench(?:mark)?s?|mutants?|mutations?|pytest|jest|vitest|mocha|ctest|playwright|rspec|phpunit|selftest)(?![a-z])/i,camel=/[a-z](Tests?|Specs?|Bench|Smoke)(?![a-z])|\bTest(Runner|s)/
const said=/^\W*(re-?)?run(s|ning)?\b.*\b(tests?|suites?|smoke|gates?|bench\w*|mutants?|mutations?|specs?)\b/i
export const isTest=(command,what='')=>said.test(what)||String(command).replace(/@(['"])\r?\n[^]*?\n\1@/g,'').split(/[\n;|&{}]+/).some(x=>!looks.test(x)&&!given.test(x)&&(named.test(x)||camel.test(x)))
const short=x=>String(x??'').replace(/\s+/g,' ').trim().slice(0,90)
const wanted=/^\{"type":"(?:job\/(?:registered|settled)|turn\/(?:start|end)|tool\/(?:call|result))"/
const stretch=(s,from,to,kind,what)=>{if(to-from>=1000)(s.tests??=[]).push([from,to,kind,...(what?[what]:[])])}
export function note(line,s){
  if(!wanted.test(line))return
  const type=line.slice(9,line.indexOf('"',9)),slot=s.slot
  if(type==='tool/result'&&!(slot&&line.includes(slot.id))&&!(s.tool&&line.includes(s.tool.id)))return
  if(type==='tool/call'&&!/"name":"(?:pwsh|bash|shell|cmd|powershell|[^"]*test[^"]*)"/i.test(line))return
  let e;try{e=JSON.parse(line)}catch{return}
  // A forked session repeats the events of the one it came from.
  const d=e.data??{},at=e.time;if(at<s.created)return
  if(type==='tool/call'){
    let a={};try{a=JSON.parse(d.arguments)}catch{ /* Cut off. */ }
    if(d.name==='test_slot'){
      if(a.op==='done')delete s.held
      else s.slot={id:d.callId,at,op:a.op,what:short(a.description),...(slot?.op==='run'&&a.op!=='run'?{op:'run',what:slot.what}:{})}
    }else if(shells.test(d.name))s.asked={id:d.callId,what:short(a.description)}
    else s.tool={id:d.callId,at,what:short(d.name.replace(/^mcp__/,'').replace(/__/g,' '))}
  }else if(type==='tool/result'){
    const text=/"text":"([^"]{0,60})/.exec(line)?.[1]??''
    if(s.tool&&line.includes(s.tool.id)){stretch(s,s.tool.at,at,0,s.tool.what);delete s.tool;return}
    // take waits inside the call. run comes back at once, and the wait counts from the end of the turn.
    if(slot.op==='take'){stretch(s,slot.at,at,1);if(/ yours/.test(text))s.held=at;delete s.slot}
    else if(!/^(Started|In line|You already)/.test(text))delete s.slot
  }else if(type==='turn/end'){delete s.held;if(slot?.op==='run')slot.idle=at}
  else if(type==='turn/start'){if(slot?.idle){stretch(s,slot.idle,at,1);delete slot.idle}}
  else if(shells.test(d.kind)){
    const id=d.toolCall?.callId??'',from=d.startedAt??at
    if(type==='job/registered'){
      const own=id.startsWith('test-slot-'),what=own?slot?.what:s.asked?.id===id?s.asked.what:''
      if(own&&slot){if(slot.idle)stretch(s,slot.idle,from,1);delete s.slot}
      ;(s.going??={})[d.jobId]=[from,short(what),own||isTest(d.label,what)?0:s.held?1:2]
    }else if(s.going?.[d.jobId]){
      const [at0,what,sort]=s.going[d.jobId],to=d.finishedAt??at;delete s.going[d.jobId]
      if(!Object.keys(s.going).length)delete s.going
      // While the slot was taken by hand, a longer command is the test, whatever it is called.
      const test=!sort||sort===1&&to-at0>=20000;if(test||to-at0>=60000)stretch(s,at0,to,test?0:2,what)
    }
  }
}
/** All stretches of one session. One without an end still goes on. */
export const tested=s=>[...(s.tests??[]),...Object.values(s.going??{}).map(([at,what,sort])=>[at,null,sort===2?2:0,...(what?[what]:[])]),...(s.slot?.idle?[[s.slot.idle,null,1]]:[])]