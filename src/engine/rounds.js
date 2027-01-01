// Feedback rounds: what counts as done, what is still open from the rounds before, and when repeating stops helping. No I/O here.
import {prose,unteam} from './review.js'

const plain=s=>String(s??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(),alike=(a,b)=>plain(a)===plain(b)
const many=(n,one)=>n+' '+one+(n===1?'':'s'),cut=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s
export const mostPoints=15,longestPoint=500

/** The points of a list of what counts as done, cleaned up: an array of texts, which can be empty. */
export function points(list){
  return (Array.isArray(list)?list:typeof list==='string'?list.split('\n'):[]).filter(x=>typeof x==='string').map(x=>cut(x.replace(/\s+/g,' ').trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'').trim(),longestPoint)).filter(Boolean).slice(0,mostPoints)
}
/** The steps of an objective that are still to come and get its list. */
const ahead=o=>o.items.slice(Math.max(0,o.index)).some(x=>!x.plan&&!x.merge&&!x.sift&&!x.mend)
/** Whether an objective has a plan of its own and can get a list of what counts as done. */
export const listable=o=>!o.milestone&&o.state!=='accepted'&&o.items.length>0
/** Planned before there were such lists, and still at work. */
export const unlisted=o=>listable(o)&&!o.checklist&&o.state!=='verification'&&ahead(o)

/** What the reviews of the current plan found and nobody confirmed as fixed yet, oldest first. judging: tells whether a step only checks.
 *  same: how many fixes in a row did not help. old: known before the last change of approach. turns: how often the approach was changed.
 *  now: a report that asks for changes and is not on the board as such yet. */
export function ledger(o,judging,now){
  const open=new Map();let turn=0,turns=0
  for(const r of o.runs){
    const x=o.items[r.index];if(!x||!r.reply||r.void)continue
    // A follow-up plan is new work.
    if(x.plan){open.clear();turns=0;continue}
    if(x.merge||x.sift)continue
    if(x.advice){if(x.turn&&r.passed){turns++;for(const e of open.values())Object.assign(e,{old:true,same:0,better:false})}continue}
    if(!judging(x)){turn++;continue}
    // Two tests of the same role on two computers do not speak for each other.
    const own=e=>alike(e.role,r.role)&&!(r.apart&&e.pc!==undefined&&e.pc!==(r.host??''))
    // The owner decided that these do not count.
    if(r.overruled){for(const e of [...open.values()])if(own(e))open.delete(e.key);continue}
    if(!r.returned&&!r.passed&&!r.regrouped&&r!==now)continue
    // The numbers of a fix round are those of its own list of gaps.
    const keys=r.earlier||[],list=(r.review?.findings||[]).map((f,i)=>({f,i})),said=new Map(),fixed=new Set(x.mend?[]:(r.review?.fixed||[]).map(n=>keys[n-1]))
    for(const y of list){
      const k=y.f.earlier&&open.has(keys[y.f.earlier-1])?keys[y.f.earlier-1]:[...open.values()].find(e=>e.title&&alike(e.title,y.f.title))?.key
      if(!k)continue
      y.known=true;if(!said.has(k)||y.f.severity==='must')said.set(k,y.f)
    }
    for(const e of [...open.values()]){
      const f=said.get(e.key)
      // Who found it and does not name it again says that it is gone. What another role found stays until somebody saw it fixed.
      if(!f){if(own(e)||fixed.has(e.key))open.delete(e.key);continue}
      if(f.severity!=='must'){open.delete(e.key);continue}
      Object.assign(e,{where:f.where||e.where,why:f.why||e.why,detail:f.detail||e.detail,better:f.progress==='better'})
      if(e.better)e.same=0;else if(turn>e.turn)e.same++
      e.turn=turn
    }
    const at={role:r.role,...(r.apart?{pc:r.host??''}:{}),round:x.round||1,same:0,turn}
    for(const {f,i,known} of list)if(!known&&f.severity==='must')open.set(r.sid+'|'+i,{key:r.sid+'|'+i,title:f.title,where:f.where||'',why:f.why||'',detail:f.detail||'',...at})
    if((r.returned||r===now)&&!r.review?.findings.some(f=>f.severity==='must'))open.set(r.sid+'|t',{key:r.sid+'|t',title:'',where:'',why:'',detail:cut(unteam(prose(r.reply)).trim().slice(-1500),1500),...at})
    // Another team is another approach, so counting starts again.
    if(r.regrouped)for(const e of open.values())e.same=0
  }
  return {open:[...open.values()],turns}
}
/** The findings that two fixes in a row did not change, or one after the approach was changed for them. */
export function unmoved(o,judging,now){const {open,turns}=ledger(o,judging,now);return {list:open.filter(e=>e.same>=(e.old?1:2)),turns}}

