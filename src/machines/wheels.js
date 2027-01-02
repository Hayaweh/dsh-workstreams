// Which versions of Python packages go together with a version of Python, and with each other. Asked at pypi.org, before anything is installed:
// a package is only ever fetched ready-made, and its makers build it for some versions of Python only.
const nums=v=>String(v).split(/[^\d.]/)[0].split('.').filter(Boolean).map(Number)
const more=(a,b)=>{const x=nums(a),y=nums(b);for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]??0)!==(y[i]??0))return (x[i]??0)-(y[i]??0);return 0}
const same=s=>s.toLowerCase().replace(/[-_.]+/g,'-')
/** Whether a version is one of ">=1.26,<2.5". */
export const within=(v,spec='')=>spec.split(',').every(x=>{
  const m=/^\s*(===?|~=|!=|[<>]=?)\s*([^\s*]+?)(\.\*)?\s*$/.exec(x);if(!m)return true;const [,op,to,any]=m,d=more(v,to),line=(n=nums(to).length)=>nums(to).slice(0,n).every((y,i)=>y===(nums(v)[i]??0))
  return op==='>='?d>=0:op==='<='?d<=0:op==='>'?d>0:op==='<'?d<0:op==='!='?any?!line():d!==0:op==='~='?d>=0&&line(nums(to).length-1):any?line():d===0})
/** Whether a ready-made file runs on that Python: "numpy-2.2.6-cp313-cp313-win_amd64.whl". */
export function made(file,python,plat){
  const [py,abi,on]=file.replace(/\.whl$/,'').split('-').slice(-3),[major,minor]=nums(python),abis=(abi??'').split('.');if(!on||!on.split('.').some(x=>x==='any'||x===plat))return false
  return py.split('.').some(t=>{const m=/^(py|cp)(\d)(\d*)$/.exec(t);if(!m||+m[2]!==major)return false;const n=m[3]?+m[3]:undefined
    return m[1]==='py'?abis.includes('none')&&(n===undefined||n<=minor):n===minor&&(abis.includes('cp'+major+minor)||abis.includes('none'))||abis.includes('abi3')&&n<=minor})
}
// "numpy<2; python_version < '3.9'": whether that condition holds on Windows with this Python.
function holds(marker,python){
  if(!marker)return true;const says={python_version:nums(python).slice(0,2).join('.'),python_full_version:python,sys_platform:'win32',platform_system:'Windows',os_name:'nt',platform_python_implementation:'CPython',implementation_name:'cpython'}
  return marker.replace(/[()]/g,' ').split(/\bor\b/).some(a=>a.split(/\band\b/).every(x=>{const m=/^\s*(\w+)\s*([<>=!~]=?=?)\s*["']([^"']*)["']\s*$/.exec(x);if(!m||!Object.hasOwn(says,m[1]))return false;return m[1].includes('version')?within(says[m[1]],m[2]+m[3]):m[2]==='!='?says[m[1]]!==m[3]:says[m[1]]===m[3]}))
}
/** What a package asks of others: [{name, spec}]. */
export const asks=(list,python)=>(list??[]).flatMap(x=>{const m=/^\s*([\w.-]+)\s*(?:\[[^\]]*\])?\s*\(?([^;)]*)\)?\s*(?:;(.*))?$/.exec(x);return m&&holds(m[3]?.trim(),python)?[{name:same(m[1]),spec:m[2].trim()}]:[]})
/** The versions to use. want: {numpy:'2.2.6'}, kept where it can be. pythons: all versions of Python that get them. without: what nobody makes for them. */
export async function fitting(want,pythons,{json,plat='win_amd64'}){
  const names=Object.keys(want),can=new Map(),told=new Map(),without={}
  await Promise.all(names.map(async name=>{
    const {files=[]}=await json('https://pypi.org/simple/'+name+'/','application/vnd.pypi.simple.v1+json'),runs=new Map()
    for(const f of files){if(!f.filename.endsWith('.whl')||f.yanked)continue;const v=f.filename.split('-')[1];pythons.forEach((p,i)=>{if(made(f.filename,p,plat)&&within(p,f['requires-python']??''))runs.set(v,(runs.get(v)??new Set()).add(i))})}
    const all=[...runs].filter(([v,on])=>on.size===pythons.length&&(v===want[name]||/^\d+(\.\d+)*$/.test(v))).map(([v])=>v).sort((a,b)=>(b===want[name])-(a===want[name])||more(b,a))
    if(all.length)can.set(name,all);else without[name]=want[name]
  }))
  const pick=new Map([...can].map(([k,all])=>[k,all[0]]))
  const needs=async(k,v)=>{const id=k+' '+v;if(!told.has(id))told.set(id,(await json(`https://pypi.org/pypi/${k}/${v}/json`)).info?.requires_dist??[]);return pythons.flatMap(p=>asks(told.get(id),p)).filter(x=>x.name!==k&&can.has(x.name))}
  // They also have to get along: scipy, for one, only takes some versions of numpy.
  for(let round=0;round<40;round++){
    const rules=(await Promise.all([...pick].map(async([k,v])=>(await needs(k,v)).map(x=>({...x,by:k}))))).flat(),bad=rules.find(x=>!within(pick.get(x.name),x.spec));if(!bad)break
    const on=rules.filter(x=>x.name===bad.name),other=can.get(bad.name).find(v=>on.every(x=>within(v,x.spec)));if(other){pick.set(bad.name,other);continue}
    const all=can.get(bad.by),next=all[all.indexOf(pick.get(bad.by))+1];if(!next)break;pick.set(bad.by,next)
  }
  return {packs:Object.fromEntries(names.filter(k=>pick.has(k)).map(k=>[k,pick.get(k)])),without}
}
