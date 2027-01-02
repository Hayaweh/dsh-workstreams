// Draws the pictures of the README and the wiki from the made-up projects in sample.mjs.
//   node tools/pictures.mjs            all of them
//   node tools/pictures.mjs board lead only these
// Needs Microsoft Edge or Chrome, and React in the npx cache or in the folder REACT names. Nothing of this is part of the plugin.
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import * as sample from './sample.mjs'

const root=join(dirname(fileURLToPath(import.meta.url)),'..'),out=join(root,'docs','images'),work=mkdtempSync(join(tmpdir(),'ws-pictures-')),port=9417
const wait=ms=>new Promise(go=>setTimeout(go,ms))

// name: [data, path to the page, what of it, {width, height, light too}]
const tab=(v,name)=>v.press('.tabs button',name),view=(v,name)=>v.press('[role=tab],.views button,.segments button',name)
const pictures={
  board:[sample.board,()=>{},{height:960,width:1500,both:true}],
  plan:[sample.plans,v=>v.press('.tile','Plan the meals'),{height:1130}],
  milestone:[sample.board,v=>v.press('.tile','Shopping list for'),{from:'.crumbs',to:'.stages'}],
  review:[sample.board,async v=>{await v.press('.tile','Search the recipe');await v.ev("for(const e of document.querySelectorAll('.wsb *')){const c=getComputedStyle(e);if(/auto|scroll/.test(c.overflowY)&&e.scrollHeight>e.clientHeight+4&&e.clientHeight<600)e.style.maxHeight='none'}")},{from:'.crumbs',to:'^.task .views'}],
  answer:[sample.question,async v=>{await v.press('.tile','Search the recipe');await v.press('.optrow','A: make');await v.press('summary','Something else')},{alone:'.decide'}],
  gates:[sample.pairs,v=>v.press('.tile','Cooking mode'),{alone:'.gates'}],
  together:[sample.both,v=>v.press('.tile','Keep the recipe list'),{from:'.crumbs',to:'.steps'}],
  gaps:[sample.plans,v=>v.press('.tile','A page for printing'),{alone:'.gaps'}],
  lead:[sample.lead,v=>tab(v,'Lead'),{height:1010}],
  chat:[sample.lead,async v=>{await v.fill();await tab(v,'Lead');await view(v,'Chat')},{height:860}],
  direction:[sample.lead,async v=>{await v.fill();await tab(v,'Lead');await view(v,'Direction')},{height:860}],
  timeline:[sample.board,async v=>{await tab(v,'Timeline');await v.ev("[...document.querySelectorAll('button')].filter(x=>x.getAttribute('aria-expanded')==='false'&&(x.closest('.tlRow')||x.parentElement).textContent.includes('WEB-3'))[0]?.click()")},{from:'.tabs',to:'.legend'}],
  activity:[sample.history,v=>tab(v,'Activity'),{height:900,width:1700}],
  teams:[sample.board,v=>tab(v,'Teams'),{from:'.segments',to:'.grid:has(.preset)'}],
  jobs:[sample.board,async v=>{await tab(v,'Teams');await view(v,'Jobs')},{from:'.segments',height:900}],
  statistics:[sample.history,async v=>{await tab(v,'Teams');await view(v,'Role statistics')},{from:'.segments',to:'.roles'}],
  quota:[sample.board,v=>tab(v,'Quota'),{from:'.paces',to:'.paces>*:nth-child(2)'}],
  credits:[sample.board,v=>tab(v,'Quota'),{from:'.paces>*:nth-child(3)',to:'.paces>*:nth-child(3)',width:900}],
  fits:[sample.board,v=>tab(v,'Quota'),{from:'.fitting',to:'.fitting'}],
  rework:[sample.board,async v=>{await tab(v,'Costs');await v.press('button','Efficiency');await wait(1200);await v.ev("document.querySelectorAll('.pin').forEach(x=>x.disabled=false)")},{from:'.spread',to:'.spread>section:first-child',height:2300}],
  efficiency:[sample.board,async v=>{await tab(v,'Costs');await v.press('button','Efficiency');await wait(1200)},{height:1400}],
  tools:[sample.computers,v=>tab(v,'Machines'),{from:'.kHead',to:'.kit',width:1240,height:2400}],
  machines:[sample.computers,v=>tab(v,'Machines'),{height:1060,width:1400}],
  projects:[sample.board,v=>tab(v,'Projects'),{height:900}],
  automation:[sample.board,async v=>{await tab(v,'Projects');await v.press('button','Project settings');await v.press('[role=tab]','Unattended work')},{alone:'.own .part .group'}],
  audit:[sample.audit.board,v=>tab(v,'Audit'),{height:1000}],
  settings:[sample.board,v=>tab(v,'Settings'),{height:1000}],
  discord:[sample.board,async v=>{await tab(v,'Settings');await v.press('[role=tab]','Discord')},{height:1000}]
}