/** Findings as text. numbered: with numbers a report can refer to. */
export function spelled(list,numbered=true,room=24000){
  const each=Math.max(200,Math.floor(room/Math.max(1,list.length)))
  return list.map((e,i)=>`${numbered?i+1+'.':'-'} ${e.title||'As the report says'}${e.where?' ('+e.where+')':''} · ${e.role}, round ${e.round}${e.same?`, unchanged after ${many(e.same,'fix').replace(/fixs$/,'fixes')}`:e.better?', better, but not done':''}${e.why?'\n   Why it matters: '+e.why.replace(/\s*\n\s*/g,' '):''}${e.detail?'\n   '+cut(e.detail,each).replace(/\s*\n\s*/g,'\n   '):''}`).join('\n')
}
/** The versions the reviews looked at, with what each still had to change. */
export function versions(o,judging){
  const at=new Map()
  for(const r of o.runs){
    const x=o.items[r.index];if(!x||r.void||!r.reply||!r.target||x.advice||!judging(x)||!r.passed&&!r.returned&&!r.overruled)continue
    const v=at.get(r.target)??{target:r.target,round:x.round||1,said:[]},n=r.review?.findings.filter(f=>f.severity==='must').length;at.set(r.target,v)
    v.said.push(`${r.role}: ${r.passed?'passed':n?many(n,'finding')+' that had to change':'sent back'}`)
  }
  return [...at.values()].map(v=>`- Round ${v.round}, commit ${v.target.slice(0,12)}. ${v.said.join('; ')}`).join('\n')
}

/** What counts as done, for a prompt. who: 'maker', 'judge', 'tester' or nothing. */
export const agreed=(o,who)=>!o.checklist?.list.length?'':`\nWhat counts as done, fixed before the work started. Only the owner changes it:\n${o.checklist.list.map((x,i)=>`${i+1}. ${x}`).join('\n')}${who==='maker'?'\nYour assignment is one part of the way there. Before you finish, go through the points that your work touches. Do the check that each one names, on the finished files, and give its result in your report.':who==='judge'?'\nJudge the work by these points and by nothing you would merely prefer. A check whose result the report shows needs no repeat, unless you doubt it. Use the time for what these checks do not show.':who==='tester'?'\nDo the check of every point yourself, on this version, and judge by the points and by nothing you would merely prefer.':''}`

// Which round this is, and what happens at the end. Never more than is true: the work is not lost, it goes to the owner.
const place=(n,most)=>most===undefined?`This is round ${n}. This work has no round limit, so what matters is that every round solves something for good.`:n<most?`This is round ${n} of ${most}. After round ${most} the work stops and goes to the owner.`:n===most?`This is round ${n} of ${most}, the last one. After its reviews the work goes to the owner, done or not.`:`This is round ${n}. The limit was ${most}, and the owner allowed this one more. After its reviews the work goes to him again, done or not.`

/** What a prompt lists. from: the report that sent the work back, which is quoted anyway when it has no list. */
export const listed=(open,from)=>open.filter(e=>e.key!==from?.sid+'|t')
/** The findings for the role that fixes them. from: the report that sent the work back. files: where the earlier reports are. */
export function toFix({round,most,open,from,advised,files}){
  // A report whose points are in the list already is only quoted in its own words, without the block they come from.
  const list=listed(open,from),told=list.some(e=>e.key.startsWith(from.sid+'|')),last=most!==undefined&&round>=most
  return `\n${place(round,most)}${last?' Make changes that you can finish and check now, start nothing new that you cannot, and say plainly what is still open: the owner decides with your report.':''}
${list.length?`What still has to change, from all reviews so far:\n${spelled(list)}\n`:''}Fix these findings from ${from.role}: ${JSON.stringify((told?unteam(prose(from.reply)).trim().slice(-3000):from.reply.slice(-6000)))}${files?`\nAll earlier reports in full, if you need them: ${files}`:''}
Fix the cause, not only the place that is named: look for every other place with the same fault and fix those too. Most new findings of later rounds are in files that a fix had just changed, so look at what yours touches: who uses it, other modes, existing tests, and notes that describe the old state. Then try to break your own change before a reviewer does. In your report, go through the findings one by one: what you changed, and how you know that it works.
Change only what the objective and your assignment require. If a finding is wrong, leave it and explain why in your report. If this approach cannot get there, do not patch it once more: say so, with what you tried and why it fails.${advised||''}`
}
/** What a review has to know about the rounds. from: the report that sent the work back, if this is after a fix. first: this role has not
 *  checked this work before. since: the version it checked last. mend: the round has its own list with numbers. */
