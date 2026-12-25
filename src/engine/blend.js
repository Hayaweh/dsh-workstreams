// Combines two versions of a document that Git calls a conflict although nothing contradicts: both sides added something at the
// same place, such as an entry in a log, or changed different sentences of one paragraph. Nothing that either side wrote is lost.
// Anything else stays a conflict for a session, and code always does.
// Plain .txt files are often data, so they are not in the list.
export const isDoc=f=>/\.(md|mdx|markdown|rst|adoc)$/i.test(f)
const mark=n=>[...'<|=>'].map(c=>c.repeat(n)),width=31,[ours,base,mid,theirs]=mark(width)

/** Splits the output of git merge-file --diff3 --marker-size=31 into plain text and {a,o,c}: this side, the common base, the other side. */
export function hunks(text){
  const out=[];let plain=[],now,at
  for(const line of text.split(/(?<=\n)/)){
    if(!now&&line.startsWith(ours)){if(plain.length)out.push(plain.join(''));plain=[];now={a:[],o:[],c:[]};at='a'}
    else if(now&&line.startsWith(base))at='o'
    else if(now&&line.startsWith(mid))at='c'
    else if(now&&line.startsWith(theirs)){out.push({a:now.a.join(''),o:now.o.join(''),c:now.c.join('')});now=undefined}
    else (now?now[at]:plain).push(line)
  }
  if(now)throw Error('Unfinished conflict')
  if(plain.length)out.push(plain.join(''))
  return out
}
const lines=s=>s.split(/(?<=\n)/).filter(Boolean),bare=s=>s.replace(/\s+/g,' ').trim()
// What was added before, between and after the lines of the base, or nothing when one of them was changed or removed.
function gaps(o,x){
  const out=[[]];let i=0
  for(const l of x)if(i<o.length&&bare(l)===bare(o[i])){i++;out.push([])}else out.at(-1).push(l)
  return i===o.length?out:undefined
}
const end=s=>s&&!s.endsWith('\n')?s+'\n':s,text=/^[ \t]*[^\s|#>*+\-\d`]/
// Both additions, the one that is already merged first. One that contains the other is enough.
function both(first,then){
  const f=first.join(''),t=then.join('');if(!f.trim())return bare(t)||t.length>=f.length?t:f
  if(!t.trim()||bare(f).includes(bare(t)))return f
  if(bare(t).includes(bare(f)))return t
  // Both opened the same new section, or closed with the same line: once is enough.
  const head=lines(f).filter(l=>l.trim()),rest=[...then];let k=0
  while(rest.length&&(!rest[0].trim()||bare(rest[0])===bare(head[k]??''))){if(rest.shift().trim())k++;if(!k&&rest[0]?.trim()&&bare(rest[0])!==bare(head[0]))break}
  if(k)return end(f)+(/\n\s*\n$/.test(f)||!text.test(rest[0]??'')?'':'\n')+rest.join('')
  // Two loose paragraphs would become one.
  const apart=text.test(then.find(l=>l.trim())??'')&&!/\n\s*\n$/.test(f)&&!/^\s*\n/.test(t)
  return end(f)+(apart?'\n':'')+t
}
function added({a,o,c}){
  const base=lines(o),x=gaps(base,lines(a)),y=gaps(base,lines(c));if(!x||!y)return
  return base.map((l,i)=>both(y[i],x[i])+end(l)).join('')+both(y.at(-1),x.at(-1))
}
// One sentence or table cell per line, so that Git can merge changes to different ones.
const split=s=>s.split(/(?<=[.!?:;][)"'*_`\]]*[ \t]+)|(?<=\|)|(?<=\n)/).filter(Boolean),coded=list=>list.map(x=>JSON.stringify(x)+'\n').join(''),plain=s=>lines(s).map(x=>JSON.parse(x)).join('')
async function finer({a,o,c},merge){
  let out='';for(const x of hunks(await merge(...[a,o,c].map(s=>coded(split(s)))))){
    if(typeof x==='string'){out+=plain(x);continue}
    // Text added at the same place of a sentence reads in order. Two versions of the same sentence do not.
    if(x.o)return
    const [f,t]=[plain(x.c),plain(x.a)];if(/\|/.test(f+t))return
    out+=bare(f).includes(bare(t))?f:bare(t).includes(bare(f))?t:f+(/\s$/.test(f)||/^\s/.test(t)?'':' ')+t
  }
  return out
}
/** merge(a,o,c): runs git merge-file on three texts. Returns the combined text, and how many real conflicts are left in it. */
export async function blend(a,o,c,merge,names=['this objective','the other version']){
  if([a,o,c].some(s=>s.includes('\0')))return
  let left=0,out=''
  const eol=/\r\n/.test(a)?'\r\n':'\n',[x,y,z]=[a,o,c].map(s=>s.replace(/\r\n/g,'\n'))
  for(const h of hunks(await merge(x,y,z))){
    if(typeof h==='string'){out+=h;continue}
    const same=bare(h.a)===bare(h.o)?h.c:bare(h.c)===bare(h.o)||bare(h.a)===bare(h.c)?h.a:undefined,done=same??added(h)??await finer(h,merge)
    if(done!==undefined){out+=done;continue}
    left++;out+=`<<<<<<< ${names[0]}\n${end(h.a)}||||||| before both\n${end(h.o)}=======\n${end(h.c)}>>>>>>> ${names[1]}\n`
  }
  return {text:eol==='\n'?out:out.replace(/\n/g,'\r\n'),left}
}
export const mergeArgs=files=>['merge-file','-p','--diff3','--marker-size='+width,...files]