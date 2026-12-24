// Reads CHANGELOG.md: "## 1.2.3 - date", then "### New", "### Better" or "### Fixed" with points.
export const kinds=['New','Better','Fixed']
const parts=v=>/^\d+(\.\d+)*$/.test(v??'')?v.split('.').map(Number):null
/** Above 0 when a is the newer version. NaN when one of them is not a plain version number. */
export function compare(a,b){
  const x=parts(a),y=parts(b);if(!x||!y)return NaN
  for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]??0)!==(y[i]??0))return (x[i]??0)-(y[i]??0)
  return 0
}
/** Newest first, as in the file. Unknown headings and other text are left out. */
export function changelog(text){
  const list=[];let version,group
  for(const line of String(text).split(/\r?\n/)){
    let m
    if(m=line.match(/^##\s+v?(\d+(?:\.\d+)*)(?:\s+-\s+(\S+))?\s*$/)){list.push(version={version:m[1],...(m[2]?{date:m[2]}:{}),groups:[]});group=null}
    else if(/^##\s/.test(line))version=group=null
    else if(m=line.match(/^###\s+(.+?)\s*$/)){group=version&&kinds.includes(m[1])?{name:m[1],points:[]}:null;if(group)version.groups.push(group)}
    else if(group&&(m=line.match(/^[-*]\s+(.+?)\s*$/)))group.points.push(m[1])
    else if(group?.points.length&&/^\s+\S/.test(line))group.points[group.points.length-1]+=' '+line.trim()
  }
  for(const v of list)v.groups=v.groups.filter(g=>g.points.length)
  return list.filter(v=>v.groups.length)
}
/** What came after one version, up to and with another. */
export const between=(list,from,to)=>list.filter(v=>compare(v.version,from)>0&&compare(v.version,to)<=0)