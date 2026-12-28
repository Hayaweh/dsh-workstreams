import {stepsOf,leans} from './steps.js'
// Finds the options in a question that a session wrote in its report, so that the owner can pick one instead of typing it.
// Only lists that are clearly options count. When in doubt there are none, and the owner answers in his own words.
const lettered=/^[ \t>]*(?:[-*•]\s+)?[*_]*(?:[Oo]ption\s+)?([A-H])(?![\w'’])[*_]*\s*(\([^)\n]*\))?[*_]*\s*[.:,)–—-]\s*(.+)$/
const numbered=/^[ \t>]*(?:[-*•]\s+)?[*_]*(?:[Oo]ption\s+)?(\d)[*_]*\s*(\([^)\n]*\))?[*_]*\s*[.:)]\s+(.+)$/
const dotted=/^[ \t>]*[-*•]\s+()()(\*\*.+)$/
const advised=/\(?\b(?:my |our )?recommend(?:ed|ation)?\b\)?/i
const clean=s=>s.replace(/[*_`]{2,}|`/g,'').replace(/\s+/g,' ').trim(),cut=(s,n)=>s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s

function lists(lines,shape,first){
  const out=[];let from=0,now
  const close=i=>{if(now){now.end=i;out.push(now);from=i}now=undefined}
  lines.forEach((l,i)=>{
    const m=l.match(shape),next=now&&(shape===dotted?'':shape===numbered?String(now.options.length+1):String.fromCharCode(65+now.options.length))
    if(m&&(m[1]===next||m[1]===first)){if(m[1]===first&&!(shape===dotted&&now))close(i),now??={from,start:i,options:[]};now.options.push({key:m[1],text:[m[2]&&advised.test(m[2])?'(recommended)':m[2],m[3]].filter(Boolean).join(' ')});return}
    if(!now)return
    // An option may go on in lines that are indented. Anything else ends the list.
    if(/^\s+\S/.test(l))now.options.at(-1).text+=' '+l.trim();else if(l.trim())close(i)
  })
  close(lines.length);return out
}
/** The questions with options in a text, in order: [{question,options:[{key,label,value}]}]. Empty when it is not clear what to pick from. */
export const choices=text=>asking(text).list
/** The same, with what stands after the last option. */
export function asking(text){
  const none={list:[],rest:''}
  let lines=String(text??'').split('\n'),found=lists(lines,lettered,'A')
  // Options in the middle of a sentence: (A) this; (B) that.
  if(!found.length&&/\s\(A\)\s[\s\S]+\s\(B\)\s/.test(text)){lines=text.replace(/\s\(([A-H])\)\s/g,'\n$1: ').replace(/\s+(?=(?:My |I )?[Rr]ecommend)/g,'\n').split('\n');found=lists(lines,lettered,'A')}
  // Numbers also list facts, so they count only when the text says that they are options.
  if(!found.length)found=lists(lines,numbered,'1').filter(x=>/\boptions?\b|\bchoose\b|\bpick\b/i.test(lines.slice(Math.max(x.from,x.start-3),x.start).join(' '))||x.options.some(o=>/^\W*\(?recommended|\(recommended\)/i.test(o.text)))
  // Without letters: a list in which one point is marked as recommended.
  if(!found.length)found=lists(lines,dotted,'').filter(x=>x.options.filter(o=>/\(recommended\)/i.test(o.text)).length===1)
  if(!found.length||found.length>5||found.some(x=>x.options.length<2||x.options.length>8))return none
  const rest=lines.slice(found.at(-1).end).join('\n');if(rest.includes('?'))return none
  const named=found.length===1&&clean(rest).match(/recommend\w*\W+(?:option\s+)?([A-H]|\d)\b/i)?.[1]?.toUpperCase()
  return {rest:rest.trim(),list:found.map(x=>({question:lines.slice(x.from,x.start).join('\n').trim(),options:x.options.map(o=>{
    const good=advised.test(o.text)||o.key===named,said=clean(o.text.replace(/\((?:my |our )?recommend[^)]*\)|^\W*recommended\W+/i,' ')).replace(/\s+([:.,])/g,'$1').replace(/^[:.,\s–—-]+/,'')
    return {key:o.key,label:cut(o.key?`${o.key}${good?' (recommended)':''}: ${said}`:(good?'(recommended) ':'')+said,80),value:(o.key?o.key+': ':'')+cut(said,900)}
  })}))}
}
/** Whether the text says what the session would do, so that the owner can simply agree. */
export const advises=text=>/\brecommend/i.test(text??'')
const called=v=>/^[A-H\d]: /.test(v)?'Option '+v:v
/** One text for the picks, as the next role reads it. */
export const picked=(list,values)=>list.length===1?called(values[0]):values.map((v,i)=>!v?'':`${i+1}. ${list[i]?cut(clean(list[i].question.split(/\n\s*\n/).at(-1)).replace(/^\d+[.)]\s*/,''),160)+' → ':''}${called(v)}`).filter(Boolean).join('\n')
/** The question an objective waits with, when it can be answered in words. */
export function pending(o){
  if(o.open?.length&&!(o.state==='blocked'&&o.asks))return o.open[0].question
  if(['paused','blocked'].includes(o.state)&&!o.live&&o.asks&&!o.asks.changes&&!o.asks.team&&!o.asks.misfit)return o.asks.question
}
/** What the owner can pick from on the page, per session that asks. steps: what he has to do first. look: the question speaks of the report. */
export function picks(projects){
  const out={}
  for(const p of projects)for(const o of p.objectives)for(const q of [o.asks,...(o.open||[])])if(q?.question){
    const {list,rest}=asking(q.question),steps=stepsOf(o,q),look=!steps.length&&leans(q.question);if(list.length||steps.length||look)out[q.sid]={...(steps.length?{steps}:{}),...(look?{look}:{}),rest,list:list.map(x=>({question:x.question,options:x.options.map(y=>({text:y.value,good:/\(recommended\)/.test(y.label)}))}))}
  }
  return out
}
/** An answer from the page: the options that were picked, then what the owner wrote. at: the number of the option per question, null for none. */
export function answered(question,at,text=''){
  const list=choices(question),values=Array.isArray(at)?at.map((n,i)=>list[i]?.options[n]?.value):[]
  if(values.length>list.length||values.some((v,i)=>!v&&at[i]!==null))return
  return [values.some(Boolean)?picked(list,values):'',text.trim()].filter(Boolean).join('\n\n')
}
