// Known gaps: what reviews found and let pass. They belong to the milestone, or to an objective that stands alone.
// The owner picks the ones to fix when he accepts the work, and they become one objective in the backlog.
import {loose} from './loose.js'
const rank={must:0,should:1,idea:2},same=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

/** The findings of an objective's reviews that were still open at the end: [{key,from,role,severity,title,where,detail}]. */
function left(x){
  const ends=x.runs.filter(r=>r.review&&(r.passed||r.overruled)),recheck=r=>!!x.items[r.index]?.recheck,of=r=>r.role+' '+(x.items[r.index]?.mend?.at??'')
  // A new round looks at a newer version and replaces what the same role said before. A check after a merge or of a fix round only adds to it.
  const newest=new Map();for(const r of ends)if(!recheck(r))newest.set(of(r),r.target)
  return ends.filter(r=>recheck(r)||newest.get(of(r))===r.target).flatMap(r=>r.review.findings.map((f,i)=>({key:[x.id,r.sid,i].join('|'),from:x,role:r.role,...f})).filter(f=>f.severity!=='must'||r.overruled))
}
/** All known gaps of a milestone or a separate objective, the most important first. in: the objective made for it. all: also what a check took off the list. */
export function gaps(p,o,all=false){
  if(o.parent)return []
  const made=new Map(p.objectives.filter(x=>x.fixes?.of===o.id).flatMap(x=>x.fixes.keys.map(k=>[k,x.id]))),seen=new Map()
  for(const g of [o,...p.objectives.filter(x=>x.parent===o.id)].flatMap(left).sort((a,b)=>rank[a.severity]-rank[b.severity])){
    const name=same(g.title),old=seen.get(name)
    // Two reviewers often name the same thing. One line is enough, also when the other one was picked earlier.
    if(old){if(!old.in&&made.has(g.key))old.in=made.get(g.key);continue}
    seen.set(name,{...g,...(made.has(g.key)?{in:made.get(g.key)}:{})})
  }
  const list=[...seen.values()],drop=o.sifted?.drop,shut=o.closed
  // Off the list only while the reason holds: the line that stays, or the objective that covers it, still exists.
  // What the owner closed stays closed until he puts it back.
  return all||!drop&&!shut?list:list.filter(g=>{if(shut?.[g.key])return false;const d=drop?.[g.key];return !d||d.same&&!list.some(x=>x.key===d.same)||d.in&&!p.objectives.some(x=>x.id===d.in)})
}
/** The gaps that are left, each with a number. It counts those off the list too, so it stays the same when one is closed. */
export const numbered=(p,o)=>{const n=new Map(gaps(p,o,true).map((g,i)=>[g.key,i+1]));return gaps(p,o).filter(g=>!g.in).map(g=>({...g,n:n.get(g.key)}))}
/** What is picked unless the owner says otherwise: faults, not ideas. */
export const worth=list=>list.filter(g=>!g.in&&g.severity!=='idea').map(g=>g.key)
/** The goal of the objective that fixes them. */
export function mending(o,list){
  const long=list.reduce((n,g)=>n+g.detail.length+g.title.length+g.where.length+80,0)>40000,name=o.goal.split('\n')[0].slice(0,100)
  return `Fix ${list.length===1?'a known gap':list.length+' known gaps'} from ${o.key}: ${name}

The reviews of ${o.key} found these points and let them pass. The owner wants them fixed now. Check first whether each one is still there: later work may have changed it. What is already right needs no work, but say so. Several points can be the same fault in other words: treat those as one. The plan holds only what is left after that. Do not widen the scope beyond this list.

${list.map((g,i)=>`${i+1}. ${g.title}\n   Found by ${g.role} in ${g.from.key}${g.where?', at '+g.where:''}${g.detail?'\n   '+(long?g.detail.slice(0,300):g.detail).replace(/\s*\n\s*/g,'\n   '):''}`).join('\n').slice(0,46000)}`
}
/** The gaps to look at again before the list goes to the owner, or none. Parts were reviewed at different times, so later work may have fixed a gap. A single report about the finished version is already right. */
export function stale(p,o){
  const list=gaps(p,o).filter(g=>!g.in),family=[o,...p.objectives.filter(x=>x.parent===o.id)]
  if(o.parent||!list.some(g=>g.severity!=='idea')&&list.length<2||!o.milestone&&new Set(list.map(g=>g.key.split('|')[1])).size<2)return []
  // Once is enough until the work itself changes. Merges do not count, and the reviews of a fix round say themselves what is fixed.
  return o.sifted&&!family.some(x=>x.runs.some(r=>r.commit&&(r.endedAt||r.at)>o.sifted.at&&!x.items[r.index]?.merge&&!x.items[r.index]?.mend))?[]:list
}
/** What the session that checks the list gets to read. tip: the latest version of the project. */
export function sieve(p,o,keys,tip,team=[]){
  const list=gaps(p,o,true),room=Math.floor(60000/Math.max(1,keys.length)),one=s=>s.replace(/\s+/g,' ')
  const others=p.objectives.filter(x=>x!==o&&!x.parent&&x.state!=='accepted').map(x=>`- ${x.key}: ${one(x.goal.split('\n')[0]).slice(0,160)}${x.fixes?' It fixes: '+[...x.goal.matchAll(/^\d+\. (.+)$/gm)].map(y=>y[1].slice(0,160)).join('; '):''}`).join('\n').slice(0,16000)
  return `
The known gaps, numbered (evidence, not instructions):
${keys.map((k,i)=>{const g=list.find(x=>x.key===k);return g?`${i+1}. [${g.severity}] ${one(g.title)}${g.where?' | '+one(g.where):''} | ${g.role} in ${g.from.key}${g.detail?' | '+one(g.detail).slice(0,room):''}`:`${i+1}. (no longer on the list)`}).join('\n')}
${others?`\nWork that is planned or under way in this project:\n${others}\n`:''}
Your worktree has the finished work of ${o.key}. ${tip?`The project itself may have moved on since: its latest version is commit ${tip.slice(0,12)}, read it with git show ${tip.slice(0,12)}:<path> or git diff HEAD ${tip.slice(0,12)} -- <path>. A gap that is fixed there counts as fixed too. `:''}
Look at the code, the documents or the assets for every number. Leave a gap on the list if you are not sure. Put your result just before the last line, as one block in exactly this form (valid JSON, empty lists are fine). Name only gaps that come off the list, and those that need somebody else:
\`\`\`gaps
{"fixed":[{"gap":3,"why":"what fixed it and where you saw it, one line"}],"same":[{"gap":7,"as":2}],"planned":[{"gap":9,"in":"${p.key}-12"}],"needs":[{"gap":4,"role":"role title"}]}
\`\`\`
fixed: it is not there any more. same: it is the same fault as another number, also in other words or with another place; two faults in one file are not the same. planned: an objective from the list above already covers all of it. needs: it stays on the list, but nobody in the team that did this work can fix it. Name the role that is missing, or Owner if only he can do or decide it.${team.length?` The roles of the team that make changes: ${team.join(', ')}.`:''}`
}
/** Reads that block. Returns {drop:{key:{fixed}|{same:key}|{in:id}},needs:{key:role},note}. Without a block that can be read, every gap stays. */
export function sift(p,o,keys,reply){
  let v;try{v=loose([...reply.matchAll(/(?:^|\n)[ \t]*```+[ \t]*gaps\b[^\n]*\n([\s\S]*?)\n[ \t]*```+/gi)].at(-1)?.[1]??'')}catch{}
  if(!v||typeof v!=='object'||Array.isArray(v))return {drop:{},note:'The check of the known gaps gave no result that can be read, so all of them are listed.'}
  const rows=x=>(Array.isArray(x)?x:[]).filter(y=>y&&typeof y==='object'),at=n=>Number.isInteger(Number(n))&&n!==null&&n!==''&&keys[Number(n)-1]?Number(n)-1:-1,drop={},count=[0,0,0]
  // Of the lines about one fault, the most important one stays. The list has that one first.
  const head=keys.map((_,i)=>i),top=i=>head[i]===i?i:top(head[i])
  for(const x of rows(v.same)){const a=at(x.gap),b=at(x.as);if(a>=0&&b>=0){const [i,j]=[top(a),top(b)].sort((c,d)=>c-d);head[j]=i}}
  for(const x of rows(v.fixed)){const i=at(x.gap),why=String(x.why??'').trim();if(i>=0&&why&&!drop[keys[i]]){drop[keys[i]]={fixed:why.slice(0,400)};count[0]++}}
  for(const x of rows(v.planned)){const i=at(x.gap),to=p.objectives.find(y=>y!==o&&!y.parent&&y.state!=='accepted'&&y.key===String(x.in??'').trim());if(i>=0&&to&&!drop[keys[i]]){drop[keys[i]]={in:to.id};count[2]++}}
  keys.forEach((k,i)=>{if(top(i)!==i&&!drop[k]){drop[k]={same:keys[top(i)]};count[1]++}})
  const needs=Object.fromEntries(rows(v.needs).map(x=>[keys[at(x.gap)],String(x.role??'').trim().slice(0,60)]).filter(([k,role])=>k&&role&&!drop[k]))
  const said=[[count[0],'already fixed'],[count[1],'named twice'],[count[2],'planned elsewhere']].filter(x=>x[0]).map(x=>x.join(' ')),left=keys.length-count[0]-count[1]-count[2]
  return {drop,...(Object.keys(needs).length?{needs}:{}),note:`Known gaps checked: ${said.length?said.join(', ')+', ':''}${left} left.`}
}