const answers={audit:sample.audit.view,paces:sample.paces,leadTalk:sample.talk,branches:[],efficiency:sample.efficiency,models:sample.models,testing:sample.tests,supply:{source:'tool',unmetered:false,providers:['anthropic','openai'],sound:{known:true,tool:'video_read'},able:sample.able},updates:{version:'1',auto:{on:false},heads:['main']},
  discord:{token:true,bot:'Workstreams bot',hush:'details',attention:'1',progress:'',projects:{},people:[{id:'5',name:'Robin',reply:true,decide:true,tag:true}],channels:[{id:'1',name:'#needs-you'},{id:'2',name:'#progress'}],problem:'',report:{}}}
const labels=Object.fromEntries('board,lead,timeline,activity,teams,quota,costs,machines,audit,settings'.split(',').map(k=>[k,k[0].toUpperCase()+k.slice(1)]));Object.assign(labels,{panel:'Workstreams',project:'Projects',open:'Open session',browse:'Browse…'})

function react(){
  const find=(dir,depth)=>{let list=[];try{list=readdirSync(dir,{withFileTypes:true})}catch{ /* Not there. */ }
    for(const x of list)if(x.isDirectory()){const at=join(dir,x.name);if(x.name==='react-dom'&&existsSync(join(at,'cjs','react-dom-client.development.js')))return at;const hit=depth&&find(at,depth-1);if(hit)return hit}}
  const dom=find(process.env.REACT||join(process.env.LOCALAPPDATA||join(process.env.HOME||'','.npm'),process.env.LOCALAPPDATA?'npm-cache/_npx':'_npx'),6)
  if(!dom)throw Error('No React found. Run "npx react-devtools" once, or set REACT to a node_modules folder that has react-dom 19.')
  const near=(name,from)=>dirname(createRequire(import.meta.url).resolve(name+'/package.json',{paths:[from]})),re=near('react',dom),sc=near('scheduler',dom)
  return Object.entries({react:re+'/cjs/react.development.js','react-dom':dom+'/cjs/react-dom.development.js','react-dom/client':dom+'/cjs/react-dom-client.development.js',scheduler:sc+'/cjs/scheduler.development.js'})
}
const mods=react(),safe=s=>s.replace(/<\/script/g,'<\\/script'),json=v=>JSON.stringify(v).replace(/</g,'\\u003c'),client=safe(readFileSync(join(root,'src/client.js'),'utf8'))
function page(name,data,light){
  const c=light?['#d9dce2','#fff','#f7f8fa','#111','light','#5c6470']:['#33363b','#1f2125','#17181a','#eee','dark','#a3a9b3'],file=join(work,name+(light?'-light':'')+'.html')
  writeFileSync(file,`<!doctype html><meta charset=utf8><style>:root{--dsw-alias-label-secondary:${c[5]}}body{margin:0;font-family:Segoe UI,sans-serif;--dsw-alias-border-l1:${c[0]};--dsw-alias-bg-layer-1:${c[1]};--dsw-alias-bg-base:${c[2]};--dsw-alias-label-primary:${c[3]};background:${c[2]};color:${c[3]};height:100vh;color-scheme:${c[4]}}#r{height:100%}*{transition:none!important;animation:none!important}*::-webkit-scrollbar{display:none}</style><div id=r></div><script>
window.process={env:{NODE_ENV:'development'}};const M={${mods.map(([k,f])=>JSON.stringify(k)+':function(module,exports,require){'+safe(readFileSync(f,'utf8'))+'\n}').join(',')}},C={};function req(k){if(!C[k]){C[k]={exports:{}};M[k](C[k],C[k].exports,req)}return C[k].exports}
const DATA=${json(data)},A=${json(answers)},L=${json(labels)};let Page;window.fetch=async(u,q)=>({ok:true,json:async()=>{const op=JSON.parse(q?.body||'{}').op;return Object.hasOwn(A,op)?A[op]:DATA}})
window.__ModuleLoader__={load:m=>m.factory(req).apply({locale:{bind:()=>k=>L[k]||k,register(){}},effect(f){f()},slots:{inject:(k,f)=>f(),register:(o,c)=>{if(o.name==='main')Page=c}},uiWorkspace:{openSession(){}}})}
</script><script>${client}</script><script>req('react-dom/client').createRoot(document.getElementById('r')).render(req('react').createElement(Page))</script>`)
  return pathToFileURL(file).href
}