export function toCheck({round,most,open,from,first,since,mend}){
  const strict='What counts as serious: it breaks a point that counts as done or the project rules, it breaks something that worked, or it is unsafe.'
  if(!from&&(mend||!open.length))return !first||mend?'':'\nYou check this work for the first time. Name everything that has to change now, in one go: a later round checks these points and what the fix changed, and does not start over. Before you write down a fault, look for other places with the same cause and put them all into one finding. Name the mistake behind it, not only an example.'
  const list=listed(open,from)
  return `\n${place(round,most)} That is no reason to pass work that is not done, and none to look for something new.${from?`\nThe work was changed after these earlier findings from ${from.role}: ${JSON.stringify(open.some(e=>e.key.startsWith(from.sid+'|')&&e.title)?unteam(prose(from.reply)).trim().slice(-2000):from.reply.slice(-6000))}\nCheck that they are resolved.`:''}${list.length?`
Findings of all reviews so far that nobody has confirmed as fixed:
${spelled(list,!mend)}${mend?'':`
Look at each of these first. In your evidence block, put the numbers of those that are really fixed under "fixed", such as "fixed":[1,3]. For one that is not, add a finding with "earlier": its number, and "progress": "same" if the fix did not help, or "better" if a part of it is solved. Be exact there: when nothing moves for two rounds, another approach is tried instead of one more fix.`}`:''}${first?`
You check this work for the first time, so name everything that has to change now, in one go, with all places of the same fault in one finding.`:`
${since?`Then look at what changed since you last checked it: git diff ${since.slice(0,12)}..HEAD. `:''}Something new in work that did not change since is a must only if it is serious; otherwise list it as should or idea, and it goes on the list for later. ${strict}`}`
}
/** Every report since the plan, in full, for those who want to look something up. */
export function archive(o){
  const at=o.items.findLastIndex((x,i)=>x.plan&&i<=o.index)
  return o.runs.filter(r=>r.index>at&&r.reply&&(r.returned||r.passed||r.overruled||r.regrouped)).map(r=>`===== Round ${o.items[r.index]?.round||1}, ${r.role}${r.target?', looked at commit '+r.target.slice(0,12):r.commit?', made commit '+r.commit.slice(0,12):''} =====\n\n${r.reply}`).join('\n\n').slice(-600000)
}
/** The assignment of the session that looks for another approach. */
export const turning=(maker,list)=>`Find another approach, because fixing no longer helps
${many(list.length,'finding')} did not change although ${maker} worked on ${list.length===1?'it':'them'} again and again. One more fix of the same kind would most likely end the same way. Read the findings, what was tried and the code as it is now, and find out why it does not work: a wrong idea, a wrong tool, a missing requirement, a part that is built in the wrong place, or a finding that cannot be met.
Then name two or three really different ways to get there, with what speaks for and against each, and choose one. Say what ${maker} does first: a small early test that shows within minutes whether this way can work, before the rest is built. Say which version to start from: a version from an earlier round can be the better start, and its files come back with git restore --source=<commit> -- <paths> (or git show <commit>:<path> where the sandbox does not allow that). Name what must not be tried again, and what is good and stays. This happens once by itself: if the same findings are still there afterwards, the work goes to the owner. Change nothing yourself.`
/** What that session gets to read about them. */
export const turned=(o,judging)=>{const {list}=unmoved(o,judging),seen=versions(o,judging);return (list.length?`\nThe findings that do not move:\n${spelled(list,true,12000)}`:'')+(seen?`\nThe versions the reviews looked at:\n${seen}`:'')}

/** How a planner writes the list. of: whose. */
export const asksPoints=of=>`"done" is the list of what counts as done for ${of}: 3 to 8 points, each one a result that somebody can see, run or measure, with the number, file or place where there is one. Each ends with " Check: " and how to find out: the test or command to run, the figure to measure with its limit, or the picture or text to compare with what. Choose checks that fail when the point does not hold. If no test does that yet, name the one that has to be written. At most 400 characters for both. The team and its reviews judge by this list, and only the owner can change it later, so leave nothing out that the owner asked for, and put in nothing he did not ask for: no wishes, no stretch targets, no steps of the work.`
