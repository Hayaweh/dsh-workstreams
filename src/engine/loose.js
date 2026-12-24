// Reads a small block of data that an agent wrote. Agents are asked for JSON, but some write YAML, or JSON with a small mistake.

// Line breaks and Windows paths inside strings, and a comma after the last entry.
function mend(s){
  let out='',inside=false
  for(let i=0;i<s.length;i++){
    const c=s[i]
    if(!inside){if(c==='"')inside=true;if(c!==','||!/^\s*[\]}]/.test(s.slice(i+1)))out+=c}
    else if(c==='\\'){if(/^(["\\/bfnrt]|u[0-9a-f]{4})/i.test(s.slice(i+1,i+6)))out+=c+s[++i];else out+='\\\\'}
    else{if(c==='"')inside=false;out+=c==='\n'?'\\n':c==='\t'?'\\t':c}
  }
  return out
}
const json=s=>{try{return JSON.parse(s)}catch{return JSON.parse(mend(s))}}

// The part of YAML that such blocks use: maps, lists, quoted, plain and block texts. Anything else is an error.
const pair=/^\s*(["']?)([a-z][\w -]*?)\1\s*:(?:\s+(.*))?$/i,entry=/^\s*-(\s|$)/
function yaml(source){
  const rows=source.split('\n').map(l=>l.replace(/^[ \t]+/,x=>x.replace(/\t/g,'  '))),depth=l=>l.search(/\S/);let i=0
  const more=()=>{while(i<rows.length&&/^\s*(#.*)?$|^(---|\.\.\.)\s*$/.test(rows[i]))i++;return i<rows.length}
  // The lines that belong to a text: everything further in than its key.
  const deeper=at=>{const x=[];while(i<rows.length&&(!rows[i].trim()||depth(rows[i])>at))x.push(rows[i++]);while(x.length&&!x.at(-1).trim())x.pop();return x}
  const value=(first,at)=>{
    const style=first.match(/^([|>])[+-]?\d?[+-]?\s*(#.*)?$/)?.[1]
    if(style){
      const x=deeper(at),left=Math.min(...x.filter(l=>l.trim()).map(depth)),lines=x.map(l=>l.slice(left).trimEnd())
      return style==='|'?lines.join('\n'):lines.join('\n').replace(/([^\n])\n(?=[^\n])/g,'$1 ')
    }
    const s=[first,...deeper(at).map(l=>l.trim())].join(' ').trim()
    if(/^["[{]/.test(s))return json(s)
    if(s[0]==="'"){if(!/^'(?:[^']|'')*'$/.test(s))throw new SyntaxError('Open quote');return s.slice(1,-1).replace(/''/g,"'")}
    return s.replace(/\s#.*$/,'')
  }
  const node=()=>entry.test(rows[i])?list(depth(rows[i])):map(depth(rows[i]))
  const list=at=>{
    const out=[]
    while(more()&&depth(rows[i])===at&&entry.test(rows[i])){
      const rest=rows[i].slice(at+1)
      if(!rest.trim()){i++;out.push(more()&&depth(rows[i])>at?node():'')}
      else if(pair.test(rest)){rows[i]=' '.repeat(at+1)+rest;out.push(map(depth(rows[i])))}
      else{i++;out.push(value(rest.trim(),at))}
    }
    return out
  }
  const map=at=>{
    const out={}
    for(let m;more()&&depth(rows[i])===at&&!entry.test(rows[i])&&(m=pair.exec(rows[i]));){
      i++;const text=(m[3]||'').trim(),key=m[2]
      // A list may start right below its key, without going further in.
      out[key]=text&&text[0]!=='#'?value(text,at):more()&&(depth(rows[i])>at||depth(rows[i])===at&&entry.test(rows[i]))?node():''
    }
    return out
  }
  if(!more())throw new SyntaxError('Empty')
  const out=node();if(more())throw new SyntaxError('Line '+(i+1))
  return out
}
/** The data in a block. Throws if it is neither JSON nor simple YAML. */
export function loose(text){const s=text.replace(/\r/g,'').trimEnd();try{return json(s)}catch{return yaml(s)}}
