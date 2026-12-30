// The wiki is written in docs/wiki, next to the code it describes, and published from there.
//   node tools/wiki.mjs           checks links, pictures and settings
//   node tools/wiki.mjs publish   checks, then pushes the pages to the wiki of this repository on GitHub
// The pictures come from the branch main, so push that first.
import {existsSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=join(dirname(fileURLToPath(import.meta.url)),'..'),from=join(root,'docs','wiki'),repo='Hayaweh/dsh-workstreams'
const pages=()=>Object.fromEntries(readdirSync(from).filter(x=>x.endsWith('.md')).map(x=>[x,readFileSync(join(from,x),'utf8').replaceAll('\r','')]))
// As GitHub makes them: lower case, no punctuation, a dash for each space.
const anchors=text=>[...text.replace(/```[^]*?```/g,'').matchAll(/^#+ (.+)$/gm)].map(m=>m[1].replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').toLowerCase().replace(/[^\p{L}\p{N}\- ]/gu,'').trim().replace(/ /g,'-'))
const links=text=>[...text.replace(/```[^]*?```/g,'').matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g)].map(m=>({picture:!!m[1],label:m[2],to:m[3]}))
// Names of settings and switches on the page.
const names=()=>{const s=readFileSync(join(root,'src/client.js'),'utf8'),auto=s.slice(s.indexOf('const alone='),s.indexOf('const automatic='))
  return [...new Set([...s.matchAll(/(?:setting|flip)\((?:'\w+',)?(?:[^'(]{0,40}\?'[^']*':)?'([A-Z][^']+)'/g),...auto.matchAll(/\['\w+','([^']+)'/g)].map(m=>m[1].replace(/ \(.*/,'').trim()))]}
export function check(){
  const all=pages(),bad=[],side=new Set(links(all['_Sidebar.md']).map(x=>x.to)),drawn=new Set(readdirSync(join(root,'docs','images'))),used=new Set()
  for(const [name,text] of Object.entries(all)){
    if(name[0]!=='_'&&!side.has(name))bad.push(name+' is not in the sidebar')
    for(const {picture,label,to} of links(text)){
      if(picture){const file=to.replace('../images/','');used.add(file);if(!to.startsWith('../images/')||!drawn.has(file))bad.push(`${name}: no picture ${to}`);if(label.length<15)bad.push(`${name}: say what ${to} shows`);continue}
      if(/^https:/.test(to))continue
      const [page,part]=to.split('#'),there=page||name
      if(!all[there])bad.push(`${name}: no page ${to}`)
      else if(part&&!anchors(all[there]).includes(part))bad.push(`${name}: no heading ${to}`)
    }
  }
  const text=Object.values(all).join('\n');for(const x of names())if(!text.toLowerCase().includes(x.toLowerCase()))bad.push('Not in the wiki: '+x)
  return {bad,pages:Object.keys(all).length,names:names(),used}
}
// The wiki has no folders and no endings, and takes its pictures from the repository.
export const published=text=>text.replace(/\]\(\.\.\/images\//g,`](https://raw.githubusercontent.com/${repo}/main/docs/images/`).replace(/\]\(([\w-]+)\.md(#[^)]*)?\)/g,(_,page,part='')=>`](${page}${part})`)

function publish(){
  const at=mkdtempSync(join(tmpdir(),'ws-wiki-')),git=(...a)=>execFileSync('git',a,{cwd:at,encoding:'utf8',stdio:['ignore','pipe','inherit'],env:{...process.env,GIT_TERMINAL_PROMPT:'0'}}).trim()
  try{
    git('clone','-q',`https://github.com/${repo}.wiki.git`,'.');for(const x of readdirSync(at))if(x.endsWith('.md'))rmSync(join(at,x))
    for(const [name,text] of Object.entries(pages()))writeFileSync(join(at,name),published(text))
    git('add','-A');if(!git('status','--porcelain'))return console.log('The wiki is up to date')
    const version=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version,who=x=>execFileSync('git',['log','-1','--format='+x],{cwd:root,encoding:'utf8'}).trim()
    git('-c','user.name='+who('%an'),'-c','user.email='+who('%ae'),'commit','-qm','Workstreams '+version);git('push','-q','origin','HEAD');console.log('Published for '+version+': '+git('log','-1','--format=%h'))
  }finally{if(existsSync(at))rmSync(at,{recursive:true,force:true,maxRetries:3})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const x=check();for(const b of x.bad)console.log(b);console.log(`${x.pages} pages, ${x.names.length} settings, ${x.bad.length} problems`)
  if(x.bad.length)process.exit(1);if(process.argv[2]==='publish')publish()
}