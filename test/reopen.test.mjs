// The page is opened again after the plugin was taken down and came back, but only for somebody who was on it.
import assert from 'node:assert/strict'
let seen=true,listeners=[],panels=[],mounts=[],plugin
global.document={querySelector:()=>seen?{getClientRects:()=>[1]}:null,addEventListener:(n,f)=>listeners.push([n,f]),removeEventListener:(n,f)=>{listeners=listeners.filter(x=>x[0]!==n||x[1]!==f)}}
global.fetch=async()=>new Promise(()=>{})
const react={createElement:()=>null,Component:class{},useState:x=>[x,()=>{}],useEffect(){},useRef:()=>({}),useMemo:f=>f()}
global.window={innerHeight:900,__ModuleLoader__:{load:x=>{plugin=x.factory(()=>react)}}};await import('../src/client.js')
const kept=window.dshWorkstreams,start=()=>{const undo=[];plugin.apply({locale:{bind:()=>k=>k,register:()=>()=>{}},effect:f=>{undo.push(f())},get:()=>({selectPanel:id=>panels.push(id)}),slots:{inject(){},register(){}},uiWorkspace:{}});mounts=undo},stop=()=>{for(const f of mounts)f?.()}
const back=async()=>{panels=[];start();await new Promise(r=>setTimeout(r,250));return panels.length},press=(n,at=0)=>{const was=Date.now;if(at)Date.now=()=>was()+at;for(const [x,f] of [...listeners])if(x===n)f({type:n,target:null});Date.now=was}
assert.equal(await back(),0,'not at the first start');stop();assert.equal(await back(),1,'the page was open');assert.ok(!kept.has('reopen')&&!kept.has('unwait'))
seen=false;stop();assert.equal(await back(),0,'somewhere else in DSH')
kept.set('left',Date.now());stop();assert.equal(await back(),1,'DSH had removed the page a moment before');kept.delete('left')
seen=true;stop();press('pointerdown');assert.equal(await back(),1,'a click that was meant for the page');stop();press('pointerdown',2000);assert.equal(await back(),0,'went on elsewhere');stop();press('keydown');assert.equal(await back(),0,'typed elsewhere')
stop();mounts=[];kept.get('unwait')?.();assert.equal(listeners.length,0);console.log('PASS the page comes back after a reload of the plugin');process.exit(0)