const browser=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(x=>x&&existsSync(x))
if(!browser)throw Error('Set BROWSER_PATH to Edge or Chrome')
const app=spawn(browser,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+join(work,'profile'),'--hide-scrollbars','--no-first-run','--disable-extensions','about:blank'],{stdio:'ignore'})
async function open(url,width){
  let t;for(let i=0;i<60&&!t;i++){try{t=await (await fetch(`http://127.0.0.1:${port}/json/new?${url}`,{method:'PUT'})).json()}catch{await wait(200)}}
  const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(go=>ws.onopen=go);let n=0;const on=new Map();ws.onmessage=e=>{const x=JSON.parse(e.data);on.get(x.id)?.(x);on.delete(x.id)}
  const say=(method,params={})=>new Promise(go=>{on.set(++n,go);ws.send(JSON.stringify({id:n,method,params}))})
  const ev=async expression=>{const r=await say('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.error||r.result.exceptionDetails)throw Error(JSON.stringify(r).slice(0,400));return r.result.result.value}
  const size=height=>say('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1.6,mobile:false})
  const press=async(where,text)=>{let hit=false;for(let i=0;i<30&&!hit;i++){if(i)await wait(150);hit=await ev(`(()=>{const x=[...document.querySelectorAll(${JSON.stringify(where)})].find(x=>x.textContent.includes(${JSON.stringify(text)}));x?.click();return !!x})()`)}if(!hit)throw Error(`"${text}" is not on the page`);await wait(500)}
  // The page fills the window, as it does in DSH, so that a chat scrolls inside its box.
  const fill=()=>ev("document.head.insertAdjacentHTML('beforeend','<style>html,body{height:100%;overflow:hidden}body>*{height:100%}</style>')")
  // alone: only this element, without what is beside it.
  const shot=async(name,{from,to,alone,height=2600})=>{
    await size(height);await wait(500);const b=await ev(`(()=>{const at=s=>[...document.querySelectorAll(s)].at(-1)?.getBoundingClientRect(),a=${from?`document.querySelector(${JSON.stringify(from)})?.getBoundingClientRect().top`:'0'},z=${to?`at(${JSON.stringify(to.replace('^',''))})?.${to[0]==='^'?'top-28':'bottom'}`:height};const e=${alone?`document.querySelector(${JSON.stringify(alone)})?.getBoundingClientRect()`:'null'};return e?[e.top,e.bottom,e.left,e.right]:[a,z]})()`)
    if(typeof b[0]!=='number'||typeof b[1]!=='number')throw Error('nothing to show')
    const y=Math.max(0,b[0]-(from||alone?14:-6)),end=Math.min(height,b[1]+(to||alone?14:0)),x=alone?b[2]-14:16,wide=alone?b[3]-b[2]+28:width-32
    // The whole window is taken and cut here: a clip can come back with a part of the page repeated.
    const all=await say('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}),
      cut=await ev(`(async()=>{const i=new Image();i.src='data:image/png;base64,${all.result.data}';await i.decode();const k=i.width/innerWidth,c=document.createElement('canvas');c.width=${wide}*k;c.height=${end-y}*k;c.getContext('2d').drawImage(i,${x}*k,${y}*k,c.width,c.height,0,0,c.width,c.height);return c.toDataURL('image/webp',.88).split(',')[1]})()`)
    writeFileSync(join(out,name+'.webp'),Buffer.from(cut,'base64'));console.log('ok  ',name,Math.round(cut.length*.75/1024)+' KB')
  }
  await size(1200);for(let i=0;i<50&&!await ev("document.querySelectorAll('.tabs button').length");i++)await wait(100)
  return {ev,press,fill,shot,close:()=>{ws.close();return fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(()=>{})}}
}
mkdirSync(out,{recursive:true});const asked=process.argv.slice(2);let bad=0
for(const x of asked)if(!pictures[x]){console.log('No picture named',x);bad++}
for(const [name,[data,go,how]] of Object.entries(pictures))if(!asked.length||asked.includes(name))for(const light of how.both?[false,true]:[false]){
  let v;try{v=await open(page(name,data,light),how.width||1240);await go(v);await v.shot(name+(light?'-light':''),how)}catch(e){bad++;console.log('FAIL',name,e.message)}finally{await v?.close()}
}
app.kill();await wait(600);try{rmSync(work,{recursive:true,force:true})}catch{ /* The browser lets go of it later. */ }
process.exit(bad?1:0)
