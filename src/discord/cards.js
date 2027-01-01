// What a decision is about, written for Discord: a short text for the message, and the rest as a file next to it.
// needed: the file belongs to the decision, so without it the message may not offer to approve.
import {evidence,prose} from '../engine/review.js'
import {gaps} from '../engine/gaps.js'
export const cut=(s,n)=>{s=String(s??'').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s}
const line=(s,n)=>cut(String(s??'').trim().split('\n')[0],n),fence='```',model=(s,more)=>s?s.model+(s.reasoningEffort?' · '+s.reasoningEffort:'')+(more?.length?', then '+more.map(x=>x.model).join(', '):''):'no model yet'
const rights=x=>x.scope==='read only'?'only reads':x.scope==='full access'?'**full access to your PC**':'changes files'
const wider={'danger-full-access':' outside the sandbox, with your full rights','workspace-write':' with the right to change files in its folder'}

export const inFile=' All of it is in the attached file.'
// The file as pages of a message each, for a channel where the bot may not attach files. Nothing if that would be too many.
// A fence inside a command would end its code block, so an invisible character parts it.
export function pages({name,text},size=3800,most=10){
  const code=/\.txt$/.test(name),out=[''],add=s=>{if(out.at(-1).length+s.length>size)out.push('');out[out.length-1]+=s}
  for(let rest of (code?text.replaceAll(fence,'`\u200b``'):text).split(/(?<=\n)/)){
    while(rest.length>size){const n=size-(/[\ud800-\udbff]/.test(rest[size-1])?1:0);add(rest.slice(0,n));rest=rest.slice(n)}
    add(rest)
  }
  const list=out.filter(x=>x.trim());if(list.length>most)return []
  return list.map(x=>code?`${fence}${/ps1/.test(name)?'powershell':''}\n${x}\n${fence}`:x)
}

// The same message without what may be private: commands, code, what a plan holds, and files. calm: the text of a card for that, if its
// usual one holds such things. covered: something is left out, so the message offers to show it.
export function covered(e){
  const from=e.calm??e.text??'',text=from.replace(/```[^]*?(```|$)/g,'-# (Code is not shown here.)').replace(inFile,'')
  return e.calm===undefined&&!e.file&&text===from?e:{...e,text,file:undefined,needed:false,covered:/^(command|request)/.test(e.file?.name)||e.q&&e.head==='Asks for permission'?'the command':/^plan/.test(e.file?.name)?'the plan':/^report/.test(e.file?.name)?'the report':'all of it'}
}

export function permissionCard({role,permission:x}){
  const shell=/^(pwsh|powershell)$/i.test(x.tool)?'powershell':/^(bash|sh)$/i.test(x.tool)?'bash':'',whole=[x.command,x.details].filter(Boolean).join('\n\n')
  const top=`**${role}** wants to use ${x.paid?'**'+x.paid+'** with ':''}\`${x.tool}\`${wider[x.rights]??''}.${x.why||x.reason?`\n\n**${x.paid?'Why you are asked':'Why'}**\n${cut(x.why||x.reason,900)}`:''}${x.about?`\n\n**What it does, in its own words**\n${cut(x.about,300)}`:''}`
  if(!whole)return {text:top+'\n\nWhat exactly it wants to do is not known here. Open the session in DSH to see it.',blind:true}
  // A code block ends at the first fence, so a command that has one goes into the file.
  const short=whole.length<=2400&&!whole.includes(fence)
  return {calm:top,text:`${top}\n\n**${x.command?'Command':'Details'}**\n`+(short?`${fence}${shell}\n${whole}\n${fence}`:`${fence}${shell}\n${whole.slice(0,600).replaceAll(fence,"'''")}\n${fence}\n⚠️ This is only the start.${inFile}`),...(short?{}:{file:{name:shell==='powershell'?'command.ps1.txt':'request.txt',text:whole},needed:true})}
}

export function questionCard(role,list,done=[],hint=''){
  const many=list.length>1,part=(x,i,n,open=true)=>{
    const a=done[i],head=many||x.header?`**${[many&&`${i+1} of ${list.length}`,x.header&&line(x.header,60)].filter(Boolean).join(' · ')}**\n`:''
    if(a)return `${head}${cut(x.question,300)}\n✅ ${a.selected.length?a.selected.map(s=>cut(s,150)).join(', '):a.custom?cut(a.custom,200):'Skipped'}${a.files?.length?`\n📎 ${a.files.map(f=>cut(f.name,60)).join(', ')}`:''}`
    return `${head}${cut(x.question,n)}${x.detail&&open?'\n\n'+cut(x.detail,n):''}${(x.options||[]).map((o,j)=>`\n\`${j+1}\` **${cut(o.label,150)}**${o.description?' · '+cut(o.description,n>500?400:120):''}`).join('')}`
  }
  const write=(n,open)=>`**${role}** ${many?`has ${list.length} questions`:'asks'}:\n\n`+list.map((x,i)=>part(x,i,n,open)).join('\n\n')
  const full=write(1e6),text=full.length<=3300?full:cut(write(Math.max(200,Math.floor(2400/list.length))),3300)
  return {...(list.some(x=>x.detail)?{calm:cut(write(Math.max(200,Math.floor(2400/list.length)),false),3300)}:{}),text:text+(hint?'\n\n'+hint:''),...(text===full?{}:{file:{name:'question.md',text:full},needed:list.some(x=>x.intent)})}
}

// a: what approving would do, as the engine offers it.
export function planCard(o,a){
  if(a.objectives){
    const at=new Map(a.objectives.map((x,i)=>[x.id,i+1])),there=x=>{const t=a.teams.find(t=>t.name===x.team),l=(x.places||[]).map((id,i)=>typeof id==='string'&&a.where?.[id]&&`${t?.roles[i]?.role} on ${a.where[id]}`).filter(Boolean);return l.length?' · '+l.join(', '):''},after=x=>x.after?.length?` · after ${x.after.map(id=>at.get(id)??id).join(', ')}`:''
    const team=t=>`**${t.name}**${t.fresh?' (new)':''}: ${t.roles.map(r=>`${r.count>1?r.count+' × ':''}${r.role} (${model(r.selection,r.fallbacks)}${r.scope==='full access'?', '+rights(r):''})`).join(', ')}`
    const used=a.teams.filter(t=>t.fresh||a.objectives.some(x=>x.team===t.name)),short=`${o.note||'The plan is ready.'}\n\n`+a.objectives.map((x,i)=>`**${i+1}.** ${line(x.goal,140)}\n-# ${x.team}${after(x)}${there(x)}`).join('\n')+'\n\n**Teams**\n'+used.map(team).join('\n')
    const text='# Plan\n\n'+a.objectives.map((x,i)=>`## ${i+1}. ${line(x.goal,200)}\nTeam: ${x.team}${after(x)}${there(x)}\n\n${x.goal.trim()}`).join('\n\n')+'\n\n# Teams\n\n'+used.map(t=>`## ${t.name}${t.fresh?' (new)':''}\n${t.about?t.about+'\n':''}`+t.roles.map(r=>`\n- ${r.role}${r.count>1?' × '+r.count:''} · ${model(r.selection,r.fallbacks)} · ${rights(r)}\n  ${String(r.mandate??'').replace(/\n/g,'\n  ')}`).join('')).join('\n\n')
    return {calm:cut(`${o.note||'The plan is ready.'}\n\n`+a.objectives.map((x,i)=>`**${i+1}.** ${line(x.goal,140)}`).join('\n'),3500),text:cut(short,3500),file:{name:'plan.md',text},needed:short.length>3500||used.some(t=>t.fresh||t.roles.some(r=>r.scope==='full access'))}
  }
  const only=x=>x.on!==undefined&&a.where?.[x.on]?' · only on '+a.where[x.on]:'',steps=a.items,short=`${a.team||o.note||'The team is ready.'}\n\n`+steps.map((x,i)=>`**${i+1}. ${x.role}** · ${model(x.selection,x.fallbacks)} · ${rights(x)}${only(x)}\n${cut(x.task,200)}`).join('\n\n')
  const text=steps.map((x,i)=>`# ${i+1}. ${x.role}\n${model(x.selection,x.fallbacks)} · ${rights(x)}${only(x)}\n\nResponsibilities: ${x.mandate??''}\n\n${x.task??''}`).join('\n\n')
  return {calm:cut(`${a.team||o.note||'The team is ready.'}\n\n`+steps.map((x,i)=>`**${i+1}. ${x.role}** · ${rights(x)}`).join('\n'),3500),text:cut(short,3500),file:{name:'plan.md',text},needed:short.length>3500||steps.some(x=>x.scope==='full access')}
}

const endless=s=>s.trimEnd().replace(/(^|\n)[^\w\n]*(WORK_DONE|CHANGES_NEEDED|BLOCKED)\W*$/,'').trim()
export function reportCard(r){
  if(!r?.reply)return {text:''}
  const x=evidence(r.reply),all=endless(prose(r.reply)),count=k=>x.tests.filter(t=>t.result===k).length
  const checks=x?.tests.length?[count('pass')&&`✅ ${count('pass')} passed`,count('fail')&&`❌ ${count('fail')} failed`,count('skipped')&&`⏭️ ${count('skipped')} skipped`].filter(Boolean).join(' · '):''
  const found=(x?.findings||[]).slice().sort((a,b)=>'msi'.indexOf(a.severity[0])-'msi'.indexOf(b.severity[0])),dot={must:'🔴',should:'🟠',idea:'💡'}
  const text=[all&&`**Report of ${r.role}**\n${cut(all,1100)}`,checks&&`**Checks**\n${checks}`,found.length&&`**Findings**\n${found.slice(0,6).map(f=>`${dot[f.severity]} ${cut(f.title,160)}`).join('\n')}${found.length>6?`\n…and ${found.length-6} more`:''}`].filter(Boolean).join('\n\n')
  return {text,...(all.length>1100||found.length?{file:{name:'report.md',text:r.reply}}:{})}
}
// How many faults and ideas the reviews let pass, so that nobody accepts them unseen.
export function gapLine(p,o){
  const list=gaps(p,o).filter(g=>!g.in),n=k=>list.filter(g=>g.severity===k).length;if(!list.length)return ''
  return `**${list.length===1?'1 known gap':list.length+' known gaps'}** · ${[n('must')&&`🔴 ${n('must')} must be fixed`,n('should')&&`🟠 ${n('should')} should be fixed`,n('idea')&&`💡 ${n('idea')} ${n('idea')===1?'idea':'ideas'}`].filter(Boolean).join(' · ')}`
}
export function resultCard(p,o){
  const list=p.objectives.filter(x=>x.parent===o.id),r=o.milestone?undefined:o.runs.findLast(r=>r.reply&&(r.passed||r.overruled)),card=reportCard(r)
  const done=o.milestone?list.map(x=>`✅ **${x.key}** ${line(x.goal,110)}`).join('\n'):''
  return {...card,text:cut([o.note||'All assignments are finished.',gapLine(p,o),done,card.text].filter(Boolean).join('\n\n'),3600)}
}