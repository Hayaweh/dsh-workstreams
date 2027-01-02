window.__ModuleLoader__.load({id:'@local/dsh-workstreams',factory:require=>{
  const R=require('react'),h=R.createElement,S=R.useState,E=R.useEffect,id='local-workstreams'
  // DSH removes this page when another one is opened. What the owner was doing is kept in the window's memory, never on disk.
  const kept=window.dshWorkstreams??=new Map()
  // Like useState, but survives leaving the page. A value is dropped when what it started from has changed meanwhile.
  // Confirmations and secrets use S on purpose, so they reset.
  function K(key,init){
    const first=typeof init==='function'?init:()=>init,base=()=>JSON.stringify(first())
    const [v,set]=S(()=>{const k=kept.get(key);if(k&&k.base===base())return k.v;kept.delete(key);return first()})
    return [v,n=>{const b=base();if(JSON.stringify(n)===b)kept.delete(key);else kept.set(key,{v:n,base:b});set(()=>n)}]
  }
  // DSH removes a page that fails until it is loaded again, so one mistake would leave nothing but an empty screen. This keeps a failure in
  // the part it happened in, says what it was, and offers another try. at: where the owner is; going elsewhere tries again too.
  const Guard=R.Component&&class extends R.Component{
    constructor(props){super(props);this.state={bad:null,at:props.at}}
    static getDerivedStateFromError(bad){return {bad}}
    static getDerivedStateFromProps(props,state){return state.at===props.at?null:{bad:null,at:props.at}}
    render(){
      const {bad}=this.state;if(!bad)return this.props.children
      // What the page had loaded can be the cause, so it is loaded again. What was typed stays.
      const again=()=>{for(const k of ['board','models','paces','usage','testing','timeline done','supply'])kept.delete(k);this.setState({bad:null})}
      const card=h('section',{role:'alert'},h('h2',null,this.props.whole?'Workstreams could not be shown':'This part could not be shown'),h('p',null,'Your work goes on, only this page has a problem. Try again first. If it comes back, report the lines below.'),
        h('pre',{style:{whiteSpace:'pre-wrap',userSelect:'all',maxHeight:240,overflow:'auto'}},String(bad?.stack||bad).split('\n').slice(0,6).join('\n')),h('button',{className:'primary',onClick:again},'Try again'))
      return this.props.whole?h('div',{className:'wsb'},h('style',null,sheet()),h('div',{className:'wsBody'},h('article',null,card))):card
    }
  }
  const safely=(name,el,at=name)=>Guard?h(Guard,{key:'guard '+name,at,whole:name==='page'},el):el
  // What was worked out from an objective, or from a whole list, is kept with it. The page never changes them: news brings new ones
  // for what changed and leaves the others as they are (joinBoard). on: what else the result depends on.
  const notes=new WeakMap(),noted=(x,name,make,on='')=>{let had=notes.get(x);if(!had)notes.set(x,had={});const old=had[name];if(old&&old.on===on)return old.v;const v=make();had[name]={v,on};return v}
  // Long work in pieces of a few milliseconds, so that the page never stands still for it.
  function inPieces(job,then,wait=60){
    if(typeof requestAnimationFrame==='undefined'){for(const _ of job);then?.();return()=>{}}
    let timer=setTimeout(go,wait);return()=>{clearTimeout(timer);timer=0}
    function go(){const till=performance.now()+4;do if(job.next().done)return then?.();while(performance.now()<till);if(timer)timer=setTimeout(go)}
  }
  // A large redraw in slices, so a click or a key in between is never held up.
  const calmly=f=>R.startTransition?R.startTransition(f):f(),lagging=v=>R.useDeferredValue?R.useDeferredValue(v):v
  // Every collapsible section with a name that stays the same between visits.
  function sections(root){
    const seen=new Map(),names=new Map()
    for(const x of root.querySelectorAll('details:not(.menu)')){
      const s=x.querySelector(':scope>summary'),walk=s&&document.createTreeWalker(s,4);let label=''
      while(walk&&!label&&walk.nextNode())label=walk.currentNode.data.trim()
      const up=x.parentElement.closest('details,[data-keep]'),name=(up?.tagName==='DETAILS'?names.get(up):up?.dataset.keep)+'>'+label,n=seen.get(name)||0
      seen.set(name,n+1);names.set(x,name+'#'+n)
    }
    return names
  }
  const unfold=root=>{for(const [x,name] of sections(root)){const open=kept.get('open '+name);if(open!==undefined&&x.open!==open)x.open=open}}
  // Only what is near the screen is drawn, so a list costs the same at any length. The space of the rest is left free.
  // Each item has a key. size: the usual height of one, until it has been on the screen.
  const lookers=new Set()
  function Rolls({id,items,draw,size}){
    const L=R.useLayoutEffect||E,[,again]=S(0),[me]=S(()=>kept.get('rolls '+id)??{high:new Map(),top:0,room:0})
    // The items at most this far from the screen, and the height of what is above and below them.
    const near=far=>{
      const room=me.room||window.innerHeight;if(!room)return [0,items.length,0,0]
      let at=0,a=0,b=0,above=0,below=0;for(let i=0;i<items.length;i++){const n=me.high.get(items[i].key)??items[i].size??size;if(at+n>me.top-far&&at<me.top+room+far){if(!b){a=i;above=at}b=i+1;below=at+n}at+=n}
      return [a,b,above,at-below]
    }
    // The first picture has what is on the screen, the next one some more around it. So a new page or another search is there at once.
    let [from,to,above,below]=near(me.far??=20);if(me.far>20&&me.keys){const had=new Set(me.keys);let news=0;for(let i=from;i<to;i++)if(!had.has(items[i].key))news++;if(news>12&&news>(to-from)/2){me.far=20;[from,to,above,below]=near(20)}}
    const drawn=items.slice(from,to);me.near=near;if(me.draw!==draw){me.draw=draw;me.made=new Map()}
    L(()=>{
      const el=me.el,top=el?.closest('.wsBody');if(!top)return
      const learn=()=>{const all=[...el.children],keys=me.keys;if(all.length!==keys.length+2)return;const y=all.map(x=>x.getBoundingClientRect().top);keys.forEach((k,i)=>me.high.set(k,y[i+2]-y[i+1]))}
      const look=()=>{const a=el.getBoundingClientRect();if(!a.width)return;const b=top.getBoundingClientRect();me.top=b.top-a.top;me.room=b.height;const [x,y]=me.near(me.far>20?150:0);if(y&&(x<me.from||y>me.to))again(n=>n+1)}
      const both=()=>{if(el.getBoundingClientRect().width)learn();look()},seen=me.seen=new ResizeObserver(both);for(const x of [top,el.closest('article'),el])if(x)seen.observe(x)
      kept.set('rolls '+id,me);lookers.add(both);top.addEventListener('scroll',look,{passive:true})
      return()=>{seen.disconnect();lookers.delete(both);top.removeEventListener('scroll',look);clearTimeout(me.more);me.more=me.draw=me.made=me.near=me.seen=me.keys=undefined;me.far=20}
    },[])
    L(()=>{
      me.from=from;me.to=to;me.keys=drawn.map(x=>x.key);if(!me.seen)return;for(const x of me.el.children)me.seen.observe(x)
      if(me.far===20)me.more??=setTimeout(()=>{me.more=undefined;me.far=500;again(n=>n+1)},90)
    })
    L(()=>{const top=me.el?.closest('.wsBody');if(top)unfold(top)},[from,to])
    const space=(key,height)=>h('div',{key,'aria-hidden':true,style:{height,overflowAnchor:'none'}})
    return h('div',{className:'rolls',ref:el=>{me.el=el}},space(' above',above),...drawn.map(x=>{let y=me.made.get(x);if(!y)me.made.set(x,y=draw(x));return y}),space(' below',below))
  }
  // The part of the page below the menu, which scrolls by itself. The wheel and the keys work from the menu too.
  let root,spot
  const steer=e=>{
    const el=root,box=e.currentTarget;if(!el)return
    if(e.type==='wheel'){if(!e.ctrlKey&&box.scrollHeight<=box.clientHeight)el.scrollBy(0,e.deltaMode?e.deltaY*40:e.deltaY);return}
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return
    const page=el.clientHeight*.9,by={PageDown:page,PageUp:-page,ArrowDown:60,ArrowUp:-60,Home:-1e7,End:1e7}[e.key]
    if(by){e.preventDefault();el.scrollBy(0,by)}
  }
  const tops=new Map()
  // Runs before the first paint, so returning does not flicker.
  function useReturn(ready,place){
    const L=R.useLayoutEffect||E;spot=place
    L(()=>{
      const el=root;if(!el)return
      const toggled=e=>{if(e.target.tagName==='DETAILS'&&!e.target.classList.contains('menu')&&el.contains(e.target))kept.set('open '+sections(el).get(e.target),e.target.open)}
      el.addEventListener('toggle',toggled,true);return()=>el.removeEventListener('toggle',toggled,true)
    },[])
    L(()=>{if(root)unfold(root)},[ready,place])
    L(()=>{if(root)root.scrollTop=place.endsWith(',')&&tops.get(place)||0;for(const look of lookers)look()},[place])
    L(()=>{
      const el=root;if(!el||!ready)return
      const last=kept.get('scroll');let goal=last?.place===place?last.top:0,tries=0
      const scrolled=()=>{tops.set(spot,el.scrollTop);if(!goal)kept.set('scroll',{place:spot,top:el.scrollTop})},stop=()=>{goal=0}
      // Some parts load a moment later, so try again until the page is long enough.
      const go=()=>{if(!goal)return;el.scrollTop=goal;if(Math.abs(el.scrollTop-goal)<2||++tries>30)goal=0}
      go();const timer=setInterval(go,100),inputs=['wheel','pointerdown','keydown']
      el.addEventListener('scroll',scrolled);for(const k of inputs)el.addEventListener(k,stop)
      return()=>{scrolled();clearInterval(timer);el.removeEventListener('scroll',scrolled);for(const k of inputs)el.removeEventListener(k,stop)}
    },[ready])
  }
  const css=`.wsb{height:100%;overflow:hidden;display:flex;flex-direction:column;flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55;box-sizing:border-box}
  .wsb article{max-width:1120px;margin:auto}.wsb header,.wsb .row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.wsb header{justify-content:space-between}.wsb h1{font-size:26px;font-weight:650;letter-spacing:-.7px}.wsb h2{font-size:16px;font-weight:600;margin:0 0 8px}
  .wsb section,.wsb details{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:16px;margin:12px 0;overflow-wrap:anywhere}.wsb .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:16px}.wsb .rail{display:grid;grid-template-columns:minmax(180px,26%) minmax(0,1fr);gap:22px}@media(max-width:820px){.wsb .rail{display:block}}
  .wsb input,.wsb textarea,.wsb select,.wsb button{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;padding:8px 11px;background:var(--dsw-alias-bg-layer-1);color:inherit;max-width:100%;font:inherit;margin:4px 0;box-sizing:border-box}.wsb textarea,.wsb input{display:block;width:100%}.wsb textarea{resize:vertical;min-height:84px}.wsb button,.wsb summary{cursor:pointer}.wsb button:hover,.wsb .on{background:var(--dsw-alias-fill-hover)}.wsb .on{border-color:currentColor}.wsb .primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);font-weight:600}.wsb small,.wsb aside{color:var(--dsw-alias-label-secondary)}.wsb .pill{font-size:12px;border-radius:20px;padding:4px 10px;background:var(--dsw-alias-fill-hover)}.wsb .nav{width:100%;text-align:left;overflow-wrap:anywhere}.wsb pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;max-height:350px;overflow:auto}.wsb button:disabled{opacity:.5;cursor:default}.wsb progress{width:100%;height:7px}.wsb [role=alert]{padding:12px;border-left:3px solid currentColor}`
  const dashboardCSS=`.wsb{--edge:var(--dsw-alias-border-l1);--quiet:var(--dsw-alias-label-secondary);--wash:var(--dsw-alias-fill-hover);container-type:inline-size}
  .wsb article{max-width:1380px}.wsb header{margin-bottom:16px}.wsb h1{margin:0}.wsb .tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--edge);padding-bottom:10px;margin-bottom:16px}.wsb .tabs button{border:0;background:transparent}.wsb .tabs button:hover,.wsb .tabs button.on{background:var(--wash);font-weight:600}
  .wsb .lanes,.wsb .metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:16px 0}.wsb .metric,.wsb .lane{min-width:0;padding:14px;border:1px solid var(--edge);border-radius:14px}.wsb .metric b{display:block;font-size:26px;font-variant-numeric:tabular-nums}.wsb .lane{background:color-mix(in srgb,var(--tone) 5%,transparent);padding:11px;min-height:160px}.wsb .lane h2{font-size:14px}.wsb .dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--tone);margin-right:7px}.wsb .tile{display:grid;gap:5px;width:100%;text-align:left;overflow-wrap:anywhere;white-space:normal;padding:13px;border-radius:12px}.wsb .tile strong{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.wsb .tile:hover{border-color:var(--tone,currentColor)}.wsb .tile progress{accent-color:var(--tone,#349f8b)}
  .wsb .line{display:flex;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--edge);padding:12px 0;overflow-wrap:anywhere}.wsb .line>div:first-child{flex:1 1 200px;min-width:0}.wsb .line small{display:block}.wsb .attention{border-left:3px solid #d89433;padding-left:14px}.wsb .empty{color:var(--quiet);padding:16px 2px;font-size:13px}.wsb .chain{border-left:2px solid var(--edge);margin:14px 0 18px 12px;padding-left:18px}.wsb .chain section{position:relative;margin:8px 0}.wsb .chain section:before{content:'';position:absolute;left:-25px;top:21px;width:11px;height:11px;border-radius:50%;background:var(--tone,#8491a7)}.wsb .chain h2{font-size:14px}.wsb .grid>*{min-width:0}.wsb .rail>*{min-width:0}.wsb .rail{align-items:start}.wsb .stats{font-variant-numeric:tabular-nums;color:var(--quiet);font-size:12px}
  @container(max-width:900px){.wsb .lanes,.wsb .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.wsb .rail{display:flex;flex-direction:column-reverse}.wsb .rail>*{width:100%}}@container(max-width:500px){.wsb .lanes{grid-template-columns:1fr}.wsb .lane{min-height:0}}`
  const polish=`
  .wsb{--pad:clamp(16px,3vw,40px);--gap:18px;--surface:var(--dsw-alias-bg-layer-1);--soft:color-mix(in srgb,currentColor 4%,transparent)}
  .wsb article{max-width:1260px}.wsb header{margin-bottom:20px}.wsb h1{letter-spacing:-1px;font-size:28px}.wsb small{font-size:12px}.wsb button{transition:background-color .15s,border-color .15s,box-shadow .15s}.wsb button:focus-visible{outline:2px solid #568ee9;outline-offset:3px}.wsb .primary:hover{background:var(--dsw-alias-label-primary);opacity:.84}
  .wsb .tabs{gap:16px;padding:0;margin-bottom:20px}.wsb .tabs button{border-radius:0;margin:0;padding:9px 3px;color:var(--quiet);border-bottom:2px solid transparent;font-size:13px;font-weight:550}.wsb .tabs button.on,.wsb .tabs button:hover{background:none;color:inherit;border-color:#6292ef}
  .wsb .metrics{grid-template-columns:repeat(5,minmax(0,1fr));gap:0;border:1px solid var(--edge);border-radius:14px;padding:14px 0;margin:15px 0 24px}.wsb .metric{display:flex;align-items:center;gap:10px;padding:0 16px;border:0;border-radius:0;font-size:13px}.wsb .metric+.metric{border-left:1px solid var(--edge)}.wsb .metric b{margin-left:auto;font-size:21px;font-weight:600}.wsb .symbol{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:10px;color:color-mix(in srgb,var(--tone) 77%,var(--dsw-alias-label-primary));background:color-mix(in srgb,var(--tone) 13%,transparent)}
  .wsb .heading{display:flex;align-items:center;gap:9px;font-size:16px;margin:22px 0 10px;letter-spacing:-.3px}.wsb .count{font-size:12px;font-weight:500;line-height:20px;padding:0 7px;border-radius:7px;background:var(--soft);font-variant-numeric:tabular-nums}
  .wsb .cover{position:relative;display:grid;gap:4px;padding:20px;background:linear-gradient(112deg,color-mix(in srgb,var(--tone) 5%,transparent),color-mix(in srgb,var(--tone) 17%,transparent))}.wsb .contour{position:absolute;right:0;top:0;width:48%;height:100%;mask-image:linear-gradient(to right,transparent,#000 65%);pointer-events:none}.wsb .cover strong{font-size:19px;letter-spacing:-.55px;max-width:76%}.wsb .cover small{max-width:80%;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}.wsb .cover>*{position:relative}.wsb .cover svg.contour{position:absolute}.wsb .foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:13px 20px;font-size:13px}.wsb .foot b{font-weight:550}.wsb progress{appearance:none;border:0;background:var(--soft)}.wsb progress::-webkit-progress-bar{background:transparent}.wsb progress::-webkit-progress-value{background:var(--tone,#24ae8b);border-radius:6px}
  .wsb .lanes{margin-top:0}.wsb .lane{padding:12px;border:0;background:var(--soft);min-height:0}.wsb .lane h2{display:flex;align-items:center;font-size:13px;margin:2px 2px 12px}.wsb .lane .count{margin-left:auto}.wsb .lane .empty{display:grid;justify-items:center;gap:9px;text-align:center;padding:22px 8px;border:1px dashed var(--edge);border-radius:10px;font-size:12px}.wsb .lane .tile{box-shadow:0 1px 3px #00000008}.wsb .line:hover{background:var(--soft)}.wsb .line{padding:12px 8px}.wsb summary{font-weight:550}.wsb .rail summary{line-height:1.75}.wsb .rail pre{background:var(--soft);padding:14px;border-radius:10px;font-size:13px}
  @container(max-width:900px){.wsb .metrics{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:12px}.wsb .metric:nth-child(4){border:0}}@container(max-width:540px){.wsb .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.wsb .metric:nth-child(4){border-left:1px solid var(--edge)}.wsb .metric:nth-child(odd){border-left:0}}@container(max-width:540px){.wsb .metric{padding:0 9px;font-size:12px}.wsb .metric .symbol{display:none}.wsb .tabs{gap:8px}.wsb .tabs button{font-size:12px}.wsb .cover{padding:16px}.wsb .foot{padding:12px 16px}}`
  // Columns with one meaning each, as far as the window is wide enough. The smallest layout is the default.
  const wideCSS=`
  .wsb .wsTop,.wsb .wsBody{overflow:auto;scrollbar-gutter:stable;container-type:inline-size;box-sizing:border-box}.wsb .wsTop{flex:none;max-height:60%;padding:var(--gap) var(--pad) 0}.wsb .wsBody{flex:1;min-height:0;padding:var(--gap) var(--pad) var(--pad)}.wsb .wsTop>div{max-width:2600px;margin:auto}
  .wsb article{max-width:2600px}.wsb :is(aside,.goal,.prose>p,.prose>ul){max-width:95ch}
  
  .wsb .decide{border-color:color-mix(in srgb,#db982f 60%,transparent);background:color-mix(in srgb,#db982f 6%,transparent)}.wsb .decide .question{font-size:15px;line-height:1.6;margin:0 0 12px}.wsb .decide textarea{min-height:92px}.wsb .unlisted{display:grid;gap:10px;justify-items:start;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:16px 18px;margin-bottom:14px}.wsb .partOf{display:grid;min-width:0}.wsb .partOf>.goalsOf{border:0;background:none;box-shadow:none;margin:0;padding:0 14px 8px 106px;border-radius:0}.wsb .partOf>.goalsOf>summary{padding:0 0 4px;margin:0;font-size:13px;font-weight:400;opacity:.8}.wsb .partOf>.goalsOf[open]{padding-bottom:16px}.wsb .goalList{margin:0;padding-left:24px;display:grid;gap:7px;line-height:1.5}.wsb .goalList .howTo{display:block;margin-top:2px;opacity:.75;overflow-wrap:anywhere}.wsb .goalList li::marker{color:#24ae8b;font-weight:600}.wsb .gates{display:grid;gap:16px;margin-bottom:16px}.wsb .gate{padding:0 0 0 14px;border-left:2px solid var(--edge)}.wsb .gate .chips{display:flex;gap:9px;margin:0 0 6px;align-items:center}.wsb .gate>small{display:block;margin-top:6px}.wsb .gatePick{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:12px 0;font-size:13px;color:var(--quiet)}.wsb .gatePick button{margin:0;min-width:32px;padding:3px 9px}.wsb .gatePick button.on{border-color:#24ae8b;color:#24ae8b;background:color-mix(in srgb,#24ae8b 14%,transparent)}.wsb .screens{display:grid;gap:12px;justify-items:start}.wsb .screens p{margin:0}.wsb .monitors{position:relative}.wsb .monitors button{position:absolute;margin:0;padding:0;display:grid;place-content:center;justify-items:center;gap:2px;border-radius:6px;overflow:hidden}.wsb .monitors button b{font-size:16px}.wsb .monitors button small{font-size:11px;white-space:nowrap}.wsb .screens button.on{border-color:#24ae8b;color:#24ae8b;background:color-mix(in srgb,#24ae8b 14%,transparent)}.wsb .goalForm textarea{min-height:150px;line-height:1.6}.wsb .goalOf{display:grid;gap:8px;padding:12px 0;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}.wsb .goalOf:first-child{border-top:0;padding-top:0}.wsb .lineup{margin:0 0 12px;padding-left:22px;display:grid;gap:12px}.wsb .lineup .chips{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0}.wsb .lineup small{display:block}.wsb .lineup details{border:0;background:none;box-shadow:none;padding:0;margin:2px 0 0}.wsb .lineup summary{padding:2px 0;font-size:12px;font-weight:500;color:var(--quiet)}.wsb .lineup details p{white-space:pre-wrap;margin:4px 0 0}.wsb .misfit pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}.wsb .decide .findings{max-height:340px;overflow:auto}.wsb .gapTag{color:#d99a35}.wsb .now .gaps{margin-top:16px}.wsb .gaps>p{margin:0 0 10px}.wsb .gaps>ul{list-style:none;margin:0 0 12px;padding:0}.wsb .gaps li{padding:10px 0;border-top:1px solid var(--edge)}.wsb .gaps label{display:flex;gap:12px;align-items:flex-start;cursor:pointer}.wsb .gaps input{width:17px;height:17px;margin:3px 0 0;flex:none}.wsb .gaps label>span{min-width:0;display:grid;gap:3px}.wsb .gaps .name{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.wsb .gaps small{overflow-wrap:anywhere}.wsb .gaps li details{border:0;background:none;box-shadow:none;padding:0;margin:2px 0 0 29px;width:auto}.wsb .gaps li summary{justify-content:flex-start;gap:6px;padding:2px 0;font-size:12px;font-weight:500;color:var(--quiet)}.wsb .gaps li details p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.wsb .gaps li>.link{margin-left:29px}.wsb .gaps .then{margin:12px 0 0;font-weight:600}
  .wsb .prose{font-size:14px;line-height:1.6;overflow-wrap:anywhere}.wsb .prose :is(p,ul,pre,table){margin:0 0 10px}.wsb .prose ul{padding-left:20px}.wsb .prose p{white-space:pre-wrap}.wsb .prose h4{margin:14px 0 6px;font-size:14px}.wsb .prose code{font:12.5px ui-monospace,Consolas,monospace;background:var(--soft);padding:1px 4px;border-radius:4px}.wsb .prose pre{white-space:pre-wrap;background:var(--soft);padding:10px;border-radius:8px;font-size:12.5px}.wsb .prose .code{position:relative;margin:0 0 10px}.wsb .prose .code pre{margin:0;padding-right:84px;min-height:20px}.wsb .prose .code button{position:absolute;top:5px;right:6px;margin:0;padding:3px 11px;font-size:12px;opacity:.75}.wsb .prose .code:hover button,.wsb .prose .code button:focus-visible{opacity:1}.wsb .prose .scroll{overflow-x:auto}.wsb .prose table{border-collapse:collapse}.wsb .prose :is(td,th){text-align:left;vertical-align:top;padding:6px 12px 6px 0;border-bottom:1px solid var(--edge);font-size:13px}.wsb a.ref{cursor:pointer;color:color-mix(in srgb,#4f8df5 75%,currentColor);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}.wsb a.ref:hover{text-decoration-thickness:2px}.wsb .lost{color:#e06d49;font-size:13px}
  .wsb .panel>div>.heading:first-child{margin-top:0}.wsb .planItem>.teamBar:first-child{flex-wrap:nowrap}.wsb .planItem>.teamBar button{flex:none}
  @container(min-width:700px){.wsb .planGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(520px,100%),1fr));gap:0 16px;align-items:start}}
  @container(min-width:1400px){
    .wsb.wsb .asks2{margin:0;font-size:12.5px;max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,#dd962f 60%,transparent);background:color-mix(in srgb,#dd962f 13%,var(--surface))}
    .wsb .spread{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px;align-items:start}.wsb .spread>:is(h2,aside,.empty,.total){grid-column:1/-1}.wsb .options>.settings{max-width:1400px}}
  `
  const timeCSS=`
  .wsb .tlBar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:14px 0 10px}.wsb .tlBar strong{margin-right:auto;font-size:14px;font-variant-numeric:tabular-nums}.wsb .tlBar button{margin:0;padding:6px 11px;font-size:13px}.wsb .tlBar button.on{border-color:#568ee9}
  .wsb .mini{position:relative;height:30px;margin:0 0 12px;border-radius:8px;background:var(--soft);overflow:hidden;cursor:pointer;touch-action:none}.wsb .mini .strip{position:absolute;inset:0;width:100%;height:100%;contain:strict}.wsb .mini path{opacity:.75}.wsb .track .specks{position:absolute;left:0;top:calc(50% - 24px);width:100%;height:48px;pointer-events:none}.wsb .mini span{position:absolute;top:0;bottom:0;min-width:10px;box-sizing:border-box;border:2px solid #568ee9;border-radius:7px;background:color-mix(in srgb,#568ee9 14%,transparent)}
  .wsb .tl{position:relative;user-select:none;touch-action:pan-y;border:1px solid var(--edge);border-radius:12px;overflow:clip;outline-offset:3px}.wsb .tile,.wsb .group,.wsb .kids{contain:inline-size}.wsb .tlRow{display:grid;grid-template-columns:clamp(190px,24%,340px) minmax(0,1fr);align-items:stretch;position:relative}
  .wsb .tlRow>.who{min-width:0;margin:0;border:0;border-radius:0;background:none;text-align:left;padding:6px 12px 6px 30px;display:grid;gap:1px;align-content:center;font-size:13px}.wsb .who>span{display:flex;gap:7px;align-items:center;min-width:0}.wsb .who b{font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .who small{color:var(--quiet);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .tlRow.part>.who{padding-left:48px}
  .wsb .tlRow.alt{background:color-mix(in srgb,currentColor 5%,transparent)}.wsb .tlRow:not(.axis):not(.tlGrid):not(.group):hover{background:color-mix(in srgb,#568ee9 13%,transparent)}
  .wsb .tlRow>.fold{position:absolute;z-index:1;left:5px;top:6px;width:22px;height:22px;margin:0;padding:0;border:0;border-radius:6px;background:none;color:var(--quiet);display:grid;place-items:center}.wsb .tlRow>.fold:hover{background:var(--soft);color:inherit}.wsb .fold svg{transition:transform .15s}.wsb .fold[aria-expanded=true] svg{transform:rotate(90deg)}.wsb button.who:hover b{text-decoration:underline}
  .wsb .tlRow.group{background:color-mix(in srgb,var(--tone) 17%,transparent);font-size:12px;font-weight:650}.wsb .tlRow.group>.who{padding:5px 12px;display:flex;align-items:center;gap:8px}.wsb .tlRow.group .dot{margin:0}
  .wsb .track{position:relative;min-height:42px;overflow:hidden;cursor:grab;border-left:1px solid var(--edge)}.wsb .tl.moving .track{cursor:grabbing}.wsb .group .track{min-height:26px}.wsb .axis{position:sticky;top:calc(-1*var(--gap));z-index:3;background:var(--surface);border-bottom:1px solid var(--edge)}.wsb .axis .track{min-height:30px}.wsb .axis .track span{position:absolute;top:8px;transform:translateX(5px);font-size:11.5px;color:var(--quiet);white-space:nowrap;font-variant-numeric:tabular-nums}.wsb .axis .track span.day{font-weight:650;color:inherit}
  .wsb .tlGrid{position:absolute;inset:0;pointer-events:none;align-items:stretch}.wsb .tlGrid>div{position:relative;overflow:hidden}.wsb .tlGrid i{position:absolute;top:30px;bottom:0;width:1px;background:var(--edge);opacity:.7}.wsb .tlGrid i.day{opacity:1;width:2px}.wsb .tlGrid i.now{background:#e5534b;opacity:1;top:0;width:2px}
  .wsb .track>.bar{position:absolute;margin:0;padding:0 6px;border:0;border-radius:5px;min-width:3px;height:24px;top:calc(50% - 12px);background:var(--tone);color:#fff;font-size:11.5px;line-height:24px;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;box-shadow:inset 0 0 0 1px #0002}.wsb .track>.bar.slim{padding:0}
  .wsb .track>.bar.up,.wsb .track>.bar.low{height:12px;top:calc(50% - 12.5px);font-size:9px;line-height:12px;padding-block:0}.wsb .track>.bar.low{top:calc(50% + .5px)}.wsb .track>.bar.inside.up,.wsb .track>.bar.inside.low{height:4px;top:calc(50% - 4.5px)}.wsb .track>.bar.inside.low{top:calc(50% + 8.5px)}.wsb .track>.bar.wait{height:10px;top:calc(50% - 5px);border-radius:3px;opacity:.85;background:repeating-linear-gradient(115deg,var(--tone) 0 5px,color-mix(in srgb,var(--tone) 55%,transparent) 5px 9px)}.wsb .track>.bar.wait.inside{top:calc(50% + 2px);height:10px;opacity:1;z-index:1}.wsb .track>.bar.inside,.wsb .track>.bar.wait.inside{top:calc(50% + 3px);height:9px;border-radius:3px;z-index:1}.wsb .track>.bar.filled{padding-bottom:9px;line-height:15px;font-size:11px}.wsb .tlRow .who small{white-space:normal}.wsb .track>.bar.busy.halt{background:repeating-linear-gradient(115deg,var(--tone) 0 5px,color-mix(in srgb,var(--tone) 55%,#222) 5px 9px)}.wsb .track>.bar.span{height:6px;top:calc(50% - 3px);opacity:.35;pointer-events:none}.wsb .track>.bar.busy{height:12px;padding:0;top:calc(50% - 6px);opacity:1;border-radius:3px;box-shadow:none}.wsb .track>.bar.bad{box-shadow:inset 0 -4px 0 #f0a33c}.wsb .track>.bar.live{border-radius:5px 0 0 5px}.wsb .track>.bar:hover{filter:brightness(1.15)}.wsb .track>.bar.on{outline:2px solid currentColor;outline-color:var(--dsw-alias-label-primary,#fff);outline-offset:1px;z-index:2}
  .wsb .tl+aside{margin:10px 0}.wsb .legend{display:flex;flex-wrap:wrap;gap:8px 20px;margin:14px 0;font-size:13px}.wsb .legend span{display:flex;align-items:center;gap:7px}.wsb .legend i{width:14px;height:12px;border-radius:3px;background:var(--tone)}.wsb .legend i.wait{height:7px}.wsb .legend b{font-variant-numeric:tabular-nums}.wsb .legend .off{opacity:.45}
  .wsb .longest{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:0 28px}.wsb .longest button{display:flex;gap:9px;align-items:center;width:100%;margin:0;padding:8px 4px;border:0;border-bottom:1px solid var(--edge);border-radius:0;background:none;text-align:left;font-size:13px}.wsb .longest button>span:nth-of-type(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .longest button:hover{background:var(--soft)}.wsb .longest .dot{margin:0;flex:none}.wsb .longest b{font-variant-numeric:tabular-nums}
  @container(max-width:700px){.wsb .tlRow{grid-template-columns:minmax(0,1fr)}.wsb .tlRow>.who{padding-bottom:0}.wsb .tlGrid>span,.wsb .axis>span{display:none}.wsb .track{border-left:0}.wsb .group .track{display:none}}`
  function symbol(i){
    // The fifth is the queue, which has no column on the board.
    const paths=['M3 5h7l2 3h9v11H3Z M3 11h18','M2 12h5l3-8 4 16 3-8h5','M12 3 2 20h20Z M12 9v4m0 3v.2','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6','M9 6h12 M9 12h12 M9 18h12 M4 4v4 M3 12h2 M3 18h2']
    return h('span',{className:'symbol',style:{'--tone':colors[i]??'#9a7ce8'},'aria-hidden':true},h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinejoin:'round',strokeLinecap:'round'},h('path',{d:paths[i]})))
  }
  function identity(name){
    const seed=[...name].reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,0)
    const kind=/rac(er|ing)|rally|motorsport/i.test(name)?0:/sand|desert|dune/i.test(name)?1:2+seed%2
    return {seed,kind,tone:['#518cf7','#e59641','#9a7ce8','#25ac99'][kind]}
  }
  const machineCSS=`
  .wsb .fleet{display:grid;gap:12px}.wsb .kVersion{display:flex;gap:6px}.wsb .kVersion input{width:0;flex:1;min-width:0}.wsb .kVersion select{margin:0;padding:4px 6px;font-size:13px;width:auto}.wsb .kRow>.kWhy{white-space:normal}.wsb .kRecipe details{padding:0;border:0;margin:0;background:none}.wsb .kRecipe details h4{margin:8px 0 2px}.wsb .kRow .kPlus{margin:0;padding:3px 9px;border:0;background:none;color:var(--quiet);font-size:13px;min-height:0;opacity:.75}.wsb .kRow .kPlus:hover{opacity:1;color:inherit}.wsb .kRow .kX{margin:0;padding:0 4px;border:0;background:none;color:var(--quiet);font-size:15px;min-height:0}.wsb .kRow .fChips .fTool{width:110px}.wsb .kRow .fChips button{margin:0}.wsb .kBar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:10px 0 0;font-size:13px;color:var(--quiet)}.wsb .kBar button{margin:0;font-size:13px}.wsb .kBar .row{margin:0}.wsb .kRecipe{display:flex;align-items:center;gap:14px;justify-content:space-between;padding:0 18px 11px 49px;font-size:13px}.wsb .kRecipe p{margin:0;color:var(--quiet)}.wsb .kRecipe>div:first-child{display:grid;gap:3px;min-width:0;flex:1}.wsb .kRecipe button{margin:0;font-size:13px}.wsb .kRecipe.decide{margin:0 18px 11px 49px;padding:11px 14px;border-radius:10px;background:color-mix(in srgb,#db982f 11%,transparent)}.wsb .kRecipe.bad strong{color:#db982f}.wsb .kRecipe small{overflow-wrap:anywhere;white-space:pre-line}.wsb .kRecipe details small{display:block}.wsb .kRecipe pre{max-height:260px;overflow:auto;margin:6px 0;padding:10px 12px;border-radius:8px;font-size:12px;background:color-mix(in srgb,var(--quiet) 12%,transparent)}.wsb .kRow{display:grid;grid-template-columns:15px 150px 200px minmax(0,1fr) minmax(0,190px);gap:16px;align-items:center;padding:9px 18px;font-size:14px}.wsb .kRow input{margin:0;padding:4px 9px;font-size:13px}.wsb .kRow>small:last-child{text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .kRow.rRow{grid-template-columns:150px minmax(0,1fr) minmax(0,1fr)}.wsb .rForm{padding:0 18px}.wsb .fNeed.beats{background:color-mix(in srgb,#db982f 15%,transparent)}.wsb .fNeed.beats small{color:#db982f;font-weight:600}.wsb .kNote{margin:0;padding:10px 18px;font-size:13px;color:#db982f}.wsb .kChip{display:inline-flex;align-items:baseline;gap:6px;padding:3px 10px;border-radius:9px;font-size:13px;background:color-mix(in srgb,var(--quiet) 14%,transparent)}.wsb .kChip.good{color:#24ae8b;background:color-mix(in srgb,#24ae8b 13%,transparent)}.wsb .kChip.off{color:#db982f;background:color-mix(in srgb,#db982f 13%,transparent)}.wsb .kChip small{color:inherit;opacity:.85}@container(max-width:820px){.wsb .kRow{grid-template-columns:15px minmax(0,1fr) 190px}.wsb .kRow>.fChips,.wsb .kRow>.kWhy{grid-column:1/-1}.wsb .kRow>small:last-child{display:none}}.wsb .fHead{display:flex;align-items:center;gap:14px;margin:16px 0 0}.wsb .fHead h2{margin:0;font-size:19px}.wsb .fHead>small{flex:1}.wsb .fHead input{width:270px;margin:0}.wsb .fHead button{margin:0}.wsb .fActs{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-left:auto}.wsb .fActs button{margin:0}.wsb .fAsk{margin:0;padding:4px 18px;border:1px solid color-mix(in srgb,#db982f 45%,var(--edge));border-radius:14px;background:color-mix(in srgb,#db982f 6%,var(--surface))}.wsb .fAsk>div{display:flex;align-items:center;gap:16px;padding:11px 0;border-top:1px solid var(--edge)}.wsb .fAsk>div:first-child{border-top:0}.wsb .fAsk strong,.wsb .fAsk small{display:block}.wsb .fList{border:1px solid var(--edge);border-radius:14px;background:var(--surface);overflow:hidden}.wsb .fList>*+*{border-top:1px solid color-mix(in srgb,var(--edge) 60%,transparent)}.wsb .fRow{--tone:#24ae8b;display:grid;grid-template-columns:9px minmax(150px,250px) 160px 170px minmax(0,1fr) 14px;align-items:center;gap:16px;width:100%;margin:0;padding:11px 18px;border:0;border-radius:0;background:none;text-align:left;font-size:14px;font-weight:400;cursor:pointer}.wsb .fRow:hover{background:color-mix(in srgb,var(--quiet) 7%,transparent)}.wsb .fRow[aria-expanded=true]{background:color-mix(in srgb,#528ff2 9%,transparent)}.wsb .fRow.free{--tone:#528ff2}.wsb .fRow.off{--tone:#7d8899}.wsb .fRow span strong,.wsb .fRow span>small{display:block}.wsb .fDot{width:9px;height:9px;border-radius:9px;background:var(--tone)}.wsb .fDisk{display:flex;align-items:center;gap:10px}.wsb .fDisk small{white-space:nowrap}.wsb .fDisk>i{flex:none;width:64px;height:8px;border-radius:3px;overflow:hidden;background:color-mix(in srgb,var(--quiet) 25%,transparent)}.wsb .fDisk b{display:block;height:100%;background:#7d8899}.wsb .fDisk.low b{background:#db982f}.wsb .fDisk.bad b{background:#e0675a}.wsb .fDisk.low small{color:#db982f}.wsb .fDisk.bad small{color:#e0675a}.wsb .fBars{display:flex;gap:4px;align-items:center}.wsb .fBars i{flex:0 1 13px;min-width:0;height:8px;border-radius:3px;background:color-mix(in srgb,var(--quiet) 25%,transparent)}.wsb .fBars i.full{background:var(--tone)}.wsb .fBars small{margin-left:6px;white-space:nowrap}.wsb .fSay{display:flex;gap:10px;align-items:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .fRow.off .fSay,.wsb .fRow.free .fSay,.wsb .fGo{color:var(--quiet)}.wsb .fGo{font-size:18px;line-height:1;text-align:center}.wsb .fRow[aria-expanded=true] .fGo,.wsb .fTop:has([aria-expanded=true]) .fGo{transform:rotate(90deg)}.wsb .fTop:has([aria-expanded=true]){background:color-mix(in srgb,#528ff2 9%,transparent)}.wsb .fTop .fRow[aria-expanded=true],.wsb .fTop .fRow:hover{background:none}.wsb .fTop:not(:has([aria-expanded=true])):hover{background:color-mix(in srgb,var(--quiet) 7%,transparent)}.wsb .fTop{position:relative}.wsb .seat{display:flex;flex-direction:row;align-items:center;gap:10px;margin:8px 0;font-size:14px}.wsb .seat select{width:auto;margin:0}.wsb .step>.seat,.wsb .step>.seats{margin:4px 12px 14px 35px}.wsb .seats .seat{margin:6px 0}.wsb .fTop .fRow{position:static}.wsb .fTop .fGo{pointer-events:none}.wsb .fTop .fRow::after{content:'';position:absolute;inset:0}.wsb .fTop .fNeed button{position:relative;z-index:1}.wsb .fList>.fRow:not(:first-child){border-top:1px solid color-mix(in srgb,var(--edge) 60%,transparent)}.wsb .fList>.fIn{border-top:0}.wsb .fRest{display:grid;grid-template-columns:110px 1fr;gap:16px;align-items:center;padding:12px 18px;font-size:14px}.wsb .fChips,.wsb .fTags{display:flex;flex-wrap:wrap;gap:7px;align-items:center}.wsb .fChip{display:flex;align-items:baseline;gap:7px;margin:0;padding:4px 11px;font-size:13px;border-radius:9px}.wsb .fChip b{font-weight:500}.wsb .fChip.off{opacity:.75}.wsb .fChip[aria-pressed=true],.wsb .fOption[aria-pressed=true],.wsb .fChoice button[aria-pressed=true]{border-color:#528ff2;background:color-mix(in srgb,#528ff2 16%,transparent)}.wsb .fTags>span,.wsb .fNeed{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:9px;font-size:13px;background:color-mix(in srgb,var(--quiet) 14%,transparent)}.wsb .fNeed.rule{background:color-mix(in srgb,#9a7be8 20%,transparent)}.wsb .fNeed button{margin:0 -5px 0 2px;padding:0 5px;border:0;background:none;color:var(--quiet);font-size:15px;line-height:1.2}.wsb .fNeed button:hover{color:inherit}.wsb .fIn{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:0 34px;padding:2px 18px 18px 43px;background:color-mix(in srgb,#528ff2 4%,transparent);font-size:14px}.wsb .fSay>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis}.wsb .fShort{flex:none;padding:2px 9px;border-radius:7px;color:#db982f;background:color-mix(in srgb,#db982f 15%,transparent);font-size:12.5px;font-weight:600}.wsb .fLack{grid-column:1/-1;display:flex;align-items:center;gap:16px;margin:14px 0 0;padding:12px 16px;border:1px solid color-mix(in srgb,#db982f 45%,var(--edge));border-left:3px solid #db982f;border-radius:10px;background:color-mix(in srgb,#db982f 9%,var(--surface))}.wsb .fLack>div:first-child{min-width:0}.wsb .fIn .fLack h4{margin:0 0 7px;font-size:14px;font-weight:650;color:#db982f}.wsb .fIn h4{margin:16px 0 7px;font-size:13px;color:var(--quiet);font-weight:500}.wsb .fIn p{margin:0 0 6px}.wsb .fIn .row{margin-top:14px}.wsb .fIn input{margin:0;max-width:280px}.wsb .fLine.more button{border:0;background:none;color:var(--quiet);font-size:15px;line-height:1.2;padding:0 6px;margin:0 0 0 auto;min-height:0}.wsb .fLine.more button:hover{color:inherit}.wsb .ownTools{padding:12px 16px;margin:0 0 14px;border-radius:12px;background:color-mix(in srgb,var(--quiet) 8%,transparent);display:grid;gap:12px}.wsb .ownTools h3{margin:0 0 6px;font-size:14px}.wsb .ownTools button{border:0;background:none;color:var(--quiet);font-size:15px;line-height:1.2;padding:0 6px;margin:0 0 0 auto;min-height:0}.wsb .ownTools small.warn{color:#db982f}.wsb .fLine{display:flex;align-items:center;gap:10px;margin:0 0 6px}.wsb .fChoice{display:flex;gap:6px;margin-bottom:8px}.wsb .fChoice button{margin:0}.wsb .fTop{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr) 14px;align-items:center;gap:16px;padding-right:18px}.wsb .fProject .fRow{grid-template-columns:minmax(110px,150px) minmax(0,1fr) 130px;padding-right:0}.wsb .fFit{color:#24ae8b;font-weight:600}.wsb .fFit.few,.wsb .fHint{color:#db982f}.wsb .fHint{font-weight:600}.wsb .fRules{display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:7px 0;font-size:14px}.wsb .fAbout{background:color-mix(in srgb,#528ff2 4%,transparent);padding:4px 18px 8px;font-size:14px}.wsb .fWhere{display:grid;grid-template-columns:230px minmax(0,1fr) auto;gap:16px;align-items:center;padding:11px 0;border-top:1px solid color-mix(in srgb,var(--edge) 60%,transparent)}.wsb .fWhere:first-child{border-top:0}.wsb .fWhere strong,.wsb .fWhere small{display:block}.wsb .fWhere button{margin:0;font-size:13px}.wsb .fWhere.good strong{color:#24ae8b}.wsb .fWhere.ask>div:first-child strong{color:#db982f}.wsb .fWhere .fLine{margin:0;padding:3px 0}.wsb .fTool{width:190px;margin:0;padding:4px 10px;font-size:13px}.wsb .fMenu{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-top:9px;padding:9px;border:1px solid var(--edge);border-radius:11px;background:var(--surface)}.wsb .fCheck .row{margin:0}.wsb .fForm{display:flex;flex-wrap:wrap;gap:9px;align-items:center;padding:11px 0}.wsb .fForm>*{margin:0}.wsb .fForm select,.wsb .fForm input{width:auto}.wsb .fFoot{display:flex;gap:10px;margin-top:8px}.wsb .fFoot button{margin:0;border-color:transparent;background:none;color:var(--quiet);font-size:13px}.wsb .fAdd{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:26px;margin:0;padding:20px;border:1px solid color-mix(in srgb,#528ff2 45%,var(--edge));border-radius:14px;background:color-mix(in srgb,#528ff2 5%,var(--surface))}.wsb .fAdd>div{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;align-content:start;font-size:14px;min-width:0}.wsb .fAdd>div>b{display:grid;place-items:center;width:26px;height:26px;border-radius:26px;background:#528ff2;color:#fff;font-size:13px}.wsb .fAdd p{margin:0}.wsb .fAdd code{flex:1 1 180px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:8px 12px;border-radius:9px;background:color-mix(in srgb,var(--quiet) 14%,transparent)}.wsb .fOption{display:block;width:100%;margin:0;padding:10px 13px;text-align:left}.wsb .fOption strong,.wsb .fOption small{display:block}@media(max-width:900px){.wsb .fRow{grid-template-columns:9px minmax(0,1fr) auto}.wsb .fTop{grid-template-columns:minmax(0,1fr);gap:0;padding:0 18px 0 0}.wsb .fTop .fGo{display:none}.wsb .fRules{padding:0 0 9px 18px}.wsb .fRules:empty{display:none}.wsb .fProject .fRow{grid-template-columns:minmax(0,1fr) auto}.wsb .fRow .fDisk,.wsb .fRow .fSay,.wsb .fRow .fGo,.wsb .fProject .fTags{display:none}.wsb .fIn,.wsb .fWhere{grid-template-columns:minmax(0,1fr)}.wsb .fIn{padding-left:18px;gap:0}}.wsb .fleet .group{padding:6px 20px 16px;margin:0}.wsb .fleet .group>h3{margin:12px 0}`
  const projectCSS=`
  .wsb .projects{margin:0;width:100%;font-size:14px}.wsb .switcher{display:flex;justify-content:flex-end;margin-bottom:14px}.wsb .switcher button{margin:0}
  .wsb .atProject{display:grid;grid-template-columns:232px minmax(0,1fr);gap:26px;align-items:start}.wsb .atProject>.shown{min-width:0;container-type:inline-size}.wsb .atProject .desk.solo{margin-top:0}
  .wsb .projNav{position:sticky;top:12px;display:grid;gap:4px;min-width:0}.wsb .projNav h3{margin:14px 10px 4px;font-size:12px;font-weight:600;color:var(--quiet)}
  .wsb.wsb .projNav button{margin:0}.wsb .projNav .pick2{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:11px;align-items:center;width:100%;padding:8px 10px 8px 8px;border:1px solid transparent;border-radius:13px;background:none;text-align:left}.wsb .projNav .pick2:hover{background:var(--soft)}.wsb .projNav .pick2.on{border-color:color-mix(in srgb,var(--tone) 50%,transparent);background:color-mix(in srgb,var(--tone) 13%,transparent)}
  .wsb .projNav .view1{position:relative;overflow:hidden;width:40px;height:40px;border-radius:10px;background:var(--tone)}.wsb .projNav .view1 .scene{position:absolute;top:0;right:-15px;height:100%;max-width:none!important}
  .wsb .projNav .who2{display:grid;gap:1px;min-width:0}.wsb .projNav b{font-size:14px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}.wsb .projNav small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--quiet)}.wsb .projNav small.busy{color:color-mix(in srgb,#528ff2 78%,CanvasText)}
  .wsb .projNav .due{min-width:20px;box-sizing:border-box;padding:1px 6px;border-radius:99px;text-align:center;font-size:12px;font-weight:600;color:color-mix(in srgb,#d89433 78%,CanvasText);background:color-mix(in srgb,#d89433 19%,transparent)}
  .wsb .projNav .parked:not(.on) :is(.view1,b){opacity:.55}.wsb .projNav .parked .view1{filter:grayscale(.8)}.wsb.wsb .projNav .add{margin-top:12px;padding:9px 12px;border:1px dashed var(--edge);border-radius:12px;background:none;color:var(--quiet)}.wsb .projNav .add:hover{color:inherit;background:var(--soft)}
  @container(max-width:900px){.wsb .atProject{grid-template-columns:minmax(0,1fr);gap:16px}.wsb .projNav{position:static;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.wsb .projNav>*{flex:none}.wsb .projNav h3{margin:0 4px 0 10px}.wsb .projNav .pick2{width:auto;max-width:260px}.wsb.wsb .projNav .add{margin:0}}
  .wsb .hero{border:1px solid var(--edge);border-radius:16px;overflow:hidden}.wsb .hero .cover{padding:24px;gap:6px}.wsb .hero h2{font-size:25px;letter-spacing:-.75px;line-height:1.25;margin:0;overflow-wrap:anywhere}.wsb .hero .foot{justify-content:flex-start;gap:22px;padding:13px 24px;color:var(--quiet)}.wsb .hero .foot b{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);margin-right:5px}
  .wsb .desk{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(295px,1fr);gap:18px;margin-top:18px;align-items:start}.wsb .desk>div{min-width:0}.wsb .desk details,.wsb .desk section,.wsb .projects>.addForm{margin:0 0 14px;padding:18px}.wsb .desk summary,.wsb .desk section>h2{font-size:15px;letter-spacing:-.2px}.wsb .desk summary{display:flex;align-items:center;gap:10px;list-style:none}.wsb .desk summary:after{content:'›';font-size:19px;margin-left:auto;color:var(--quiet)}.wsb .desk details[open]>summary:after{transform:rotate(90deg)}.wsb .desk details[open]>summary{margin-bottom:14px}.wsb .projects textarea{padding:13px;min-height:120px;background:var(--soft);margin:8px 0}.wsb .projects button,.wsb .projects select{font-size:13px}.wsb .projects aside{font-size:13px;margin:10px 0}.wsb .projects .warn{background:color-mix(in srgb,#db982f 14%,transparent);font-size:12px;padding:3px 8px;border-radius:6px}.wsb .sources{max-height:340px;overflow:auto;margin:12px 0;border-block:1px solid var(--edge);scrollbar-width:thin}.wsb .sources .source{border:0;border-bottom:1px solid var(--edge);border-radius:0;padding:11px 5px;margin:0}.wsb .source summary{font-size:13px;font-weight:500;letter-spacing:0}.wsb .source summary span{flex:none;color:var(--quiet);font-size:11px;min-width:66px}.wsb .source pre{font-size:13px;margin:6px 0 0}.wsb .projects .composer{margin-top:14px;border-top:1px solid var(--edge);padding-top:12px}.wsb .composer .row{gap:6px}.wsb .desk .chain section{padding:14px}.wsb .desk .chain section:before{left:-25px}.wsb .projects .row{overflow-wrap:anywhere}
  @container(max-width:850px){.wsb .desk{grid-template-columns:1fr;gap:0}.wsb .hero .foot{gap:12px}.wsb .hero .cover{padding:18px}.wsb .hero .foot{padding:12px 18px}}`
  const finish=`
  .wsb .cover{isolation:isolate;min-height:116px;box-sizing:border-box;align-content:center;background:linear-gradient(110deg,color-mix(in srgb,var(--tone) 6%,var(--surface)),color-mix(in srgb,var(--tone) 19%,var(--surface)))}
  .wsb .hero .cover{min-height:152px;padding:26px 30px}.wsb .cover .scene{position:absolute;inset:0 0 0 auto;height:100%;width:min(70%,490px);mask-image:linear-gradient(90deg,transparent,#000 52%);z-index:-1;pointer-events:none}.wsb .hero .scene{width:min(67%,640px)}
  .wsb .cover strong,.wsb .hero .cover h2{max-width:60%;line-height:1.2}.wsb .cover strong{font-size:21px}.wsb .hero .cover h2{font-size:29px;letter-spacing:-1px}.wsb .cover small{max-width:48%;color:inherit;opacity:.75;font-size:11px;direction:rtl;text-align:left;unicode-bidi:plaintext}.wsb .hero .cover small{max-width:55%;font-size:12px}.wsb .cover progress{max-width:43%;margin-top:7px}.wsb .foot b{font-weight:600}.wsb .hero .foot{padding:15px 28px}.wsb .hero .foot span{display:inline-flex;align-items:center;gap:7px}.wsb .hero .foot b{margin:0}.wsb .hero .foot .dot{margin:0}
  .wsb .hero,.wsb .desk>div>details,.wsb .metrics{box-shadow:0 2px 5px #00000005,0 6px 24px #00000004}
  .wsb .lane{border-top:2px solid color-mix(in srgb,var(--tone) 65%,transparent);background:linear-gradient(color-mix(in srgb,var(--tone) 6%,transparent),var(--soft))}.wsb .lane .empty{border:0;gap:8px;padding:14px 4px 18px}.wsb .lane .empty .symbol{background:none}.wsb .heading{margin-top:26px}.wsb .heading .count{font-size:11px}.wsb .tabs{gap:clamp(8px,2.4cqw,26px)}.wsb .tabs button{display:inline-flex;align-items:center;gap:7px}.wsb .tabs .on svg{color:#6292ef}.wsb .tabs svg{opacity:.9}.wsb button:focus-visible,.wsb summary:focus-visible,.wsb :is(textarea,input,select):focus-visible{outline:2px solid #6292ef;outline-offset:2px}
  .wsb .desk>div>details{padding:18px 20px}.wsb .desk>div>details:not([open]):hover{background:var(--soft)}.wsb .desk>div>details>summary{font-size:15px;letter-spacing:-.3px}.wsb .desk .source summary{font-size:12px;gap:8px}.wsb .desk .source summary span{font-size:10px;font-weight:600;padding:3px 5px;background:var(--soft);border-radius:5px;text-align:center}.wsb .desk .source[open]{background:var(--soft);padding:10px;border-radius:8px}.wsb .source pre{white-space:pre-wrap;line-height:1.65}.wsb .desk .composer{margin-top:18px;padding-top:16px}.wsb .desk .composer select{flex:auto;min-width:0}.wsb .composer .primary{margin-top:10px}.wsb .projects textarea{min-height:144px;line-height:1.6;border-radius:12px;padding:16px}.wsb .projects .warn{white-space:nowrap}.wsb .desk .symbol{width:28px;height:28px;border-radius:8px}.wsb .desk .save{justify-content:space-between}.wsb .desk .save small{font-variant-numeric:tabular-nums}.wsb .desk .save .over{color:#e06d49}.wsb .desk button:disabled{cursor:not-allowed}
  
  @container(max-width:600px){.wsb .tabs svg{display:none}.wsb .hero .cover{padding:20px;min-height:120px}.wsb .hero .foot{padding:12px 16px;gap:10px;font-size:12px}.wsb .hero .cover h2{font-size:22px}.wsb .desk>div>details{padding:14px}.wsb .desk summary{flex-wrap:wrap}}`
  const auditCSS=`
  .wsb .journal.audit .event>.entry{grid-template-columns:9px 58px minmax(0,1fr) auto 142px 10px}.wsb .audit .auditTime{text-align:right;white-space:nowrap}.wsb .audit section>aside{margin-top:12px}.wsb .audit .auditFacts .row{margin-top:10px}
  .wsb .count.amber{color:color-mix(in srgb,#db982f 78%,var(--dsw-alias-label-primary));background:color-mix(in srgb,#db982f 20%,transparent);font-weight:600}
  .wsb .audit .odd{border:1px solid color-mix(in srgb,#db982f 55%,transparent);background:color-mix(in srgb,#db982f 6%,transparent);border-radius:12px;padding:14px 16px;margin:0 0 12px}.wsb .oddHead{display:flex;align-items:center;gap:10px;min-width:0}.wsb .oddHead small{margin-left:auto;flex:none}.wsb .oddWhat{border:0;background:none;padding:0;margin:0;font-weight:600;text-align:left;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .oddWhat:hover{background:none;text-decoration:underline;text-underline-offset:3px}
  .wsb .odd dl{display:grid;grid-template-columns:86px minmax(0,1fr);gap:4px 12px;margin:10px 0}.wsb .odd dt{color:var(--quiet)}.wsb .odd dd{margin:0}.wsb .odd details{border:0;padding:0;margin:0 0 8px}.wsb .auditAll{margin-left:auto;display:flex;gap:8px;font-weight:400}.wsb .auditAll button{margin:0;padding:5px 10px;font-size:12.5px}
  .wsb .auditFacts{padding:2px 10px 12px 91px}.wsb .auditFacts>div:not(.row){display:grid;grid-template-columns:9px 170px minmax(0,1fr);gap:12px;align-items:center;min-height:32px;border-top:1px solid var(--edge);font-size:13px}.wsb .auditFacts .dot{margin:0}.wsb .auditCheck{display:grid;grid-template-columns:190px minmax(0,1fr) auto;gap:16px;align-items:center;padding:9px 0;border-top:1px solid var(--edge)}.wsb .auditPast{display:grid;grid-template-columns:58px minmax(0,1fr) auto;gap:14px;align-items:center;padding:8px 0;border-top:1px solid var(--edge)}.wsb .auditPast .key{justify-self:start}.wsb .auditPast small{display:block}
  @container(max-width:700px){.wsb .journal.audit .event>.entry{grid-template-columns:9px 50px minmax(0,1fr) auto}.wsb .auditFacts>div:not(.row){gap:0 12px;padding:6px 0}.wsb .oddHead{flex-wrap:wrap}.wsb .oddWhat{white-space:normal}.wsb .auditFacts{padding-left:10px}.wsb .auditFacts>div:not(.row){grid-template-columns:9px minmax(0,1fr)}.wsb .auditFacts>div:not(.row)>span:last-child{grid-column:2}.wsb .auditCheck{grid-template-columns:minmax(0,1fr)}}`
  // Pages that have another name now. A saved start page or an open window can still have the old one.
  const pageNow=k=>({usage:'quota',agents:'activity',history:'activity'})[k]??k
  function navIcon(key){
    const icons={audit:'M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.800-1.200-8-4.500-8-9V6zM8.500 12l2.500 2.500 4.500-5',machines:'M3 5h12v9H3z M1 18h16 M18 8h4v10h-4z',lead:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M15.5 8.5l-2 5-5 2 2-5z',timeline:'M3 5h9M8 12h11M5 19h8',board:'M3 4h18v16H3z M9 4v16 M15 4v16',agents:'M15 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 20v-1a6.5 5 0 0 1 13 0v1M18 5q5 3 0 6M20 15l2 4',costs:'M4 20v-6m7 6V4m7 16V9',quota:'M4.5 18a9 9 0 1 1 15 0M12 14l4-5',discord:'M4 5h16v11H11l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',updates:'M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v5h16v-5',activity:'M3 12h4l3-7 4 14 3-7h4',project:'M3 5h7l2 3h9v12H3zM3 11h18',settings:'M4 7h9m5 0h2M4 17h2m5 0h9M18 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0'}
    return h('svg',{width:16,height:16,style:{order:-1},viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true},h('path',{d:icons[key]}))
  }
  function scene({seed,kind}){
    const path=(d,fill,props)=>h('path',{d,fill,...props})
    const disk=(cx,cy,r,fill,opacity=1)=>h('circle',{cx,cy,r,fill,opacity})
    const sand=kind===1,sky=['#85b9ef','#ffbe79','#aaa0ea','#71cbbf'][kind],ridge=['#5079b6','#dc7846','#7863b4','#358f8a'][kind],ink=['#183662','#783746','#342d6a','#124c57'][kind]
    const sun= sand?284:320,light=sand?'#fff1ba':'#fdf7df'
    return h('svg',{className:'scene',style:{width:'auto',maxWidth:'70%',aspectRatio:'460 / 160'},viewBox:'0 0 460 160',preserveAspectRatio:'xMaxYMid slice','aria-hidden':true},
      path('M0 0H460V160H0Z',sky),...Array.from({length:20},(_,i)=>h('rect',{key:i,x:0,y:i*7,width:460,height:7.5,fill:light,opacity:(i/22)**2})),
      disk(sun,60,55,light,.12),disk(sun,60,40,light,.22),disk(sun,60,29,light),
      path('M86 46h99l-24 3H78ZM339 36h76l-14 2h-49ZM187 69h72l-28 2h-60Z',light,{opacity:.65}),
      sand?h('g',null,
        path('M0 122Q137 55 215 85T350 81L391 63 407 64 417 79 460 85V160H0Z','#e99a57'),
        path('M0 130C181 149 195 56 313 98S410 108 460 76V160H0Z',ridge),
        path('M19 141C223 122 210 63 313 98Q224 78 252 137Z','#ffcf80'),
        path('M94 160Q201 161 341 108Q412 78 460 102V160Z','#ffb660'),
        path('M219 160Q336 134 374 98Q418 84 460 102V160Z','#b55340'),
        path('M292 160Q371 124 460 130V160Z',ink),
        ...Array.from({length:7},(_,i)=>path(`M${311+i*12} 152q35 -14 86 -14`,'none',{key:i,stroke:'#ffb660',opacity:.23,transform:`translate(0 ${i*3})`})),
        path('M348 57q5 -2 9 2q2 -5 9 -5 M367 46q4 -1 6 2q2 -4 6 -4','none',{stroke:ink,strokeWidth:1.6})):
        h('g',null,
          path(`M0 128L196 67 229 84 266 ${40+seed%20} 318 91 377 39 414 74 460 49V160H0Z`,ridge),
          path(`M240 70L266 ${40+seed%20} 293 71 270 61 264 67 261 59ZM345 67L377 39 406 67 380 55 374 61 368 55Z`,light,{opacity:.85}),
          path('M0 147L190 90 225 95 264 74 335 101 405 78 460 61V160H0Z',ink,{opacity:.55}),
          path('M0 104Q236 131 460 90V160H0Z',ridge),
          ...Array.from({length:31},(_,i)=>{const x=310+i*5,y=109-i*.7,s=5+(i*17+seed)%18+i*.5;return path(`M${x} ${y-s}l${-s*.27} ${s}h${s*.54}Z`,ink,{key:i})}),
          path('M0 160Q190 119 307 123L460 86V160Z',ink),
          kind===0?h('g',null,path('M310 160C266 127 413 120 305 105C455 116 327 137 402 160Z','#d4e5ff'),path('M322 160C273 125 419 120 305 105C442 117 318 137 389 160Z','#303e60'),path('M353 160C304 124 413 122 305 105','none',{stroke:light,strokeWidth:2,strokeDasharray:'9 7'})):path('M98 123L401 110 271 136 340 142 122 160Z',sky,{opacity:.8})))
  }
  async function post(op,data={}){
    const r=await fetch('/local-workstreams',{method:'POST',headers:{'Content-Type':'application/json','x-workstreams':'1','x-workstreams-have':kept.get('board')?.tag??''},body:JSON.stringify({op,...data})})
    const v=await r.json();if(!r.ok)throw Error(v.error);if(!v.changed)return v
    const got=joinBoard(v,kept.get('board'));if(got)return got
    // What this page had does not fit, so it asks for all of it.
    kept.delete('board');return post('state')
  }
  // Tests that run at the same time are twins of their objective (o.twins). The page takes their sessions as sessions of the objective,
  // and the one with a question as its running one. The same function as in engine/together.js. o.lives: all that run, if there are several,
  // and o.each says what each of them does. livesOf gives one objective for each session, with the state of that session.
  function facing(o){
    const more=[...o.twins??[],...o.side?[o.side]:[]];if(!more.length)return o
    const all=[o,...more],on=o.state==='blocked'?o:all.find(x=>x.live&&x.input)??all.find(x=>x.live&&!x.dry)??all.find(x=>x.live)??o,runs=more.flatMap(t=>t.runs.filter(r=>r.index===t.index)),out={...o,runs:[...o.runs.filter(r=>r.index<o.index),...runs,...o.runs.filter(r=>r.index>=o.index)]}
    const says=['live','input','dry','testing','job','away'],busy=all.filter(x=>x.live);if(busy.length>1){out.lives=busy.map(x=>x.live);out.each=busy.map(x=>Object.fromEntries(says.filter(k=>x[k]).map(k=>[k,x[k]])))}
    for(const k of says)if(on[k])out[k]=on[k];else delete out[k]
    return out
  }
  const isNow=(o,r)=>(o.lives??[o.live]).some(x=>x?.sid===r.sid),livesOf=o=>o.each?o.each.map(x=>({...o,input:undefined,dry:undefined,testing:undefined,job:undefined,away:undefined,...x})):o.live?[o]:[]
  // Puts a board together from what changed and what the page has, see changed.js.
  function joinBoard({changed:{since,objectives:sent},...v},old){
    const [id,at]=(old?.tag||'').split('.'),fits=id===v.tag.split('.')[0]&&Number(at)>=since,had=new Map(fits?old.projects.flatMap(p=>p.objectives.map(o=>[o.id,o])):[])
    const projects=v.projects.map(p=>({...p,objectives:p.objectives.map(x=>sent[x]?facing(sent[x]):had.get(x))}))
    return projects.every(p=>p.objectives.every(Boolean))?{...v,projects}:null
  }
  async function upload(file){
    const r=await fetch('/local-workstreams',{method:'POST',headers:{'x-workstreams':'1','x-file-name':encodeURIComponent(file.name||'file')},body:file}),v=await r.json()
    if(!r.ok)throw Error(v.error);return v
  }
  const bytes=n=>n<1000?n+' bytes':n<1e6?Math.round(n/1000)+' KB':(n/1e6).toFixed(1)+' MB'
  // What the planner can pass on, and who gets it. The same rule as in the engine.
  const goods=o=>[...(o.goal.length>8000?[{id:o.id,name:'The full description'}]:[]),...(o.files||[])]
  const PassOn=({list,on=[],set})=>h('div',{className:'chips'},h('small',null,on.some(id=>list.some(y=>y.id===id))?'Gets these files':'Gets none of your files. Pass on:'),...list.map(y=>{const has=on.includes(y.id);return h('button',{key:y.id,className:has?'on':'','aria-pressed':has,title:has?'Do not pass this on':'Pass this on',onClick:()=>set(has?on.filter(id=>id!==y.id):[...on,y.id])},y.name)}))
  // Files for the sessions of an objective. box: the text field that also takes dropped and pasted files.
  function Files({list,set,box,hint,more,wait}){
    const [note,tell]=S(''),busy=note.startsWith('Adding')
    async function add(files){
      files=[...files];if(!files.length||busy)return
      if(list.length+files.length>20)return tell('You can attach up to 20 files.')
      const got=[];let bad='';wait?.(true)
      for(const f of files){if(f.size>25e6){bad=f.name+' is larger than 25 MB.';continue}tell('Adding '+f.name+'…');try{got.push(await upload(f))}catch(e){bad=f.name+': '+e.message}}
      if(got.length)await set([...list,...got]);tell(bad);wait?.(false)
    }
    const take=(e,data)=>{if(data?.files?.length){e.preventDefault();add(data.files)}}
    return h('div',{className:'files1',onPaste:e=>take(e,e.clipboardData),onDragOver:e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault()},onDrop:e=>take(e,e.dataTransfer)},box,
      h('div',{className:'given'},...list.map(x=>h('span',{key:x.id,className:'file'},x.name,h('small',null,bytes(x.size)),h('button',{'aria-label':'Remove '+x.name,title:'Remove',onClick:()=>set(list.filter(y=>y.id!==x.id))},'×'))),
        h('label',{className:'attach'},'+ Attach files',h('input',{type:'file',multiple:true,'aria-label':'Attach files',onChange:e=>{const files=[...e.target.files];e.target.value='';add(files)}})),h('small',{role:'status'},note||(list.length?'':hint||'Or drop or paste them here. The planner opens them and decides who else gets them.')),more))
  }
  const row=(...children)=>h('div',{className:'row'},...children)
  const card=(title,...children)=>h('section',null,h('h2',null,title),...children)
  const input=(label,value,set,multi=false)=>h(multi?'textarea':'input',{placeholder:label,'aria-label':label,value,onChange:e=>set(e.target.value)})
  const btn=(label,onClick,className='')=>h('button',{className,onClick},label)
  // What a role may do. Full access needs a second click, after a warning.
  const armed=x=>x.scope==='full access'&&h('span',{className:'pill armed',title:'No sandbox: this role can change anything on this PC without asking.'},'Full access')
  const wide='full access'
  function RoleRights({value,set,asking,ask}){
    const now=value==='inherit'?'':value||''
    return select('DSH default · may edit files',[['read only','Read only'],['workspace edits','Workspace edits'],[wide,'Full access · risky']],asking?wide:now,v=>{if(v===wide&&now!==wide)return ask(true);ask(false);set(v||'inherit')})
  }
  // Under the fields, so that they keep their places.
  const roleRisk=({value,set,asking,ask,all})=>asking?h('div',{className:'risk',role:'alert'},h('strong',null,all?'Give the selected roles full access to your PC?':'Give this role full access to your PC?'),
        h('ul',null,h('li',null,(all?'They':'It')+' can read, change and delete any file you can, run any program and use the internet, also by mistake. DSH does not ask you first.'),h('li',null,'Reviewers do not see changes outside the worktree in the diff, and Workstreams cannot undo them.'),h('li',null,'Plans that use it always wait for you, also with automatic approval on.')),
        row(btn('Give full access',()=>{ask(false);set(wide)},'danger'),btn('Keep the current rights',()=>ask(false))))
      :value===wide&&h('small',{className:'warn'},'Can change anything on this PC without asking you. Read '+(all?'their assignments':'its assignment')+' before you approve.')
  function select(label,values,value,change,name=label){return h('select',{'aria-label':name,value,onChange:e=>change(e.target.value)},h('option',{value:''},label),values.map(([k,v])=>h('option',{key:k,value:k},v)))}
  const withEffort=s=>s&&[s.model,s.reasoningEffort].filter(Boolean).join(' · ')
  // any: also offers models without quota, for work that can wait for it.
  function picker(list,s,set,any){
    const models=(any?everyModel(list):list).filter(m=>choosable(m,s)),i=models.findIndex(x=>x.model===s?.model&&x.provider===s.provider)
    return row(select('Select model',models.map((m,j)=>[j,m.model+' · '+m.provider+left(m)]),i<0?'':i,v=>set(v===''?null:models[v])),
      i>=0&&models[i].efforts.length>0&&select('Default effort',models[i].efforts.map(e=>[e,e]),s.reasoningEffort||'',v=>set({...s,reasoningEffort:v})))
  }
  // Who checks a plan before the owner gets it. Its model may be out of quota now: the check then waits.
  const planWith=(list,by,choose,s,set)=>
    h('div',{className:'planWith'},h('strong',null,'Planner'),picker(list,by,choose),h('strong',null,'Plan reviewer'),anyPicker(list,s,set,'None','Plan reviewer'),
      h('small',null,s?'Checks the plan before you get it. What has to change goes back to the planner first.':'Another model can check the plan before you get it.'))
  // Any model of the owner's plans, also one that has no quota now or is not there at the moment. none: the word for no model.
  const anyPicker=(list,s,set,none,name)=>{
    const models=everyModel(list).filter(m=>choosable(m,s)),known=models.findIndex(x=>sameOne(x,s)),all=s&&known<0?[...models,{...s,gone:true,efforts:s.reasoningEffort?[s.reasoningEffort]:[]}]:models,i=s&&known<0?all.length-1:known
    return row(select(none,all.map((m,j)=>[j,m.model+' · '+m.provider+(m.gone?' · not available now':left(m))]),i<0?'':i,v=>set(v===''?null:{provider:all[v].provider,model:all[v].model}),name),
      i>=0&&all[i].efforts.length>0&&select('Default effort',all[i].efforts.map(e=>[e,e]),s.reasoningEffort||'',v=>{const {reasoningEffort,...x}=s;set(v?{...x,reasoningEffort:v}:x)},'Effort of the '+name.toLowerCase()))
  }
  // What came of that check.
  function Vetted({v}){
    if(v?.phase!=='done')return null
    const open=v.points.filter(x=>x.state==='open'),rest=v.points.filter(x=>x.state!=='open'),count=n=>h('span',{className:'count'},n)
    const point=(x,i)=>h('li',{key:i},h('div',null,x.state&&chip({open:'Still open',fixed:'Fixed',dropped:'Settled without a change'}[x.state],x.state==='open'?'#db982f':x.state==='fixed'?'#24ae8b':'#8796b7'),h('strong',null,x.title)),x.where&&h('code',null,x.where),x.detail&&h('p',null,...inline(x.detail)),x.note&&h('p',null,h('b',null,x.refused?'The planner disagrees: ':'The planner: '),...inline(x.note)))
    const list=xs=>h('div',{className:'proof'},h('ul',{className:'found'},...xs.map(point)))
    return h('section',{className:open.length?'decide':'',role:open.length?'alert':undefined},h('h2',null,open.length?'The plan reviewer still objects':v.done&&!v.unread&&!v.skipped?'Plan checked':'Plan not fully checked'),
      h('p',{className:'todo'},v.done?`Checked by ${v.by}, ${many(v.done,'round')}, ${v.points.length?many(rest.filter(x=>x.state==='fixed').length,'point')+' fixed':'nothing to fix'}. `:'',v.skipped?'You skipped the '+(v.done?'rest of the check. ':'check. '):v.unread?'The report of the plan reviewer could not be read. ':v.unclear?'The planner’s corrected plan could not be read, so this is the one before it. ':'',open.length>0&&'Decide these yourself: change the plan below, ask for a revised one, or approve it as it is.'),
      open.length>0&&list(open),rest.length>0&&h('details',null,h('summary',null,'Points that were settled',count(rest.length)),list(rest)),v.hints.length>0&&h('details',null,h('summary',null,'Smaller points, not required',count(v.hints.length)),list(v.hints)))
  }
  // Fallback models: what a role uses when its own model has no quota for a new session, first one first.
  const sameOne=(a,b)=>a?.provider===b?.provider&&a?.model===b?.model,offered=(models,s)=>models.find(m=>sameOne(m,s))
  // Models of the owner's plans that have no quota now. They can still be a fallback for later.
  let drained=[],askedAt=0
  const everyModel=models=>[...models,...drained.filter(m=>!offered(models,m))],left=m=>!m?' · not available now':m.unused?' · switched off':m.empty?' · no quota now':m.left===null?'':' · '+m.left+'%'
  // A model that the owner switched off stays where it is, but is not offered any more.
  const choosable=(m,s)=>!m.unused||sameOne(m,s)
  // What a role works with, apart from what it is for: its model, then its rights.
  const using=x=>h('div',{className:'using'},jobTag(x),h('b',{className:x.selection?'':'open'},x.selection?x.selection.model:'Model chosen at staffing'),x.selection?.reasoningEffort&&h('span',null,x.selection.reasoningEffort),x.fallbacks?.length>0&&h('span',null,'then '+x.fallbacks.map(s=>s.model).join(', ')),h('span',null,x.scope==='read only'?'Read only':x.scope==='full access'?'Full access':'May edit files'),x.tools&&h('small',null,x.tools))
  // The role library: every role once, whichever teams have it. Roles without a team are in db.roles.
  let single1=[],jobs1=[]
  // What a step does. The job of its role says it, not the name or the rights. Steps that Workstreams adds itself have a fixed kind.
  const workOf=x=>!x||x.merge?'make':x.plan||x.advice||x.sift?'research':x.kind??(x.scope==='read only'?'check':'make')
  const trades={make:['Makes','#24ae8b','Changes the work. Findings come back to it.'],check:['Checks','#528ff2','Passes the work or sends it back.'],test:['Tests','#9a7ce8','Like Checks, and runs the full test suite once at the end.'],research:['Researches','#e59641','Delivers a report and changes nothing.']}
  const jobNamed=name=>jobs1.find(j=>j.name.toLowerCase()===String(name??'').trim().toLowerCase())
  const jobTag=x=>x.job||x.kind?h('span',{className:'jobTag',style:{'--tone':trades[workOf(x)][1]},title:trades[workOf(x)][0]+': '+trades[workOf(x)][2]},x.job||trades[workOf(x)][0]):null
  const jobPick=(x,set)=>{
    const own=jobNamed(x.job),kind=own?.kind??x.kind
    return h('div',{className:'jobPick'},select('Choose a job',[...(x.job&&!own?[[x.job,x.job+' · '+(trades[x.kind]?.[0]??'')+(x.jobFor?' · new':' · not in the list')]]:[]),...jobs1.map(j=>[j.name,j.name+' · '+trades[j.kind][0]])],own?.name??x.job??'',name=>{const j=jobNamed(name);set(j?{job:j.name,kind:j.kind,jobFor:undefined}:name?{job:name}:{job:undefined,kind:undefined,jobFor:undefined})},'Job'),
      kind&&h('small',{className:kind==='make'&&x.scope==='read only'?'warn':''},kind==='make'&&x.scope==='read only'?'This job changes the work, but the role may only read.':trades[kind][2]))
  }
  const roleBook=(presets,single,projects=[])=>{
    const book=new Map(),low=s=>s.trim().toLowerCase(),entry=r=>{const k=low(r.role);if(!book.has(k))book.set(k,{role:r,copies:[],teams:[],steps:0});return book.get(k)}
    for(const t of presets)for(const r of t.roles){const e=entry(r);e.copies.push(r);if(!e.teams.includes(t))e.teams.push(t);if(!e.role.selection&&r.selection)e.role=r}
    for(const r of single)entry(r).copies.push(r)
    for(const p of projects)for(const o of p.objectives)for(const x of o.items)if(!x.merge&&!x.plan&&!x.sift){const e=book.get(low(x.role));if(e)e.steps++}
    const parts={responsibilities:r=>r.mandate.trim(),model:r=>withEffort(r.selection)+chained(r),job:r=>r.job||'',rights:r=>r.scope==='inherit'?'workspace edits':r.scope||'workspace edits','tool instructions':r=>r.tools||''}
    return [...book.values()].map(e=>({...e,differs:Object.keys(parts).filter(k=>new Set(e.copies.map(parts[k])).size>1)})).sort((a,b)=>b.teams.length-a.teams.length||b.steps-a.steps||a.role.role.localeCompare(b.role.role))
  }
  // What a change for several roles at once does to each. model: '' keeps it, 'none' leaves it to staffing, else provider and name.
  // effort: '' keeps it if the new model has it, 'default' takes the model's own. unfit: roles whose model does not have this effort.
  // scope: '' keeps the rights. tools: '' keeps the instructions, 'none' removes them, 'set' and 'add' use text. long: roles it does not fit.
  const idle={model:'',effort:'',scope:'',tools:'',text:'',job:''},rightsOf={inherit:'DSH default','read only':'Read only','workspace edits':'Workspace edits',[wide]:'Full access'}
  const nameOf=s=>s.provider+'\n'+s.model
  const remix=(entries,{model,effort,scope,tools,text,job},pool)=>{
    const changes=[],unfit=[],long=[],line=(text||'').trim()
    for(const e of entries){const seen=new Set(),was=e.role.role;for(const x of e.copies){
      const from={selection:x.selection||null,scope:x.scope||'inherit',tools:x.tools||'',job:x.job||''},k=JSON.stringify(from);if(seen.has(k))continue;seen.add(k)
      const to={},s=from.selection,aim=model==='none'?null:model?pool.find(m=>nameOf(m)===model):s
      if(model==='none'){if(s)to.selection=null}
      else if(aim&&(model||effort)){
        const has=offered(pool,aim)?.efforts||[],own=s?.reasoningEffort;let level=effort==='default'?undefined:effort||own
        if(level&&!has.includes(level)&&effort)unfit.push(was+' ('+aim.model+')')
        else{
          if(level&&!has.includes(level)&&model)level=undefined
          const next={provider:aim.provider,model:aim.model,...(level?{reasoningEffort:level}:{})}
          if(!s||!sameOne(s,next)||(own||'')!==(level||''))to.selection=next
        }
      }
      if(job&&job!==from.job)to.job=job
      if(scope&&scope!==from.scope)to.scope=scope
      const now=from.tools,said=tools==='none'?'':!line||!tools?now:tools==='set'||!now?line:now.includes(line)?now:now+(/[.;!?]$/.test(now)?' ':'. ')+line
      if(said.length>400)long.push(was);else if(said!==now)to.tools=said
      if(Object.keys(to).length)changes.push({was,from,to})
    }}
    return {changes,unfit:[...new Set(unfit)],long:[...new Set(long)]}
  }
  function Spares({models,own,list,set}){
    const pool=everyModel(models)
    const all=(list||[]).filter(x=>!sameOne(x,own)),free=pool.filter(m=>!m.unused&&!sameOne(m,own)&&!all.some(x=>sameOne(x,m))),swap=(i,x)=>set(all.map((y,j)=>j===i?x:y))
    if(!own&&!all.length)return null
    return h('div',{className:'spares'},h('small',null,all.length?'When its model has no quota for a new session, it uses the first of these that has:':'Without quota it waits. A fallback model lets it go on.'),
      all.length>0&&h('ol',null,...all.map((x,i)=>{const m=offered(pool,x);return h('li',{key:x.provider+'/'+x.model},h('span',null,h('strong',null,x.model),h('small',null,x.provider+left(m))),
        m?.efforts.length>0&&select('Default effort',m.efforts.map(e=>[e,e]),x.reasoningEffort||'',v=>swap(i,{provider:x.provider,model:x.model,...(v?{reasoningEffort:v}:{})}),'Effort of '+x.model),
        i>0&&h('button',{'aria-label':'Use '+x.model+' earlier',title:'Earlier',onClick:()=>{const a=all.slice();a.splice(i-1,0,...a.splice(i,1));set(a)}},'↑'),h('button',{'aria-label':'Remove '+x.model,title:'Remove',onClick:()=>set(all.filter((_,j)=>j!==i))},'×'))})),
      free.length>0&&select('+ Add fallback model',free.map((m,j)=>[j,m.model+' · '+m.provider+left(m)]),'',v=>v!==''&&set([...all,{provider:free[v].provider,model:free[v].model}])))
  }
  const chained=x=>x.fallbacks?.length?', then '+x.fallbacks.map(s=>s.model).join(', '):'',uses=r=>withEffort(r.selection)+(r.instead?' instead of '+r.instead.model:'')
  // The model a step would go on with now: its own, or its first fallback that can start.
  const spareOf=(models,x)=>x&&(offered(models,x.selection)?x.selection:x.fallbacks?.find(s=>offered(models,s))??x.selection)
  // Unfinished work on other branches. Undefined while loading.
  function useBranches(p){
    const [list,set]=S()
    E(()=>{let live=true;post('branches',{project:p?.id}).then(v=>{if(live)set(v)}).catch(()=>{if(live)set([])});return()=>{live=false}},[p?.id])
    return list
  }
  // The branch of a project that new work starts from and goes back to.
  function MainBranch({p,act}){
    const [x,set]=S();E(()=>{let live=true;post('trunks',{project:p.id}).then(v=>{if(live)set(v)}).catch(()=>{if(live)set({list:[]})});return()=>{live=false}},[p.id])
    const list=x?.list||[],gone=!!x&&!!p.trunk&&!list.includes(p.trunk),names=p.trunk&&!list.includes(p.trunk)?[p.trunk,...list]:list
    return h('div',null,select('The one open in the folder'+(x?.open?', now '+x.open:''),names.map(n=>[n,n]),p.trunk||'',v=>act('trunk',{branch:v||null}),'Main branch'),gone&&h('p',{role:'alert'},p.trunk+' is not there any more. Choose another branch.'))
  }
  const branchName=ref=>ref.replace(/^refs\/(heads|remotes)\//,'')
  const branchPicker=(label,list,value,set)=>(value||list?.length>0)&&select(label,[...(value&&!list?.some(x=>x.ref===value)?[[value,branchName(value)]]:[]),...(list||[]).map(x=>[x.ref,'Continue '+x.name+' · '+x.date])],value||'',set)
  // A picker that starts on the model used last, while it is still offered. Undefined means untouched, null means cleared.
  function remembered(models,last,key){
    const [picked,set]=K(key),m=last&&models.find(x=>!x.unused&&x.provider===last.provider&&x.model===last.model)
    return [picked!==undefined?picked:m?{provider:m.provider,model:m.model,...(m.efforts.includes(last.reasoningEffort)?{reasoningEffort:last.reasoningEffort}:{})}:null,set]
  }
  const latest=(list,test)=>list.flatMap(o=>o.runs).filter(test).sort((a,b)=>b.at-a.at).map(r=>r.instead??r.selection)[0]
  // The model that last planned in this project, or else in any project.
  const lastPlanner=(p,projects=[])=>latest(p.objectives,r=>r.index===-1&&!r.vets)??latest(projects.flatMap(x=>x.objectives),r=>r.index===-1&&!r.vets)
  // The models of the settings that every new plan starts with, if the owner chose any.
  let firstOnes={}
  const firstPlanner=(p,projects)=>firstOnes.planner??lastPlanner(p,projects)
  function available(db,p){
    const local=db.presets.filter(x=>x.project===p.id)
    return [...local,...db.presets.filter(x=>!x.project&&!local.some(y=>y.name===x.name))]
  }
  const blank=()=>({role:'',mandate:'',task:'',count:1})
  const lineList1=s=>s.split(/[\s,;]+/).map(x=>x.replace(/^\*?\./,'').toLowerCase()).filter(Boolean)
  const teamCSS=`
  .wsb.wsb input[type=checkbox]{appearance:none;-webkit-appearance:none;flex:none;position:relative;box-sizing:border-box;width:36px;min-width:36px;height:20px;min-height:0;margin:0;padding:0;border:0;border-radius:20px;background:color-mix(in srgb,var(--quiet) 38%,transparent);cursor:pointer;transition:background .15s}.wsb.wsb input[type=checkbox]:before{content:'';position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .15s}.wsb.wsb input[type=checkbox]:checked{background:#2f9e6d}.wsb.wsb input[type=checkbox]:checked:before{left:19px}.wsb.wsb input[type=checkbox]:disabled{opacity:.5;cursor:default}@media(prefers-reduced-motion:reduce){.wsb.wsb input[type=checkbox],.wsb.wsb input[type=checkbox]:before{transition:none}}
  .wsb .using{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;font-size:12px}.wsb .using b{padding:3px 10px;border-radius:99px;font-weight:650;color:color-mix(in srgb,var(--tone,#528ff2) 60%,CanvasText);background:color-mix(in srgb,var(--tone,#528ff2) 17%,transparent)}.wsb .using b.open{font-weight:500;color:var(--quiet);background:none;border:1px dashed var(--edge)}.wsb .using span{padding:3px 9px;border-radius:99px;border:1px solid var(--edge);color:var(--quiet)}.wsb .using small{flex:1 1 100%;margin:0}
  .wsb .segments{display:inline-flex;gap:4px;padding:4px;border:1px solid var(--edge);border-radius:12px;background:var(--surface)}.wsb .segments button{display:flex;align-items:center;gap:8px;margin:0;border-color:transparent;background:none;border-radius:9px;padding:7px 14px}.wsb .segments .on{background:color-mix(in srgb,#528ff2 18%,transparent);font-weight:600}.wsb .role1 .in{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px}.wsb .role1 .line{border-bottom:0}.wsb .teams label.tick{display:flex;grid-template-columns:none;align-items:center;gap:10px;margin:0;min-width:0;cursor:pointer}.wsb.wsb.wsb .tick input[type=checkbox]{appearance:auto;-webkit-appearance:auto;width:18px;min-width:18px;height:18px;border-radius:4px;background:none;accent-color:#528ff2}.wsb.wsb.wsb .tick input[type=checkbox]:before{content:none}.wsb .tick h2{overflow-wrap:anywhere}.wsb .using .jobTag,.wsb .jobTag{padding:3px 10px;border-radius:99px;border:1px solid color-mix(in srgb,var(--tone) 55%,transparent);color:color-mix(in srgb,var(--tone) 60%,CanvasText);font-size:12px;font-weight:600}.wsb .jobKind{margin:26px 0}.wsb .jobHead{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin:0 0 12px;padding-left:12px;border-left:4px solid var(--tone)}.wsb .jobHead h2{margin:0;font-size:17px}.wsb .jobKind .grid{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}.wsb .jobKind .chips.in{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:12px}.wsb .was1{margin:0 0 14px;padding:10px 14px;border:1px solid var(--edge);border-radius:12px}.wsb .lap{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.wsb .lap span{padding:5px 13px;border:1px solid var(--edge);border-radius:99px;color:var(--quiet)}.wsb .lap b{color:var(--dsw-alias-label-primary)}.wsb .jobArea{display:block;margin-top:8px}.wsb .jobKinds{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:8px 0}.wsb .jobKinds button{display:grid;gap:4px;margin:0;padding:12px 14px;text-align:left;align-content:start;white-space:normal;border-left:4px solid var(--tone)}.wsb .jobKinds .on{background:color-mix(in srgb,var(--tone) 18%,transparent);border-color:var(--tone)}.wsb .jobPick{display:grid;gap:4px}.wsb .jobPick .warn{color:#e0a03c}.wsb .role1.ticked{border-color:#528ff2;box-shadow:0 0 0 1px #528ff2}.wsb .mixer{position:sticky;bottom:12px;z-index:4;display:grid;gap:10px;margin:18px 0 0;padding:14px 18px;border:1px solid color-mix(in srgb,#528ff2 60%,var(--edge));border-radius:14px;background-color:Canvas;background-image:linear-gradient(color-mix(in srgb,#528ff2 9%,var(--surface)),color-mix(in srgb,#528ff2 9%,var(--surface)));box-shadow:0 8px 30px #0005}.wsb .mixTop,.wsb .mixSet{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.wsb .mixTop .primary{margin-left:auto}.wsb .mixes div{overflow-wrap:anywhere}.wsb .mixer .risk{margin:0}.wsb .mixer button,.wsb .mixer select{margin:0}.wsb .teams .mixSet select{width:auto;max-width:100%}.wsb .mixes{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:4px 24px;margin:0;padding:0;max-height:min(190px,28vh);overflow:auto;list-style:none;font-size:13px}.wsb .mixes strong{margin-right:8px}.wsb .mixes span{color:var(--quiet)}.wsb .mixer .warn{color:#e0a03c}.wsb .role1 .warn{margin-top:10px;color:#e0a03c}.wsb .builder.solo{grid-template-columns:minmax(0,1fr)}.wsb .teams label.flip{display:flex;grid-template-columns:none;align-items:center;gap:10px;font-weight:400}.wsb .part1{display:grid;gap:8px;margin:6px 0;padding:14px;border:1px solid var(--edge);border-radius:12px;background:color-mix(in srgb,var(--quiet) 5%,transparent)}.wsb .part1>.row{margin:0}
  .wsb .choice.model{align-items:start}.wsb .choice.model>div{display:flex;flex-wrap:wrap;gap:8px;min-width:0}.wsb .choice.model .row{flex:1 1 100%;margin:0;gap:8px}.wsb .choice.model select{margin:0;flex:1 1 150px;min-width:0}.wsb .spares{display:grid;gap:6px;justify-items:start;margin:2px 0 6px;min-width:0}.wsb .spares ol{list-style:none;counter-reset:n;margin:0;padding:0;width:100%;max-width:560px}.wsb .spares li{counter-increment:n;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--edge)}.wsb .spares li:before{content:counter(n);color:var(--quiet);font-size:12px;width:12px}.wsb .spares li>span{flex:1 1 140px;min-width:0;display:grid;overflow-wrap:anywhere}.wsb .spares li button{min-width:30px;min-height:30px;padding:0 8px;margin:0}.wsb.wsb .spares select{width:auto;flex:none;max-width:100%;margin:0;font-size:12px;padding:5px 24px 5px 9px}.wsb .hues{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}.wsb .hues small{margin:0 4px 0 0;font-weight:600}.wsb .hues button{width:26px;height:26px;min-width:0;min-height:0;padding:0;margin:0;border-radius:50%;border:2px solid transparent;background:var(--tone);background-clip:padding-box}.wsb .hues button.on{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--tone)}.wsb .teams .hues label{display:flex;align-items:center;gap:7px;margin-left:6px;padding:3px 10px;border:1px solid transparent;border-radius:20px}.wsb .teams .hues label.on{border-color:var(--edge)}.wsb .teams .hues input{width:30px;height:24px;min-height:0;padding:0;border:0;background:none;cursor:pointer}
  .wsb .teams{container-type:inline-size}.wsb .teamBar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0}.wsb .teamBar h2{margin:0;font-size:19px;letter-spacing:-.5px}.wsb .teams .teamBar input{width:min(300px,100%)}
  .wsb .starter{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:14px}.wsb .starter button{display:grid;text-align:left;overflow:hidden;padding:0;border-radius:16px}.wsb .starter .cover{min-height:105px;gap:8px}.wsb .starter .cover strong{font-size:18px}.wsb .starter .foot{font-size:12px}.wsb .starter button:hover,.wsb .roster button:hover{border-color:var(--tone)}
  .wsb .digest{display:grid;gap:10px;justify-items:start}.wsb .digest .chan{margin:0;width:100%}.wsb .digest .chan .row{flex-wrap:nowrap}.wsb .digest input[type=time]{width:120px;flex:none}
  .wsb .chan{display:grid;grid-template-columns:minmax(120px,220px) minmax(0,340px);gap:12px;align-items:center;margin:8px 0}.wsb .chan select{width:100%;min-width:0}.wsb .people{margin:0}.wsb .people .row>span{min-width:150px}.wsb .people .row label{display:inline-flex;flex-direction:row;align-items:center;gap:7px;margin:0 8px 0 0}.wsb .people .row label input{width:auto;margin:0}
  .wsb .teams .preset{margin:0;padding:0;overflow:hidden;align-self:start}.wsb .teams .preset{border-color:color-mix(in srgb,var(--tone) 45%,var(--edge))}.wsb .preset .teamBar{margin:0;padding:16px;border-top:3px solid var(--tone);background:color-mix(in srgb,var(--tone) 22%,transparent)}.wsb .preset .teamBar h2{font-size:16px}.wsb .preset .line{margin:0 12px}.wsb .preset>.row{padding:9px 16px}.wsb .teams label{display:grid;gap:2px;min-width:0;font-size:12px;font-weight:600}.wsb .teams :is(input,textarea,select){font-size:13px;font-weight:400;width:100%;min-width:0}.wsb .teams textarea{min-height:94px}.wsb .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.wsb .builder{display:grid;grid-template-columns:minmax(180px,26%) minmax(0,1fr);gap:18px;align-items:start}.wsb .builder section{margin:0;display:grid;gap:10px;padding:20px}.wsb .roster button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;overflow-wrap:anywhere;padding:12px}.wsb .roster .on{background:color-mix(in srgb,var(--tone) 9%,transparent);border-color:var(--tone)}.wsb .roster small{display:block}.wsb .builder .row select{flex:1 1 155px}.wsb .builder .teamBar{margin:0}.wsb .clash{border:1px solid color-mix(in srgb,#db982f 55%,transparent);border-radius:12px;padding:14px;margin:12px 0}.wsb .clash pre{margin:8px 0;white-space:pre-wrap}.wsb .clash .findings{max-height:340px;overflow:auto}.wsb .headline{display:grid;gap:10px;margin-bottom:14px}.wsb .headline :is(h2,p){margin:0}.wsb .headline h2{font-size:18px;line-height:1.35}.wsb .headline .state{display:flex;align-items:center;flex-wrap:wrap;gap:10px}.wsb .headline .pill{font-weight:600;background:color-mix(in srgb,var(--tone) 18%,transparent)}.wsb .headline small{font-variant-numeric:tabular-nums}.wsb .headline .reason{padding-left:10px;border-left:3px solid var(--tone)}.wsb .headline .goal{white-space:pre-wrap;line-height:1.6;font-size:14px;overflow-wrap:anywhere}.wsb .headline details .goal{margin:0}.wsb textarea{field-sizing:content;max-height:70vh}.wsb .key{font:600 11px/18px ui-monospace,Consolas,monospace;letter-spacing:.2px;padding:0 6px;border-radius:6px;white-space:nowrap;background:color-mix(in srgb,var(--tone) 15%,transparent);color:color-mix(in srgb,var(--tone) 70%,var(--dsw-alias-label-primary))}.wsb .numberField{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.wsb .numberField input{width:96px;flex:none}.wsb .paced{display:flex;flex-wrap:wrap;gap:8px 18px;margin:12px 0}.wsb .paced label{display:flex;align-items:center;gap:7px}.wsb .paced input{width:auto;margin:0}
  .wsb .group{border:1px solid color-mix(in srgb,var(--tone) 40%,var(--edge));border-radius:14px;background:color-mix(in srgb,var(--tone) 5%,var(--surface));margin:4px 0;min-width:0}.wsb .group>.tile{border-color:transparent;background:none;box-shadow:none;margin:0}.wsb .group>.tile:hover{border-color:var(--tone)}
  .wsb .heading.sorted>.tools{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:400}.wsb .tools>select{width:auto;margin:0;font-size:12px;padding:5px 26px 5px 10px}.wsb .menu{position:relative;margin:0;padding:0;border:0;background:none;box-shadow:none}.wsb .menu>summary{display:flex;align-items:center;gap:6px;margin:0;padding:5px 10px;font-size:12px;font-weight:400;border:1px solid var(--edge);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}.wsb .menu>summary:hover,.wsb .menu[open]>summary{background:var(--wash)}.wsb .menu>.autos{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:min(340px,80vw);margin:0;padding:8px;border:1px solid var(--edge);border-radius:14px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 12px 32px rgba(0,0,0,.35)}
  .wsb .pace1 .pacer{justify-content:flex-start;border-top:1px solid var(--edge);padding-top:13px}.wsb .usage .pacer>strong{margin:0;font-size:14px}.wsb .paces>.wide{grid-column:1/-1}.wsb .sharers{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:8px 18px}.wsb .picks{align-items:flex-start}.wsb .pick small{max-width:235px;font-weight:400;color:var(--quiet)}.wsb .sharer{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}.wsb .sharer .auto1{flex:1 1 230px;width:auto}.wsb .sharer input{width:78px;margin:0}.wsb .usage .more1{border:0;background:none;box-shadow:none;padding:0;margin:0}.wsb .more1 summary{font-size:12px;color:var(--quiet)}.wsb .more1 .picks{margin:9px 0}.wsb .pace1 p small{display:block;margin-top:4px}.wsb .paces{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:14px;align-items:start}.wsb .usage section.pace1{display:grid;gap:12px;margin:0}.wsb .pace1 .top{margin:0}.wsb .pace1 .segments{margin-left:auto}.wsb .pace1 .segments button{padding:5px 12px;font-size:13px}.wsb .pace1 p{margin:0;font-size:13px}.wsb .pace1 .low{color:#e0a03c}.wsb .picks{display:flex;flex-wrap:wrap;gap:12px 18px}.wsb .pace1 .autos{margin:0}.wsb .usage .paces~details{margin:14px 0 26px}.wsb .usage .paces+aside{margin:14px 2px}.wsb .teams .segments+.usage{margin-top:16px}.wsb .paces~details p{font-size:13px}.wsb .pick{display:grid;gap:5px;font-size:12px;font-weight:500;margin:0}.wsb .pick :is(select,input){margin:0;font-size:13px}.wsb .pick input[type=number]{width:92px}.wsb .fund{display:grid;gap:9px;padding:13px;border-radius:11px;background:var(--soft)}.wsb .fund strong{font-size:16px}.wsb .portions{display:grid;gap:6px;font-size:13px}.wsb .portions>div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px}.wsb .portions span{display:inline-flex;align-items:center;gap:7px}
  .wsb .lot .shelf{margin:0 0 22px;padding:0;border:0;background:none;box-shadow:none}.wsb .lot .shelf>summary{display:flex;align-items:center;gap:8px;margin:0;padding:10px 12px;font-size:13px;font-weight:600;color:var(--quiet)}.wsb .lot .shelf.mend>summary{color:#d99a35}.wsb .lot .shelf[open]>summary{margin:0}
  .wsb .lane .shelf{margin:0 0 14px;padding:0;border:0;background:none;box-shadow:none}.wsb .lane .shelf>summary{display:flex;align-items:center;gap:6px;margin:0 2px 6px;padding:4px 0;font-size:12px;font-weight:600;color:var(--quiet)}.wsb .lane .shelf.mend>summary{color:#d99a35}
  .wsb .gaps .shutRow{margin-top:14px}.wsb .gaps.closing ul{list-style:none;margin:0;padding:0}.wsb .gaps.closing li:first-child{border-top:0}.wsb .gaps.closing .goalOf{gap:2px;padding:10px 0}.wsb .gaps details.gone{margin:14px 0 0}.wsb .gaps .gone ul{list-style:none;margin:0;padding:0}.wsb .gaps .gone>p{margin:4px 0}.wsb .gaps .gone li{padding:8px 0}.wsb .gaps .gone li>small{display:block}.wsb .gaps .gone li>p{margin:2px 0 0;color:var(--quiet)}
  .wsb .kids{display:grid;gap:7px;margin:2px 9px 9px 14px;padding-left:9px;border-left:2px solid color-mix(in srgb,var(--tone) 45%,transparent)}.wsb .kids .tile{margin:0;padding:10px 11px;background:var(--surface)}.wsb .kids .tile strong{font-weight:550}.wsb .kids details{margin:0;padding:0;border:0;background:none;box-shadow:none}.wsb .kids summary{padding:4px 2px;font-size:12px;font-weight:500}
  .wsb .kid{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:7px;align-items:center;width:100%;margin:0;padding:6px 4px;border:0;background:none;text-align:left;font-size:12px}.wsb .kid>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wsb .tile .top{display:flex;align-items:center;flex-wrap:wrap;gap:7px}.wsb .cover .key{background:color-mix(in srgb,var(--surface) 78%,transparent);vertical-align:middle;margin-left:8px;letter-spacing:.4px}.wsb .settings{display:grid;grid-template-columns:190px minmax(0,1fr);gap:28px;align-items:start}.wsb .parts{display:grid;gap:4px;position:sticky;top:12px}.wsb .parts button{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:10px 12px;border:0;border-radius:10px;background:none;color:var(--quiet);text-align:left;font-weight:550}.wsb .parts button:hover{color:inherit;background:var(--soft)}.wsb .parts button.on{color:inherit;background:color-mix(in srgb,#528ff2 16%,transparent)}.wsb .parts .dot{--tone:#528ff2;margin:0 0 0 auto}
  .wsb .part{display:grid;gap:22px;min-width:0}.wsb .part .group{margin:0;padding:4px 20px;border:1px solid var(--edge);border-radius:14px;min-width:0}.wsb .part .group>h3{margin:14px 0 6px;font-size:15px}.wsb .part .group>small{display:block;padding-bottom:14px}
  .wsb .settings.own{grid-template-columns:215px minmax(0,1fr)}.wsb .own .parts button{white-space:nowrap}.wsb .parts .count{margin-left:auto}.wsb .desk .own .part .group{padding:4px 20px;background:var(--surface);border-color:var(--edge)}.wsb .own .sure input{flex:1 1 220px;width:auto;max-width:340px;margin:0}.wsb .own .sure button{margin:0}.wsb .part .group>:is(details,ul,p){margin:8px 0 14px}.wsb .part .group>.autos+small{padding-top:4px}.wsb .autos h4{margin:12px 0 0;font-size:13px;color:var(--quiet);font-weight:600}.wsb .autos .under{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:4px 16px 8px 28px}.wsb .autos .under small{flex:1 1 240px}.wsb .acro input{width:120px}
  .wsb .setting>aside ul{margin:4px 0 0;padding-left:18px}.wsb .ables{overflow-x:auto}.wsb .ables table{width:100%;max-width:820px;border-collapse:collapse}.wsb .ables :is(th,td){padding:8px 12px;text-align:center;font-weight:400}.wsb .ables :is(th:first-child){text-align:left;padding-left:0}.wsb .ables thead th{font-size:12.5px;color:var(--quiet);white-space:nowrap}.wsb .ables tbody tr:not(.who){border-top:1px solid var(--edge)}.wsb .ables td{width:92px;font-variant-numeric:tabular-nums}.wsb.wsb.wsb .ables td input{display:block;margin:0 auto}.wsb .ables th>small{display:block}.wsb .ables .who th{padding-top:12px;font-weight:600}.wsb .ables .who .whoRow{display:flex;align-items:center;gap:12px;min-height:34px}.wsb .ables .who button{margin-left:auto}
  .wsb .setting{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 28px;align-items:center;padding:16px 0;border-top:1px solid var(--edge)}.wsb .setting>strong{grid-column:1}.wsb .setting>aside{grid-column:1;margin:0}.wsb .setting>.control{grid-column:2;grid-row:1/span 2;justify-self:end}.wsb .setting.wide{grid-template-columns:minmax(0,1fr)}.wsb .setting.wide>aside{grid-row:2}.wsb .setting.wide>.control{grid-column:1;grid-row:3;justify-self:stretch;margin-top:8px;min-width:0}
  @container(max-width:760px){.wsb .settings{grid-template-columns:minmax(0,1fr);gap:16px}.wsb .parts{position:static;display:flex;flex-wrap:wrap}.wsb .parts button{width:auto}.wsb .setting{grid-template-columns:minmax(0,1fr)}.wsb .setting>.control{grid-column:1;grid-row:auto;justify-self:start}}
  .wsb .setting:first-child{border-top:0;padding-top:4px}.wsb .setting .path{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%}.wsb .setting .path input{flex:1 1 260px;width:auto;max-width:520px}.wsb .stages{display:grid;gap:16px;margin:16px 0}.wsb .stages h3{margin:0 0 8px;font-size:13px;font-weight:600;color:var(--quiet)}.wsb .kinds{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}.wsb .kinds button{flex:1 1 200px;text-align:left}.wsb .kinds small{display:block}.wsb .kinds .on{border-color:var(--tone);background:color-mix(in srgb,var(--tone) 9%,transparent)}.wsb .planItem{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.wsb .planItem>*,.wsb .planItem .row>*{min-width:0}.wsb .planItem .row select{max-width:min(100%,420px);text-overflow:ellipsis}.wsb .planItem label{display:grid;grid-template-columns:minmax(0,1fr);gap:2px;font-size:12px;font-weight:600}.wsb .planItem textarea{min-height:70px;font-weight:400;font-size:14px}.wsb .planItem .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.wsb .planItem .chips button{margin:0;padding:4px 10px;border-radius:20px;font-size:12px}.wsb .planItem .chips .on{border-color:var(--tone);background:color-mix(in srgb,var(--tone) 14%,transparent)}.wsb .planItem .role{display:grid;grid-template-columns:minmax(130px,28%) minmax(0,1fr);gap:6px 14px;align-items:center;border-top:1px solid var(--edge);padding-top:8px}.wsb .planItem .role small{display:block}.wsb .clashTag{color:#db982f}.wsb .total>strong{display:block;font-size:44px;line-height:1.2;font-weight:650;font-variant-numeric:tabular-nums}.wsb .total .metrics{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:0}.wsb .spend{overflow-x:auto}.wsb .spend table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.wsb .spend :is(th,td){padding:9px 8px;text-align:right;border-bottom:1px solid var(--edge);white-space:nowrap}.wsb .spend th:first-child{text-align:left;font-weight:600}.wsb .spend th small{display:block;font-weight:400}.wsb .spend thead th{font-size:12px;color:var(--quiet)}.wsb .spend .model :is(th,td){font-size:12px;color:var(--quiet);font-weight:400}.wsb .spend .model th{padding-left:22px}.wsb :is(.teams,.desk) .danger{color:color-mix(in srgb,#ea554d 75%,currentColor)}.wsb .teams button:disabled{cursor:not-allowed}.wsb .teams .actions{padding-top:12px;border-top:1px solid var(--edge)}
  @container(max-width:700px){.wsb .builder{grid-template-columns:1fr;gap:8px}.wsb .roster{display:flex;gap:6px;overflow:auto}.wsb .roster button{flex:0 0 170px}.wsb .builder section{padding:14px}}@container(max-width:450px){.wsb .pair{grid-template-columns:1fr}}`
  const field=(title,control)=>h('label',null,title,control)
  const bar=(...kids)=>h('div',{className:'teamBar'},...kids)
  const pair=(...kids)=>h('div',{className:'pair'},...kids)
  const palette={Blue:'#528ff2',Orange:'#e59641',Purple:'#9a7ce8',Green:'#25ac99',Pink:'#e0699f',Yellow:'#d4b43c',Cyan:'#3fb6d8',Red:'#e0675a'}
  const spare=list=>{const used=c=>list.filter(x=>x.color===c).length;return Object.values(palette).sort((a,b)=>used(a)-used(b))[0]}
  const starters=[
    ['Feature team',['Engineer','Implement the approved change and run the tests that cover it.','workspace edits'],['Reviewer','Inspect the change for correctness and regressions.','read only'],['QA','Run the full test suite once, verify acceptance criteria and report reproducible failures.','read only']],
    ['3D Art',['3D Artist','Create and change 3D models with their UVs, materials and textures. Render them from several sides and compare with the references before reporting.','workspace edits'],['Look reviewer','Judge the renders and the in-engine look against the references. Check scale, topology and import.','read only']],
    ['Investigation',['Researcher','Trace the issue and collect evidence without editing files.','read only'],['Analyst','Check the evidence and recommend next steps.','read only']]
  ]
  function Teams({db,models,run,busy}){
    const [draft,edit]=K('team draft',null),[confirm,ask]=S(false)
    const [query,search]=K('team query',''),[chosen,filterBy]=K('team filter',''),[active,focus]=K('team role',0),[warned,warn]=S(-1)
    const filter=chosen==='global'||db.projects.some(p=>p.id===chosen)?chosen:''
    const scope=x=>db.projects.find(p=>p.id===x.project)?.name||'Global'
    const [part,turn]=K('team part','teams'),[one,shape]=K('role draft',null),book=roleBook(db.presets,db.roles||[],db.projects)
    const [ticked,tick1]=K('roles ticked',[]),[mix,mixTo]=K('roles mix',idle),[made,craft]=K('job draft',null)
    const start=(x,replace=false)=>{ask(false);focus(0);edit({...x,replace})}
    const parts1=h('div',{className:'segments',role:'group','aria-label':'Library'},...[['teams','Teams',db.presets.length],['roles','Roles',book.length],['jobs','Jobs',jobs1.length],['models','Role statistics']].map(([k,label,n])=>h('button',{key:k,'aria-pressed':part===k,className:part===k?'on':'',onClick:()=>{ask(false);turn(k)}},label,n!==undefined&&h('span',{className:'count'},n))))
    const projects=db.projects.map(p=>[p.id,p.name])
    const visible=db.presets.filter(x=>(!filter||filter===(x.project||'global'))&&[x.name,...x.roles.map(r=>r.role)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    function library(){
      const suggestions=h('div',{className:'starter','data-tour':'starter'},...starters.map(([name,...list],i)=>h('button',{key:name,style:{'--tone':Object.values(palette)[i]},onClick:()=>start({name,color:spare(db.presets),about:name==='3D Art'?'All 3D art content: models, UVs, materials, textures, rigs and 3D animation':'',roles:list.map(([role,mandate,scope])=>({...blank(),role,mandate,scope,...(jobNamed(role)?{job:jobNamed(role).name,kind:jobNamed(role).kind}:{})}))})},
        h('span',{className:'cover'},scene({kind:i?3:2,seed:37}),h('strong',null,name),h('small',null,list.length+' roles')),
        h('span',{className:'foot'},list.map(r=>r[0]).join(' → '),h('b',null,'Customize →')))))
      return h('div',null,parts1,bar(h('h2',null,'Team library'),btn('+ New preset',()=>start({name:'',color:spare(db.presets),roles:[blank()]}),'primary')),
        h('aside',null,'Save one specialist or a sequence of roles. Creating a preset never starts a session. Work that belongs to one job alone, such as 3D art, goes to a team with that job, so choose the model you want for it there.'),
        db.presets.length>0&&bar(input('Search teams or roles',query,search),select('All scopes',[['global','Global'],...projects],filter,filterBy)),
        h('div',{className:'grid'},...visible.map(x=>h('section',{className:'preset',style:{'--tone':x.color||identity(x.name).tone},key:JSON.stringify([x.project,x.name])},bar(h('h2',null,x.name),h('span',{className:'pill'},scope(x))),x.about&&h('div',{className:'line'},h('small',null,x.about)),
          ...x.roles.map((r,i)=>h('div',{key:i,className:'line'},h('div',null,h('strong',null,`${r.count||1} × ${r.role}`),h('small',null,r.mandate),using(r)))),
          row(btn('Edit',()=>start(x,true)),btn('Copy / override',()=>start({...x,project:'',name:x.name}))))),db.presets.length>0&&!visible.length&&empty('No matching presets.')),
        h('h2',{className:'heading'},'Start from a template'),suggestions)
    }
    const rolesWith=words=>book.filter(x=>[x.role.role,x.role.job||'',x.role.mandate,...x.teams.map(t=>t.name),...x.copies.map(r=>r.selection?.model||'')].join(' ').toLowerCase().includes(words.trim().toLowerCase()))
    // Changes all ticked roles together. It stays in view, says what becomes of each role, and saves all or nothing.
    function mixer(on,shown){
      const pool=everyModel(models),now={...idle,...mix},set=patch=>mixTo({...now,...patch}),{changes,unfit,long}=remix(on,now,pool),aim=pool.find(m=>nameOf(m)===now.model),asking=warned===-2
      const levels=[...new Set((aim?[aim]:now.model?[]:on.flatMap(x=>x.copies).map(r=>offered(pool,r.selection)).filter(Boolean)).flatMap(m=>m.efforts))],n=new Set(changes.map(c=>c.was)).size,rest=shown.filter(x=>!on.includes(x))
      const told={selection:s=>s?withEffort(s):'chosen at staffing',scope:s=>rightsOf[s],tools:s=>s||'no tool instructions',job:s=>s||'no job'},done=()=>{warn(-1);tick1([]);mixTo(idle)},writes=now.tools==='set'||now.tools==='add'
      const touched=new Set([...changes.map(c=>c.was),...unfit.map(x=>x.replace(/ \([^(]*\)$/,'')),...long]),chosen=now.model||now.effort||now.scope||now.job||now.tools==='none'||writes&&now.text.trim()
      // Copies of a role in different teams that would read the same are one entry.
      const shows=[...new Set(changes.map(c=>JSON.stringify([c.was,...Object.keys(c.to).map(k=>[told[k](c.from[k]),told[k](c.to[k])])])))].map(x=>JSON.parse(x))
      return h('section',{className:'mixer','aria-label':'Change several roles'},
        h('div',{className:'mixTop'},h('strong',{role:'status'},many(on.length,'role')+' selected'),rest.length>0&&btn('Select all '+shown.length+(query.trim()?' found':''),()=>tick1([...on,...rest].map(x=>x.role.role))),btn('Clear selection',done),
          h('button',{className:'primary',disabled:!changes.length||asking,onClick:async()=>{if(await run('roleSet',{changes}))done()}},n?'Change '+many(n,'role'):'Change roles')),
        h('div',{className:'mixSet'},select('Keep each job',jobs1.map(j=>[j.name,j.name+' · '+trades[j.kind][0]]),now.job,job=>set({job}),'Job for the selected roles'),select('Keep each model',[...pool.filter(m=>!m.unused).map(m=>[nameOf(m),m.model+' · '+m.provider+left(m)]),['none','Choose at staffing']],now.model,model=>{const m=pool.find(m=>nameOf(m)===model);set({model,effort:model==='none'||m&&now.effort!=='default'&&!m.efforts.includes(now.effort)?'':now.effort})},'Model for the selected roles'),
          levels.length>0&&select('Keep each effort',[['default','Default effort'],...levels.map(e=>[e,e])],now.effort,effort=>set({effort}),'Effort for the selected roles'),
          select('Keep each scope',[['inherit','DSH default · may edit files'],['read only','Read only'],['workspace edits','Workspace edits'],[wide,'Full access · risky']],asking?wide:now.scope,scope=>{if(scope===wide&&now.scope!==wide){set({scope:''});return warn(-2)}warn(-1);set({scope})},'Scope for the selected roles'),
          select('Keep tool instructions',[['set','Replace tool instructions'],['add','Add to tool instructions'],['none','Remove tool instructions']],now.tools,tools=>set({tools}),'Tool instructions for the selected roles')),
        writes&&h('input',{'aria-label':'Tool instructions to '+(now.tools==='add'?'add':'use'),placeholder:'e.g. Read and search only',maxLength:400,value:now.text,onChange:e=>set({text:e.target.value})}),
        roleRisk({value:now.scope,set:scope=>set({scope}),asking,ask:on=>warn(on?-2:-1),all:true}),
        changes.length>0?h('ul',{className:'mixes'},...shows.map(([was,...lines],i)=>h('li',{key:i},h('strong',null,was),...lines.map(([a,b])=>h('div',{key:a+b},h('span',null,a),' → ',h('b',null,b)))))):!asking&&h('small',null,unfit.length||long.length?'':chosen?'The selected roles have this already.':writes?'Write the tool instructions.':'Choose what to change. What you keep stays as it is for each role.'),
        n>0&&touched.size<on.length&&h('small',null,'The other selected roles stay as they are.'),
        unfit.length>0&&h('small',{className:'warn'},'Model and effort not changed, because the model does not have this effort: '+unfit.join(', ')),
        long.length>0&&h('small',{className:'warn'},'Tool instructions not changed, because they would be longer than 400 characters: '+long.join(', ')))
    }
    function roleList(){
      const shown=rolesWith(query),on=book.filter(x=>ticked.some(t=>t.toLowerCase()===x.role.role.toLowerCase())),flip1=x=>tick1((on.includes(x)?on.filter(y=>y!==x):[...on,x]).map(y=>y.role.role)),open=x=>{warn(-1);ask(false);shape({was:x.role.role,base:x.role,role:{...x.role},all:false})}
      return h('div',null,parts1,bar(h('h2',null,'Role library'),btn('+ New role',()=>{warn(-1);shape({was:'',role:blank()})},'primary')),
        h('aside',null,'Every role of your teams, once. Change a role here and it changes in each team that has it. New roles you approve in a plan are kept here too, and planners choose from this list before they suggest another one. Tick several roles to change their jobs, models, efforts, scopes or tool instructions together.'),
        book.length>0&&bar(input('Search roles, jobs, teams or models',query,search),shown.length>1&&!on.length&&btn('Select all '+shown.length+(query.trim()?' found':''),()=>tick1(shown.map(x=>x.role.role)))),
        h('div',{className:'grid'},...shown.map(x=>h('section',{key:x.role.role,className:'preset role1'+(on.includes(x)?' ticked':''),style:{'--tone':x.teams[0]?.color||(x.teams[0]?identity(x.teams[0].name).tone:'#8b93a1')}},bar(h('label',{className:'tick'},h('input',{type:'checkbox','aria-label':'Select '+x.role.role,checked:on.includes(x),onChange:()=>flip1(x)}),h('h2',null,x.role.role)),x.steps>0&&h('small',null,many(x.steps,'step')+' so far')),
          h('div',{className:'line'},h('div',null,h('small',null,x.role.mandate),using(x.role),h('div',{className:'chips in'},...(x.teams.length?[h('small',null,x.teams.length>1?'In the teams':'In the team')]:[]),...(x.teams.length?x.teams.map(t=>chip(t.name+(t.project?' · '+scope(t):''),t.color||identity(t.name).tone)):[h('small',null,'Not in a team yet')])),
            x.differs.length>0&&h('small',{className:'warn'},'Not the same in every team: '+x.differs.join(', ')))),
          row(btn('Edit',()=>open(x)),!x.teams.length&&btn(confirm===x.role.role?'Confirm removal':'Remove',async()=>{if(confirm!==x.role.role)return ask(x.role.role);await run('removeRole',{was:x.role.role});ask(false)}))))),
        !book.length&&empty('No roles yet. They come with your teams, or create one here.'),book.length>0&&!shown.length&&empty('No matching roles.'),on.length>0&&mixer(on,shown))
    }
    function roleEditor(){
      const r=one.role,mine=book.find(x=>one.was&&x.role.role===one.was),update=patch=>{ask(false);shape({...one,role:{...r,...patch}})},teams=mine?.teams||[],low=s=>s.trim().toLowerCase()
      const taken=book.some(x=>low(x.role.role)===low(r.role)&&low(r.role)!==low(one.was)),long=!r.role.trim()||!r.mandate.trim()||r.role.trim().length>80||r.mandate.trim().length>1000||(r.tools||'').trim().length>400
      const issue=taken?'There is already a role with this name.':long?'Give it a name (1–80 characters) and responsibilities (1–1000).':!jobNamed(r.job)?'Choose a job for it.':''
      const full={role:r.role.trim(),mandate:r.mandate.trim(),job:r.job||'',scope:r.scope||'inherit',tools:(r.tools||'').trim(),selection:r.selection||null,fallbacks:r.fallbacks||[]},before=one.base&&{role:one.base.role,mandate:one.base.mandate,job:one.base.job||'',scope:one.base.scope||'inherit',tools:one.base.tools||'',selection:one.base.selection||null,fallbacks:one.base.fallbacks||[]}
      const patch=before&&!one.all?Object.fromEntries(Object.entries(full).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(before[k]))):full
      return h('div',null,bar(h('h2',null,one.was||'New role'),btn('Cancel',()=>shape(null))),
        h('aside',null,!one.was?'Teams can use this role as soon as it is saved. Planners know it too.':teams.length?'Changes go to '+teams.map(t=>t.name).join(', ')+'. Work that is already planned keeps the role as it was.':'No team has this role yet. Planners can use it for new teams.'),
        mine?.differs.length>0&&h('div',{className:'planItem'},h('small',{className:'warn'},'Not the same in every team: '+mine.differs.join(', ')+'. Only what you change below is changed in all of them.'),h('label',{className:'row flip'},h('input',{type:'checkbox',checked:one.all,onChange:e=>shape({...one,all:e.target.checked})}),'Make everything below the same in all of them')),
        h('div',{className:'builder solo'},h('section',null,field('Role name',input('Role',r.role,role=>update({role}))),...common(r,update,0))),
        h('div',{className:'teamBar actions'},h('small',{role:'status'},issue),h('button',{className:'primary',disabled:!!issue||!Object.keys(patch).length,onClick:async()=>{if(await run('saveRole',{was:one.was||undefined,role:patch})){shape(null);search('')}}},teams.length>1?`Save in ${teams.length} teams`:'Save role')))
    }
    // The fields of a role below its name, for a team and for the library.
    const common=(r,update,at)=>[
            h('div',{className:'part1'},h('strong',null,'Job'),h('small',null,'What Workstreams does with its steps. Planners look for it.'),jobPick(r,update)),
            field('Responsibilities',input('Responsibilities',r.mandate,mandate=>update({mandate}),true)),
            h('div',{className:'part1'},h('strong',null,'Model'),h('small',null,'Optional until staffing'),picker(models,r.selection,selection=>update({selection}),true),h(Spares,{models,own:r.selection,list:r.fallbacks,set:fallbacks=>update({fallbacks})}),
            r.selection&&!models.some(m=>m.provider===r.selection.provider&&m.model===r.selection.model)&&row('Unavailable: '+r.selection.model,btn('Clear model',()=>update({selection:null})))),
            pair(field('Scope',h(RoleRights,{value:r.scope,set:scope=>update({scope}),asking:warned===at,ask:on=>warn(on?at:-1)})),field('Tool instructions',input('e.g. Read and search only',r.tools||'',tools=>update({tools})))),roleRisk({value:r.scope,set:scope=>update({scope}),asking:warned===at,ask:on=>warn(on?at:-1)}),
            h('small',null,(r.scope===wide?'':'DSH\'s sandbox enforces the scope. ')+'Tool instructions are guidance only.')]
    // The list of jobs, by the kind of work, and what a new or changed one needs.
    function jobList(){
      const users=j=>book.filter(x=>x.copies.some(r=>r.job===j.name))
      return h('div',null,parts1,bar(h('h2',null,'Jobs'),btn('+ New job',()=>{ask(false);craft({was:'',name:'',kind:'make',about:'',area:'',files:'',how:''})},'primary')),
        h('aside',null,'Every role has a job. The job decides what Workstreams does with its steps, whatever the role is called and may do. Planners first choose the jobs a piece of work needs, then the roles for them. Add any job your work has, it does not have to be about software.'),
        ...Object.entries(trades).map(([kind,[name,tone,does]])=>{const list=jobs1.filter(j=>j.kind===kind);return h('section',{key:kind,className:'jobKind',style:{'--tone':tone}},h('div',{className:'jobHead'},h('h2',null,name),h('small',null,does)),
          list.length?h('div',{className:'grid'},...list.map(j=>{const used=users(j);return h('section',{key:j.name,className:'preset'},bar(h('h2',null,j.name)),h('div',{className:'line'},h('div',null,h('small',null,j.about),j.area&&h('small',{className:'jobArea'},h('b',null,'Only this job: '),j.area+(j.files?.length?' ('+j.files.map(f=>'.'+f).join(', ')+')':'')),j.how&&h('small',{className:'jobArea'},h('b',null,'Told to its roles: '),j.how),
            h('div',{className:'chips in'},h('small',null,used.length?'Roles':'No role has this job yet'),...used.map(x=>chip(x.role.role,tone))))),
            row(btn('Edit',()=>{ask(false);craft({was:j.name,name:j.name,kind:j.kind,about:j.about,area:j.area||'',files:(j.files||[]).join(', '),how:j.how||''})}),!used.length&&btn(confirm==='job '+j.name?'Confirm removal':'Remove',async()=>{if(confirm!=='job '+j.name)return ask('job '+j.name);await run('removeJob',{was:j.name});ask(false)})))})):h('small',null,'No job of this kind yet.'))}))
    }
    function jobEditor(){
      const j=made,set=patch=>craft({...j,...patch}),files=lineList1(j.files),clash=jobNamed(j.name)&&j.name.trim().toLowerCase()!==j.was.toLowerCase(),moved=j.was&&jobNamed(j.was)?.kind!==j.kind
      const issue=clash?'There is already a job with this name.':!j.name.trim()||j.name.trim().length>60?'Give it a name (1–60 characters).':!j.about.trim()||j.about.trim().length>300?'Say when to use it (1–300 characters).':files.some(f=>!/^[a-z0-9]{1,12}$/.test(f))||files.length>40?'Write file endings like glb, fbx.':files.length&&!j.area.trim()?'Say what work belongs only to this job, or leave out the file endings.':j.area.trim().length>300||j.how.trim().length>600?'Keep the work under 300 and the instructions under 600 characters.':''
      return h('div',null,bar(h('h2',null,j.was||'New job'),btn('Cancel',()=>craft(null))),
        h('div',{className:'builder solo'},h('section',null,field('Name',input('For example Translator',j.name,name=>set({name}))),
          h('div',{className:'part1'},h('strong',null,'Kind of work'),h('div',{className:'jobKinds',role:'group','aria-label':'Kind of work'},...Object.entries(trades).map(([k,[name,tone,does]])=>h('button',{key:k,'aria-pressed':j.kind===k,className:j.kind===k?'on':'',style:{'--tone':tone},onClick:()=>set({kind:k})},h('strong',null,name),h('small',null,does)))),
            moved&&h('small',null,'Counts for new plans. Work that is planned already goes on as you approved it.')),
          field('When to use it (planners read this)',input('For example: Translates texts and checks them with a native speaker’s eye.',j.about,about=>set({about}),true)),
          h('details',{open:!!(j.area||j.files||j.how)||undefined},h('summary',null,'Work of its own and instructions (optional)'),
            field('Work that only this job may do',input('For example: All translated texts',j.area,area=>set({area}))),
            field('Its files, by ending',input('For example: po, xliff',j.files,files=>set({files}))),h('small',null,'If another role changes such a file, you see a warning. Small faults in them go to this job.'),
            field('What every role with this job is told',input('For example: Keep names and numbers as they are.',j.how,how=>set({how}),true))))),
        h('div',{className:'teamBar actions'},h('small',{role:'status'},issue),h('button',{className:'primary',disabled:!!issue||busy,onClick:async()=>{if(await run('saveJob',{was:j.was||undefined,job:{name:j.name,kind:j.kind,about:j.about,area:j.area,files,how:j.how}}))craft(null)}},'Save job')))
    }
    function editor(){
      const list=draft.roles,r=list[active],total=list.reduce((n,x)=>n+(x.count||1),0)
      const change=patch=>{ask(false);edit({...draft,...patch})}
      const update=patch=>change({roles:list.map((x,i)=>i===active?{...x,...patch}:x)})
      const insert=x=>{change({roles:[...list,x]});focus(list.length)}
      function move(to){const roles=list.slice();roles.splice(to,0,...roles.splice(active,1));change({roles});focus(to)}
      const invalid=list.findIndex(x=>!x.role.trim()||!x.mandate.trim()||x.role.trim().length>80||x.mandate.trim().length>1000||(x.tools||'').trim().length>400||!x.job)
      const clash=!draft.replace&&db.presets.some(x=>x.name===draft.name.trim()&&(x.project||'')===(draft.project||''))
      const issue=clash?'Name already used here. Rename or choose a different project.':!draft.name.trim()||draft.name.trim().length>60?'Use a preset name of 1–60 characters.':total>12?'Reduce instances to 12 or fewer.':invalid>=0?`Check role ${invalid+1}: name (1–80), job, responsibilities (1–1000), tools (up to 400).`:''
      const saved=book.map(x=>[[x.role.role,x.role.selection?.model].filter(Boolean).join(' · '),x.role]),plain=x=>({...blank(),selection:null,fallbacks:undefined,tools:'',scope:'inherit',...x,count:1})
      return h('div',null,bar(h('h2',null,draft.replace?draft.name+' · '+scope(draft):'New preset'),row(h('span',{className:total>12?'warn':'pill'},`${total} / 12 serial sessions`),btn('Cancel',()=>edit(null)))),
        !draft.replace&&pair(field('Preset name',input('Preset name',draft.name,name=>change({name}))),field('Available in',select('Global',projects,draft.project||'',project=>change({project})))),
        field('Use for (helps the planner choose this team)',input('e.g. Features that change both code and pages',draft.about||'',about=>change({about}))),
        h('div',{className:'hues',role:'group','aria-label':'Color'},h('small',null,'Color'),...Object.entries(palette).map(([name,c])=>h('button',{key:c,'aria-label':name,title:name,'aria-pressed':draft.color===c,className:draft.color===c?'on':'',style:{'--tone':c},onClick:()=>change({color:c})})),
          h('label',{className:Object.values(palette).includes(draft.color)?'':'on',title:'Your own color'},'Custom',h('input',{type:'color','aria-label':'Custom color',value:draft.color||palette.Blue,onChange:e=>change({color:e.target.value})}))),
        h('aside',null,'Same-name project presets override global ones. Changes apply to future staffing only.'),
        h('div',{className:'builder'},h('div',{className:'roster'},...list.map((x,i)=>h('button',{key:i,style:{'--tone':colors[i%4]},className:i===active?'on':'','aria-pressed':i===active,onClick:()=>focus(i)},h('span',{className:'count'},i+1),h('span',null,x.role||'Untitled role',h('small',null,`${x.count||1} × ${withEffort(x.selection)||'Choose later'}${chained(x)}`)))),total<12&&btn('+ Role',()=>insert(blank())),total<12&&saved.length>0&&select('+ From the role library',saved.map(([label],i)=>[i,label]),'',v=>{if(v!=='')insert(plain(saved[v][1]))})),
          h('section',null,bar(h('strong',null,`Role ${active+1} of ${list.length}`),row(active>0&&btn('Move up',()=>move(active-1)),active<list.length-1&&btn('Move down',()=>move(active+1)),total<12&&btn('Duplicate',()=>insert({...r,count:1})),list.length>1&&btn('Remove',()=>{change({roles:list.filter((_,i)=>i!==active)});focus(Math.max(0,active-1))}))),
            saved.length>0&&select('Replace with a role from the library',saved.map(([label],i)=>[i,label]),'',v=>{if(v!=='')update(plain(saved[v][1]))}),
            pair(field('Role name',input('Role',r.role,role=>update({role}))),field('Serial instances',select('Instances',Array.from({length:12},(_,i)=>[i+1,i+1]),r.count||1,v=>update({count:Number(v)||1})))),
            ...common(r,update,active))),
        h('div',{className:'teamBar actions'},draft.replace&&btn(confirm===true?'Confirm removal, its roles stay in the library':'Remove preset',async()=>{if(confirm!==true)return ask(true);if(await run('removePreset',{project:draft.project,name:draft.name,replace:true}))edit(null)},'danger'),h('small',{role:'status'},issue),
          h('button',{className:'primary',disabled:!!issue,onClick:async()=>{if(await run('savePreset',draft)){edit(null);search('');filterBy('')}}},'Save preset')))
    }
    return h('fieldset',{disabled:busy,className:'projects teams',style:{border:0,minWidth:0,padding:0}},draft?editor():one?roleEditor():made?jobEditor():part==='jobs'?jobList():part==='roles'?roleList():part==='models'?h(RoleStats,{db,tabs:parts1}):library())
  }
  // Steps that have not started, of an objective or of a milestone's parts.
  const ahead=x=>x.index<0||['accepted','staffing','backlog'].includes(x.state)?[]:x.items.map((item,index)=>({x,item,index})).slice(x.index+(x.live?1:0))
  // Sessions that plan: the first one, and those that plan the changes the owner asked for.
  const planned=(o,r)=>!r.vets&&(r.index<0||!!o.items[r.index]?.plan&&r.role===o.items[r.index].role)
  // The first step that can still be changed, and how many steps count for the size of the team.
  const open1=o=>Math.max(0,o.index)+(o.items[o.index]?.plan?1:0)
  const sized=items=>items.slice(items.findLastIndex(x=>x.plan)+1).filter(x=>!x.round&&!x.merge&&!x.sift&&!x.mend).length
  const begun=x=>!!x.live||x.runs.some(r=>r.index>=0)
  const alike=(a,b)=>a?.provider===b?.provider&&a?.model===b?.model&&(a?.reasoningEffort||'')===(b?.reasoningEffort||'')
  // Other models for work that was already approved, one choice for each role of each team.
  function Models({p,o,models,presets,act}){
    const all=[o,...parts(p,o)].flatMap(ahead),old=[...new Set(all.map(s=>s.x).filter(begun))],mixed=o.milestone&&old.length>0&&all.some(s=>!begun(s.x))
    const [picks,set]=K('models '+o.id,{}),[lists,order]=K('models spare '+o.id,{}),[more,also]=K('models all '+o.id,false),list=mixed&&!more?all.filter(s=>!begun(s.x)):all
    const key=s=>(s.x.team||'')+'\n'+s.item.role,teams=new Map()
    for(const s of list){const name=s.x.team||'',roles=teams.get(name)||new Map();teams.set(name,roles);roles.set(s.item.role,[...(roles.get(s.item.role)||[]),s])}
    const sameList=(a=[],b=[])=>a.length===b.length&&a.every((x,i)=>alike(x,b[i])),changes=list.filter(s=>picks[key(s)]&&!alike(picks[key(s)],s.item.selection)||lists[key(s)]&&!sameList(lists[key(s)],s.item.fallbacks)),where=new Set(changes.map(s=>s.x))
    return h('div',{className:'swaps'},h('aside',null,'For steps that have not started. Running sessions keep their model, and your team library stays as it is.'),
      mixed&&h('div',{className:'planItem'},h('div',{className:'chips',style:{'--tone':colors[1]}},h('button',{'aria-pressed':more,className:more?'on':'',onClick:()=>also(!more)},(more?'✓ ':'')+'Also later steps of '+(old.length>4?old.length+' objectives that have started':old.map(x=>x.key||title(x)).join(', '))))),
      h('div',{className:'planGrid'},...[...teams].map(([name,roles])=>{
        const mine=presets.find(t=>t.name===name&&(!t.project||t.project===p.id))?.roles||[],saved=[...roles].map(([role,steps])=>[role,steps,mine.find(r=>r.role===role)]).filter(([,steps,r])=>r?.selection&&steps.some(x=>!alike(r.selection,x.item.selection)||!sameList(r.fallbacks,x.item.fallbacks)))
        return h('section',{key:name,className:'planItem'},h('div',{className:'teamBar',style:{margin:0}},h('h2',null,name||'Steps still to come'),saved.length>0&&btn('Use the models from your library',()=>{set({...picks,...Object.fromEntries(saved.map(([role,,r])=>[name+'\n'+role,r.selection]))});order({...lists,...Object.fromEntries(saved.map(([role,,r])=>[name+'\n'+role,r.fallbacks||[]]))})})),
          ...[...roles].map(([role,steps])=>{const now=[...new Set(steps.map(s=>withEffort(s.item.selection)||'no model'))],k=name+'\n'+role,s=picks[k]
            return h('div',{key:role,className:'role'},h('div',null,h('strong',null,role),h('small',null,many(steps.length,'step'))),h('div',null,h('small',null,s&&!steps.every(x=>alike(s,x.item.selection))?now.join(' and ')+' → '+withEffort(s):'Now '+now.join(' and ')),picker(models,s||(now.length===1?steps[0].item.selection:null),v=>{const next={...picks};if(v)next[k]=v;else delete next[k];set(next)},true),h(Spares,{models,own:s||steps[0].item.selection,list:lists[k]||steps[0].item.fallbacks,set:v=>order({...lists,[k]:v})})))}))})),
      h('div',{className:'teamBar actions'},h('small',{role:'status'},changes.length?many(changes.length,'step')+' in '+many(where.size,'objective')+' will change.':'Pick another model to change it.'),
        h('button',{className:'primary',disabled:!changes.length,onClick:()=>act('remodel',{steps:changes.map(s=>({id:s.x.id,index:s.index,role:s.item.role,selection:picks[key(s)]||s.item.selection,...(lists[key(s)]?{fallbacks:lists[key(s)]}:{})}))}).then(ok=>{if(ok){set({});order({})}})},'Change models')))
  }
  // swap: another team for approved work that has not started.
  // The computer a step is bound to: its ID, '' for this PC, undefined or null for any. Only asked when there are others.
  const seatName=on=>on===''?'this PC':hostNames[on]||'a removed computer'
  const seatPick=(on,set,who)=>(on??null)===null&&!Object.keys(hostNames).length?false:h('label',{className:'seat'},h('span',null,who?who+' runs on':'Runs on'),select('Any computer',[['here','This PC'],...Object.entries(hostNames),...(on&&!hostNames[on]?[[on,'A removed computer']]:[])],(on??null)===null?'':on||'here',v=>set(v===''?undefined:v==='here'?'':v),(who?who+' runs on':'Runs on')))
  // Two tests in a row can start together, when the project allows it: that needs another computer.
  const pairable=(items,i)=>i>0&&[items[i],items[i-1]].every(x=>x&&workOf(x)==='test'&&!x.plan&&!x.merge&&!x.advice&&!x.sift)
  const pairPick=(on,set)=>h('label',{className:'seat'},h('input',{type:'checkbox','aria-label':'At the same time as the test before it',checked:!!on,onChange:e=>set(e.target.checked)}),h('span',null,'At the same time as the test before it'))
  // What counts as done. The team works by it and the reviews judge by it. Only the owner changes it.
  const goalList=(list,start=1)=>h('ol',{className:'goalList',start},...list.map((x,i)=>{const at=x.search(/\s+Check:\s/);return h('li',{key:i},...inline(at<0?x:x.slice(0,at)),at>=0&&h('small',{key:'check',className:'howTo'},...inline(x.slice(at).trim())))})),lineList=s=>s.split('\n').map(x=>x.trim()).filter(Boolean)
  const listless=o=>!o.milestone&&!o.checklist&&o.items.length>0&&!['accepted','verification'].includes(o.state)&&o.items.slice(Math.max(0,o.index)).some(x=>!x.plan&&!x.merge&&!x.sift&&!x.mend)
  // Review while building: after which points the reviewer looks at the work. See engine/gates.js.
  const gateSteps=items=>items.some((x,i)=>i&&workOf(x)==='check'&&!x.merge&&!x.plan&&!x.advice&&!x.sift&&!x.on&&workOf(items[i-1])==='make'&&!items[i-1].merge)
  const gatePick=(cuts,n,set)=>n>1&&h('div',{className:'gatePick',role:'group','aria-label':'The reviewer checks after point'},h('span',null,'The reviewer checks after point'),...Array.from({length:n-1},(_,i)=>i+1).map(i=>{const on=cuts.includes(i);return h('button',{key:i,'aria-pressed':on,'aria-label':'After point '+i,className:on?'on':'',disabled:!on&&cuts.length>2,onClick:()=>set(on?cuts.filter(x=>x!==i):[...cuts,i].sort((a,b)=>a-b))},i)}),h('span',null,cuts.length?'and at the end':'only at the end'))
  const gateSays={ready:['Waits for its check','#db982f'],joined:['Checked with the next part','#7f8a97'],checking:['Being checked','#528ff2'],passed:['Passed','#24ae8b'],findings:['Findings sent back','#db982f'],unclear:['Checked at the end','#7f8a97']}
  function gateList(o){
    const list=o.checklist.list,g=o.gates,over=['verification','accepted'].includes(o.state);let from=0
    return h('div',{className:'gates'},...[...g.cuts,list.length].map((to,i,all)=>{
      const start=from,end=i===all.length-1,last=g.list?.findLast(x=>x.n===i+1),held=!end&&Array.from({length:to-start},(_,j)=>start+j+1).every(n=>g.held?.[n]);from=to
      const [label,tone]=over?['Done','#24ae8b']:held?gateSays.passed:last?.state==='passed'?['Changed since, checked again','#db982f']:gateSays[last?.state]??(end?['Final review','#7f8a97']:['Not reached','#7f8a97'])
      return h('div',{key:i,className:'gate'},h('div',{className:'chips'},h('strong',null,end?'End':'Gate '+(i+1)),chip(label,tone,last?.found?.join('\n')||undefined)),goalList(list.slice(start,to),start+1),!over&&!held&&last?.found?.length>0&&h('small',null,'Found: '+last.found.join(' · ')))
    }))
  }
  function Counts({o,act,pairs}){
    const c=o.checklist,list=c?.list||[],[draft,set]=K('counts '+o.id,null),lines=lineList(draft??''),bad=lines.length>15?'Use up to 15 points.':lines.some(x=>x.length>500)?'Keep each point under 500 characters.':'',open=o.state!=='accepted'
    return h('section',null,h('h2',null,'Counts as done when',list.length>0&&h('span',{className:'count'},list.length)),
      draft!==null?h('div',{className:'goalForm'},input('One point per line, each something you can see, run or measure',draft,set,true),row(h('button',{className:'primary',disabled:!!bad||lines.join('\n')===list.join('\n'),onClick:()=>act('checklist',{list:lines}).then(ok=>ok&&set(null))},'Save list'),btn('Cancel',()=>set(null)),h('small',{className:bad?'warn':''},bad||(o.live?o.live.role+' keeps the text it has. The next step gets this.':'The team works by this and the reviews judge by it.')))):
        list.length?o.gates?.cuts.length?gateList(o):goalList(list):h('aside',null,'No list yet. The team and its reviews go by the description and the assignments.'),
      draft===null&&o.gates?.off&&h('p',{className:'todo'},'Not checked while it is built any more, so the review comes at the end: '+o.gates.off),
      draft===null&&pairs&&open&&!o.live&&!o.gates?.list?.length&&!o.runs.some(r=>r.index>=0)&&gateSteps(o.items)&&gatePick(o.gates?.cuts||[],list.length,cuts=>act('gates',{cuts})),
      draft===null&&row(open&&btn(list.length?'Change':'Write the list',()=>set(list.join('\n'))),c&&h('small',null,{planner:'Written by the planner',lead:'Written by the lead, and you agreed',owner:'Written by you'}[c.by]+', '+stamp(c.at)+(open?'. Only you can change it.':'.'))))
  }
  // Planned as one objective, but too big for that.
  function Grow({o,models,act}){
    const at=`grow ${o.id} ${o.runs.length} `,[wish,say]=K(at+'wish',''),[planner,choose]=K(at+'planner',o.planner)
    return h('details',{className:'revise'},h('summary',null,'Too big for one objective?'),h('aside',null,'The planner can make it a milestone: several objectives, each with a team of its own, that run at the same time where they can. The new plan replaces this one.'),
      input('How should it be split? (optional)',wish,say,true),row(picker(models,planner,choose),btn('Plan it as a milestone',()=>act('replan',{milestone:true,selection:planner,feedback:wish}))))
  }
  function Staffing({side,o,models,presets,act,initial,submit,send,swap}){
    const revise=o&&o.state!=='staffing'&&!swap,more=o&&!swap&&!send&&!!o.items[o.index]?.plan,[from,chose]=K(`staff ${o?.id} ${o?.history?.length} team`,'')
    const at=`staff ${o?.id} ${swap?'swap '+o.history.length:o?.runs.length} ${!!revise} ${send?'suggested ':''}`,[items,set]=K(at+'items',initial||o.items.slice(swap?0:open1(o))),[name,save]=K(at+'name',!revise&&o?.from?.fresh?o.from.name:''),[warned,warn]=S(-1)
    const sorts=o&&!o.parent?goods(o).filter(y=>o.sorted?.includes(y.id)):[]
    function update(i,patch){set(items.map((x,j)=>i===j?{...x,...patch}:x))}
    const roles=presets.flatMap(p=>p.roles.map(r=>({count:1,tools:'',scope:'inherit',selection:null,fallbacks:undefined,...r,label:p.name+(p.project?' · project':'')+' · '+r.role}))).concat(single1.map(r=>({count:1,tools:'',scope:'inherit',selection:null,fallbacks:undefined,...r,label:'Without a team · '+r.role})))
    const total=items.reduce((n,x)=>n+(x.count||1),0),limit=12-(revise?sized(o.items.slice(0,open1(o)+(send?1:0))):0)
    return card(`${total} / ${limit} serial sessions`,h('aside',null,'Each instance runs in order in a fresh session. Read only is enforced. Tool instructions are guidance only. '+(submit?'Models are optional until approval.':swap?'Check each assignment before saving.':'Check each assignment before approving.')),
      !submit&&presets.length>0&&select('Replace team · retain tasks by position',presets.map((x,i)=>[i,x.name+' · '+x.roles.length+' roles']),'',v=>{if(v!==''){chose(presets[v].name);set(presets[v].roles.map((r,i)=>({...r,task:items[i]?.task||'',...(items[i]?.files?{files:items[i].files}:{}),...(typeof items[i]?.on==='string'?{on:items[i].on}:{})})))}}),
      ...items.map((x,i)=>h('section',{key:i},row(h('strong',null,`0${i+1}`.slice(-2)),x.novel&&h('span',{className:'pill fresh',title:x.why},'New role'),roles.length>0&&select('Reuse role',roles.map((r,j)=>[j,r.label]),'',v=>{if(v!=='')update(i,roles[v])}),btn('Remove',()=>set(items.filter((_,j)=>j!==i))),i>0&&btn('Move up',()=>{const a=items.slice();a.splice(i-1,0,...a.splice(i,1));set(a)})),
         input('Role',x.role,v=>update(i,{role:v})),jobPick(x,patch=>update(i,patch)),input('Responsibilities',x.mandate,v=>update(i,{mandate:v})),
         row(h(RoleRights,{value:x.scope,set:scope=>update(i,{scope}),asking:warned===i,ask:on=>warn(on?i:-1)}),select('Instances',Array.from({length:12},(_,j)=>[j+1,`${j+1} × serial`]),x.count||1,v=>update(i,{count:Number(v)||1}))),
         roleRisk({value:x.scope,set:scope=>update(i,{scope}),asking:warned===i,ask:on=>warn(on?i:-1)}),input('Tool instructions, e.g. read and grep only',x.tools||'',v=>update(i,{tools:v})),!submit&&input('Assignment & acceptance criteria',x.task||'',v=>update(i,{task:v}),true),!submit&&sorts.length>0&&h(PassOn,{list:sorts,on:x.files,set:files=>update(i,{files})}),picker(models,x.selection,v=>update(i,{selection:v}),true),h(Spares,{models,own:x.selection,list:x.fallbacks,set:fallbacks=>update(i,{fallbacks})}),!submit&&seatPick(x.on,on=>update(i,{on})),!submit&&side&&pairable(items,i)&&pairPick(x.beside,beside=>update(i,{beside})),
         x.selection&&!offered(models,spareOf(models,x))&&h('small',null,x.selection.model+' cannot start now. This step waits until it has quota again.'))),
       btn('+ Role',()=>set([...items,blank()])),!submit&&!send&&!swap&&h('aside',null,name.trim()?'Saved to your team library when you approve, so later work can reuse it. Clear the name to skip that.':'Give the team a name to save it to your library.'),!submit&&!send&&!swap&&input('Save team as global preset (optional)',name,save),
       h('button',{className:'primary',disabled:!total||total>limit,onClick:()=>swap?act('crew',{items,team:from}):send?send(items):submit?submit(items):act(revise?'restaff':'approve',{items,preset:name})},swap?'Save team':send?o.asks?.misfit?'Use this team':'Use the changed team':submit?'Save preset':more?'Approve these steps':revise?'Approve remaining sessions & resume':'Approve & start'),
       !submit&&!revise&&!swap&&!more&&!o.parent&&h('button',{disabled:!total||total>limit,onClick:()=>act('approve',{items,preset:name,later:true})},'Approve, start later'))
  }
  let openSession,openLimits
  const sessionButton=r=>r.host?h('span',{className:'pill',title:'This session runs in DeepSeek Harness on that computer'},'On '+hostName(r.host)):btn(t('open'),()=>openSession(r.sid))
  // wide: the control needs the whole width, so it stands below the text.
  const setting=(name,control,help,tour,wide)=>h('div',{key:name,className:'setting'+(wide?' wide':''),'data-tour':tour},h('strong',null,name),h('div',{className:'control'},control),help&&h('aside',null,help))
  function Home({home,run,pick}){
    const [value,set]=K('folder',home),same=value.trim()===home
    return setting('Worktree folder',h('div',{className:'path'},input('Worktree folder',value,set),btn(t('browse'),async()=>{const at=await pick();if(at)set(at)}),
      h('button',{className:'primary',disabled:same||!value.trim(),onClick:()=>run('settings',{home:value})},'Save folder')),
      'Each objective gets its own folder here, such as WEB-1. It is created when needed and must be outside your projects. Changing it does not move existing worktrees.','home',true)
  }
  const synced=p=>p.autosync!==false&&p.sync?.known
  const pending=p=>p.memoryError||p.memory?.draft&&p.reviewed===undefined
  // Paused by the owner while its session is still busy with the step. The second text is from before 0.2.24.
  // Set while everything is paused: {at,now,until}
  let resting
  const pausing=o=>!!o.live&&o.state==='paused'&&/^(Pauses when|No new assignments)/.test(o.note||'')
  const asksYou=o=>!!(o.input||o.open?.length)
  const wants=x=>!!x&&!!(x.question||x.team||x.misfit||x.changes||x.research||x.done)
  // Something for the owner: a question, a decision or a fault. What he paused himself (o.aside) is none by itself.
  const calls=o=>o.input||o.open?.length>0||o.lacks&&o.state==='queued'||['blocked','paused','staffing','verification'].includes(o.state)&&!pausing(o)&&!(o.aside&&!wants(o.asks))
  // The milestones he paused, by their objectives. What belongs to one is put aside with it, also its questions, until he continues it.
  let under=new Map()
  const atWork=o=>!!o.live&&!o.live.rested&&!o.dry&&!(o.input&&(o.still||under.get(o.id)?.still)),shelved=o=>!!(o.aside||under.has(o.id)||o.parent&&o.state==='backlog')&&o.state!=='accepted'&&!atWork(o)
  const attention=o=>calls(o)&&!shelved(o)
  const asked=(p,o)=>{const l=shelved(o)?[o,...parts(p,o)].filter(calls):[],q=l.filter(x=>asksYou(x)||x.asks?.question||x.asks?.research).length;return !l.length?'':q===l.length?plural(q,'question')+' waiting':l.length+' waiting for you'}
  // Standalone objectives wait for at most one other; parts of a milestone can wait for several.
  const bookOf=p=>noted(p.objectives,'book',()=>{const ids=new Map(),kids=new Map();for(const o of p.objectives){if(!ids.has(o.id))ids.set(o.id,o);if(o.parent)kids.has(o.parent)?kids.get(o.parent).push(o):kids.set(o.parent,[o])}return {ids,kids}})
  const needs=(p,o)=>o.after?.length?[].concat(o.after).map(id=>bookOf(p).ids.get(id)).filter(Boolean):[]
// Everything has to be finished before this one starts. Finished and merged work is not offered: it holds nothing up.
const Waits=({p,ids,set,skip=new Set()})=>{
  const chosen=needs(p,{after:ids}),open=p.objectives.filter(x=>!x.parent&&!skip.has(x.id)&&!chosen.includes(x)&&!(x.state==='accepted'&&(x.merged||!x.tree?.head)))
  return h('div',{className:'waits'},h('strong',null,chosen.length>1?'Prerequisites':'Prerequisite'),
    ...chosen.map(x=>h('div',{key:x.id,className:'line'},h('div',null,(x.state==='accepted'?'✓ After: ':'Requires: ')+named(x,85),h('small',null,status(x))),h('button',{'aria-label':'Remove prerequisite '+(x.key||title(x)),onClick:()=>set(ids.filter(id=>id!==x.id))},'Remove'))),
    open.length>0&&select(chosen.length?'Add another prerequisite':'No prerequisite',open.map(x=>[x.id,named(x,85)]),'',id=>id&&set([...chosen.map(x=>x.id),id])))
}
  const parts=(p,o)=>o.milestone?[...bookOf(p).kids.get(o.id)||[]]:[]
  const progress=(p,o)=>{const k=parts(p,o);return k.length?[k.filter(x=>x.state==='accepted').length,k.length,'objectives']:[Math.max(0,o.index),o.items.length,'assignments']}
  // Takes one of the places. A session that waits for quota does not.
  // going: takes a place. getsOn: also gets on by itself. One that asks the owner something stands still until the answer.
  const asleep=o=>!!o.live?.rested&&!resting,going=o=>o.live&&!o.dry&&!asleep(o),getsOn=o=>going(o)&&!o.input,atIt=list=>list.flatMap(livesOf).filter(getsOn).length
  // Only once it needs someone. While work goes on it can still change, and a session combines the versions at the end.
  const atOdds=o=>!o.live&&['blocked','verification'].includes(o.state)&&o.clash?.some(c=>c.conflict),against=o=>o.parent?'Conflicts with its milestone':'Conflicts with the project'
  // The step list shows what the step does, also while a question is open.
  // Queued work whose subscription has too little left, or none to spare at the pace you set. The note says which, and why.
  const short1=o=>o.state==='queued'&&!o.live&&/^Waiting for (quota|pacing):/.test(o.note||'')
  const status=(o,step)=>o.aside&&o.state==='blocked'?'Stopped':o.input?'Waiting for your answer':!step&&o.open?.length&&(o.live||!['staffing','verification','blocked'].includes(o.state))?'Question for you':resting?.now&&o.live&&!o.dry&&['running','paused'].includes(o.state)?o.runs.at(-1)?.rested?'Paused with all work':'Stopping for the pause':o.live&&!o.dry&&(o.still||o.live.rested)&&['running','paused'].includes(o.state)?o.live.rested?'Paused':'Stopping for the pause':resting&&o.milestone&&o.state==='running'&&!o.live?resting.now?'Paused with all work':'Pauses':o.lacks&&o.state==='queued'?'Needs another model':short1(o)?'Waiting for quota':pausing(o)||resting&&!resting.now&&o.live&&!o.dry&&o.state==='running'?o.testing==='command'?'Waiting for its command, then pauses':o.testing==='running'?'Testing, then pauses':o.testing?'Waiting to test, then pauses':'Pauses after this step':o.live&&o.dry&&o.state==='running'?o.dry.ready?'Waiting for a free session':'Waiting for quota':o.live&&o.testing&&o.state==='running'?o.testing==='command'?'Waiting for its command':o.testing==='running'?'Testing':'Waiting to test':o.state==='blocked'&&o.asks?o.asks.team||o.asks.misfit?'Approve another team':o.asks.changes?'Changes asked for':o.asks.question||o.asks.research?'Needs your answer':'Blocked':o.parent&&o.state==='accepted'?'Merged':({waiting:o.index<0?'Planned when it is its turn':'Waiting',merging:'Merging',staffing:o.items[o.index]?.plan?'Approve changes':o.milestone?'Approve plan':'Approve staffing',verification:'Accept outcome',blocked:'Blocked',paused:'Paused',backlog:o.parent?'Needs a plan':'Backlog',accepted:'Accepted',running:o.vet?.phase==='check'?'Checking the plan':o.vet?.phase==='fix'?'Correcting the plan':'Running',queued:'Queued',stopping:'Stopping'})[o.state]||o.state
  // Why it is with the owner, in one line.
  let prompted=[]
  const asksNow=o=>{const x=prompted.find(x=>x.sid===o.live?.sid),q=x?.questions?.[0].question.replace(/\s+/g,' ').replace(/[*`]/g,'');return x?.permission?x.role+' asks for permission to use '+x.permission.tool:q?`${x.role} asks: ${q.length>150?q.slice(0,150).replace(/\s+\S*$/,'')+'…':q}`:(o.live?.role||'A session')+' has a question'}
  const gist=o=>{const x=o.open?.[0],q=x?.question.replace(/\[([^\]]*)\]\((<[^>]*>|[^)]*)\)/g,'$1').replace(/\s+/g,' ').replace(/[*`]/g,'');return x&&!['staffing','verification','blocked'].includes(o.state)?`${x.role} asks: ${q.length>150?q.slice(0,150).replace(/\s+\S*$/,'')+'…':q}`:o.lacks?o.note?.replace(/^Waiting: /,''):o.note}
  // The numbers of the lists. The fifth is To do, which stands second: approved plans that have not started, and what the owner paused.
  const lane=o=>attention(o)?2:shelved(o)?4:['backlog','waiting'].includes(o.state)?o.ready?4:0:o.state==='accepted'?3:1
  const colors=['#8796b7','#528ff2','#db982f','#24ae8b','#9a7ce8'],laneNames=['Backlog','In progress','Needs attention','Accepted','To do'],laneOrder=[0,4,1,2,3]
  // Out of quota has its own colour, the same as on the timeline. A milestone gets it when all its sessions are out.
  const thirsty=o=>o.live&&o.dry&&!o.dry.ready&&o.state==='running'&&!o.input
  const parched=o=>thirsty(o)||short1(o),allDry=(p,o)=>{const on=parts(p,o).filter(x=>x.live||x.state==='queued');return on.length>0&&!o.live&&o.state==='running'&&place(p,o)===1&&on.every(parched)}
  const shade=(o,p)=>asleep(o)&&!o.dry?colors[2]:parched(o)||p&&allDry(p,o)?kinds.quota[1]:!p&&calls(o)?colors[2]:colors[p?place(p,o):lane(o)]
  // The milestone this one waits for: it takes in the current project version, and its objectives start from the result.
  const joining=(p,o)=>{const m=o.parent&&o.state==='queued'&&!o.live&&bookOf(p).ids.get(o.parent);return m&&m.items[m.index]&&!['paused','blocked'].includes(m.state)?m:null}
  const takesIn=m=>`${m.key||title(m)} takes in the current project version first, and this one starts from the result. It cannot start before that, also when places are free.`
  // A milestone also runs while only its objectives work, so its card says what its own session does.
  const ownWork=o=>{const x=o.items[o.index];return !o.milestone||!o.live||status(o)!=='Running'?'':!x||x.plan?'Planning':x.merge?'Resolving a conflict':x.recheck?'Checking the merge':x.sift?'Checking the known gaps':x.mend?'Fixing small faults':o.live.role+' at work'}
  // Which review round the work is in, for work that goes back and forth.
  const roundOf=o=>o.milestone||['accepted','backlog','verification','merging'].includes(o.state)?0:o.items.slice(0,o.index+1).findLast(x=>x.round)?.round||0
  const rounds1=o=>roundOf(o)>1&&h('span',{className:'count round'+(roundOf(o)>5?' warn':''),title:`The work was sent back ${roundOf(o)-1} ${roundOf(o)===2?'time':'times'}`},'Round '+roundOf(o))
  // A paused project whose sessions have stopped stays out of everything that is about all projects.
  const quiet=p=>!!p.rest&&!p.objectives.some(o=>o.live&&!o.live.rested&&!o.dry&&!(p.rest.now&&o.input))
  const parked=(p,o)=>!p.rest||o.input||!['queued','running'].includes(o.state)?'':o.live&&!o.live.rested&&!o.dry?p.rest.now?'Stopping for the pause':'Pauses after this step':'Project paused'
  const mood=(p,o)=>parked(p,o)?parked(p,o):o.state==='backlog'&&o.ready?'Plan approved':o.milestone&&o.state==='running'&&place(p,o)===4?parts(p,o).some(x=>x.aside)?'Waits for paused work':'An objective needs a plan':allDry(p,o)?'Waiting for quota':joining(p,o)?'Waits for '+(joining(p,o).key||'its milestone'):ownWork(o)||status(o)
  const cardTone=(p,o)=>allDry(p,o)?kinds.quota[1]:shade(o)
  // A goal written as one long paragraph has no title line, so its start stands in and the whole text follows.
  const goalHead=o=>o.goal.trim().split('\n')[0],title=o=>goalHead(o).length>160?goalHead(o).slice(0,150).replace(/\s+\S*$/,'')+'…':goalHead(o),goalRest=o=>goalHead(o).length>160?o.goal.trim():o.goal.trim().split('\n').slice(1).join('\n').trim(),textLimit=50000
  const named=(o,n=90)=>(o.key?o.key+' · ':'')+title(o).slice(0,n)
  const tag=(p,key)=>key&&h('span',{className:'key',style:{'--tone':identity(p.name).tone}},key)
  // One objective as a card on the board. nested: inside the card of its milestone.
  function tile({p,o},open,nested){
    const [done,total,unit]=progress(p,o),up=o.parent&&bookOf(p).ids.get(o.parent)
    return h('button',{key:o.id,className:'tile'+(parched(o)||allDry(p,o)?' dry':''),style:{'--tone':cardTone(p,o)},onClick:open},
      h('span',{className:'top'},(nested||ownWork(o))&&h('span',{className:'dot',style:{margin:0}}),tag(p,o.key),h('small',null,(nested?'':p.name+' · ')+mood(p,o)),o.milestone&&h('span',{className:'count'},'Milestone'),rounds1(o),nested&&atOdds(o)&&h('span',{className:'clashTag',title:against(o)},'⚠')),h('strong',null,title(o)),
      up&&!nested&&h('small',null,'Part of '+named(up,60)),
      ...needs(p,o).filter(dep=>!nested||dep.state!=='accepted').map(dep=>h('small',{key:dep.id},(dep.state==='accepted'?'✓ After: ':'Requires: ')+named(dep,74))),
      ...livesOf(o).map(({live:x})=>h('span',{key:x.sid},x.role+' · '+x.selection.model+(x.instead?' instead of '+x.instead.model:''),x.host&&' · ',x.host&&h('b',{className:'onFar'},'on '+hostName(x.host)))),
      !nested&&atOdds(o)&&h('span',{className:'clashTag'},'⚠ '+against(o)),!nested&&(o.unsifted||o.state==='verification')&&o.gaps?.some(g=>!g.in)&&h('small',{className:'gapTag'},plural(o.gaps.filter(g=>!g.in).length,'known gap')),
      joining(p,o)?h('small',null,takesIn(joining(p,o)).split('. ')[0]):o.state==='queued'&&!o.lacks&&o.note?.startsWith('Waiting')&&h('small',null,o.note.split('. ')[0]),
      total>0&&h('progress',{value:done,max:total,'aria-label':'Finished '+unit}),
      h('small',null,total?`${done}/${total} ${unit}`:o.state==='backlog'?p.auto&&o.hold?'On hold':p.auto&&o.first?'Next':'Not started':o.proposal?'Plan ready':o.state==='waiting'?'No plan yet':'Planning'),
      calls(o)&&gist(o)&&h('span',null,gist(o)),!nested&&asked(p,o)&&h('span',{className:'askedTag'},'? '+asked(p,o)))
  }
  const orphan=(p,o)=>!o.parent||!bookOf(p).ids.has(o.parent)
  // Where a card belongs: a milestone needs the owner as soon as one of its objectives does.
  // What waits for a free session, next one first, in the same order as the engine takes it.
  const inLine=projects=>projects.filter(p=>!p.rest).flatMap(p=>p.objectives.map(o=>({p,o}))).filter(({o})=>o.state==='queued'&&!o.live).sort((a,b)=>(a.o.queuedAt||0)-(b.o.queuedAt||0))
  // Running objectives with an earlier place: their next steps come before this one.
  const overtake=(projects,o)=>projects.flatMap(p=>p.objectives).filter(x=>x.live&&(x.queuedAt||0)<(o.queuedAt||0)).length
  // Why something in the queue could not start now, also with a free session.
  const snag=(p,o)=>{const m=o.parent&&bookOf(p).ids.get(o.parent),full=/^Waiting: (\S+) runs at most/.exec(o.note||'');return m&&(['paused','blocked'].includes(m.state)||m.items[m.index])?'Waits for '+(m.key||title(m)):/^Waiting for (quota|pacing):/.test(o.note||'')?'Waiting for quota':full?full[1]+' has enough sessions':/^(Waiting: |Could not start)/.test(o.note||'')?'Cannot start yet':''}
  // A paused milestone counts as in progress until its last step has ended. One that runs, but only has paused work left, is to do.
  const place=(p,o)=>{
    const k=parts(p,o),n=lane(o);if(k.some(attention))return 2
    return n===4&&k.some(atWork)?1:n===1&&!atWork(o)&&k.some(x=>(x.aside||x.state==='backlog')&&shelved(x))&&!k.some(x=>x.live&&!shelved(x)||['queued','running','merging'].includes(x.state))?4:n
  }
  // The one step that gets a card of To do going, the same as the main button on its page. Nothing if there is a choice to make there.
  const goOn=(p,o)=>{
    if(o.state==='backlog')return o.ready&&needs(p,o).every(x=>x.state==='accepted')?['Start','start']:null
    if(!o.aside||wants(o.asks))return null
    if(o.live)return o.state==='paused'?['Continue','unpause']:null
    const item=o.items[o.index];if(o.milestone&&o.index>=0&&!item)return o.state==='paused'?['Continue','continue']:null
    if(o.unlanded||o.preflight||o.unsaved||item?.merge)return null
    const selection=o.vet?.phase==='check'?o.checker:o.index<0||o.vet?.phase==='fix'?o.planner:item?.selection
    return selection?['Continue','resume',{selection}]:null
  }
  // The order of a list, next one first. Backlog: as it starts by itself. In progress: what works, longest first, then the queue.
  // Needs attention: what waits longest. Accepted: the latest. lane: the number of the list.
  const born=o=>o.history[0]?.at||0,lately=o=>o.history.at(-1)?.at||0
  function inTurn(i){
    const key=({p,o})=>{
      const own=[o,...parts(p,o)],least=(list,f)=>Math.min(...list.map(f)),busy=own.filter(x=>x.live),line=own.filter(x=>x.state==='queued')
      return i===0?[o.hold?2:needs(p,o).some(x=>x.state!=='accepted')?1:0,-(o.first||0),born(o)]:
        i===1?busy.length?[0,least(own.filter(x=>x.runs.length),x=>x.runs[0].at)]:line.length?[1,least(line,x=>x.queuedAt||0)]:[2,lately(o)]:
        i===2?[least(own.filter(attention),lately)]:i===4?o.ready?[0,needs(p,o).some(x=>x.state!=='accepted')?1:0,-(o.first||0),born(o)]:[1,-lately(o),0,0]:[-(o.acceptedAt||lately(o))]
    }
    const keys=new Map(),keyOf=x=>{let k=keys.get(x);if(!k)keys.set(x,k=key(x));return k}
    return (a,b)=>{const x=keyOf(a),y=keyOf(b);for(let n=0;n<x.length;n++)if(x[n]!==y[n])return x[n]<y[n]?-1:1;return 0}
  }
  // The backlog in parts, so that new and ready work is not lost in a long list. Each keeps the order of the list.
  const backlogs=[['Fixes for known gaps',({o})=>o.fixes],['Ready to start',({p,o})=>!o.hold&&needs(p,o).every(x=>x.state==='accepted')],['Waits for other work',({o})=>!o.hold],['On hold',()=>true]]
  const cardList=(id,items,card)=>h(Rolls,{key:'list',id:'board '+id,items:items.map(x=>({key:x.o.id,x})),draw:({x})=>card(x),size:140})
  const todos=[['Ready to start',({p,o})=>o.ready&&!o.hold&&needs(p,o).every(x=>x.state==='accepted')],['Paused',({o})=>!o.ready],['Waits for other work',({o})=>!o.hold],['On hold',()=>true]]
  const onShelves=(items,shelves)=>{const lots=shelves.map(()=>[]);for(const x of items)lots[shelves.findIndex(([,fits])=>fits(x))].push(x);return lots}
  function shelve(items,card,found,name='backlog',shelves=backlogs){
    const lots=noted(items,'shelves',()=>onShelves(items,shelves))
    return lots.filter(x=>x.length).length<2?[cardList(name,items,card)]:lots.flatMap((list,i)=>list.length?[h('details',{key:shelves[i][0]+(found?' found':''),className:'shelf'+(i||shelves!==backlogs?'':' mend'),open:true},h('summary',null,shelves[i][0],h('span',{className:'count'},list.length)),cardList(name+' '+shelves[i][0],list,card))]:[])
  }
  // A milestone and its objectives as one card. Working ones and those that need the owner are shown in full,
  // the rest in a list that opens. found: objectives a search is looking for.
  function group({p,o},open,found,begin){
    const list=parts(p,o),step=begin&&goOn(p,o);if(!list.length&&!step)return tile({p,o},()=>open(o))
    const full=x=>found?.has(x)||calls(x)||x.aside||x.state==='backlog'||lane(x)===1,rest=list.filter(x=>!full(x))
    return h('div',{key:o.id,className:'group','data-keep':'group '+o.id,style:{'--tone':shade(o,p)}},tile({p,o},()=>open(o)),
      step&&h('div',{className:'goOn'},h('button',{'aria-label':step[0]+' '+(o.key||title(o)),onClick:()=>begin(p,o,step)},step[0])),
      list.length>0&&h('div',{className:'kids'},...list.filter(full).map(x=>tile({p,o:x},()=>open(x),true)),
        rest.length>0&&h('details',null,h('summary',null,'Other objectives',h('span',{className:'count'},rest.length)),...rest.map(x=>h('button',{key:x.id,className:'kid',onClick:()=>open(x)},tag(p,x.key),h('span',null,title(x)),h('small',null,(x.state==='accepted'?'✓ ':'')+status(x)))))))
  }
  // One milestone or objective as a line, on the page of its project or its milestone.
  function piece(p,x,show){
    const [done,total,unit]=progress(p,x),open=needs(p,x).filter(y=>y.state!=='accepted'),busy=parts(p,x).filter(y=>y.live||calls(y)),said=x=>x.live?x.live.role+' · '+(x.dry?status(x).toLowerCase():withEffort(x.live.selection)):status(x)
    const more=x.live?said(x):busy.length?busy.map(y=>(y.key||title(y))+' '+said(y)).join(', '):calls(x)?x.note:open.length?'Waits for '+open.map(y=>y.key||title(y)).join(', '):
      joining(p,x)?takesIn(joining(p,x)).split('. ')[0]:x.state==='queued'?x.note:x.state!=='backlog'?'':[p.auto&&(x.hold?'On hold':x.first&&'Next')].filter(Boolean).join(' · ')
    return h('button',{key:x.id,className:'piece',style:{'--tone':shade(x,p)},onClick:()=>show(x.id)},h('span',{className:'dot'}),tag(p,x.key),
      h('span',{className:'what'},h('strong',null,title(x),x.milestone&&h('span',{className:'count'},'Milestone'),rounds1(x)),more&&h('small',null,more),asked(p,x)&&h('small',{className:'askedTag'},'? '+asked(p,x)),x.state==='verification'&&x.gaps?.some(g=>!g.in)&&h('small',{className:'gapTag'},plural(x.gaps.filter(g=>!g.in).length,'known gap'))),
      h('span',{className:'far'},total>0&&h('progress',{value:done,max:total,'aria-label':'Finished '+unit}),total>0&&h('small',null,`${done}/${total}`)),
      h('span',{className:'mark'},atOdds(x)&&h('span',{className:'clashTag',title:against(x)},'⚠ '),mood(p,x)))
  }
  // A link to a file or folder on this computer. Links also stand inside other buttons, so this is not a button itself.
  const onDisk=x=>/^(file:\/\/\/|\/?[a-z]:[\\/]|\/(?!\/))/i.test(x)
  function Place({to,label}){
    // A file on another computer takes a moment to come here.
    const [bad,say]=S(''),[busy,wait]=S(false),go=e=>{e.preventDefault();e.stopPropagation();if(busy)return;say('');const t=setTimeout(()=>wait(true),400);post('show',{path:to}).then(v=>say(v?.error||v?.note||''),x=>say(x.message)).finally(()=>{clearTimeout(t);wait(false)})}
    // Right click: the path as it is on this computer now. The file may be in another place than when the report was written.
    const [done,tell]=S(''),copy=async e=>{
      e.preventDefault();e.stopPropagation();if(busy)return;say('');tell('');const t=setTimeout(()=>wait(true),400);let path='',why,from=''
      try{const v=await post('show',{path:to,copy:true});path=v?.path||'';why=v?.error||'';from=v?.from||''}catch(x){why=x.message}
      clearTimeout(t);wait(false)
      try{
        await navigator.clipboard.writeText(path||to.replace(/^file:\/\/\//i,'').replace(/^\/(?=[a-z]:)/i,''))
        if(!path)return say('Path copied as written. '+why)
        tell(from?`Path copied. It is a copy from ${from}, kept here for a day.`:'Path copied');setTimeout(()=>tell(''),from?8000:2500)
      }catch{say('The path could not be copied: '+(path||to))}
    }
    return h('span',null,h('a',{className:'ref',role:'link',tabIndex:0,title:'Open on this computer: '+to+'\nRight click copies the path.',onContextMenu:copy,onClick:go,onKeyDown:e=>{if(e.key==='Enter')go(e)}},label),busy&&h('small',{role:'status'},' looking for it…'),done&&h('small',{role:'status',className:'copied'},' '+done),bad&&h('span',{className:'lost',role:'alert'},' '+bad))
  }
  function inline(s){
    const out=[],find=/!?\[([^\]\n]+)\]\((?:<([^>\n]+)>|([^)\s]+))\)|`([^`\n]+)`|\*\*([^*\n]+(?:\*(?!\*)[^*\n]+)*)\*\*/g;let at=0
    for(const m of s.matchAll(find)){
      if(m.index>at)out.push(s.slice(at,m.index));at=m.index+m[0].length;const to=m[2]||m[3]
      out.push(to?/^https?:/.test(to)?h('a',{key:at,href:to,target:'_blank',rel:'noreferrer'},m[1]):onDisk(to)?h(Place,{key:at,to,label:m[1]}):h('span',{key:at},m[1],m[1].includes(to)?'':h('code',null,' '+to)):m[4]?h('code',{key:at},m[4]):h('strong',{key:at},...inline(m[5])))
    }
    if(at<s.length)out.push(s.slice(at));return out
  }
  // The fixed evidence of a review. Older reports are plain text only.
  const bad='#d5484f',tones={must:bad,should:'#db982f',idea:'#8796b7',pass:'#24ae8b',fail:bad,skipped:'#8796b7'}
  const reasons={bug:['Bug','bug','bugs','It was built and works wrongly'],requirement:['Missed requirement','missed requirement','missed requirements','Something that was asked for was left out or done differently'],plan:['Unclear plan','unclear plan','unclear plans','The assignment was unclear, wrong or contradicted itself'],proof:['Missing test or doc','missing test or doc','missing tests or docs','A test or a document is missing or wrong, the work itself is right']}
  const chip=(label,tone,title)=>h('span',{key:label,className:'proofChip',style:{'--tone':tone},title},label)
  const many=(n,one)=>n+' '+one+(n===1?'':'s')
  function proof(r){
    const v=r.review;if(!v)return null
    const other=v.commit&&r.target&&!r.target.startsWith(v.commit)&&!v.commit.startsWith(r.target),count=k=>v.tests.filter(x=>x.result===k).length,must=v.findings.filter(x=>x.severity==='must').length
    return h('div',{className:'proof'},h('div',{className:'chips'},
        v.commit?chip((other?'⚠ Checked another version: ':'Checked ')+v.commit.slice(0,10),other?bad:'#24ae8b',other?'This session had '+r.target.slice(0,10)+' in front of it':'The version this session had in front of it'):chip('No commit named','#db982f'),
        v.tests.length?chip([count('pass')&&count('pass')+' passed',count('fail')&&count('fail')+' failed',count('skipped')&&count('skipped')+' skipped'].filter(Boolean).join(', '),count('fail')?bad:'#24ae8b'):chip('No tests listed','#db982f'),
        must?chip(must+' to fix',bad):v.findings.length?chip(many(v.findings.length,'optional finding'),'#8796b7'):chip('No findings','#24ae8b')),
      v.findings.length>0&&h('ul',{className:'found'},...['must','should','idea'].flatMap(k=>v.findings.filter(x=>x.severity===k)).map((x,i)=>h('li',{key:i},h('div',null,chip({must:'Must fix',should:'Should',idea:'Idea'}[x.severity],tones[x.severity]),reasons[x.reason]&&chip(reasons[x.reason][0],'#8796b7',reasons[x.reason][3]),x.progress&&chip(x.progress==='same'?'Unchanged':'Better, not done',x.progress==='same'?bad:'#db982f',x.progress==='same'?'Found in an earlier round, and the fix did not help':'Found in an earlier round, and a part of it is solved'),h('strong',null,x.title)),x.where&&h('code',null,x.where),x.why&&h('p',null,h('b',null,'Why: '),...inline(x.why)),x.detail&&h('p',null,...inline(x.detail))))),
      v.tests.length>0&&h('details',{open:count('fail')>0},h('summary',null,'Tests',h('span',{className:'count'},v.tests.length)),h('div',{className:'scroll'},h('table',{className:'ran'},h('tbody',null,...v.tests.map((x,i)=>h('tr',{key:i},h('td',null,chip({pass:'Passed',fail:'Failed',skipped:'Skipped'}[x.result],tones[x.result])),h('td',null,x.name),h('td',null,x.detail))))))))
  }
  // A report without its evidence block and its closing line, which are shown separately.
  // A team block is left out only where the page shows that team, or the block itself, in another place.
  const teamBlock=/(?:^|\n)[ \t]*```+[ \t]*team[^\n]*\n([\s\S]*?)(?:\n[ \t]*```+[ \t]*(?=\n|$)|$)/gi
  // A block to take along. Selecting it by hand is hard in a chat that moves while it grows.
  function Code({text}){
    const [said,tell]=S(''),copy=async()=>{try{await navigator.clipboard.writeText(text);tell('Copied')}catch{tell('Not allowed')}setTimeout(()=>tell(''),2000)}
    return h('div',{className:'code'},h('pre',null,text),h('button',{type:'button','aria-label':'Copy this block',onClick:copy},said||'Copy'))
  }
  function prose(text,team){
    const asked=team?.steps?`\n\n**It asks for ${team.models?'another model':'this team'}:** ${team.steps.map(x=>x.role+(team.models&&x.selection?' on '+x.selection.model:'')).join(', ')}.${team.why?' '+team.why:''}\n`:''
    const lines=(team?String(text).replace(teamBlock,()=>asked):String(text)).replace(/(^|\n)[ \t]*```+[ \t]*review[^\n]*\n[\s\S]*?\n[ \t]*```+[ \t]*(?=\n|$)/gi,'').trimEnd().replace(/(^|\n)[^\w\n]*(WORK_DONE|CHANGES_NEEDED|BLOCKED)\W*$/,'').trim().split('\n'),out=[];let i=0
    const take=test=>{const x=[];while(i<lines.length&&test(lines[i]))x.push(lines[i++]);return x},cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim())
    const special=l=>/^\s*(```|#{1,6} |[-*] |\d+\. |\|)/.test(l)||!l.trim()
    while(i<lines.length){
      const l=lines[i],key=i
      if(!l.trim()){i++;continue}
      if(/^\s*```/.test(l)){i++;const code=take(x=>!/^\s*```/.test(x)),deep=/^\s*/.exec(l)[0].length;i++;out.push(h(Code,{key,text:code.map(x=>x.replace(new RegExp(`^\\s{0,${deep}}`),'')).join('\n')}));continue}
      if(/^#{1,6} /.test(l)){i++;out.push(h('h4',{key},...inline(l.replace(/^#+ /,''))));continue}
      if(/^\s*\|/.test(l)){const rows=take(x=>/^\s*\|/.test(x)).filter(x=>!/^[\s|:-]+$/.test(x)).map(cells);out.push(h('div',{key,className:'scroll'},h('table',null,h('tbody',null,...rows.map((r,n)=>h('tr',{key:n},...r.map((c,k)=>h(n?'td':'th',{key:k},...inline(c)))))))));continue}
      if(/^\s*([-*]|\d+\.) /.test(l)){out.push(h('ul',{key,...(/^\s*\d/.test(l)?{style:{listStyle:'none',paddingLeft:4}}:{})},...take(x=>!/^\s*```/.test(x)&&(/^\s*([-*]|\d+\.) /.test(x)||/^\s+\S/.test(x))).map((x,n)=>h('li',{key:n,style:/^\s{2,}/.test(x)?{marginLeft:16}:undefined},...inline(x.replace(/^\s*[-*] /,'').trim())))));continue}
      out.push(h('p',{key},...inline([lines[i++],...take(x=>!special(x))].join('\n'))))
    }
    return out
  }
  const stamp=at=>new Date(at).toLocaleString()
  const empty=msg=>h('div',{className:'empty'},msg)
  const creator=onClick=>h('button',{className:'create',onClick},h('span',{'aria-hidden':true},'+'),'New objective or milestone')
  // When DSH was off, set from the board. Nothing ran then, so that time is not work and not waiting.
  let downs=[]
  // When the owner paused all work, also now. That is neither work nor waiting for him.
  let naps=[]
  // Both as text. A time off that goes on has no end in it, so this stays the same until something happens.
  let timeKey=''
  const downFor=(from,to)=>downs.reduce((n,x)=>n+Math.max(0,Math.min(x.to,to)-Math.max(x.from,from)),0)
  // The times off that interrupted a session of this objective.
  const wasOff=x=>'DSH was off until '+stamp(x.to)+' ('+lasted(x.to-x.from)+'). The work went on after that.'
  const cutOff=o=>downs.filter(x=>o.runs.some(r=>r.at<x.to&&(isNow(o,r)?Infinity:r.endedAt??r.at)>x.from))
  const timing=(r,live)=>{
    if(!live&&!r.endedAt)return stamp(r.at)
    const seconds=Math.max(0,Math.floor(((r.endedAt||Date.now())-r.at-dryFor(r,r.endedAt||Date.now()))/1000))
    return `${stamp(r.at)} · ${Math.floor(seconds/60)}m ${seconds%60}s`
  }
  const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}),usd=n=>n>0&&n<.01?'<$0.01':dollars.format(n)
  // Counts up from the last value shown.
  function Counter({value,show:text=usd}){
    const [shown,show]=S(value)
    E(()=>{
      if(shown===value)return
      if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return show(value)
      let frame;const from=shown,start=performance.now(),step=now=>{const k=Math.min(1,(now-start)/900);show(from+(value-from)*(1-(1-k)**3));if(k<1)frame=requestAnimationFrame(step)}
      frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame)
    },[value])
    return text(shown)
  }
  const spans=['Today','This week','This month','All time']
  // Cents only where they matter.
  const money=n=>!n?'–':n>=100?'$'+Math.round(n).toLocaleString('en-US'):usd(n)
  // Each provider has its own colour on the whole page.
  const brand=x=>/anthropic|claude/i.test(x)?'#dd7c5a':/openai|chatgpt|gpt|codex/i.test(x)?'#45b0dc':/kimi|moonshot/i.test(x)?'#8d7be8':/higgsfield/i.test(x)?'#c9b36b':'#8796b7'
  const dab=tone=>h('i',{className:'spot',style:{'--tone':tone},'aria-hidden':true})
  // A number with a thin bar below it, so that a column can be compared at a glance.
  const level=(v,max,tone,said)=>h('span',{className:'level'+(v>0?'':' none'),style:{'--tone':tone}},said,v>0&&h('i',{'aria-hidden':true},h('i',{style:{width:Math.max(3,v/max*100)+'%'}})))
  const keysOf=list=>h('div',{className:'keys'},...list.map(([name,tone])=>h('span',{key:name},h('i',{style:{'--tone':tone}}),name)))
  const nice=n=>{const p=10**Math.floor(Math.log10(n));return [1,2,2.5,5,10].map(x=>x*p).find(x=>x>=n)}
  const dayText=(d,style)=>new Date(d+'T12:00').toLocaleDateString([],style??{weekday:'short',day:'numeric',month:'short'})
  // What each of the last 30 days cost, one colour per project.
  function Days({days,who}){
    const sums=days.map(d=>who.reduce((n,x)=>n+x.of(d),0)),all=sums.reduce((a,b)=>a+b,0);if(!all)return null
    const used=who.filter(x=>days.some(d=>x.of(d)>0)),top=nice(Math.max(...sums)),active=sums.filter(x=>x>0).length
    return h('section',{className:'daily'},h('div',{className:'top'},h('h2',null,'Last 30 days'),keysOf(used.map(x=>[x.name,x.tone])),h('small',null,money(all)+' in total · '+money(all/active)+' per active day')),
      h('div',{className:'chart'},h('div',{className:'scale','aria-hidden':true},h('small',null,money(top)),h('small',null,money(top/2)),h('small',null,'$0')),
        h('div',{className:'plot'},...days.map((d,i)=>h('div',{key:d.day,className:'col'+(i===days.length-1?' now':''),title:dayText(d.day)+': '+money(sums[i])+used.filter(x=>x.of(d)>0).map(x=>'\n'+x.name+' '+money(x.of(d))).join('')},
          h('div',{className:'stack',style:{height:sums[i]/top*100+'%'}},...used.filter(x=>x.of(d)>0).map(x=>h('i',{key:x.name,style:{'--tone':x.tone,flexGrow:x.of(d)}}))),
          h('small',null,i===days.length-1?'Today':(days.length-1-i)%7===0?dayText(d.day,{day:'numeric',month:'short'}):''))))))
  }
  function Spend({visit,db}){
    const [u,store]=S(kept.get('usage')??null),load=v=>{kept.set('usage',v);store(v)}
    E(()=>{let live=true,timer;const read=()=>post('usage').then(v=>{if(live)load(v);return v.scanning&&!v.total?2000:10000},()=>10000).then(ms=>{if(live)timer=setTimeout(read,ms)});read();return()=>{live=false;clearTimeout(timer)}},[])
    if(!u?.total)return card('Cost at API prices',empty(u?.failed?'Could not read the session history.':'Reading your session history. The first time takes about a minute.'))
    const cells=(cost,tone)=>cost.map((n,i)=>h('td',{key:i},level(n,u.total[i]||1,tone,money(n))))
    const table=(first,rows)=>h('div',{className:'spend'},h('table',null,h('thead',null,h('tr',null,h('th',{scope:'col'},first),...spans.map(x=>h('th',{key:x,scope:'col'},x)))),h('tbody',null,...rows)))
    const folder=x=>h('div',{key:x.name,className:'line'},h('div',null,x.name),h('b',null,money(x.cost[3]))),rest=colors[0]
    const who=[...u.projects.map(p=>({name:p.name,tone:identity(p.name).tone,of:d=>d.own[p.id]||0})),{name:'Everything else',tone:rest,of:d=>d.other}]
    return h('div',null,
      h('h2',{className:'heading'},'Cost at API prices'),
      h('div',{className:'bills'},...[3,0,1,2].map(i=>h('div',{key:i,className:i===3?'all':''},h('small',null,i===3?'All DSH usage since '+dayText(u.since,{day:'numeric',month:'long'}):spans[i]),h('strong',null,h(Counter,{value:u.total[i],show:money}))))),
      h('aside',null,'What this usage would cost at API list prices. Usage covered by a subscription is included, so this is not your bill.'+(u.failed?' The last update failed.':'')),
      u.days&&h(Days,{days:u.days,who}),
      h('div',{className:'spread'},card('By project',table('Project',[...u.projects.map((p,i)=>h('tr',{key:p.id},h('th',{scope:'row'},dab(who[i].tone),h('button',{className:'plain',onClick:()=>visit(db.projects.find(x=>x.id===p.id)||p)},p.name),p.guessed>=.01&&h('small',null,`includes ${usd(p.guessed)} matched by files used`)),...cells(p.cost,who[i].tone))),h('tr',{key:'other'},h('th',{scope:'row'},dab(rest),'Everything else'),...cells(u.other.cost,rest))]),
        u.other.folders.length>0&&h('details',null,h('summary',null,'Largest folders in everything else'),...u.other.folders.map(folder))),
      card('By provider',table('Provider',u.providers.filter(p=>p.cost[3]>0).flatMap(p=>[h('tr',{key:p.name},h('th',{scope:'row'},dab(brand(p.name)),p.name),...cells(p.cost,brand(p.name))),...p.models.filter(m=>m.cost[3]>0).map(m=>h('tr',{key:p.name+m.name,className:'model'},h('th',{scope:'row',title:'Price: '+m.source},m.name),...cells(m.cost,brand(p.name))))])),
        u.unpriced.length>0&&h('aside',null,'Not counted, no known price: '+u.unpriced.map(x=>`${x.name} (${x.calls} calls)`).join(', ')),u.skipped>0&&h('aside',null,`${u.skipped} session logs could not be read.`))))
  }
  // --- Efficiency: whether a change to the way of working made the work cheaper, and whether the quality held.
  const cent=n=>n===undefined||!isFinite(n)?'–':(n*100).toFixed(1)+'¢',cents=n=>+(n*100).toFixed(2)+'¢',bucks=n=>'$'+n.toLocaleString('en-US'),near=n=>{const p=10**Math.floor(Math.log10(n)+1e-9);return +([1,1.2,1.6,2,2.4,3,4,5,6,8,10].find(x=>x*p>=n-1e-12)*p).toPrecision(3)},moment1=at=>written(new Date(at),{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),share=(a,b)=>b?Math.round(a/b*100)+'%':'–',each=x=>x.steps?x.cost/x.steps:undefined
  const costParts={carried:['Reading the context again','#8796b7'],written:['New context','#528ff2'],output:['Answers','#24ae8b']},tries={first:['First try','#24ae8b'],merge:['Merging','#8796b7'],fix:['Fixing','#db982f'],check:['Checking again','#a77be0'],other:['Other rework','#b0693f']},redone=x=>['fix','check','other'].filter(k=>x[k]>0).map(k=>[tries[k][0],x[k]]),quality={back:['Reviews that sent work back','#d4557a'],rework:['Share of the cost that was rework','#db982f']}
  // A chart in the look of Last 30 days: the scale on the left, the columns on the same three lines.
  const plotted=(top,say,...inside)=>h('div',{className:'chart'},h('div',{className:'scale','aria-hidden':true},h('small',null,say(top)),h('small',null,say(top/2)),h('small',null,say(0))),h('div',{className:'plot'},...inside))
  // The changes as lines with their number. Numbers that would cover each other go below each other.
  function flags(tweaks,versions,place){
    let last=-1,low=0
    return [...versions.map(v=>[place(v.at),v]).filter(([x])=>x!==undefined).map(([x,v])=>h('i',{key:'v'+v.at,className:'flag soft',style:{left:x*100+'%'},title:'Workstreams '+v.version+', '+moment1(v.at)})),
      ...tweaks.map((t,i)=>[place(t.at),t,i+1]).filter(([x])=>x!==undefined).map(([x,t,n])=>{low=last>=0&&x-last<.035?low+1:0;last=x;return h('i',{key:t.id,className:'flag',style:{left:x*100+'%'},title:moment1(t.at)+'\n'+t.text},h('b',{style:{top:low*21+'px'}},n))})]
  }
  // A line over the columns. A gap where there is no value.
  const curve=(values,top,tone)=>h('svg',{key:tone,className:'curve',viewBox:'0 0 1000 100',preserveAspectRatio:'none','aria-hidden':true},h('path',{d:values.map((v,i)=>v===undefined?'':(values[i-1]===undefined?'M':'L')+((i+.5)/values.length*1000).toFixed(1)+' '+(100-v/top*100).toFixed(2)).join(''),fill:'none',stroke:tone,strokeWidth:2,strokeLinejoin:'round',strokeLinecap:'round',vectorEffect:'non-scaling-stroke'}))
  // What would save tokens, in words. Every idea says what was found, what to do, and how a chat of DSH can do it.
  const thousand=n=>n>=1e6?+(n/1e6).toFixed(1)+'M':n>=10000?Math.round(n/1000)+'k':n>=1000?(n/1000).toFixed(1)+'k':String(n),counted=(n,word)=>n.toLocaleString('en-US')+' '+word+(n===1?'':'s'),span1=(low,high)=>{const [a,b]=[low,high].map(x=>Math.round(x*100));return a===b?a+'%':a+' to '+b+'%'}
  // What is still missing for a verdict.
  const missing=(x,need)=>[x.hours<need.hours&&Math.floor(x.hours)+' of '+need.hours+' hours',x.steps<need.steps&&x.steps+' of '+need.steps+' steps',x.goals<need.goals&&x.goals+' of '+need.goals+' objectives'].filter(Boolean).join(', ')
  const ideaTexts={
    limit:{name:'Summaries',fine:c=>c.often?(c.at?'Sessions are summarised at '+thousand(c.at)+' tokens, ':'Sessions were summarised ')+counted(c.often,'time')+'. That fits.':'No session was long enough for one.',
      title:c=>c.at&&c.to>c.at?'Summarise sessions later, at '+thousand(c.to)+' tokens':'Summarise sessions earlier, at '+thousand(c.to)+' tokens',
      found:(c,n)=>c.at&&c.to>c.at?'It happens at '+thousand(c.at)+' tokens now: '+counted(c.often,'time')+' in '+n+' sessions, '+Math.round(c.part*100)+'% of the cost. Little room is left after a summary, so the next one soon follows.':'Sessions grow '+(c.at?'to '+thousand(c.at)+' tokens':'without a summary')+' now. Every step and every pause pays for all of that again.',
      steps:c=>['In your agent preset, set "thresholdRatio" of the plugin compaction-basic to '+(c.to/c.window).toFixed(2)+'. That is '+thousand(c.to)+' of the '+thousand(c.window)+' tokens this model can hold.'],note:c=>'It counts for every chat with this preset, from its next session on.'+(c.mixed?' Your models hold different amounts, and this is a part of what each one holds. So set it under "modelPolicies" for this model only.':'')},
    tools:{name:'Tools',fine:c=>c.unused?c.unused+' of '+c.all+' tools were not used, '+thousand(c.tokens)+' tokens. Not worth a change.':'No group of tools is unused.',
      title:c=>'Turn off '+c.unused+' tools that no session uses',found:c=>'Every new session gets their descriptions, '+thousand(c.tokens)+' tokens in all: '+listed(c.groups.slice(0,5).map(g=>g.name+' ('+g.count+' tools, '+thousand(g.tokens)+')'))+(c.groups.length>5?' and more':'')+'. No session in the projects of the board used them in two weeks.',
      steps:()=>['Turn off the plugins they come from, if you do not need them in other chats either. Some plugins have a setting for only their tools.','Tools of DSH itself are listed in your agent preset.'],note:'It counts for every chat, from its next session on.'},
    skills:{name:'Skills',fine:c=>c.names.length+' of '+c.all+' skills were not loaded, '+thousand(c.tokens)+' tokens. Not worth a change.',
      title:c=>'Hide '+c.names.length+' skills that no session loads',found:c=>'The newest session got a list of '+c.all+' skills. These take '+thousand(c.tokens)+' tokens of it, and no session in the projects of the board loaded one of them in two weeks. Hiding deletes nothing.',
      steps:()=>['In your agent preset, add their names to "excludedSkills" of the plugin tool-skill.'],note:'It counts for every chat with this preset, so leave out the ones you use elsewhere.'},
    waits:{name:'Waits',fine:c=>c.often?counted(c.often,'wait')+' outlasted the cache. Not worth a change.':'No wait outlasted the cache.',
      title:()=>'Keep waits below 5 minutes',found:(c,n)=>counted(c.often,'time')+' in '+n+' sessions, an agent waited for a command until the provider had forgotten its context. All of it was sent again at the full price.',
      steps:()=>['In your agent preset, set "maxWaitTimeoutMs" of the plugin tool-jobs to 240000, which is 4 minutes.','Do the same with "maxTimeoutMs" of the plugin that runs commands (its name has pwsh or bash in it).'],note:'Nothing is stopped: a longer command goes on in the background, and the agent looks again.'}}
  const listed=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1)
  const noteOf=(x,c)=>typeof x.note==='function'?x.note(c):x.note
  function Ideas({e,run,busy}){
    const [tried,open]=S(''),[copied,tell]=S(''),{checks,sessions}=e.ideas,number=e.tweaks.length
    const live=checks.filter(c=>c.state==='idea'&&!c.passed).sort((a,b)=>b.high-a.high),rest=checks.filter(c=>!live.includes(c))
    const task=(c,x)=>['Please change my DeepSeek Harness settings so that the sessions of Workstreams use fewer tokens.','','Goal: '+x.title(c)+'.','Why: '+x.found(c,sessions),'',...x.steps(c).map((s,i)=>(i+1)+'. '+s),'',noteOf(x,c),...(c.id==='tools'?['','Tools: '+c.groups.map(g=>g.name).join(', ')]:c.id==='skills'?['','Skills: '+c.names.join(', ')]:[]),'','First look up how my version of DSH does this, make a copy of the file you change, and show me the change before you make it. Do not delete anything, and change nothing else.'].join('\n')
    const copy=async(id,words)=>{try{await navigator.clipboard.writeText(words);tell(id)}catch{tell('failed '+id)}}
    const said=c=>{
      if(c.passed&&c.state==='idea')return ideaTexts[c.id].title(c)+'. Put away by you.'
      if(c.state!=='early')return ideaTexts[c.id].fine(c)
      const wait=missing(c,{steps:e.enough.steps,hours:e.enough.hours});if(c.steps!==undefined&&wait)return (c.id==='tools'&&c.unused?c.unused+' of '+c.all+' not used, '+thousand(c.tokens)+' tokens. ':c.id==='skills'&&c.names?.length?c.names.length+' of '+c.all+' not loaded, '+thousand(c.tokens)+' tokens. ':'')+(number?'Measuring since change '+number:'Not enough work yet')+': '+wait+'.'
      return c.least?'Not enough sessions yet: '+c.sessions+' of '+c.least+'.':'Shows with the next session.'
    }
    return h('section',{className:'ideas'},h('div',{className:'top'},h('h2',null,'Ideas'),h('small',null,'Worked out from your own sessions, without asking a model')),
      ...live.map(c=>{const x=ideaTexts[c.id],on=tried===c.id;return h('article',{key:c.id,className:on?'on':''},
        h('div',null,h('strong',null,x.title(c)),h('p',null,x.found(c,sessions)),
          on&&h('ol',null,...x.steps(c).map((s,i)=>h('li',{key:i},s))),on&&h('p',null,noteOf(x,c)),
          h('div',{className:'row'},...(on?[h('button',{key:'copy',onClick:()=>copy(c.id,task(c,x))},copied===c.id?'Copied':'Copy as a task for a chat'),h('button',{key:'did',className:'primary',disabled:busy,onClick:()=>run('tweak',{text:x.title(c),at:Date.now(),idea:c.id,hope:[c.low,c.high]}).then(ok=>{if(ok)open('')})},'It is done, measure from now'),h('button',{key:'no',onClick:()=>open('')},'Close')]:[h('button',{key:'try',onClick:()=>{tell('');open(c.id)}},'Try it'),h('button',{key:'pass',className:'plain',disabled:busy,onClick:()=>run('pass',{id:c.id})},'Not for me')])),
          copied==='failed '+c.id&&h('small',{role:'status'},'The browser did not allow copying.')),
        h('div',{className:'gain'},h('b',null,span1(c.low,c.high)),h('small',null,'cheaper')))}),
      !live.length&&!checks.some(c=>c.state==='early')&&h('p',{className:'none'},'Nothing to save right now.'),
      rest.length>0&&h('dl',null,...rest.flatMap(c=>[h('dt',{key:c.id},ideaTexts[c.id].name),h('dd',{key:c.id+' text'},said(c),c.passed&&h('button',{className:'plain',disabled:busy,onClick:()=>run('pass',{id:c.id,on:false})},'Show again'))])),
      live.length>0&&h('aside',null,'Estimates, until a change is measured. They overlap, so they do not add up. Try one at a time, otherwise nobody knows which one helped.'))
  }
  function Efficiency({db,run,busy,visit}){
    const [by,span]=K('costs by','day'),[project,only]=K('costs project',''),[model,pick]=K('costs model',''),[words,write]=S(''),[when,date]=S(''),[adding,add]=S(false),[sure,ask]=S(''),[all,more]=S(false)
    const [e,store]=S(kept.get('efficiency')??null),marks=(db.tweaks??[]).map(x=>x.id).join()+JSON.stringify(db.passed??0)
    E(()=>{let live=true,timer;const read=()=>post('efficiency',{by,project,model}).then(v=>{if(live&&v.points){kept.set('efficiency',v);store(v)}else if(live&&v.failed)store(old=>old??v);return v.points?15000:2000},()=>10000).then(ms=>{if(live)timer=setTimeout(read,ms)});read();return()=>{live=false;clearTimeout(timer)}},[by,project,model,marks])
    // An answer from before an update can be without a part.
    if(![e?.points,e?.quality,e?.objectives,e?.tweaks].every(Array.isArray))return card('Efficiency',empty(e?.failed?'Could not read the session history.':'Reading your session history. The first time takes about a minute.'))
    const names=new Map(),points=e.points,judged=e.quality,n=points.length,unit=e.by==='hour'?'day':e.by,few=x=>x.steps<e.enough.steps/3,r=e.recent;for(const p of db.projects)for(const o of p.objectives)names.set(o.id,{p,o})
    // The place of a moment on a chart as a part of its width, the name of a column, and what is written below it.
    const place=(list,by)=>at=>{if(!list.length||at<list[0].at)return;let i=list.length-1;while(list[i].at>at)i--;const long=i<list.length-1?list[i+1].at-list[i].at:{hour:36e5,day:864e5,week:6048e5}[by];return (i+Math.min(1,(at-list[i].at)/long))/list.length}
    const said=(at,by)=>by==='hour'?written(new Date(at),{weekday:'short',hour:'2-digit',minute:'2-digit'}):(by==='week'?'Week from ':'')+written(new Date(at),{weekday:'short',day:'numeric',month:'short'})
    const below=(list,by,i)=>{const last=list.length-1;return h('small',null,i===last?{hour:'Now',day:'Today',week:'This week'}[by]:(last-i)%Math.max(1,Math.ceil(list.length/8))===0?written(new Date(list[i].at),by==='hour'?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short'}):'')}
    const per=points.map(x=>x.steps?(x.carried+x.written+x.output)/x.steps:undefined),top=near(Math.max(.01,...per.filter(Boolean))),parts=Object.entries(costParts),lines=flags(e.tweaks,e.versions,place(points,e.by))
    const list=e.objectives,costs=list.map(x=>x.first+(x.merge||0)+x.rework),usualCost=[...costs].sort((a,b)=>a-b)[costs.length>>1]??1,high=near(Math.max(1,Math.min(Math.max(...costs,1),usualCost*4))),between=at=>!list.length||at<list[0].at?undefined:list.filter(x=>x.at<at).length/list.length
    const back=judged.map(x=>x.passed+x.returned?x.returned/(x.passed+x.returned):undefined),again=judged.map(x=>{const all=x.first+(x.merge||0)+x.rework;return all?x.rework/all:undefined})
    const settled=x=>x.objectives>=e.enough.objectives&&x.hours>=e.enough.settled
    // What one change did. Only a difference that is larger than chance makes it counts as one. Cheaper steps are no gain when an
    // objective takes so many more of them that it costs the same, so it is only green when that is known.
    const verdict=t=>{
      const thin=missing(t.before,e.enough),short=missing(t.after,e.enough)
      if(short)return ['',(t.next?'Change '+t.next+' came too soon to judge this one alone: ':'Too early to say: ')+short+'.']
      if(thin)return ['','Too little before it to compare: '+thin+'.']
      if(!t.chance)return ['','This model has no price, so there is nothing to compare.']
      const x=each(t.after)/t.same-1,way=Math.round(x*100),chance=Math.round(t.chance*100)+'%',change=(t.first?'Together with change '+t.first+(t.first<e.tweaks.indexOf(t)?' and those between':'')+': ':'')+(way?Math.abs(way)+'% '+(way<0?'cheaper':'more expensive'):'the same cost')+' per step'
      const grown=settled(t.before)&&settled(t.after)&&t.before.length&&t.after.length?t.after.length/t.before.length:undefined,more=Math.round((grown-1)*100),line=change+'. Chance alone makes up to '+chance+'.'
      if(Math.abs(x)>t.chance&&x<0)return grown===undefined?['',line+' Whether objectives take more steps now shows when enough are finished.']:(1+x)*grown>=1?['mixed',line+' But objectives take '+more+'% more steps, so they may not be cheaper.']:['good',line+(more>=10?' Objectives take '+more+'% more steps, which takes back a part of it.':'')]
      if(Math.abs(x)>t.chance&&(1+x)*grown<=1)return ['mixed',line+' But objectives take '+-more+'% fewer steps, so they may not cost more.']
      return Math.abs(x)>t.chance?['bad',line]:['',change+'. Up to '+chance+' can be chance, so this is no clear difference.']
    }
    const pair=(t,say,ok,pale)=>h('td',null,...['before','after'].flatMap((k,i)=>[i>0&&h('span',{key:'to',className:'to'},'→'),h('span',{key:k,className:ok(t[k])&&!pale?'':'few',title:ok(t[k])?undefined:'Too few to say something'},say(t[k],ok(t[k])))]))
    const news=[...e.tweaks.map((t,i)=>[t,i+1])].reverse(),shown=all?news:news.slice(0,8),late=words.trim()&&when&&new Date(when).getTime()>Date.now()
    const local=at=>new Date(at-new Date(at).getTimezoneOffset()*6e4).toISOString().slice(0,16)
    const save=async()=>{if(await run('tweak',{text:words,at:new Date(when).getTime()})){write('');add(false)}}
    return h('div',{className:'efficiency'},
      h('div',{className:'heading sorted'},h('h2',{className:'heading'},'Efficiency'),h('div',{className:'sift'},
        select('All projects',db.projects.filter(p=>p.objectives.length).map(p=>[p.id,p.name]),project,only,'Project'),
        h('select',{'aria-label':'Model',value:e.model??'',onChange:x=>pick(x.target.value)},...e.models.map(m=>h('option',{key:m,value:m},m.slice(m.indexOf('/')+1))),h('option',{value:'all'},'All models')),
        h('div',{className:'segments',role:'group','aria-label':'Time per column'},...[['hour','Hours'],['day','Days'],['week','Weeks']].map(([k,name])=>h('button',{key:k,'aria-pressed':by===k,className:by===k?'on':'',onClick:()=>span(k)},name))))),
      h('div',{className:'bills'},...[['Cost per step, last 7 days',cent(each(r)),r.steps.toLocaleString('en-US')+' steps'],['Per finished objective',money(r.median),'median of '+r.objectives],['Reviews that sent work back',share(r.returned,r.reviews),r.returned+' of '+r.reviews],['Cost that was rework',r.rework===undefined?'–':share(r.rework,1),r.redo&&r.rework?redone(r.redo).map(([name,n])=>name.replace(' rework','')+' '+share(n,1)).join(' · '):'after the first review that sent it back']].map(([name,value,more],i)=>h('div',{key:name,className:i?'':'all'},h('small',null,name),h('strong',null,value),h('small',null,more)))),
      h('aside',null,'A step is one request to a model. Summaries add to its cost, but are no steps. What the work of the board would cost at today’s API list prices, for all times, so a new price does not look like a change.'+(e.models.length>1&&e.model!=='all'?' Only the cost per step is for the chosen model, the rest is for all.':'')),e.failed&&h('aside',{role:'status'},'The newest sessions could not be read. These figures are from before.'),
      h('section',null,h('div',{className:'top'},h('h2',null,'Cost per step'),keysOf(parts.map(x=>x[1])),h('small',null,'Pale: few steps')),
        n?plotted(top,cents,...points.map((x,i)=>h('div',{key:x.at,className:'col'+(i===n-1?' now':'')+(few(x)?' few':''),title:said(x.at,e.by)+(x.steps?': '+cent(per[i])+' per step\n'+x.steps.toLocaleString('en-US')+' steps, '+money(per[i]*x.steps)+'\n'+Math.round(x.context/x.steps/1000)+'k tokens of context per step'+parts.map(([k,[name]])=>'\n'+name+' '+cent(x[k]/x.steps)).join(''):': no work')},
          h('div',{className:'stack',style:{height:(per[i]||0)/top*100+'%'}},...parts.filter(([k])=>x[k]>0).map(([k,[,tone]])=>h('i',{key:k,style:{'--tone':tone,flexGrow:x[k]}}))),below(points,e.by,i))),...lines):empty('No work in this time.'),e.warm?.cost>0&&h('aside',{key:'warm'},`Waiting sessions kept ready in the last ${e.warm.days} days: ${many(e.warm.waits,'time')}. That cost ${money(e.warm.cost)} and saved about ${money(e.warm.saved)}. It is not part of the figures above.`)),
      Array.isArray(e.ideas?.checks)&&h(Ideas,{e,run,busy}),
      h('section',null,h('div',{className:'top'},h('h2',null,'Changes'),h('small',null,'Before → after, up to a week each. The verdict is on the cost per step, and says when objectives take more steps'),!adding&&btn('+ Add change',()=>{date(local(Date.now()));add(true)})),
        adding&&h('div',{className:'tweak'},h('input',{'aria-label':'What you changed',placeholder:'What you changed, for example: shorter tool lists',value:words,maxLength:200,autoFocus:true,onChange:x=>write(x.target.value)}),h('input',{type:'datetime-local','aria-label':'Since when',value:when,max:local(Date.now()),onChange:x=>date(x.target.value)}),h('button',{className:'primary',disabled:busy||!words.trim()||!when||!!late,onClick:save},'Save'),btn('Cancel',()=>add(false)),late&&h('small',{role:'status'},'Choose a time that is not in the future.')),
        shown.length>0&&e.models.length>1&&e.model!=='all'&&h('aside',null,'The cost per step is only for '+e.model.slice(e.model.indexOf('/')+1)+'. To judge a move of roles to another model, choose All models at the top.'),
        shown.length?h('div',{className:'spend'},h('table',null,h('thead',null,h('tr',null,...['Change','Cost per step','Steps per objective','Cost per objective','Sent back','Rework'].map(x=>h('th',{key:x,scope:'col'},x)))),h('tbody',null,...shown.map(([t,i])=>{const [tone,line]=verdict(t);return h('tr',{key:t.id},
          h('th',{scope:'row'},h('div',{className:'what'},h('b',{className:'flagNo'},i),h('div',null,t.text,h('small',null,moment1(t.at)),h('small',{className:'verdict '+tone},line),t.hope&&h('small',null,'Expected: '+span1(...t.hope)+' cheaper.'),sure===t.id?h('span',{className:'row'},btn('Delete change',()=>run('untweak',{id:t.id}).then(()=>ask('')),'danger'),btn('Cancel',()=>ask(''))):h('button',{className:'plain drop',onClick:()=>ask(t.id)},'Delete…')))),
          pair(t,(x,ok)=>ok?cent(t.same&&x===t.before?t.same:each(x)):'–',x=>!missing(x,e.enough)),pair(t,(x,ok)=>ok&&x.length!==undefined?Math.round(x.length).toLocaleString('en-US'):'–',settled),pair(t,(x,ok)=>ok?money(x.median):'–',settled,1),pair(t,(x,ok)=>ok?share(x.returned,x.reviews):x.reviews?x.returned+' of '+x.reviews:'–',x=>x.reviews>=e.enough.reviews,1),pair(t,(x,ok)=>ok&&x.rework!==undefined?share(x.rework,1):'–',settled,1))})))):empty('Nothing yet. Add what you change about the way of working, for example a setting, a role or a plugin. The charts then show it as a line, and here you see the time before and after it.'),
        news.length>shown.length&&btn('Show all '+news.length,()=>more(true))),
      h('div',{className:'spread'},h('section',null,h('div',{className:'top'},h('h2',null,'Cost per finished objective'),keysOf([...Object.values(tries),['Median of the last 9','currentColor']])),
        list.length?plotted(high,bucks,...list.map((x,i)=>{const y=names.get(x.id);return h('button',{key:x.id,className:'col pin',disabled:!y,onClick:()=>visit(y.p,y.o),title:(y?(y.o.key?y.o.key+' ':'')+title(y.o)+'\n':'')+money(costs[i])+' in '+x.steps.toLocaleString('en-US')+' steps, '+cent(costs[i]/x.steps)+' per step'+Object.entries(tries).filter(([k])=>x[k]>0).map(([k,[name]])=>'\n'+name+' '+money(x[k])).join('')+'\nFinished '+moment1(x.at)},
          costs[i]>high&&h('span',{key:'over',className:'over'},money(costs[i])),h('div',{key:'stack',className:'stack'+(costs[i]>high?' cut':''),style:{height:Math.min(1,costs[i]/high)*100+'%'}},...Object.entries(tries).filter(([k])=>x[k]>0).map(([k,[,tone]])=>h('i',{key:k,style:{'--tone':tone,flexGrow:x[k]}}))))}),curve(list.map(x=>Math.min(high,x.median)),high,'currentColor'),...flags(e.tweaks,[],between)):empty('No finished objectives yet.'),
        list.length>0&&h('div',{className:'ends'},h('small',null,'Finished '+written(new Date(list[0].at),{day:'numeric',month:'short'})),h('small',null,written(new Date(list.at(-1).at),{day:'numeric',month:'short'}))),
        list.length>0&&h('aside',null,'Rework is what comes after the first review that sends work back. Merging other work in and checking the result is no rework.'),
        e.partial>0&&h('aside',null,e.partial+(e.partial===1?' finished objective is':' finished objectives are')+' left out because the logs or the prices of some sessions are missing.')),
      h('section',null,h('div',{className:'top'},h('h2',null,'Quality'),keysOf(Object.values(quality))),
        judged.length?plotted(1,x=>Math.round(x*100)+'%',...judged.map((x,i)=>h('div',{key:x.at,className:'col'+(i===judged.length-1?' now':''),title:said(x.at,unit)+'\n'+x.returned+' of '+(x.passed+x.returned)+' reviews sent work back'+(again[i]===undefined?'\nNothing finished':'\nRework: '+share(again[i],1)+' of the cost of '+x.finished+' finished'+redone(x).map(([name,n])=>'\n'+name+' '+money(n)).join(''))},...[[back[i],quality.back[1],x.passed+x.returned<e.enough.reviews],[again[i],quality.rework[1],x.finished<e.enough.objectives]].filter(([v])=>v!==undefined).map(([v,tone,pale])=>h('i',{key:tone,className:'bead'+(pale?' few':''),style:{'--tone':tone,bottom:v*100+'%'}})),below(judged,unit,i))),curve(back,1,quality.back[1]),curve(again,1,quality.rework[1]),...flags(e.tweaks,[],place(judged,unit))):empty('No reviews in this time.'),
        e.causes&&h('div',{key:'causes',style:{display:'flex',flexWrap:'wrap',gap:'6px',alignItems:'center',margin:'8px 0'}},h('small',null,'Why work came back, last 7 days'),...Object.entries(reasons).filter(([k])=>e.causes[k]>0).sort((a,b)=>e.causes[b[0]]-e.causes[a[0]]).map(([k,[,one,more,title]])=>chip(e.causes[k]+' '+(e.causes[k]===1?one:more),'#8796b7',title))),
        h('aside',null,'Cheaper steps are only a gain when these two do not rise. A hollow dot stands for few reviews or few finished objectives.'))))
  }
  // The page Costs: what was spent, and whether the work gets cheaper.
  function Costs({db,run,busy,visit}){
    const [part,turn]=K('costs part','spent')
    return h('div',null,h('div',{className:'segments parted',role:'group','aria-label':'Costs'},...[['spent','Spending'],['efficiency','Efficiency']].map(([k,name])=>h('button',{key:k,'aria-pressed':part===k,className:part===k?'on':'',onClick:()=>turn(k)},name))),part==='spent'?h(Spend,{visit,db}):h(Efficiency,{db,run,busy,visit}))
  }
  // Which models did the work, and what kind of work.
  function Starts({db}){
    const groups=new Map(),kindOf=(o,r)=>planned(o,r)?'plan':r.vets||workOf(o.items[r.index])!=='make'?'review':'edit',list=['plan','edit','review']
    for(const p of db.projects)for(const o of p.objectives)for(const r of o.runs){const s=r.actual||r.selection,x=groups.get(s.model)??{n:0,plan:0,edit:0,review:0};x.n++;x[kindOf(o,r)]++;groups.set(s.model,x)}
    const rows=[...groups].sort((a,b)=>b[1].n-a[1].n),most=rows[0]?.[1].n,sum=rows.reduce((n,x)=>n+x[1].n,0)
    return h('section',{className:'starts'},h('div',{className:'top'},h('h2',null,'Sessions by model'),rows.length>0&&keysOf(list.map(k=>kinds[k]))),
      ...rows.map(([name,x])=>h('div',{key:name,className:'start'},h('strong',null,dab(brand(name)),name),h('div',{className:'bar',style:{width:Math.max(12,x.n/most*100)+'%'}},...list.filter(k=>x[k]).map(k=>h('i',{key:k,style:{'--tone':kinds[k][1],flexGrow:x[k]},title:kinds[k][0]+': '+x[k]},x[k]/most>.03?x[k]:''))),h('b',null,x.n,h('small',null,' · '+Math.round(x.n/sum*100)+'%')))),
      !rows.length&&empty('No sessions yet.'),h('aside',null,'Workstreams sessions only, repeated tries included.'))
  }
  // --- Timeline: what each step took, and what the time between steps was spent on.
  const kinds={plan:['Planning','#7c5fd3'],edit:['Building','#3a76dd'],review:['Reviewing','#1b8a6d'],test:['Testing','#c3cc4e'],cmd:['Other long commands','#3fb4c4'],line:['Waiting to test','#e2683c'],you:['Waiting for you','#dd8f26'],quota:['Waiting for quota','#d4557a'],slot:['Waiting for a free session','#8f99b3'],other:['Waiting for another objective','#66718c'],off:['DSH was off','#5b616e'],rest:['All work paused','#9a7f63'],hold:['Paused','#a98a5f'],span:['Parts in progress','#3a76dd']}
  // test and cmd are part of the work of a session, line is a wait inside it.
  const roles1=['plan','edit','review'],works=[...roles1,'test','cmd'],halts=['you','quota','slot','line'],minute=60000,hour=60*minute,day=24*hour
  const lasted=ms=>{const m=Math.round(ms/minute);return ms<minute?Math.max(1,Math.round(ms/1000))+' s':m<60?m+' min':m<1440?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):Math.floor(m/1440)+' d'+(Math.floor(m%1440/60)?' '+Math.floor(m%1440/60)+' h':'')}
  // How a session ended: the words, and good, back (sent back) or bad.
  const result=(o,r)=>{const all=noted(o,'ends',()=>new Map());let x=all.get(r);if(!x)all.set(r,x=resultOf(o,r));return x}
  const resultOf=(o,r)=>isNow(o,r)?[r.rested?'Paused':'Working now','now']:r.void?[r.fault?'Ended by an error':'Stopped or not usable','bad']:r.regrouped?['Asked for another team','back']:r.vets?r.asked===undefined?['No usable report','bad']:r.asked?['Asked for changes','back']:['Passed','good']:planned(o,r)?r.reply?['Plan made','good']:['No plan','bad']:r.half&&!/(CHANGES_NEEDED|BLOCKED)\W*$/.test(r.reply||'')?['Reported','good']:r.passed?[r.access?.sandbox==='read-only'?'Passed':'Done','good']:/CHANGES_NEEDED\W*$/.test(r.reply||'')?['Asked for changes','back']:/BLOCKED\W*$/.test(r.reply||'')?['Blocked','bad']:r.returned?['Asked for changes','back']:['Ended without passing','bad']
  // A stretch of time without what lies in the times off.
  const apart=(from,to)=>downs.reduce((list,d)=>list.flatMap(([a,b])=>d.to<=a||d.from>=b?[[a,b]]:[[a,d.from],[d.to,b]].filter(([x,y])=>y>x)),[[from,to]])
  // Stretches without what lies in other stretches, and overlapping ones as one.
  const minus=(list,cuts)=>cuts.reduce((l,c)=>l.flatMap(x=>c.to<=x.from||c.from>=x.to?[x]:[{...x,to:c.from},{...x,from:c.to}].filter(y=>y.to>y.from)),list)
  const joined=list=>{const out=[];for(const x of [...list].sort((a,b)=>a.from-b.from)){const y=out.at(-1);if(y&&x.from<=y.to){if(x.to-x.from>y.long){y.what=x.what;y.long=x.to-x.from}y.to=Math.max(y.to,x.to)}else out.push({...x,long:x.to-x.from})}return out}
  function segments(p,o,now,tests={}){
    const still=w=>w.why==='rest'||w.why==='still'||w.why==='gate',out=[],h=o.history,runs=o.runs.map(r=>{
      const live=isNow(o,r),item=o.items[r.index],round=item?.role===r.role&&item.round>1?' · Round '+item.round:''
      const kind=planned(o,r)?'plan':r.access?.sandbox==='read-only'?'review':'edit',bad=!live&&!r.passed&&!planned(o,r)&&!(r.vets&&r.asked!==undefined)&&!r.half
      return {kind,r,live:live&&!r.rested,bad,gaps:(r.waits||[]).filter(still).map(w=>({from:w.at,to:w.end??now})),label:r.role+round,from:r.at,to:live?now:r.endedAt??h.find(e=>e.at>r.at&&e.state!=='running')?.at??r.at,
        result:result(o,r)[0]}
    }).sort((a,b)=>a.from-b.from)
    // Those that ran at the same time share the height of the row.
    for(const x of runs)if((x.r.apart||x.r.copy)&&!x.lane){const y=runs.find(y=>y!==x&&(y.r.apart||x.r.copy)&&y.to>x.from&&y.from<x.to);if(y){x.lane=y.lane==='up'?'low':'up';y.lane??='low'}}
    const add=(kind,label,from,to,more)=>{
      if(!(to-from>=(kind==='slot'?15000:1000)))return
      const last=out.at(-1);if(last?.kind===kind&&last.label===label&&from-last.to<1000)last.to=to;else out.push({kind,label,from,to,...more})
    }
    // A pause does not end the session that is running, so that time is work.
    const spare=(kind,label,from,to)=>{
      if(kind==='span'||to<=from)return add(kind,label,from,to)
      for(const x of minus([{from,to}],naps))add(kind,label,x.from,x.to)
      for(const x of naps)add('rest',kinds.rest[0],Math.max(from,x.from),Math.min(to,x.to))
    }
    const idle=(kind,label,from,to)=>{for(const x of runs)if(x.to>from&&x.from<to){spare(kind,label,from,x.from);from=Math.max(from,x.to)}spare(kind,label,from,to)}
    const before=needs(p,o),ready=Math.max(0,...before.map(x=>x.state==='accepted'?x.acceptedAt||0:now))
    h.forEach((e,i)=>{
      const from=e.at,to=h[i+1]?.at??now
      if(e.state==='queued'){
        const a=o.parent||o.milestone?from:Math.min(to,Math.max(from,ready)),q=Math.min(to,Math.max(a,e.quota??to))
        idle('other','Waiting for '+before.map(x=>x.key||title(x)).join(', '),from,a);idle('slot',kinds.slot[0],a,q);idle('quota',kinds.quota[0],q,to)
      }else if(e.state==='waiting')idle('other','Waiting for '+(before.map(x=>x.key||title(x)).join(', ')||'another objective'),from,to)
      else if(e.state==='running'&&o.milestone&&i)idle('span',kinds.span[0],from,to)
      else{
        const why={staffing:o.milestone?'Plan ready to approve':'Team ready to approve',verification:'Ready to accept',blocked:'Blocked',paused:'Paused'}[e.state]
        if(why)idle(e.state==='paused'?'hold':'you',why,from,to)
      }
    })
    // Its own pause, or that of its milestone, is in its row. The band through the chart is only for a pause of all work.
    // A session takes a moment to stop and to go on, so a short rest beside that band belongs to it.
    for(const {r,to,kind} of runs)for(const w of (r.waits||[]).filter(w=>w.why==='rest')){
      const from=w.at,end=Math.min(w.end??to,to),all=naps.filter(x=>x.to>=from&&x.from<=end),put=(kind1,x)=>{for(const [a,b] of apart(x.from,x.to))if(b-a>=1000)out.push({kind:kind1,label:kinds[kind1][0],from:a,to:b,inside:true,under:kind})}
      const mine=minus([{from,to:end}],all).filter(x=>!all.length||x.to-x.from>=minute);for(const x of mine)put('hold',x);for(const x of minus([{from,to:end}],mine))put('rest',x)
    }
    for(const {r,to,kind} of runs)for(const w of (r.waits||[]).filter(w=>w.why!=='rest'&&w.why!=='gate'))for(const [a,b] of apart(w.at,Math.min(w.end??to,to)))if(b-a>=1000)out.push({kind:w.why==='quota'?'quota':w.why==='still'?'off':'you',label:w.why==='quota'?r.role+' waited for quota':w.why==='still'?'Its session stood still':'Question from '+r.role,from:a,to:b,inside:true,under:kind})
    // Tests, other long commands and waiting for a turn to test, from the log of the session. Each moment counts once, in this order.
    for(const x of runs){
      const mine=(tests[x.r.sid]||[]).flatMap(([a,b,k,what])=>{const from=Math.max(a,x.from),to=Math.min(b??downs.find(d=>d.from>a)?.from??x.to,x.to);return apart(from,to).filter(([a,b])=>b>a).map(([from,to])=>({from,to,k,what}))})
      let cuts=out.filter(y=>y.inside&&y.to>x.from&&y.from<x.to)
      for(const [k,kind,word] of [[0,'test',' tests'],[2,'cmd',' runs a command'],[1,'line',' waits to test']]){
        const found=minus(joined(mine.filter(y=>y.k===k)),cuts).filter(y=>y.to-y.from>=1000);cuts=[...cuts,...found]
        for(const y of found)out.push({kind,label:x.r.role+(y.what?': '+y.what:word),from:y.from,to:y.to,inside:true,under:x.kind,r:x.r,...(x.lane?{lane:x.lane}:{})})
      }
    }
    const all=[...runs,...out].filter(x=>x.to>x.from),off=all.filter(x=>!x.inside).flatMap(x=>downs.map(d=>({kind:'off',label:kinds.off[0],from:Math.max(x.from,d.from),to:Math.min(x.to,d.to),inside:true,under:x.kind}))).filter(x=>x.to-x.from>=1000)
    // time: how long it really went on.
    return [...all.map(x=>({...x,time:x.to-x.from-downFor(x.from,x.to)-minus(joined(x.gaps||[]),downs).reduce((n,g)=>n+Math.max(0,Math.min(g.to,x.to)-Math.max(g.from,x.from)),0)})),...off.map(x=>({...x,time:x.to-x.from}))].map(x=>({...x,id:[o.id,x.kind,x.from].join()}))
  }
  // The bars of one objective. Those of accepted work stay the same until its times or the times off change.
  function barsOf(p,o,now,tests){
    const old=notes.get(o)?.bars,on=[timeKey,...needs(p,o),...o.runs.map(r=>tests?.[r.sid])];if(old&&old.on.length===on.length&&old.on.every((x,i)=>x===on[i]))return old.v
    const bars=segments(p,o,now,tests).map(b=>({...b,o})),v={o,bars,from:Infinity,to:0};for(const b of bars){v.from=Math.min(v.from,b.from);v.to=Math.max(v.to,b.to)}
    if(o.state==='accepted'&&!o.live)noted(o,'bars',()=>v,on);return v
  }
  // From when to when an objective has bars at most, without working them out.
  function spanOf(o,now){
    const x=noted(o,'span',()=>{const h=o.history,ends=['backlog','accepted'].includes(h.at(-1)?.state)&&!o.live;return {from:Math.min(h.find(e=>e.state!=='backlog')?.at??Infinity,...o.runs.map(r=>r.at)),to:ends?Math.max(h.at(-1).at,...o.runs.map(r=>r.endedAt??r.at)):0}})
    return {from:x.from,to:x.to||now}
  }
  // The rows of the chart: the oldest first, and what belongs to a milestone below it. bars are worked out when they are needed.
  function treeOf(db,rows){
    const list=rows.map(({p,o})=>({p,o,...spanOf(o,0),get bars(){return this.got??=barsOf(p,o,this.now,this.tests).bars}})),start=x=>x.o.runs[0]?.at??x.o.history[0].at,order=a=>a.sort((a,b)=>start(a)-start(b)),own=new Map(db.projects.map(p=>[p,[]]));for(const x of list){x.open=!x.to;own.get(x.p)?.push(x)}
    const tree=[...own].map(([p,xs])=>{const ids=new Map(xs.map(x=>[x.o.id,x])),kids=new Map(),tops=[];for(const x of xs){const up=x.o.parent&&ids.get(x.o.parent);if(!up)tops.push(x);else if(kids.has(up))kids.get(up).push(x);else kids.set(up,[x])}return {p,tops:order(tops).map(x=>[x,order(kids.get(x)||[])])}})
    let first=Infinity,last=0;for(const x of list)if(x.open||x.to>x.from){first=Math.min(first,x.from);last=Math.max(last,x.to)}
    return {list,tree,first,last,ids:new Map(list.map(x=>[x.o.id,x]))}
  }
  // The test times come as a new list each time. What did not change stays the same object.
  const sameTests=(old,v)=>{for(const [k,b] of Object.entries(v.sessions)){const a=old?.sessions[k];if(a&&a.length===b.length&&a.every((x,i)=>x.length===b[i].length&&x.every((y,n)=>y===b[i][n])))v.sessions[k]=a}return v}
  // Time per kind of bar between two moments. What lies inside a bar counts for its own kind only.
  function sumsOf(list,from,end){
    const out={};for(const b of list){const n=Math.min(b.to,end)-Math.max(b.from,from);if(n>0){out[b.kind]=(out[b.kind]||0)+n;if(b.inside)out[b.under]=(out[b.under]||0)-n}}
    return out
  }
  // All work so far as a few shapes, one for each kind. An element for each step would be thousands of them.
  function* stripOf(list,first,now,pieces,waits,give){
    const wide=2000,names=Object.keys(kinds),bands=[new Uint8Array(wide+1),new Uint8Array(wide+1)],at=x=>Math.max(0,Math.min(wide,(x-first)/Math.max(1,now-first)*wide)),least=(now-first)/500
    for(const x of list){
      for(const b of x.bars){
        if(b.kind==='span'||b.kind==='other'||['test','cmd','line'].includes(b.kind)&&b.to-b.from<=least)continue
        const m=bands[+waits(b.kind)],n=names.indexOf(b.kind)+1;for(const y of pieces(b))m.fill(n,Math.floor(at(y.from)),Math.max(Math.floor(at(y.from))+1,Math.round(at(y.to))))
      }
      yield
    }
    const paths=new Map();bands.forEach((m,low)=>{for(let i=0;i<wide;i++)if(m[i]){const a=i,k=names[m[i]-1];while(i<wide&&m[i+1]===m[a])i++;paths.set(k,(paths.get(k)||'')+(low?`M${a} 23H${i+1}V27H${a}Z`:`M${a} 9H${i+1}V21H${a}Z`))}})
    give(h('svg',{className:'strip',viewBox:'0 0 '+wide+' 30',preserveAspectRatio:'none','aria-hidden':true},...[...paths].map(([k,d])=>h('path',{key:k,d,fill:kinds[k][1]}))))
  }
  // Round local times, also across a change to or from summer time.
  // Making a formatter is slow, so each kind is made once. The timeline writes dozens of times for every step of the mouse.
  const timeForms=new Map(),named2=new WeakMap(),written=(at,form)=>{let f=named2.get(form);if(!f){const k=JSON.stringify(form);f=timeForms.get(k);if(!f)timeForms.set(k,f=new Intl.DateTimeFormat([],form));named2.set(form,f)}return f.format(at)}
  function ticks(from,end,most){
    const step=[1,2,5,10,15,30,60,120,180,360,720].find(m=>(end-from)/(m*minute)<=most),out=[],d=new Date(from)
    const days=step?0:[1,2,7,14,28,56,112].find(n=>(end-from)/(n*day)<=most)??365
    for(let k=0;out.length<400;k++){
      const x=step?new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,k*step):new Date(d.getFullYear(),d.getMonth(),d.getDate()-(days%7?0:(d.getDay()+6)%7)+k*days),at=+x
      if(at>end)break
      if(at<from||at===out.at(-1)?.at)continue
      const midnight=!x.getHours()&&!x.getMinutes()
      out.push({at,day:midnight,label:written(x,midnight?{...(days%7?{weekday:'short'}:{}),day:'numeric',month:'short'}:{hour:'2-digit',minute:'2-digit'})})
    }
    return out
  }
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
  function Timeline({db,rows,visit,searching}){
    // span 0: a fitting start. end null: follows the present.
    const [view,setView]=K('timeline',{span:0,end:null}),[picked,pick]=S(''),[tests,learn]=S(kept.get('testing')??null),[folded,fold]=K('timeline folded',{}),[wide,measure]=S(()=>kept.get('timeline wide')||(root?.clientWidth?Math.round((root.clientWidth-110)*.76):900)),[me]=S(()=>({...kept.get('timeline done')})),[,again]=S(0)
    // Milestones start collapsed, except during a search, which must not hide what it found. What the owner opened or closed by hand stays that way.
    const closed=o=>folded[o.id]??!searching
    E(()=>{let live=true,timer;const read=()=>post('testing',{have:kept.get('testing')?.tag}).then(v=>{const old=kept.get('testing');if(v.same)v=old;else if(live&&v.sessions){v=sameTests(old,v);kept.set('testing',v);if(!old||v.ready!==old.ready||Object.keys(v.sessions).length!==Object.keys(old.sessions).length||Object.entries(v.sessions).some(([k,x])=>x!==old.sessions[k]))learn(v)}return v.scanning&&!v.ready?3000:30000},()=>30000).then(ms=>{if(live)timer=setTimeout(read,ms)});read();return()=>{live=false;clearTimeout(timer)}},[])
    // Work that covers everything, for the last view that was drawn. Hooks come before the return for an empty chart.
    E(()=>{const now=[me.past,me.view?.span,me.view?.end];if(!me.chores||now.every((x,i)=>x===me.did?.[i]))return;me.did=now;me.stop?.();me.stop=inPieces(me.chores(),()=>again(n=>n+1),me.sums?200:30)})
    E(()=>()=>me.stop?.(),[])
    // Moving through time draws the chart for every step of the mouse. What does not depend on the view is worked out once, and again after a while for what still runs, but not while the view moves.
    let past=me.past;if(!past||past.db!==db||past.tests!==tests||Date.now()-past.now>4000&&!(Date.now()-me.moves<150)||past.rows!==rows&&(past.rows.length!==rows.length||rows.some((x,i)=>x.o!==past.rows[i].o))){
      const now=Date.now(),all=noted(rows,'tree',()=>treeOf(db,rows)),new1=all.tests!==tests?.sessions||all.key!==timeKey,open=all.list.some(x=>x.open&&x.from<now);all.tests=tests?.sessions;all.key=timeKey
      for(const x of all.list)if(x.open||new1){if(x.open)x.to=now;x.now=now;x.tests=all.tests;x.got=undefined}
      past=me.past={db,tests,rows,now,list:all.first<now?all.list:[],tree:all.tree,ids:all.ids,first:Math.min(now,all.first),last:open?now:all.last}
    }
    const {now,list,first,last,tree}=past
    // One listener set for as long as the chart is on the page. React cannot stop the page from zooming on Ctrl + wheel.
    me.ref??=el=>{
      me.off?.();me.off=undefined;if(!el)return
      const box=()=>el.querySelector('.axis .track').getBoundingClientRect(),share=e=>{const b=box();return clamp((e.clientX-b.left)/b.width,0,1)}
      const wheel=e=>{
        const zoom=e.ctrlKey||e.metaKey;if(!zoom&&!e.shiftKey&&Math.abs(e.deltaX)<=Math.abs(e.deltaY))return
        e.preventDefault();const px=(e.shiftKey&&!e.deltaX?e.deltaY:zoom?e.deltaY:e.deltaX)*(e.deltaMode?16:1)
        if(zoom)me.zoom(Math.exp(clamp(px,-150,150)*.0025),share(e));else me.pan(px/box().width)
      }
      const down=e=>{
        me.moved=false;if(e.button||!e.target.closest('.track'))return
        const x=e.clientX,{span,end}=me.view,width=box().width
        const move=v=>{if(!me.moved&&Math.abs(v.clientX-x)<5)return;me.moved=true;el.classList.add('moving');me.show(span,end-(v.clientX-x)/width*span)}
        const up=()=>{for(const [k,f] of [['pointermove',move],['pointerup',up],['pointercancel',up]])window.removeEventListener(k,f);el.classList.remove('moving');setTimeout(()=>{me.moved=false})}
        for(const [k,f] of [['pointermove',move],['pointerup',up],['pointercancel',up]])window.addEventListener(k,f)
      }
      const seen=new ResizeObserver(()=>{const w=box().width||900;kept.set('timeline wide',w);measure(w)});seen.observe(el)
      el.addEventListener('wheel',wheel,{passive:false});el.addEventListener('pointerdown',down)
      me.off=()=>{seen.disconnect();el.removeEventListener('wheel',wheel);el.removeEventListener('pointerdown',down)}
    }
    // The finished chart is there at once on the next visit.
    kept.set('timeline done',{past,mini:me.mini,drawn:me.drawn,sums:me.sums})
    if(!list.length)return empty('Nothing to show yet. Steps appear here once an objective is planned.')
    const total=Math.max(now-first,hour),fit=s=>clamp(s,2*minute,total*1.06),edge=s=>now+s*.03
    // In whole pixels. So while the view follows the present, nothing moves until there is something to see.
    const place=(s,e)=>{const px=s/wide;return {span:s,end:Math.round(Math.min(edge(s),Math.max(e??edge(s),first+s*.97))/px)*px}}
    const at=me.next??view,span=fit(at.span||(total<=2*day?total*1.06:day)),{end}=me.view=place(span,at.end??(!at.span&&last<now-span?last+span*.03:null)),from=end-span
    me.show=(s,e)=>{s=fit(s);const v=me.view;me.view=place(s,e);if(v.span===me.view.span&&v.end===me.view.end)return
      // A mouse can move several times per picture on the screen, and only the last one needs drawing.
      me.moves=Date.now();me.next={span:s,end:me.view.end>=edge(s)-s*.002?null:me.view.end};const draw=()=>{const v=me.next;me.next=me.frame=undefined;if(v)setView(v)}
      if(typeof requestAnimationFrame==='undefined')draw();else me.frame??=requestAnimationFrame(draw)}
    me.zoom=(f,x=.5)=>{const v=me.view,at=v.end-v.span*(1-x),s=fit(v.span*f);me.show(s,at+s*(1-x))}
    me.pan=x=>me.show(me.view.span,me.view.end+me.view.span*x)
    const seen=b=>b.to>from&&b.from<end,shows1=x=>x.to>from&&x.from<end,sum=(all,ks)=>ks.reduce((n,k)=>n+(all[k]||0),0)
    const x=at=>(at-from)/span*100,marks=ticks(from,end,Math.max(3,wide/85))
    const when=(a,b)=>{const A=new Date(a),B=new Date(b),d=x=>written(x,{weekday:'short',day:'numeric',month:'short'}),t=x=>written(x,{hour:'2-digit',minute:'2-digit'});return d(A)+' '+t(A)+' – '+(d(A)===d(B)?'':d(B)+' ')+t(B)}
    const waits=k=>!works.includes(k)&&k!=='span'
    // Hundreds of short commands would only be specks. They count in the sums, and show when there is room.
    const fits=b=>!['test','cmd','line'].includes(b.kind)||(b.to-b.from)/span*wide>=1.5
    const spot=b=>{const a=Math.max(b.from,from-span*.01);return {left:x(a)+'%',width:(Math.min(b.to,end+span*.01)-a)/span*100+'%','--tone':kinds[b.kind][1]}}
    // Bars stop where DSH was off and go on after it. One faint column through the chart shows that time.
    const pieces=b=>b.kind==='off'||b.kind==='rest'?[]:minus(apart(b.from,b.to).map(([from,to])=>({from,to})),b.gaps||[]).map(({from,to},i)=>({...b,from,to,i})),band=[...downs.map(d=>({...d,k:'off',word:'Off'})),...minus(naps,downs).map(d=>({...d,k:'rest',word:'Paused'}))].filter(seen),broad=d=>(Math.min(d.to,end)-Math.max(d.from,from))/span*wide
    const order1=['edit','plan','review','cmd','test'],rank=k=>(order1.indexOf(k)+9)%9,joined1=list=>{
      const px=span/wide,by=new Map();for(const b of list)by.has(b.kind)?by.get(b.kind).push(b):by.set(b.kind,[b])
      return [...by].sort((a,b)=>rank(a[0])-rank(b[0])).flatMap(([kind,bars])=>{const out=[];for(const b of bars.sort((a,b)=>a.from-b.from)){const y=out.at(-1);if(y&&b.from<=y.to+px)y.to=Math.max(y.to,b.to);else out.push({kind,from:b.from,to:b.to})}return out})
    }
    function bar(b,own){
      const style=spot(b),width=parseFloat(style.width),text=b.label+' · '+lasted(b.time),slim=width*wide/100<44
      // The label moves up when something is drawn inside the bar.
      const filled=!slim&&roles1.includes(b.kind)&&own.some(y=>y.inside&&y.kind!=='off'&&y.kind!=='rest'&&y.from<b.to&&y.to>b.from&&fits(y))
      return h('button',{key:b.id+b.i,className:['bar',b.kind==='span'?'span':waits(b.kind)&&'wait',b.inside&&'inside',roles1.includes(b.kind)||waits(b.kind)||b.kind==='span'?'':'part1',b.lane,filled&&'filled',b.bad&&'bad',b.live&&'live',slim&&'slim',picked===b.id&&'on'].filter(Boolean).join(' '),style,title:text+(b.result?' · '+b.result:''),'aria-label':b.i?undefined:text,'aria-hidden':b.i?true:undefined,tabIndex:b.kind==='span'||b.i?-1:undefined,onClick:()=>{if(!me.moved)pick(picked===b.id?'':b.id)}},!slim&&roles1.includes(b.kind)&&b.label)
    }
    const mine=picked&&past.ids.get(picked.split(',')[0]),chosen=mine&&mine.bars.find(b=>b.id===picked)
    // A bar without a word is a speck: all of a line are one drawing, however many there are. A click finds the one under the mouse.
    const narrow=b=>!b.live&&(Math.min(b.to,end)-Math.max(b.from,from))/span*wide<(roles1.includes(b.kind)?44:120),level1=(b,heap)=>heap?[18,12]:b.lane?[b.lane==='up'?b.inside?20:12:b.inside?32:25,b.inside?4:12]:b.inside?[27,9]:waits(b.kind)?[19,10]:b.kind==='span'?[21,6]:[12,24]
    function specksOf(own,heap){
      const shapes=new Map(),add=(k,fill,y,high,b,opacity,className)=>{const a=Math.max(-9,x(b.from)*wide/100),n=Math.max(3,Math.min(wide+9,x(b.to)*wide/100)-a),r=Math.min(high>20?5:3,n/2,high/2),c=(x,y)=>`a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(x*r).toFixed(1)} ${(y*r).toFixed(1)}`,w=(n-2*r).toFixed(1),v=(high-2*r).toFixed(1);if(!shapes.has(k))shapes.set(k,{k,fill,opacity,className,d:[]});shapes.get(k).d.push(`M${(a+r).toFixed(1)} ${y}h${w}${c(1,1)}v${v}${c(-1,1)}h-${w}${c(-1,-1)}v-${v}${c(1,-1)}z`)}
      for(const [list,many] of [[own,false],[heap,true]])for(const b of list){const [y,high]=level1(b,many),faint=b.kind==='span'?.35:waits(b.kind)&&!many&&!b.inside?.85:undefined;add(b.kind+y,waits(b.kind)?'url(#wsWait-'+b.kind+')':kinds[b.kind][1],y,high,b,faint,many?'busy':undefined);if(b.bad)add('bad','#f0a33c',32,4,b)}
      return shapes.size?h('svg',{key:'specks',className:'specks',viewBox:'0 0 '+wide+' 48',preserveAspectRatio:'none','aria-hidden':true},...[...shapes.values()].map(({k,d,...more})=>h('path',{key:k,d:[...new Set(d)].join(''),...more}))):null
    }
    const stripes=h('svg',{width:0,height:0,style:{position:'absolute'},'aria-hidden':true},h('defs',null,...Object.keys(kinds).filter(waits).map(k=>h('pattern',{key:k,id:'wsWait-'+k,patternUnits:'userSpaceOnUse',width:9,height:9,patternTransform:'rotate(25)'},h('rect',{width:9,height:9,fill:kinds[k][1],opacity:.55}),h('rect',{width:5,height:9,fill:kinds[k][1]})))))
    const speckAt=(row,e)=>{
      const b=e.currentTarget.getBoundingClientRect(),at=from+(e.clientX-b.left)/b.width*span,near=3/wide*span,y=e.clientY-b.top-b.height/2+24
      return row.bars.filter(b=>{if(b.id===picked||b.to<at-near||b.from>at+near||!seen(b)||!fits(b)||!narrow(b)||b.kind==='off'||b.kind==='rest')return false;const [a,high]=level1(b);return y>=a-2&&y<=a+high+2}).sort((a,b)=>!!b.inside-!!a.inside||a.to-a.from-(b.to-b.from))[0]
    }
    const hint=(row,e)=>{const el=e.target.closest('.bar')||e.currentTarget,b=e.buttons?null:speckAt(row,e);if(me.tip&&(me.tip.el!==el||!b)){me.tip.el.title=me.tip.was;me.tip=null}if(b){me.tip??={el,was:el.title};el.title=b.label+' · '+lasted(b.time)+(b.result?' · '+b.result:'')}}
    // A collapsed milestone counts its parts and shows when they worked.
    const line=({x,parts,part,shut,alt})=>{
      const own=x.bars.filter(seen),inner=shut?parts.flatMap(y=>y.to>from&&y.from<end?y.bars.filter(seen):[]):[],all=sumsOf([...own,...inner],from,end)
      const work=sum(all,works),wait=sum(all,halts),test=all.test||0
      // Its steps can be many at the same time. Those of one kind that touch on the screen are one bar.
      const heap=shut?joined1(inner.filter(b=>(works.includes(b.kind)||b.inside&&b.kind!=='off')&&fits(b)).flatMap(pieces).filter(seen)):[]
      const steps=own.filter(fits).flatMap(pieces).filter(b=>seen(b)&&fits(b)),speck=b=>narrow(b)&&b.id!==picked
      const toggle=()=>{if(!shut&&chosen&&chosen.o.parent===x.o.id)pick('');fold({...folded,[x.o.id]:!shut})}
      return h('div',{key:x.o.id,className:'tlRow'+(part?' part':'')+(alt?' alt':'')},
        parts.length>0&&h('button',{className:'fold','aria-expanded':!shut,'aria-label':(shut?'Show':'Hide')+' the objectives of '+(x.o.key||title(x.o)),title:shut?'Show objectives':'Hide objectives',onClick:toggle},h('svg',{width:12,height:12,viewBox:'0 0 12 12',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d:'M4 2l4 4-4 4'}))),
        h('button',{className:'who',title:title(x.o),onClick:()=>visit(x.p,x.o)},h('span',null,tag(x.p,x.o.key),h('b',null,title(x.o))),h('small',null,[shut&&parts.length+(parts.length>1?' objectives':' objective'),work&&'Work '+lasted(work)+(test>=minute?' ('+lasted(test)+' testing)':''),wait&&'waited '+lasted(wait)].filter(Boolean).map(s=>s.replaceAll(' ','\u00a0')).join(' · ')||status(x.o))),h('div',{className:'track',onPointerMove:e=>hint(x,e),onClickCapture:e=>{const b=!me.moved&&speckAt(x,e);if(b){e.stopPropagation();pick(b.id)}}},steps.filter(b=>!speck(b)).map(b=>bar(b,own)),specksOf(steps.filter(speck),heap)))
    }
    const groups=[];for(const {p,tops} of tree){
      let lane=0;const rows=[],put=(x,parts,part)=>{const shut=parts.length>0&&closed(x.o);if(shows1(x)||shut&&parts.some(shows1))rows.push({key:x.o.id,x,parts,part,shut,alt:lane++%2===1})}
      for(const [x,parts] of tops){put(x,parts);if(parts.length&&!closed(x.o))for(const y of parts)put(y,[],true)}
      if(rows.length)groups.push({key:'project '+p.id,p,top:!groups.length,size:36},...rows)
    }
    const heading=({p,top})=>h('div',{key:p.id,className:'tlRow group',style:{'--tone':identity(p.name).tone}},h('div',{className:'who'},h('span',{className:'dot',style:{'--tone':identity(p.name).tone}}),p.name),h('div',{className:'track'},top&&band.map(d=>h('span',{key:d.k+d.from,className:'nap',title:kinds[d.k][0]+' · '+lasted(d.to-d.from)+' · '+when(d.from,d.to),style:{left:x(Math.max(d.from,from))+'%',width:broad(d)/wide*100+'%'}},broad(d)>(d.k==='rest'?140:118)?d.word+' · '+lasted(d.to-d.from):broad(d)>(d.k==='rest'?54:34)?d.word:''))))
    const longest=(name,found)=>h('div',null,h('h2',{className:'heading'},name),found.length?found.map(b=>h('button',{key:b.id,onClick:()=>{const n=b.to-b.from;pick(b.id);if(b.o.parent)fold({...folded,[b.o.parent]:false});me.show(Math.max(n*1.6,10*minute),b.to+Math.max(n*.3,5*minute))}},h('span',{className:'dot',style:{'--tone':kinds[b.kind][1]}}),h('span',null,(b.o.key||title(b.o))+' · '+b.label),h('b',null,lasted(b.time)))):empty('None in this period'))
    // What covers all work follows in pieces, once the chart stands still: the strip above it, the sums and the longest steps below it.
    function* chores(){
      if(me.drawn!==past){yield* stripOf(list,first,now,pieces,waits,x=>{me.mini=x;me.drawn=past});yield}
      const all={},best=[[],[],[]],sorts=[roles1,['test','cmd'],halts]
      for(const x of list)if(x.to>from&&x.from<end){
        const part=sumsOf(x.bars,from,end);for(const k in part)all[k]=(all[k]||0)+part[k]
        for(const b of x.bars)if(seen(b)){const i=sorts.findIndex(ks=>ks.includes(b.kind)),top=best[i];if(top&&(top.length<5||b.time>top[4].time)){let n=top.length;while(n&&top[n-1].time<b.time)n--;top.splice(n,0,b);if(top.length>5)top.pop()}}
        yield
      }
      me.sums={all,best}
    }
    if(typeof requestAnimationFrame==='undefined')for(const _ of chores());
    me.chores=chores
    const {all:sums1,best}=me.sums||{all:{},best:[[],[],[]]}
    const jump=e=>{
      const el=e.currentTarget,b=el.getBoundingClientRect(),at=v=>first+clamp((v.clientX-b.left)/b.width,0,1)*(now-first),t=at(e),v=me.view,grip=t>v.end-v.span&&t<v.end?v.end-t:v.span/2
      const move=n=>me.show(me.view.span,at(n)+grip),up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)}
      e.preventDefault();move(e);window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
    }
    const small=at=>clamp((at-first)/Math.max(1,now-first)*100,0,100)
    const keys=e=>{const f={ArrowLeft:()=>me.pan(-.2),ArrowRight:()=>me.pan(.2),'+':()=>me.zoom(.67),'=':()=>me.zoom(.67),'-':()=>me.zoom(1.5),Home:()=>me.show(span,first),End:()=>me.show(span),Escape:picked&&(()=>pick(''))}[e.key];if(f&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();f()}}
    const preset=(name,s)=>h('button',{key:name,className:Math.abs(span-fit(s))<1000?'on':'',onClick:()=>me.show(s,me.next?me.next.end:view.end)},name)
    return h('div',null,
      h('div',{className:'tlBar'},h('strong',null,when(from,Math.min(end,now))),h('button',{'aria-label':'Earlier',onClick:()=>me.pan(-.5)},'←'),h('button',{'aria-label':'Later',onClick:()=>me.pan(.5)},'→'),h('button',{'aria-label':'Zoom out',onClick:()=>me.zoom(1.5)},'−'),h('button',{'aria-label':'Zoom in',onClick:()=>me.zoom(.67)},'+'),
        ...[['1 hour',hour],['6 hours',6*hour],['1 day',day],['1 week',7*day]].filter(([,s])=>s<total).map(x=>preset(...x)),preset('All',total*1.06),h('button',{disabled:end>=edge(span)-span*.002,onClick:()=>me.show(span)},'Now')),
      h('div',{className:'mini',title:'All work so far. Drag to move through time.',onPointerDown:jump},me.mini||h('svg',{className:'strip','aria-hidden':true}),h('span',{style:{left:Math.min(small(from),99)+'%',width:small(end)-small(from)+'%'}})),
      h('div',{className:'tl',ref:me.ref,tabIndex:0,role:'group','aria-label':'Timeline. Arrow keys move, plus and minus zoom.',onKeyDown:keys,onClick:e=>{if(picked&&!me.moved&&!e.target.closest('button'))pick('')}},
        h('div',{className:'tlRow axis'},h('span'),h('div',{className:'track'},marks.map(m=>h('span',{key:m.at,className:m.day?'day':'',style:{left:x(m.at)+'%'}},m.label)))),
        h('div',{className:'tlRow tlGrid','aria-hidden':true},h('span'),h('div',null,band.map(d=>h('b',{key:d.k+d.from,className:d.k,style:{left:x(Math.max(d.from,from))+'%',width:broad(d)/wide*100+'%'}})),marks.map(m=>h('i',{key:m.at,className:m.day?'day':'',style:{left:x(m.at)+'%'}})),h('i',{key:'now',className:'now',style:{left:x(now)+'%'}}))),
        stripes,groups.length?h(Rolls,{id:'timeline',items:groups,draw:x=>x.p?heading(x):line(x),size:51}):empty('Nothing happened in this period.')),
      h('aside',null,'Drag to move through time, or use Shift + mouse wheel. Ctrl + mouse wheel zooms. Select a bar for details, and empty space to close them. An orange edge marks a step that did not pass.'),
      tests&&!tests.ready&&h('p',{role:'status'},'Reading the test times of earlier sessions. This is needed once and can take some minutes.'),
      chosen&&h('section',null,h('h2',null,named(chosen.o)),h('strong',null,chosen.label+' · '+lasted(chosen.time)),h('p',null,[kinds[chosen.kind][0],chosen.result,when(chosen.from,chosen.to),chosen.r&&uses(chosen.r)].filter(Boolean).join(' · ')),row(btn('View objective',()=>visit(mine.p,mine.o)),chosen.r&&sessionButton(chosen.r))),
      h('div',{className:'legend'},...Object.entries(kinds).filter(([k])=>k!=='span').map(([k,[name,tone]])=>{const n=k==='off'?downFor(from,Math.min(end,now)):k==='rest'?minus(naps,downs).reduce((n,d)=>n+Math.max(0,Math.min(d.to,end,now)-Math.max(d.from,from)),0):sums1[k]||0;return h('span',{key:k,className:n>0?'':'off'},h('i',{className:waits(k)?'wait':'',style:{'--tone':tone}}),name,h('b',null,n>0?lasted(n):'–'))})),
      h('div',{className:'longest'},longest('Longest steps',best[0]),longest('Longest tests and commands',best[1]),longest('Longest waits',best[2])))
  }
  const hm={hour:'numeric',minute:'2-digit'},longDay={weekday:'long',day:'numeric',month:'long'},clock=at=>written(at,hm),dayOf=at=>new Date(at).setHours(0,0,0,0)
  const dayName=d=>{const n=Math.round((dayOf(Date.now())-d)/day);return n<1?'Today':n<2?'Yesterday':written(d,longDay)}
  const hue={good:colors[3],back:colors[2],bad:'#e0574a',now:colors[1],none:colors[0]},plural=(n,one,more)=>n+' '+(n===1?one:more||one+'s')
  const dryFor=(r,to)=>(r.waits||[]).reduce((n,w)=>n+(w.why==='quota'||w.why==='rest'||w.why==='still'||w.why==='gate'?Math.max(0,(w.end??to)-w.at-downFor(w.at,w.end??to)):0),downFor(r.at,to))
  // Without the time it waited for quota or DSH was off.
  const took=(o,r)=>{const to=isNow(o,r)?Date.now():r.endedAt??r.at;return to-r.at-dryFor(r,to)}
  const middle=list=>list.sort((a,b)=>a-b)[list.length>>1]
  const byDay=(list,at)=>{const m=new Map();for(const x of list){const d=dayOf(at(x));m.has(d)?m.get(d).push(x):m.set(d,[x])}return [...m].sort((a,b)=>b[0]-a[0])}
  const choices=(list,value,set)=>h('div',{className:'sifters',role:'group','aria-label':'Show'},...list.map(([k,name,n])=>h('button',{key:k,className:k===value?'on':'','aria-pressed':k===value,onClick:()=>set(k)},name,n!==undefined&&h('span',{className:'count'},n))))
  // What came of a session. Work counts as sent back when a review after it asked for changes.
  const builds=(o,r)=>r.index>=0&&workOf(o.items[r.index]??{scope:r.access?.sandbox==='read-only'?'read only':''})==='make'
  const outcome=(o,r)=>{
    const e=result(o,r)[1];if(!builds(o,r)||e!=='good')return e
    let seen=false
    for(const x of o.runs.slice(o.runs.indexOf(r)+1)){if(x.vets)continue;if(builds(o,x))return 'good';const v=result(o,x)[1];if(x.index>=0&&!x.vets&&!x.regrouped&&v==='back')return 'back';if(v==='good')seen=true}
    return seen||o.state==='accepted'?'good':'none'
  }
  // One bar per role and model. Building and reviewing apart, because sending work back is a reviewer's job.
  function Roles({runs}){
    const groups=[['Building',true,{good:'No changes asked',back:'Sent back by a review',bad:'Did not finish',none:'Not reviewed yet'}],['Reviewing and research',false,{good:'Passed',back:'Asked for changes',bad:'Did not finish'}]]
    const draw=([name,build,words])=>{
      const roles=new Map();for(const {o,r} of runs)if(!planned(o,r)&&!r.regrouped&&builds(o,r)===build){
        const models=roles.get(r.role)||new Map(),k=withEffort(r.selection),x=models.get(k)||{n:0,good:0,back:0,bad:0,none:0,times:[]};roles.set(r.role,models.set(k,x))
        x.n++;x[outcome(o,r)]++;if(result(o,r)[1]==='good'&&r.endedAt)x.times.push(took(o,r))
      }
      if(!roles.size)return null
      const sum=m=>[...m.values()].reduce((a,x)=>a+x.n,0),every=[...roles].sort((a,b)=>sum(b[1])-sum(a[1])).flatMap(([role,m])=>[...m].sort((a,b)=>b[1].n-a[1].n).map(([model,x])=>({role,model,x,time:x.times.length?middle(x.times):0})))
      const list=every.filter(({x})=>x.n>4),few=every.filter(({x})=>x.n<5),most=Math.max(...list.map(x=>x.time)),used=Object.keys(words).filter(k=>every.some(({x})=>x[k]))
      return h('div',{className:'group',key:name},h('div',{className:'head'},h('h3',null,name),h('div',{className:'keys'},...used.map(k=>h('span',{key:k,style:{'--tone':hue[k]}},h('i'),words[k]))),list.length>0&&h('small',null,'Usual time')),
        ...list.map(({role,model,x,time},i)=>{const first=list[i-1]?.role!==role;return h('div',{key:role+model,className:'score'+(first?' first':'')},
          h('div',{className:'who'},first&&h('strong',null,role),h('small',null,model)),
          h('div',{className:'bar',role:'img','aria-label':role+': '+used.filter(k=>x[k]).map(k=>x[k]+' '+words[k].toLowerCase()).join(', ')},...used.filter(k=>x[k]).map(k=>h('i',{key:k,title:words[k]+': '+x[k]+' of '+x.n,style:{'--tone':hue[k],flexGrow:x[k]}},x[k]))),
          h('div',{className:'share'},h('strong',null,Math.round((build?x.good:x.back)/(x.n-x.none||1)*100)+'%'),h('small',null,build?'without changes':'sent back')),
          h('div',{className:'usual'},time?lasted(time):'–',h('span',null,h('i',{style:{width:(most?time/most*100:0)+'%'}}))))}),
        few.length>0&&h('div',{className:'few'},h('small',null,'Too few to compare'),...few.map(({role,model,x})=>h('span',{key:role+model,title:model},role+' · '+model.split(' · ')[0],...used.filter(k=>x[k]).map(k=>h('i',{key:k,title:words[k],style:{'--tone':hue[k]}},x[k]))))))
    }
    return h('section',{className:'roles'},...groups.map(draw),runs.length?h('aside',null,'Numbers are finished sessions. The usual time is the middle one of those that did their job.'):empty('No finished sessions yet.'))
  }
  // How the work went: by role, then by model. One project or all of them.
  function RoleStats({db,tabs}){
    const [pid,only]=K('stats project',''),one=db.projects.some(p=>p.id===pid)?pid:'',some=one?{...db,projects:db.projects.filter(p=>p.id===one)}:db
    const runs=some.projects.flatMap(p=>p.objectives.flatMap(o=>o.runs.map(r=>({p,o,r})))).filter(({o,r})=>!planned(o,r)&&result(o,r)[1]!=='now')
    return h('div',{className:'usage'},h('div',{className:'statHead'},tabs,db.projects.length>1&&h('select',{'aria-label':'Statistics of',value:one,onChange:e=>only(e.target.value)},h('option',{value:''},'All projects'),...db.projects.map(p=>h('option',{key:p.id,value:p.id},p.name)))),
      h('div',{className:'statHead'},h('h2',null,'Per role')),h(Roles,{runs}),h('div',{className:'statHead'},h('h2',null,'Per model')),h(Reviews,{db:some}),h(Starts,{db:some}))
  }
  // Who works now and what waits. Below it what was done, by objective and by session: next to each other, or one of them where there is no room.
  function Activity({all,words,visit}){
    const [view,look]=K('activity show','objectives'),[show,setShow]=K('agents show','all'),[most,more]=S(30),match=(p,o,r)=>!words||[p.name,o.key,title(o),r?.role,r?.selection?.model].join(' ').toLowerCase().includes(words)
    const runs=noted(all,'runs',()=>all.flatMap(({p,o})=>o.runs.map(r=>({p,o,r,end:result(o,r)}))).sort((a,b)=>b.r.at-a.r.at))
    // The middle of the last finished sessions with the same role in the same project.
    const usuals=noted(runs,'usual',()=>{const m=new Map();for(const x of runs)if(x.end[1]==='good'&&x.r.endedAt){const k=x.p.id+' '+x.r.role,l=m.get(k);if(!l)m.set(k,[x]);else if(l.length<15)l.push(x)}for(const [k,l] of m)m.set(k,l.length>2?middle(l.map(x=>took(x.o,x.r))):0);return m}),usual=({p,r})=>usuals.get(p.id+' '+r.role)||0
    const open=runs.filter(x=>x.end[1]==='now'&&!quiet(x.p)&&match(x.p,x.o,x.r)).map(x=>({...x,whole:x.o,o:livesOf(x.o).find(y=>y.live.sid===x.r.sid)??x.o})).sort((a,b)=>a.r.at-b.r.at),askers=open.filter(x=>x.o.input),now=open.filter(x=>getsOn(x.o)),dry=open.filter(x=>x.o.dry&&!x.o.input),wait=all.filter(({p,o})=>o.state==='queued'&&!o.live&&!quiet(p)&&match(p,o,o.items[o.index])).sort((a,b)=>(a.o.queuedAt||0)-(b.o.queuedAt||0))
    const past=runs.filter(x=>x.end[1]!=='now'&&match(x.p,x.o,x.r)),of=k=>past.filter(x=>k==='all'||x.end[1]===k),shown=of(show)
    const rows=words?all.filter(({p,o})=>wordsOf(p,o).includes(words)||o.runs.some(r=>match(p,o,r))):all,above=new Set(open.map(x=>x.whole))
    // band1: every second row is shaded. By number, because a long list draws only the rows in view.
    const band=i=>i%2?' band1':''
    const line=({p,o,r,end},live,i)=>{
      const time=took(o,r),norm=live&&usual({p,r})
      return h('div',{key:r.sid,className:'entry'+(live?' live':'')+band(i),style:{'--tone':live&&o.input?hue.back:live&&o.dry?kinds[o.dry.ready?'slot':'quota'][1]:hue[end[1]]}},h('span',{className:'dot'}),tag(p,o.key),
        h('button',{className:'what',title:'Go to '+named(o,200),onClick:()=>visit(p,o)},h('strong',null,r.role),h('span',null,title(o))),
        h('span',{className:'mark'},live?status(o):end[0]),h('small',{className:'model'},withEffort(r.selection)),
        h('span',{className:'time'},time>=1000?lasted(time):'–',h('small',{className:norm&&time>2*norm?'warn':''},live?norm?'usually '+lasted(norm):'since '+clock(r.at):clock(r.at))),sessionButton(r))
    }
    // Each row is a grid of its own. The name of a computer is wider than the button, so then the last column has a fixed width.
    return h('div',{className:'journal banded'+(runs.some(x=>x.r.host)?' hosted':'')},
      askers.length>0&&h('section',null,h('h2',null,'Waiting for your answer',h('span',{className:'count'},askers.length)),...askers.map((x,i)=>line(x,true,i)),h('aside',null,'These sessions asked you something and stand still until you answer. They keep their place meanwhile.')),
      now.length>0&&h('section',null,h('h2',null,now.every(x=>x.r.rested)?'Paused':'Working now',h('span',{className:'count'},now.length)),h(Rolls,{id:'agents now',items:now.map((x,i)=>({key:x.r.sid,x,i})),draw:({x,i})=>line(x,true,i),size:58})),
      dry.length>0&&h('section',null,h('h2',null,'Waiting for quota',h('span',{className:'count'},dry.length)),...dry.map((x,i)=>line(x,true,i)),h('aside',null,'Cut off when their model ran out. The same sessions go on by themselves, and take no place until then.')),
      wait.length>0&&h('section',null,h('h2',null,'Waiting to start',h('span',{className:'count'},wait.length)),...wait.slice(0,12).map(({p,o},i)=>h('div',{key:o.id,className:'entry'+band(i),style:{'--tone':hue.none}},h('span',{className:'dot'}),tag(p,o.key),h('button',{className:'what',onClick:()=>visit(p,o)},h('strong',null,o.items[o.index]?.role||'Planning'),h('span',null,title(o))),
        h('small',{className:'why'},/^Wait/.test(o.note||'')?o.note:needs(p,o).some(x=>x.state!=='accepted')?'Waits for '+needs(p,o).filter(x=>x.state!=='accepted').map(x=>x.key||title(x)).join(', '):'Waiting for its turn'))),wait.length>12&&h('small',null,'And '+(wait.length-12)+' more.')),
      !open.length&&!wait.length&&h('section',null,h('h2',null,'Working now',h('span',{className:'count'},0)),empty(words?'Nothing that matches is happening now.':'Nothing happening now.')),
      h('div',{className:'segments sideBy0',role:'group','aria-label':'Show what was done by'},...[['objectives','Objectives'],['sessions','Sessions']].map(([k,name])=>h('button',{key:k,'aria-pressed':view===k,className:view===k?'on':'',onClick:()=>look(k)},name))),
      h('div',{className:'sideBy'},h('div',{className:'sideBy1'+(view==='sessions'?'':' on')},h(History,{rows,above,words,visit})),h('div',{className:'sideBy1'+(view==='sessions'?' on':'')},h('section',null,h('h2',null,'Sessions'),choices([['all','All'],['good','Went well'],['back','Asked for changes'],['bad','Did not finish']].map(([k,name])=>[k,name,of(k).length]),show,k=>{more(30);setShow(k)}),
        ...byDay(shown.slice(0,most),x=>x.r.at).map(([d,list])=>h('div',{key:d,className:'day'},h('h3',null,dayName(d)),...list.map((x,i)=>line(x,false,i)))),
        !shown.length&&empty(runs.length?'No session matches.':'No sessions yet. Start with a project and request a plan.'),shown.length>most&&btn(`Show ${Math.min(50,shown.length-most)} more`,()=>more(most+50),'later')))))
  }
  // What did not go as set, and that he has not seen yet.
  const odd=db=>(db.audit?.found||[]).filter(x=>!x.gone&&!x.seen),auditNames={models:'Models',rights:'Rights',reviews:'Reviews and self-checks',tools:'Tools',work:'Nothing lost',clean:'Clean branches'}
  const auditLeft={no:['Nothing was lost','#24ae8b'],kept:['Kept, can be brought back','#db982f'],maybe:['Something may be missing','#e0574a']}
  function Audit({db,run,busy,visit}){
    const [v,store]=S(kept.get('audit')??null),[said,tell]=S(''),[open,toggle]=K('audit open',''),[show,setShow]=K('audit show','all'),[most,more]=S(15)
    E(()=>{let live=true;const read=()=>post('audit').then(x=>{if(live&&x?.rows){kept.set('audit',x);store(x)}}).catch(()=>{});read();const timer=setInterval(read,20000);return()=>{live=false;clearInterval(timer)}},[])
    const home=new Map();for(const p of db.projects)for(const o of p.objectives)home.set(o.id,{p,o})
    const all=(db.audit?.found||[]).filter(x=>home.has(x.objective)).sort((a,b)=>b.at-a.at),list=all.filter(x=>!x.gone&&!x.seen),past=all.filter(x=>x.gone||x.seen),rows=(v?.rows||[]).filter(x=>home.has(x.objective))
    const text=x=>{const {p,o}=home.get(x.objective);return ['Workstreams audit'+(v?.version?', version '+v.version:''),'Objective: '+o.key+' '+title(o)+' ('+p.name+')','Check: '+auditNames[x.check],'Expected: '+x.expected,'Happened: '+x.happened,x.files?.length&&'Files: '+x.files.join(', '),x.sid&&'Session: '+x.sid,'When: '+new Date(x.at).toLocaleString('en-GB')].filter(Boolean).join('\n')}
    const copy=async(id,words)=>{try{await navigator.clipboard.writeText(words);tell(id)}catch{tell('failed '+id)}setTimeout(()=>tell(''),2000)},copier=(id,words,label)=>btn(said===id?'Copied':said==='failed '+id?'Not allowed':label,()=>copy(id,words()))
    const when=at=>dayName(dayOf(at))+', '+clock(at),state=x=>x.facts.some(f=>f.state==='bad')?'bad':x.facts.some(f=>f.state==='wait')?'wait':'ok',tone={bad:'#db982f',ok:hue.good,wait:hue.none,note:hue.now},shown=rows.filter(x=>show==='all'||state(x)==='bad')
    return h('div',{className:'journal audit'},
      h('section',null,h('h2',null,'To look at',h('span',{className:'count'+(list.length?' amber':'')},list.length),list.length>1&&h('span',{className:'auditAll'},copier('all',()=>list.map(text).join('\n\n'),'Copy all'),h('button',{disabled:busy,onClick:()=>run('auditSeen',{ids:list.map(x=>x.id)})},'All seen'))),
        ...list.map(x=>{const {p,o}=home.get(x.objective),[left,color]=auditLeft[x.lost]??[];return h('div',{key:x.id,className:'odd'},
          h('div',{className:'oddHead'},tag(p,o.key),h('button',{className:'oddWhat',title:'Go to '+title(o),onClick:()=>visit(p,o)},title(o)),h('small',null,auditNames[x.check]+' · '+when(x.at))),
          h('dl',null,h('dt',null,'Expected'),h('dd',null,x.expected),h('dt',null,'Happened'),h('dd',null,x.happened)),
          x.files?.length>0&&h('details',null,h('summary',null,plural(x.files.length,'file')),h('ul',null,...x.files.map(f=>h('li',{key:f},h('code',null,f))))),
          h('div',{className:'row'},h('button',{className:'primary',disabled:busy,onClick:()=>run('auditSeen',{ids:[x.id]})},'Seen'),copier(x.id,()=>text(x),'Copy report'),left&&chip(left,color)))}),
        !list.length&&empty(v?.ran?.at?'Everything went as set. '+plural(v.ran.looked,'objective')+' looked at, last at '+clock(v.ran.at)+'.':'The first look starts within a minute.')),
      rows.length>0&&h('section',null,h('h2',null,'As set?'),choices([['all','All',rows.length],['bad','Something off',rows.filter(x=>state(x)==='bad').length]],show,k=>{more(15);setShow(k)}),
        ...shown.slice(0,most).map((x,i)=>{const {p,o}=home.get(x.objective),s=state(x),on=open===x.objective;return h('div',{key:x.objective,className:'event'+(on?' open':'')+(i%2?' band1':''),style:{'--tone':tone[s]}},
          h('button',{className:'entry','aria-expanded':on,onClick:()=>toggle(on?'':x.objective)},h('span',{className:'dot'}),tag(p,o.key),h('span',{className:'what'},h('strong',null,title(o)),h('small',null,(s==='bad'?x.facts.filter(f=>f.state==='bad'):x.facts.filter(f=>f.check==='reviews')).map(f=>f.text).join(' · ')||x.facts[0]?.text)),h('span',{className:'mark'},{bad:'Something off',wait:'Not finished yet',ok:'As set'}[s]),h('small',{className:'time auditTime'},when(x.at)),h('i',{className:'turn','aria-hidden':true},'›')),
          on&&h('div',{className:'auditFacts'},...x.facts.map((f,i)=>h('div',{key:i,style:{'--tone':tone[f.state]}},h('span',{className:'dot'}),h('small',null,auditNames[f.check]),h('span',null,f.text))),row(btn('Go to '+(o.milestone?'milestone':'objective'),()=>visit(p,o)))))}),
        !shown.length&&empty('Nothing off.'),shown.length>most&&btn('Show '+Math.min(30,shown.length-most)+' more',()=>more(most+30),'later'),h('aside',null,'Open work, and what was accepted in the last seven days.')),
      v?.checks&&h('section',null,h('h2',null,'What is checked'),...v.checks.map(c=>h('div',{key:c.id,className:'auditCheck'},h('strong',null,c.name),h('span',null,c.help),c.open?chip(plural(c.open,'finding'),'#db982f'):chip(v.ran.at?'Nothing found':'Not yet',v.ran.at?'#24ae8b':'#8796b7'))),h('aside',null,(v.ran.at?'Last look at '+clock(v.ran.at)+'. ':'')+'Workstreams looks by itself and uses no quota for it. It only knows the kinds of faults listed here.')),
      past.length>0&&h('details',null,h('summary',null,'Seen or solved',h('span',{className:'count'},past.length)),...past.slice(0,50).map(x=>{const {p,o}=home.get(x.objective);return h('div',{key:x.id,className:'auditPast'},tag(p,o.key),h('span',null,x.happened,h('small',null,auditNames[x.check]+' · '+when(x.at))),x.gone?chip('Solved','#24ae8b'):h('button',{disabled:busy,onClick:()=>run('auditSeen',{ids:[x.id],on:false})},'Show again'))})))
  }
  // What came of an objective on one day. last: on its latest day.
  function dayAct({o,ev,runs},last){
    const e=ev.at(-1)??{},s=o.live&&last?'running':e.state,back=runs.filter(r=>result(o,r)[1]==='back'&&!r.regrouped),n=re=>ev.filter(x=>re.test(x.note||'')).length,stuck=ev.filter(x=>x.state==='blocked').length,you=n(/^Owner /)
    const end=ev.some(x=>x.state==='accepted')?[(ev.find(x=>x.state==='accepted').note||'').match(/^Merged into [^.]+/)?.[0]||'Accepted','good']:({blocked:['Blocked','bad'],paused:['Paused','bad'],verification:['Ready to accept','back'],staffing:[o.milestone?'Plan ready':'Team ready','back'],backlog:['Saved to the backlog','none'],waiting:['Waits for other work','none']})[s]||(last?[status(o),'now']:['Went on','now'])
    const names=[...new Set(back.map(r=>r.role))].join(' and '),said=[runs.length&&plural(runs.length,'session')+', '+lasted(runs.reduce((a,r)=>a+took(o,r),0)),back.length&&names+' asked for changes'+(back.length>1?' '+back.length+' times':''),stuck>(s==='blocked'?1:0)&&'blocked '+(stuck>1?stuck+' times':'once'),you&&'you decided '+(you>1?you+' times':'once'),n(/^Conflict with/)&&'conflict resolved by a session',o.milestone&&ev.some(x=>/^Plan approved/.test(x.note||''))&&'plan approved'].filter(Boolean)
    return {end,said,needed:stuck>0||ev.some(x=>['paused','staffing','verification'].includes(x.state))||you>0}
  }
  // The days of accepted work stay as they are.
  function daysOf1(o){
    const make=()=>{
      const cells=new Map(),cell=at=>{const d=dayOf(at);if(!cells.has(d))cells.set(d,{o,k:o.id+d,d,at,ev:[],runs:[]});const c=cells.get(d);c.at=Math.max(c.at,at);return c}
      for(const e of o.history)cell(e.at).ev.push(e);for(const r of o.runs)cell(r.at).runs.push(r)
      const end=Math.max(...cells.keys());return [...cells.values()].map(c=>({...c,last:end===c.d,...dayAct(c,end===c.d)}))
    }
    return o.live||o.state!=='accepted'?make():noted(o,'days',make,timeKey)
  }
  const wordsOf=(p,o)=>noted(o,'words',()=>[p.name,o.key,o.goal,o.note,...o.items.map(x=>x.role)].join(' ').toLowerCase(),p.name)
  // What the pages need of old work, prepared while nothing else happens.
  function* warmUp(db){
    const now=Date.now(),tests=kept.get('testing')?.sessions;yield
    for(const p of db.projects)for(const o of p.objectives){
      wordsOf(p,o);yield;if(o.state!=='accepted'||o.live)continue
      for(const r of o.runs)result(o,r);yield;daysOf1(o);yield;barsOf(p,o,now,tests);yield
    }
  }
  // One line per objective and day: what came of it. The steps are one click away. above: objectives that the page already shows as at work.
  function History({rows,above,words,visit}){
    const [show,setShow]=K('history show','all'),[most,more]=S(40),[open,toggle]=S('')
    const home=new Map(),ever=[],list=[];for(const {p,o} of rows){home.set(o,p);for(const c of daysOf1(o)){ever.push(c);if(!(c.last&&above.has(o)))list.push(c)}}
    const is={all:()=>true,done:c=>c.end[1]==='good',you:c=>c.needed},all=byDay(ever,c=>c.d),shown=byDay(list.filter(is[show]),c=>c.d)
    // Whole days, until there is enough to read.
    let days=0;for(let n=0;days<shown.length&&n<most;days++)n+=shown[days][1].length
    const steps=({o,d,ev,runs})=>[...runs.map(r=>({at:r.at,r})),...cutOff(o).filter(x=>dayOf(x.from)===d).map(x=>({at:x.from,e:{note:wasOff(x)}})),...ev.filter(e=>e.note&&!(e.state==='running'&&runs.some(r=>r.role===e.note))).map(e=>({at:e.at,e}))].sort((a,b)=>a.at-b.at)
    return h('section',null,h('h2',null,'Objectives'),choices([['all','Everything'],['done','Finished'],['you','Needed you']].map(x=>[...x,list.filter(is[x[0]]).length]),show,k=>{more(40);setShow(k)}),
      ...shown.slice(0,days).map(([d,cs])=>{
        const whole=all.find(x=>x[0]===d)[1],runs=whole.flatMap(c=>c.runs.map(r=>took(c.o,r))),done=whole.filter(is.done).length
        return h('div',{key:d,className:'day'},h('h3',null,dayName(d),h('small',null,[plural(done,'objective')+' finished',runs.length&&plural(runs.length,'session')+', '+lasted(runs.reduce((a,b)=>a+b,0))+' of work',whole.some(is.you)&&whole.filter(is.you).length+' needed you'].filter(Boolean).join(' · '))),
          h(Rolls,{id:'history '+d,items:cs.sort((a,b)=>b.at-a.at).map((c,i)=>({key:c.k,c,i})),size:58,draw:({c,i})=>h('div',{key:c.k,className:'event'+(open===c.k?' open':'')+(i%2?' band1':''),style:{'--tone':hue[c.end[1]]}},
            h('button',{className:'entry','aria-expanded':open===c.k,onClick:()=>toggle(open===c.k?'':c.k)},h('span',{className:'dot'}),tag(home.get(c.o),c.o.key),h('span',{className:'what'},h('strong',null,title(c.o),c.o.milestone&&h('span',{className:'count'},'Milestone')),c.said.length>0&&h('small',null,c.said.join(' · '))),h('span',{className:'mark'},c.end[0]),h('small',{className:'time'},clock(c.at)),h('i',{className:'turn','aria-hidden':true},'›')),
            open===c.k&&h('div',{className:'steps1'},...steps(c).map(({at,r,e},i)=>{const end=r&&result(c.o,r);return h('div',{key:i,className:'line1',style:{'--tone':r?hue[end[1]]:hue.none}},h('small',null,clock(at)),r?h('div',null,h('strong',null,r.role),' ',h('small',null,withEffort(r.selection)+(took(c.o,r)>=1000?' · '+lasted(took(c.o,r)):''))):h('div',null,inline(e.note)),r&&h('span',{className:'mark'},end[0]),r&&sessionButton(r))}),
              row(btn(c.o.milestone?'Go to milestone':'Go to objective',()=>visit(home.get(c.o),c.o)))))}))
      }),!shown.length&&empty(list.length||words?'No objective matches.':'Nothing yet.'),shown.length>days&&btn('Show earlier days',()=>more(shown.slice(0,days).reduce((n,x)=>n+x[1].length,60)),'later'))
  }
  // The five numbers, in the order in which work passes them. Each opens the list behind it, and a line there leads to the page of that item.
  function Counters({projects,all,visit,db,run,busy}){
    const [open,setOpen]=K('counter open',''),[most,more]=S(10),[held,hold]=S(''),[aimed,aim]=S(''),since=o=>o.history.at(-1).at,ago=at=>lasted(Math.max(1000,Date.now()-at))
    const doneAt=o=>o.acceptedAt||since(o),of=f=>all.filter(x=>f(x.o))
    const line=inLine(db.projects),next=line.find(({p,o})=>!snag(p,o)),before=line.length?overtake(db.projects,line[0].o):0,mine=line.filter(x=>projects.includes(x.p))
    const move=({p,o},to)=>run('queue',{project:p.id,id:o.id,...to}),beside=(x,up)=>x&&{[up?'before':'after']:x.o.id}
    const signs=[0,4,1,2,3],lists=[
      ['Projects',projects.map(p=>{const n=f=>p.objectives.filter(f).length,live=atIt(p.objectives),you=n(attention);return {p,name:p.name,said:[p.objectives.length?n(o=>o.state==='accepted')+' of '+p.objectives.length+' accepted':'No objectives yet',you&&you+' need'+(you===1?'s':'')+' you'],mark:live?plural(live,'live session'):'',tone:live?'now':'none'}})],
      ['Queued',mine,x=>{const {p,o}=x,item=o.items[o.index],why=snag(p,o);return {p,o,nth:line.indexOf(x)+1,said:[item?.role??(o.milestone?'Plans the milestone':'Plans the work'),withEffort(item?.selection??o.planner)],mark:x===next?'Next':why,tone:x===next?'now':why?'back':'none',time:ago(since(o))}}],
      ['Live sessions',all.flatMap(({p,o})=>livesOf(o).map(o=>({p,o}))).filter(x=>getsOn(x.o)).sort((a,b)=>a.o.live.at-b.o.live.at),({p,o})=>({p,o,said:[o.live.role,withEffort(o.live.selection)],on:o.live.host||'',mark:status(o),tone:'now',time:o.live.at?ago(o.live.at):''})],
      // Questions come first, then what waits longest.
      ['Need attention',of(attention).sort((a,b)=>asksYou(b.o)-asksYou(a.o)||since(a.o)-since(b.o)),({p,o})=>({p,o,said:[o.input?asksNow(o):gist(o)],mark:status(o),tone:!asksYou(o)&&['blocked','paused'].includes(o.state)?'bad':'back',time:ago(since(o))})],
      ['Accepted',of(o=>o.state==='accepted').sort((a,b)=>doneAt(b.o)-doneAt(a.o)),({p,o})=>({p,o,said:[(o.note||'').match(/^Merged into [^.]+/)?.[0]],mark:dayName(dayOf(doneAt(o))),tone:'good',time:clock(doneAt(o))})]]
    const [,list,lineOf=x=>x]=lists.find(x=>x[0]===open&&x[1].length)||[]
    return h('div',null,h('div',{className:'metrics'},...lists.map(([label,items],i)=>h('button',{className:'metric'+(list&&label===open?' on':''),key:label,disabled:!items.length,'aria-expanded':!!list&&label===open,onClick:()=>{more(10);setOpen(label===open?'':label)}},symbol(signs[i]),label,label==='Need attention'&&all.some(x=>asksYou(x.o)&&attention(x.o))&&h('small',{className:'asks'},plural(all.filter(x=>asksYou(x.o)&&attention(x.o)).length,'question')),h('b',null,items.length)))),
      list&&h('div',{className:'journal counted'},h('section',{'aria-label':open},open==='Queued'&&h('aside',null,'The top one gets the next free session. Drag the rows to change the order.'+(before?` ${plural(before,'running objective')} ${before>1?'come':'comes'} first, for the steps still to do. “To the top” goes before ${before>1?'those':'that one'} too.`:'')),...list.slice(0,most).map(lineOf).map(({p,o,name,said,on,mark,tone,time,nth},i)=>{
        const up=o?.parent&&bookOf(p).ids.get(o.parent)
        const far=on!==undefined&&Object.keys(hostNames).length>0,entry=h('button',{className:'entry'+(far?' placed':''),onClick:()=>visit(p,o)},h('span',{className:'dot'}),tag(p,o?o.key:p.key),h('span',{className:'what'},h('strong',null,name||title(o),o?.milestone&&h('span',{className:'count'},'Milestone')),h('small',null,[...said,up&&!said.join().endsWith(' '+up.key)&&'part of '+(up.key||title(up))].filter(Boolean).join(' · '))),far&&h('span',{className:'onHost'+(on?' far':''),title:'The computer that does the current step'},on?hostName(on):'This PC'),h('span',{className:'mark'},mark),h('small',{className:'time'},time),h('i',{className:'turn','aria-hidden':true},'›')),style={'--tone':hue[tone]}
        if(!nth)return h('div',{className:'event',key:on!==undefined?o.live.sid:o?.id||p.id,style},entry)
        const x=list[i],from=list.findIndex(y=>y.o.id===held),drop=e=>{e.preventDefault();hold('');aim('');if(from>=0&&from!==i)move(list[from],beside(x,from>i))}
        const button=(label,sign,to,off)=>h('button',{'aria-label':label+': '+(o.key||title(o)),title:label,disabled:busy||off,onClick:()=>move(x,to)},sign)
        return h('div',{className:'event queued'+(held===o.id?' held':'')+(from>=0&&from!==i&&aimed===o.id?from>i?' above':' below':''),key:o.id,style,draggable:!busy,
          onDragStart:e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',o.key||title(o));hold(o.id)},onDragEnd:()=>{hold('');aim('')},onDragOver:e=>{if(from<0)return;e.preventDefault();e.dataTransfer.dropEffect='move';if(aimed!==o.id)aim(o.id)},onDrop:drop},
          h('span',{className:'grip','aria-hidden':true},'⠿'),h('b',{className:'nth'},nth),entry,
          h('span',{className:'moves'},button('Move up','↑',beside(list[i-1],true),!i),button('Move down','↓',beside(list[i+1],false),i===list.length-1),button('To the top of the queue','To the top',{top:true},nth===1&&!before)))
      }),list.length>most&&btn(`Show ${Math.min(30,list.length-most)} more`,()=>more(most+30),'later'))))
  }
  function Dashboard({db,models,visit,tab,change,run,busy,create}){
    const [chosen,setFilter]=K('board filter',''),[query,search]=K('board query',''),[sorting,sortBy]=K('board order',''),past=tab==='activity',open2=past?db.projects:db.projects.filter(p=>!quiet(p)),filter=open2.some(p=>p.id===chosen)?chosen:''
    // A paused project is only found under Projects, and in what was done under Activity.
    const projects=open2.filter(p=>!filter||p.id===filter)
    const all=noted(db,past?'all ever':'all',()=>projects.flatMap(p=>p.objectives.map(o=>({p,o}))).sort((a,b)=>b.o.history.at(-1).at-a.o.history.at(-1).at),filter),words=lagging(query).trim().toLowerCase()
    const rows=words?all.filter(({p,o})=>wordsOf(p,o).includes(words)):all
    // One card per milestone or separate objective. A search also finds a milestone by its parts.
    const lanesOf=()=>noted(db,'lanes',()=>{
      const hits=words&&new Set(rows.map(x=>x.o)),lanes=laneNames.map(()=>[]);for(const x of all)if(orphan(x.p,x.o)&&(!hits||hits.has(x.o)||parts(x.p,x.o).some(y=>hits.has(y))))lanes[place(x.p,x.o)].push(x)
      return {hits,lanes:lanes.map((list,i)=>list.sort(sorting?(a,b)=>(age(a)-age(b))*(sorting==='new'?-1:1):inTurn(i)))}
    },[filter,sorting,words].join('\n'))
    const age=({o})=>o.acceptedAt||(o.state==='accepted'?lately(o):born(o))
    // What changes how the lists look. Saved with the settings, so a choice survives a restart.
    const views=[['shelves','Backlog categories by status','Fixes for known gaps, ready to start, waits for other work, on hold.']],active=views.filter(([key])=>db[key]!==false).length
    const filters=h('details',{className:'menu',onBlur:e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false},onKeyDown:e=>{if(e.key==='Escape')e.currentTarget.open=false}},h('summary',null,'Filters',active>0&&h('span',{className:'count'},active)),
      h('div',{className:'autos'},...views.map(([key,name,help])=>flip(key,name,help,db[key]!==false,()=>run('settings',{[key]:db[key]===false})))))
    // What a project itself needs. Its objectives are in the lists.
    const asking=projects.flatMap(p=>[p.pilot&&h('button',{key:'halt'+p.id,className:'asks2',title:p.pilot,onClick:()=>visit(p)},`⚠ ${p.name}: no new work starts by itself`),pending(p)&&h('button',{key:'read'+p.id,className:'asks2',onClick:()=>visit(p)},`${p.name}: review memory`)]).filter(Boolean)
    const begin=(p,o,[,op,more])=>run(op,{project:p.id,id:o.id,...more})
    const board=tab==='board'&&h('div',{className:'lanes','data-tour':'lanes'},...laneOrder.map(i=>{
      const {hits,lanes}=lanesOf(),items=lanes[i],title=laneNames[i]
      return h('div',{key:title,className:'lane',style:{'--tone':colors[i]}},h('h2',null,h('span',{className:'dot'}),title,h('span',{className:'count'},items.length)),...(items.length?(i%4||db.shelves===false?(list,card)=>[cardList(i||'backlog',list,card)]:shelve)(items,x=>group(x,o=>visit(x.p,o),hits||undefined,i===4&&!busy&&begin),!!words,...(i?['todo',todos]:[])):[h('div',{className:'empty'},symbol(i),['No saved objectives','No work running','Nothing to review','No accepted work','Nothing planned or paused'][i])]))
    }))
    return h('div',null,!['quota','costs'].includes(tab)&&row(select('All projects',open2.map(p=>[p.id,p.name+(p.rest?' · paused':'')]),filter,setFilter),h('div',{style:{flex:'1 1 180px'}},input(past?'Find objective, role or model':'Find objective or role',query,search)),projects.length===1&&btn('Open project',()=>visit(projects[0])),tab==='board'&&projects.length>0&&creator(()=>create(filter))),
      ['board','timeline'].includes(tab)&&db.projects.length>0&&!open2.length&&h('div',{key:'hush',className:'hush',role:'status'},h('p',null,db.projects.length>1?'All your projects are paused.':'Your project is paused.'),btn('Open Projects',()=>visit(db.projects[0]))),
      tab==='timeline'&&h(Timeline,{db,rows,visit,searching:!!query.trim()}),
      tab==='board'&&h(Counters,{projects,all,visit,db,run,busy}),
      tab==='board'&&(db.projects.length?h('div',{key:'work'},h('div',{className:'heading sorted'},h('h2',{className:'heading'},'Objectives',h('span',{className:'count'},rows.length)),h('div',{className:'tools'},...asking,filters,select('Next first',[['new','Newest first'],['old','Oldest first']],sorting,sortBy,'Order of the lists'))),board):h('div',{key:'none',className:'hush'},h('p',null,'Add a project to begin. It is a folder with your files.'),btn('+ Add project',()=>change('project'),'primary'))),
      past&&h(Activity,{all,words,visit}),
      tab==='quota'&&h('div',{className:'usage'},h(Quota,{db,models,run,busy})),
      tab==='costs'&&h('div',{className:'usage'},h(Costs,{db,run,busy,visit})))
  }
  // First line of the goal as the title, then status, progress and the reason on separate lines.
  function headline(p,o,brief){
    const text=goalRest(o),[done,n,unit]=progress(p,o)
    return h('div',{className:'headline',style:{'--tone':cardTone(p,o)}},h('h2',null,title(o)),
      h('div',{className:'state'},tag(p,o.key),h('span',{className:'pill'},mood(p,o)),o.milestone&&h('small',null,'Milestone'),rounds1(o),o.state==='verification'&&o.gaps?.some(g=>!g.in)&&h('small',{className:'gapTag'},plural(o.gaps.filter(g=>!g.in).length,'known gap')),n>0&&h('small',null,`${done} of ${n} ${unit} done`),brief&&o.live&&h('small',null,'Now: '+o.live.role+' · '+uses(o.live))),
      n>0&&h('progress',{value:done,max:n,'aria-label':'Finished '+unit}),
      o.note&&o.note!==o.live?.role&&h('p',{className:'reason'},o.note,o.dry?.back&&!o.dry.ready&&' The quota resets '+new Date(o.dry.back).toLocaleString([],{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'})+'.'),short1(o)&&openLimits&&row(btn('Change the limits',()=>openLimits())),!brief&&text&&(text.length>500?h('details',{open:['backlog','staffing'].includes(o.state)},h('summary',null,'Full description'),h('p',{className:'goal'},text)):h('p',{className:'goal'},text)))
  }
  // The proposed split of a milestone, for the owner to edit and approve once.
  // A milestone's own limit. What it may use at most is the limit for everything.
  // Empty or 0 means no own limit. direct: every change counts at once (undefined while it is not a valid number), for a form with its own button.
  function Width({value,most,live,set,direct}){
    const [draft,write]=S(value?String(value):''),read=x=>x.trim()?Number(x)||(Number(x)===0?null:NaN):null,n=read(draft),bad=n!==null&&(!Number.isInteger(n)||n<1||n>100),name='Sessions at once in this milestone'
    const type=x=>{write(x);if(direct){const y=read(x);set(y===null||Number.isInteger(y)&&y>=1&&y<=100?y:undefined)}}
    const idle=!bad&&n>=most
    return h('div',{className:'limit'},h('label',null,name,h('input',{type:'number',min:0,max:100,step:1,placeholder:'No limit','aria-label':name,'aria-invalid':bad,value:draft,onChange:e=>type(e.target.value),onKeyDown:e=>{if(e.key==='Enter')e.target.blur()},onBlur:()=>{if(!direct&&!bad&&n!==(value??null))set(n)}})),
      h('small',{className:bad||idle?'warn':'',role:'status'},bad?'Enter a whole number from 1 to 100. 0 or empty means no own limit.':idle?`This changes nothing: your overall limit is already ${most}. Choose a lower number, or 0 for no own limit.`:
        `${live===undefined?'':live+' running now. '}${n?'Other work can use the rest of your '+most+'.':'No own limit: it can use all '+most+' of your sessions.'}`))
  }
  // Tools that this work needs in another version than its project: what the plan asks for, and what was approved.
  const ownTools=(p,o,act)=>{
    if(o.state==='accepted')return null;const line=(x,more)=>h('p',{key:x.need,className:'fLine'},h('b',null,x.label),x.also&&chip('beside the old one','#8b93a1'),x.latest&&chip('always the newest','#4f9be8'),h('small',null,x.why||''),x.hand&&h('small',{className:'warn'},'Workstreams cannot install it yet. Make it installable under Machines → Tools first, or install it yourself.'),h('button',{title:more,'aria-label':x.label+': '+more,onClick:()=>act('tools',{drop:x.need})},'×'))
    const wanted=o.wanted||[],own=o.tools||[];return wanted.length+own.length?h('section',{key:'tools',className:'ownTools'},wanted.length>0&&h('div',null,h('h3',null,'This plan needs'),...wanted.map(x=>line(x,'Leave it out')),h('small',null,'It is installed when you approve the plan. Other work keeps its versions until this is accepted.')),own.length>0&&h('div',null,h('h3',null,'Tools of its own'),...own.map(x=>line(x,'Use the version of the project again')),h('small',null,'The project goes on with them once this is accepted.'))):null
  }
  function Plan({p,o,models,presets,act,most}){
    const [own,setOwn]=S(o.limit??null)
    const branches=useBranches(p)
    const copy=x=>JSON.parse(JSON.stringify(x)),at=`plan ${o.id} ${o.runs.length} `,[plan,set]=K(at+'edits',()=>copy(o.proposal)),[wish,say]=K(at+'wish',''),[vetter,pickVetter]=K(at+'checker',o.checker??null),[planner,choose]=K(at+'planner',o.planner),[more,add1]=K(at+'files',[])
    const {objectives:list,teams}=plan,used=teams.filter(t=>list.some(x=>x.team===t.name)),label=(x,n=40)=>{const t=x.goal.trim().split('\n')[0]||'Untitled';return x.id+' · '+(t.length>n?t.slice(0,n).trim()+'…':t)}
    const edit=(x,patch)=>set({...plan,objectives:list.map(y=>y===x?{...y,...patch}:y)})
    const team=(t,patch)=>set({teams:teams.map(y=>y===t?{...y,...patch}:y),objectives:'name' in patch?list.map(x=>x.team===t.name?{...x,team:patch.name}:x):list})
    const options=[...teams,...presets.filter(x=>!teams.some(t=>t.name===x.name))]
    function pick(x,name){
      const t=options.find(y=>y.name===name);if(!t)return edit(x,{team:'',tasks:[]})
      set({teams:teams.includes(t)?teams:[...teams,{name:t.name,about:t.about||'',fresh:false,roles:copy(t.roles)}],objectives:list.map(y=>y===x?{...y,team:t.name,tasks:t.roles.map((_,i)=>y.tasks[i]||'')}:y)})
    }
    const add=()=>{let n=list.length+1;while(list.some(x=>x.id===String(n)))n++;set({...plan,objectives:[...list,{id:String(n),goal:'',after:[],team:'',tasks:[]}]})}
    const loops=()=>{let rest=list;for(;;){const next=rest.filter(x=>x.after.some(a=>rest.some(y=>y.id===a)));if(next.length===rest.length)return rest.length>0;rest=next}}
    const names=used.map(t=>t.name.trim().toLowerCase())
    const issue=!list.length?'Add an objective.':list.some(x=>!x.goal.trim())?'Describe every objective.':list.some(x=>!x.team)?'Choose a team for every objective.':loops()?'Some objectives wait for each other in a circle.':
      used.some(t=>!t.name.trim()||t.name.trim().length>60)||new Set(names).size<names.length?'Give each new team its own name of 1–60 characters.':used.some(t=>t.roles.some(r=>!r.selection))?'Choose a model for every role.':own===undefined?'Check the number of sessions at once.':''
    // How much of it runs side by side. The engine counts the same way (flow in milestone.js).
    const lap=loops()?null:(()=>{const by=new Map(list.map(x=>[x.id,x])),deep=x=>1+Math.max(0,...x.after.map(a=>by.get(a)).filter(Boolean).map(deep)),rows={};for(const x of list){const d=deep(x);rows[d]=(rows[d]||0)+1}return {chain:Object.keys(rows).length,wide:Math.max(0,...Object.values(rows))}})()
    const lightly=x=>{const roles=teams.find(t=>t.name===x.team)?.roles??[];return list.some(y=>y.after.includes(x.id))&&['test','check'].every(k=>roles.some(r=>workOf(r)===k))}
    const empty=used.flatMap(t=>t.roles).filter(r=>!r.selection).length
    return h('div',null,
      o.grown!==undefined&&!o.items[o.index]?.plan&&h('div',{className:'teamBar was1'},h('small',null,'This was one objective before.'),btn('Plan it as one objective',()=>act('replan',{milestone:false,selection:planner}))),
      h('details',{className:'revise'},h('summary',null,'Revise plan'),h('aside',null,'Say what should be different and the planner makes a new version. It replaces this proposal, including your edits below.'),h(Files,{list:more,set:add1,box:input('What should be different? (optional)',wish,say,true)}),planWith(models,planner,choose,vetter,pickVetter),row(btn('Request revised plan',()=>act('replan',{selection:planner,checker:vetter,feedback:wish,files:more}).then(ok=>ok&&add1([]))))),
      h('h2',{className:'heading'},'Proposed objectives',h('span',{className:'count'},list.length)),
      h('aside',null,'Objectives without a prerequisite start together, within your session limit. The others start once the ones they wait for have passed review and are merged.'),
      lap&&list.length>1&&h('div',{className:'lap'},h('span',null,h('b',null,list.length),' objectives'),h('span',null,'up to ',h('b',null,lap.wide),' at once'),h('span',null,'longest chain ',h('b',null,lap.chain)),list.some(x=>x.light&&lightly(x))&&h('span',null,h('b',null,list.filter(x=>!(x.light&&lightly(x))).length),' with QA')),
      o.proposal.chain&&h('aside',{key:'chain'},h('b',null,'Why not more side by side: '),o.proposal.chain),
      h('div',{className:'planGrid'},...list.map((x,i)=>{const t=teams.find(y=>y.name===x.team);return h('section',{key:x.id,className:'planItem'},h('div',{className:'teamBar',style:{margin:0}},h('h2',null,label(x,160)),list.length>1&&btn('Remove',()=>set({...plan,objectives:list.filter(y=>y!==x).map(y=>({...y,after:y.after.filter(a=>a!==x.id)}))}))),
        h('label',null,'Goal and acceptance criteria',input('Goal '+(i+1),x.goal,goal=>edit(x,{goal}),true)),
        h('label',null,'Counts as done when, one point per line',input('Counts as done '+(i+1),(x.done||[]).join('\n'),v=>edit(x,{done:v.split('\n')}),true)),
          p.pairs&&gateSteps(plan.teams.find(t=>t.name===x.team)?.roles??[])&&gatePick(x.gates||[],(x.done||[]).filter(y=>y.trim()).length,gates=>edit(x,{gates})),
        goods(o).length>0&&h(PassOn,{list:goods(o),on:x.files,set:files=>edit(x,{files})}),
        list.length>1&&h('div',{className:'chips'},h('small',null,x.after.length?'Waits for':'Starts right away. Wait for:'),...list.filter(y=>y!==x).map(y=>{const on=x.after.includes(y.id);return h('button',{key:y.id,className:on?'on':'','aria-pressed':on,onClick:()=>edit(x,{after:on?x.after.filter(a=>a!==y.id):[...x.after,y.id]})},label(y))})),
        row(select('Choose a team',options.map(y=>[y.name,y.name+(y.fresh?' · new':'')]),x.team,v=>pick(x,v)),branchPicker('Starts from this milestone',branches,x.branch,branch=>edit(x,{branch})),(o.proposal.fast||p.fast||list.some(y=>y.light))&&lightly(x)&&h('select',{'aria-label':'QA for objective '+(i+1),value:x.light?'light':'qa',onChange:e=>edit(x,{light:e.target.value==='light'})},h('option',{value:'qa'},'Checkpoint: review and QA'),h('option',{value:'light'},'Review only, QA comes later'))),
        t&&h('details',{open:x.places?.some(y=>typeof y==='string')},h('summary',null,'Assignments',h('span',{className:'count'},t.roles.filter(r=>!(x.light&&lightly(x)&&workOf(r)==='test')).length)),...t.roles.map((r,j)=>x.light&&lightly(x)&&workOf(r)==='test'?null:h('label',{key:j},r.role,input(r.role+' assignment '+(i+1),x.tasks[j]||'',v=>edit(x,{tasks:t.roles.map((_,k)=>k===j?v:x.tasks[k]||'')}),true),seatPick(x.places?.[j],on=>edit(x,{places:t.roles.map((_,k)=>(k===j?on:x.places?.[k])??null)}),r.role))),p.together&&!(x.light&&lightly(x))&&t.roles.some((_,j)=>pairable(t.roles,j))&&pairPick(x.together,together=>edit(x,{together}))))})),
      list.length<100&&btn('+ Objective',add),
      h('h2',{className:'heading'},'Teams',h('span',{className:'count'},used.length)),
      h('aside',null,'Teams from your library are reused. New ones are saved to it when you approve, with the models you pick here.'),
      empty>0&&row(h('small',null,`${empty} role${empty>1?'s':''} without a model. Fill all with`),picker(models,null,s=>s&&set({...plan,teams:teams.map(t=>({...t,roles:t.roles.map(r=>r.selection?r:{...r,selection:s})}))}))),
      h('div',{className:'planGrid'},...used.map(t=>h('section',{key:teams.indexOf(t),className:'planItem'},h('div',{className:'teamBar',style:{margin:0}},t.fresh?input('Name of the new team',t.name,name=>team(t,{name})):h('h2',null,t.name),h('span',{className:'pill'},t.fresh?'New team':'From your library')),
        t.about&&h('small',null,t.about),
        ...t.roles.map((r,j)=>h('div',{key:j,className:'role'},h('div',null,h('strong',null,(r.count>1?r.count+' × ':'')+r.role),r.novel&&h('span',{className:'pill fresh'},'New role'),r.jobFor&&!jobNamed(r.job)&&h('span',{className:'pill fresh',title:r.jobFor},'New job'),jobTag(r),armed(r)||h('small',null,r.scope)),h('div',null,h('small',null,r.mandate),r.novel&&h('small',{className:'why'},(r.selection?'Suggested model. ':'No model suggested. ')+(r.why||'')),picker(models,r.selection,s=>team(t,{roles:t.roles.map((y,k)=>k===j?{...y,selection:s}:y)}),true),h(Spares,{models,own:r.selection,list:r.fallbacks,set:fallbacks=>team(t,{roles:t.roles.map((y,k)=>k===j?{...y,fallbacks}:y)})}))))))),
      list.length>1&&!o.items[o.index]?.plan&&h(Width,{value:own,most,set:setOwn,direct:true}),
      h('div',{className:'teamBar actions'},h('small',{role:'status'},issue),h('button',{className:'primary',disabled:!!issue,onClick:()=>act('approveMilestone',{objectives:list,teams:used,limit:own})},'Approve plan & start'),!o.items[o.index]?.plan&&h('button',{disabled:!!issue,onClick:()=>act('approveMilestone',{objectives:list,teams:used,limit:own,later:true})},'Approve, start later')))
  }
  // Parts of a milestone in the order they can run.
  function Stages({p,o,show}){
    const list=parts(p,o),depth=x=>Math.max(-1,...needs(p,x).map(depth))+1,steps=[];for(const x of list)(steps[depth(x)]??=[]).push(x)
    return h('div',{className:'stages'},...steps.map((xs,i)=>h('div',{key:i,className:'stage'},h('h3',null,i?'Step '+(i+1):steps.length>1?'Step 1 · nothing to wait for':'Objectives',h('span',{className:'count'},`${xs.filter(x=>x.state==='accepted').length} of ${xs.length} done`)),...xs.map(x=>!x.checklist?piece(p,x,show):h('div',{key:x.id,className:'partOf'},piece(p,x,show),h('details',{className:'goalsOf'},h('summary',null,'Counts as done when',h('span',{className:'count'},x.checklist.list.length)),goalList(x.checklist.list)))))))
  }
  const ends={returned:'Changes requested',overruled:'Continued anyway',regrouped:'Asked for another team',dropped:'Not used'}
  // Every step with its assignment and what came out of it. Only a history of more than 100 finished steps folds, up to the last 50.
  // What the owner tells a session while it works, without opening it.
  function Mailbox({o,r,act}){
    const working=isNow(o,r),mail=r.mail||[],[open,show]=K('mail open '+r.sid,false),[text,say]=K('mail '+r.sid,''),[files,give]=K('mail files '+r.sid,[]),fate=m=>m.read?'Read '+new Date(m.read).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):!working?'Not read any more. Later steps know it.':o.dry||r.rested||resting?.now?'It gets this when it goes on':o.input?'It reads this after your answer':'It reads this when its current action ends'
    if(!mail.length&&(!working||o.state==='stopping'))return null
    return h('div',{className:'mailbox'},...mail.map(m=>h('div',{key:m.id,className:'mailrow'},h('small',null,(m.by?m.by+', while building':'You')+', '+stamp(m.at),h('span',{className:m.read?'read':''},fate(m))),m.by?h('div',{className:'prose'},...prose(m.text)):h('p',null,m.text),m.files?.length>0&&h('small',null,'With: '+m.files.map(y=>y.name).join(', ')))),
      working&&o.state!=='stopping'&&(!open?btn(mail.length?'Send another message':'Send a message',()=>show(true)):h('div',null,h(Files,{list:files,set:give,hint:'Or drop or paste them here. They go with your message.',box:input('What should '+r.role+' know or do differently?',text,say,true)}),
        h('small',null,'It is not interrupted: it reads this as soon as its current action ends. Later steps of this objective get it too.'),
        row(h('button',{className:'primary',disabled:!text.trim()&&!files.length||text.length>textLimit,onClick:()=>act('message',{sid:r.sid,text,files}).then(ok=>{if(ok){say('');give([]);show(false)}})},'Send'),btn('Cancel',()=>show(false))))))
  }
  // Unfinished work on another computer. It stays bound to that one, as long as it is in the list.
  const savedWork=(r,act)=>{
    const saved=r.kept&&'what it had '+new Date(r.kept.at).toLocaleString([],{weekday:'short',hour:'2-digit',minute:'2-digit'})
    if(!hostNames[r.host])return h('aside',null,'The computer of the last session was removed. '+(r.kept?'The next one goes on from '+saved+'.':'Nothing of its changes arrived here, so the step starts from the beginning.'))
    return h('aside',null,'What the last session changed is on '+hostName(r.host)+', so the next one goes there too. Elsewhere it '+(r.kept?'goes on from '+saved+'. ':'starts from the beginning. '),btn('Go on elsewhere',()=>act('machineRelease')))
  }
  function Steps({o,asks,rounds,act,models,side}){
    const done=Math.max(0,o.index),newest=o.runs.at(-1),plans=o.runs.filter(r=>r.index<0),extra=o.runs.filter(r=>r.index>=o.items.length)
    const report=r=>h('div',{key:r.sid,className:'report'},h('div',{className:'by'},h('small',null,(isNow(o,r)?'Working since ':'Report · ')+timing(r,isNow(o,r))+' · '+uses(r)),!isNow(o,r)&&sessionButton(r)),
      r.art&&h('p',{role:'alert'},'This role changed files that only the job '+(r.artOf||'3D Artist')+' should change: '+r.art.join(', ')),
      r.reply?h('div',{className:'prose'},...(planned(o,r)?[h('pre',{key:0},r.reply)]:[proof(r),r.target&&!r.review&&h('small',{key:'plain'},'Plain report: this reviewer did not use the fixed form.'),...prose(r.reply,r.team)])):isNow(o,r)?r.heard&&h('div',{className:'prose'},h('small',{key:'by'},'Its latest message, not its final report:'),...prose(r.heard)):h('small',null,'No report. Open the session to see what happened.'),h(Mailbox,{key:'mail',o,r,act}))
    // Only the newest attempt is about now.
    const attempts=(runs,all)=>runs.slice().reverse().map((r,i)=>i||all?h('details',{key:'was'+r.sid,className:'task1'},h('summary',null,'Earlier attempt · '+new Date(r.at).toLocaleString([],{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+uses(r)),report(r)):report(r))
    const line=(key,name,runs,x)=>{
      const last=runs.at(-1),must=last?.review?.findings.filter(y=>y.severity==='must').length,live=runs.some(r=>isNow(o,r)),time=runs.reduce((n,r)=>n+took(o,r),0)
      const open=live||!!newest?.reply&&!planned(o,newest)&&!newest.vets&&runs.includes(newest)&&!(asks&&!asks.question)
      return h('details',{key,className:'step'+(x.off?' off':''),style:{'--tone':x.tone},open},h('summary',null,h('span',{className:'dot'}),h('strong',null,name),h('span',{className:'mark'},x.label,must>0&&h('small',null,' · '+must+' to fix')),h('small',{className:'model'},withEffort(x.again?x.selection:last?.selection??x.selection)),h('small',{className:'time'},time>0?lasted(time):'')),x.seat,
        ...(runs.some(r=>r.reply)?[...attempts(runs,x.again),x.task&&h('details',{key:'task',className:'task1'},h('summary',null,'Assignment'),h('div',{className:'prose'},...prose(x.task)))]:[x.task&&h('div',{key:'task',className:'task1'},h('h4',null,'Assignment'),h('div',{className:'prose'},...prose(x.task))),...attempts(runs)]))
    }
    // No step has begun while the team is planned, and a plan that is being checked is a finished step.
    const now1=o.index<0?-1:done,made=i=>i<now1||i===now1&&!!o.items[i].plan&&o.vet?.phase==='check'
    // The current step starts anew: its last session is history, and it may have had another model.
    const again=i=>i===done&&!o.live&&['queued','waiting','paused'].includes(o.state),dry1=x=>x.selection&&models?.length>0&&!offered(models,spareOf(models,x))
    const vetLine=(r,key,n)=>line(key,'Plan review'+(n?' · Again':''),[r],{tone:colors[isNow(o,r)?1:3],label:isNow(o,r)?status(o,true):result(o,r)[0]})
    // Tests that run at the same time are all the current step, and each says how far it is.
    const band=o.twins?[done,...o.twins.map(t=>t.index)]:[],mate=i=>o.twins.find(t=>t.index===i)??o,lastOf=i=>o.runs.findLast(r=>r.index===i&&!r.vets)
    const said=i=>{const r=lastOf(i);return r?.half?['✓ Reported',colors[3]]:r&&isNow(o,r)?prompted.some(x=>x.sid===r.sid)?['Waiting for your answer',colors[2]]:[r.rested?'Paused':'Running',colors[1]]:mate(i).state==='blocked'?['Stopped',colors[2]]:['Waiting to start',colors[0]]}
    const skip=i=>{const x=o.items[i],r=lastOf(i),t=mate(i);return !r?.half&&(!r||!isNow(o,r)||t.away)&&h('div',{className:'seat'},t!==o&&!!t.note&&h('small',null,t.note),btn('Go on without it',()=>act('without',{index:i,role:x.role})),h('small',null,'The report then says that this was not tested.'))}
    // The reviewer beside the work: its step has not come yet, but it checks parts of it.
    const beside=o.side&&o.index<o.side.index?o.side.index:-1,sideSays=()=>{const r=lastOf(beside);return r&&isNow(o,r)?['Checking gate '+(r.gate??''),colors[1]]:o.side.state==='queued'?['Waits to check a gate',colors[0]]:['Waits for the next gate',colors[0]]}
    const checks1=i=>o.runs.filter(r=>r.vets&&r.index===i),steps=o.items.map((x,i)=>[line(i,`${i+1}. ${x.role}${x.scope==='full access'?' · Full access':''}${x.plan?' · Plan for your changes':''}${x.mend?' · Small faults':''}${x.round>1?' · Round '+x.round:''}${typeof x.on==='string'?' · on '+seatName(x.on):''}${x.beside&&pairable(o.items,i)&&(side||band.includes(i))?' · at the same time':''}`,o.runs.filter(r=>r.index===i&&!r.vets),{task:x.task,seat:band.includes(i)&&(mate(i).live||mate(i).state!=='queued')?skip(i):ahead(o).some(y=>y.item===x)&&!x.merge&&!x.plan&&h('div',{className:'seats'},seatPick(x.on,on=>act('place',{index:i,role:x.role,on:on??null})),side&&!o.twins&&i>o.index&&pairable(o.items,i)&&pairPick(x.beside,on=>act('beside',{index:i,role:x.role,on})),band.includes(i)&&skip(i)),selection:x.selection,again:again(i),off:i>now1&&!band.includes(i)&&i!==beside,
      tone:i===beside?sideSays()[1]:band.includes(i)?said(i)[1]:made(i)?colors[ends[x.result]?2:3]:i===now1?shade(o):colors[0],label:i===beside?sideSays()[0]:band.includes(i)?said(i)[0]:made(i)?ends[x.result]||'✓ Done':i===now1?again(i)&&o.state==='queued'&&dry1(x)?'Waiting for quota':status(o,true):'Not started'}),...checks1(i).map((r,n)=>vetLine(r,'v'+i+'-'+n,n))])
    const over=Math.min(done,steps.length),past=over>100?steps.splice(0,over-50):[]
    const limit=!o.milestone&&!['accepted','staffing'].includes(o.state)&&o.items.some(x=>['check','test'].includes(workOf(x)))
    return h('div',{className:'steps'},...plans.map((r,i)=>r.vets?vetLine(r,'p'+i,plans.findIndex(x=>x.vets)<i):line('p'+i,'Planning'+(i?' · Again':''),[r],{tone:colors[isNow(o,r)?1:3],label:isNow(o,r)?status(o,true):'✓ Done'})),
      past.length>0&&h('details',{key:'past',className:'past'},h('summary',null,'Earlier steps',h('span',{className:'count'},past.length)),...past),...steps,
      ...extra.map((r,i)=>line('x'+i,r.role+' · Extra session',[r],{tone:colors[r.passed?3:1],label:isNow(o,r)?status(o,true):r.passed?'✓ Done':'Ended'})),
      !plans.length&&!o.items.length&&!extra.length&&empty('No session has started yet.'),
      limit&&h('div',{className:'limit'},h('small',null,o.unlimited?'Review rounds: no limit for this task':`Review rounds: up to ${rounds} extra`),btn(o.unlimited?'Use the limit':'Remove limit',()=>act('rounds',{unlimited:!o.unlimited}))))
  }
  // Shows what would be lost before anything can be deleted.
  function Delete({p,o,act,show}){
    const [sure,ask]=S(false),kids=parts(p,o),live=[...kids,o].filter(x=>x.live),up=o.parent&&p.objectives.find(x=>x.id===o.parent),x=o.losses,name=(o.key||'this')+(kids.length?` and its ${kids.length} objective${kids.length>1?'s':''}`:'')
    const no=up&&o.state==='accepted'?`Already merged into ${up.key}. Deleting it would not undo that.`:up&&parts(p,up).length<2?`This is the only objective in ${up.key}. Delete the milestone instead.`:''
    const drop=keep=>act('delete',{keep}).then(ok=>ok?show(up?up.id:''):ask(false)),list=(title,files)=>files.length>0&&h('details',{open:title.startsWith('Never')},h('summary',null,title,h('span',{className:'count'},files.length)),h('pre',null,files.join('\n')))
    const waiting=(x?.waiting||[]).map(id=>p.objectives.find(y=>y.id===id)).filter(Boolean),n=x?.commits,trees=[...kids,o].filter(y=>y.tree&&!y.tree.removed).length
    return h('details',null,h('summary',null,o.milestone?'Delete milestone':'Delete objective'),
      no?h('aside',null,no):live.length?h('div',null,h('aside',null,`Stop ${live.map(y=>y.key).join(', ')} first.`),btn(live.every(y=>y.state==='stopping')?'Stopping…':`Stop ${live.length} session${live.length>1?'s':''}`,()=>act('cancel'))):
      !sure||!x?h('div',null,h('aside',null,`Removes ${name} from Workstreams, with worktrees, branches and reports. You see what would be lost before you confirm.`),btn('Delete…',async()=>{if(await act('preview'))ask(true)},'danger')):
      h('div',{className:'clash',role:'alert'},h('strong',null,`Delete ${name}?`),
        h('p',null,[trees?`${trees} worktree folder${trees>1?'s':''} will be deleted.`:'',n?`${n} commit${n>1?'s are':' is'} on no other branch.`:x.branches.length?'All its commits are also on another branch.':'',x.files.length?'Some files were never committed and cannot be recovered.':''].filter(Boolean).join(' ')||'No work has been done on this yet.'),
        list('Never committed',x.files),list('Ignored by Git',x.ignored),
        ...waiting.map(y=>h('p',{key:y.id},up?`${named(y,60)} waits for this and will start without it.`:`${named(y,60)} loses its prerequisite.`)),
        h('aside',null,'Your project folder does not change. Merged work, saved teams and costs stay. DSH sessions are archived.'),
        row(n>0&&btn('Delete, but keep the commits on their branch',()=>drop(true)),btn(n>0?'Delete everything':'Confirm delete',()=>drop(false),'danger'),btn('Cancel',()=>ask(false)))))
  }
  // Where the owner answers an agent. The answer goes to every later role of this objective.
  // A team an agent asked for. Nothing in it starts before the owner approves it here.
  const badges={new:['New','#568ee9'],changed:['New assignment','#db982f'],moved:['Other computer','#3fb4c4']}
  function Lineup({team,models,question}){
    return h('div',null,team.why&&team.why!==question&&h('p',null,h('strong',null,'Why: '),...inline(team.why)),h('ol',{className:'lineup'},...team.steps.map((x,i)=>h('li',{key:i},h('div',{className:'chips'},h('strong',null,x.role),badges[x.was]&&chip(...badges[x.was]),x.swap&&chip('Other model','#a88bea')),
        h('small',null,[x.selection?withEffort(x.selection)+chained(x):'No model yet',x.scope==='read only'?'read only':x.scope==='full access'?'full access to your PC':'may edit files',typeof x.on==='string'&&'only on '+seatName(x.on),x.selection&&!offered(models,spareOf(models,x))&&'waits until its model has quota'].filter(Boolean).join(' · ')),
        x.swap&&h('small',null,'Now '+x.swap),x.unmet&&h('small',{className:'warn'},'It asked for '+x.unmet+', which is not set up here.'),x.mute&&h('small',{className:'warn'},`It asked for ${x.mute}, which cannot hear, so the step keeps its model.`),x.dim&&h('small',{className:'warn'},`It asked for ${x.dim}, which cannot see pictures, so the step keeps its model.`),x.blind&&h('small',{className:'warn'},x.selection.model+' cannot see pictures. It checks by measuring and lists what you should look at.'),x.deaf&&h('small',{className:'warn'},x.selection.model+' cannot hear. It checks the sound by measuring and lists what you should listen to.'),x.adrift&&h('small',{className:'warn'},'The computer it asked for is not possible: '+x.adrift+'.'),h('details',null,h('summary',null,'Assignment'),h('p',null,x.task))))),
      team.dropped.length>0&&h('p',{role:'alert'},'No longer planned: '+team.dropped.join(', ')))
  }
  const withAnswer='Or drop or paste them here. They go with your answer.'
  // Says what is wanted from the owner, and what each choice does.
  // The model a question names, with the effort this role used it with before. Not the one that just stopped.
  const plainly=x=>' '+String(x??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '
  function namedModel(o,x,last,models){
    const said=plainly(x.question),m=everyModel(models).filter(m=>!m.unused&&!sameOne(m,last)&&said.includes(plainly(m.model))).sort((a,b)=>b.model.length-a.model.length)[0]
    return m&&(o.runs.filter(r=>r.role===x.role&&sameOne(r.selection,m)).at(-1)?.selection??{provider:m.provider,model:m.model})
  }
  // The options that a session wrote in its question. Picking one only marks it; a button below sends it. at: the number of the option per question.
  let ownerPicks
  const usePicks=x=>{
    const found=ownerPicks?.[x.sid],[at,set]=K('picks '+x.sid,[]),list=found?.list||[]
    // What to do first stands on the card, so that nobody has to look for it in the report.
    const steps=found?.steps||[],first=steps.map((s,i)=>h('div',{key:'first'+i,className:'doFirst'},h('h3',null,'Do this first'+(s.title?': '+s.title:'')),s.role&&h('small',null,'From '+s.role),h('div',{className:'prose'},...prose(s.text))))
    // What the picked options lead to. The same rule as first() in engine/follow.js: a fix comes first, and one that says nothing leaves it open.
    const ways=found?.ways,leads=list.map((q,i)=>q.options[at[i]]?.then),then=leads.includes('fix')?'fix':!leads.length||leads.some(k=>!k)?undefined:leads.includes('retry')?'retry':'next',keys=list.map((q,i)=>q.options[at[i]]?.key)
    return {list,ways,then:ways?.[then]&&then,mixed:new Set(leads).size>1,called:list.length===1?keys[0]||'this':'your answers',steps:steps.length>0,first,look:!!found?.look,done:list.length>0&&list.every((_,i)=>at[i]!=null),sent:list.some((_,i)=>at[i]!=null)?{picks:list.map((_,i)=>at[i]??null)}:{},clear:()=>set([]),
      show:()=>h('div',{className:'optlist'},...list.map((q,i)=>h('div',{key:i,role:'radiogroup','aria-label':list.length>1?'Question '+(i+1):'Options'},q.question&&h('p',{className:'question'},...inline(q.question)),
        ...q.options.map((y,j)=>h('button',{key:j,type:'button',role:'radio','aria-checked':at[i]===j,className:'optrow'+(at[i]===j?' on':''),onClick:()=>set(list.map((_,k)=>k===i?(at[i]===j?null:j):at[k]??null))},h('span',null,...inline(y.text),ways?.[y.then]&&h('small',null,'→ '+ways[y.then].says+'.')),y.good&&h('span',{className:'pill'},'Recommended'))))),found.rest&&h('p',{className:'question'},...inline(found.rest)))}
  }
  function Decide({side,o,up,act,report,models,presets}){
    const x=o.asks,mute=!x.question&&!x.team&&!x.misfit&&!x.changes&&!x.research,review=o.review,team=x.team&&report?.team,wrote=x.misfit&&[...(report?.reply||'').matchAll(teamBlock)].at(-1)?.[1].trim(),[text,say]=K(`answer ${o.id} ${o.runs.length}`,''),[files,give]=K(`answer files ${o.id} ${o.runs.length}`,[]),own=usePicks(x),listed=own.list.length>0,said=!!text.trim()||files.length>0||own.done,clear=ok=>{if(ok){say('');give([]);own.clear()}}
    const go=(then,more)=>act('decide',{then,text,files,...own.sent,...more}).then(clear)
    const use=items=>act('decide',{then:'team',items,text,files,...own.sent}).then(clear)
    const merging=!!o.items[o.index]?.merge,free=!x.done&&!merging,hinted=free&&!x.team&&!x.misfit?namedModel(o,x,report?.selection,models):null,[picked,choose]=K(`answer model ${o.id} ${o.runs.length}`),to=picked===undefined?hinted:picked,lead=!!hinted&&!!to&&!said
    const again=free&&h('div',{key:'model',className:'choice model'+(lead?' lead':'')},h('div',null,picker(models,to,choose,true),h('button',{className:lead?'primary':'',disabled:!to||text.length>textLimit,onClick:()=>go('retry',{selection:to})},'Do it again on this model')),h('small',null,(to?'':'Choose a model first. ')+`${x.role} does this step again in a new session${said?', with your answer':''}.`+(to&&!offered(models,to)?` ${to.model} has no quota now, so this waits until it has. You do not have to do anything then.`:'')))
    const button=(label,then,needsText,main,more)=>h('button',{className:main&&!lead?'primary':'',disabled:needsText&&!said||text.length>textLimit,onClick:()=>go(then,more)},label)
    const choice=(key,button,says)=>h('div',{key,className:'choice'},button,h('small',null,says)),option=(label,then,says,needsText,main,more)=>choice(label,button(label,then,needsText,main,more),(needsText&&!said?listed?'Pick an option or write your answer first. ':'Write your answer above first. ':'')+says)
    // The picked options say themselves what comes next. Otherwise every way is there, and none is marked as the right one.
    const sends=!team&&!x.misfit&&own.done&&own.then,own1=x.question&&said,way=(k,needs)=>own.ways?.[k]&&k!==sends&&option(own.ways[k].label,k,own.ways[k].says+'.',needs&&!sends),either=()=>[way('fix'),way('retry',true),way('next',true)]
    return h('section',{className:'decide',role:'alert'},h('h2',null,x.role+(team?.models?' suggests another model':team||x.misfit?' asks for a different team':x.changes?' asks for changes':x.done?' is done, and there is a question for you':mute?' stopped, and did not say what it needs':' needs your decision')),
      !x.misfit&&h('p',{className:'todo'},h('strong',null,'What to do: '),x.done?(own.steps?'follow the steps below, then answer the question.':'answer the question below.')+' It is the last step, so this is not finished before you do.':lead?`the work can go on with ${to.model}. If that is right, choose “Do it again on this model”. Otherwise answer below.`:team?.models?'look at the suggested model. If it makes sense, choose “Use this model”.':team?`${x.role} asked for this team at the end of its report. If it makes sense, choose “Use this team”.`:x.changes?'read what should change, then choose whether it gets fixed or the work is good enough.':x.research?'the report is ready. Go on with it, or say what is still missing.':x.question?own.steps?'follow the steps below, then '+(listed?'pick what fits, or write your own answer.':'answer the question under them.')+' The work goes on with it.':listed?'pick an option, or write your own answer. The work goes on with it.':'answer the question below. The work goes on with your answer.':`its last report is below. If you see no problem in it, choose “Try again”. ${x.role} is asked once more, and you do not have to write anything.`),
      x.stay&&h('p',{className:'reason'},'Another approach was tried already. '+(x.stay.length?'Still the same: '+x.stay.join('; ')+'.':'It is still the same.')),
      x.question?h('div',null,...own.first,listed?own.show():h('p',{className:'question'},...inline(x.question)),report?.reply&&h('details',{open:own.look},h('summary',null,'Read the whole report'),h('div',{className:'findings prose'},proof(report),...prose(report.reply,team||wrote)))):h('div',{className:'findings prose'},report&&proof(report),...prose(report?.reply||'',team||wrote)),
      team&&h(Lineup,{team,models,question:x.question}),
      x.misfit&&h('div',{className:'misfit'},h('p',{role:'alert'},`The suggested team cannot be used as it is: ${x.misfit}. Choose the team yourself, or answer to keep the current one.`),
        wrote&&h('details',null,h('summary',null,'What '+x.role+' wrote'),h('pre',null,wrote)),
        h('details',null,h('summary',null,'Choose the team'),h(Staffing,{side,o,models,presets,initial:o.items.slice(o.index).filter(y=>!y.merge),send:use}))),
      h(Files,{list:files,set:give,hint:withAnswer,box:input(team?'Extra instructions, or your decision if you keep the team':x.changes?'Your answer or extra instructions (optional)':x.research?'Your decision (optional if you just go on)':mute?'What it should know or do differently (optional)':listed?own.sent.picks?'Anything to add to the option you picked (optional)':'Or write your own answer instead of picking an option':'Your decision',text,say,true)}),
      h('aside',null,'Every later role in this objective gets your answer, and it counts over the original description where they differ.'+(up?` Other objectives in ${up.key} are told too.`:'')),
      sends&&h('div',{className:'choices'},choice('send',button(`Send ${own.called}: ${own.ways[sends].send}`,sends,true,true),own.ways[sends].says+'.'+(own.mixed?' Your answers lead to different steps, and this one comes first.':'')),
        h('details',{key:'else',className:'other'},h('summary',null,'Something else'),h('div',{className:'choices'},...either(),again))),
      !sends&&h('div',{className:'choices'},
        hinted&&again,
        team&&choice('use',h('button',{className:'primary',disabled:team.steps.some(y=>!y.selection)||text.length>textLimit,onClick:()=>use(team.steps)},team.models?'Use this model':'Use this team'),`What ${x.role} did so far is kept, and its report goes to the new team.`),
        team?option('Keep the team & answer','retry',`${x.role} tries again with your answer.`,true):
        x.done?[/recommend/i.test(x.question)&&!listed&&!said&&choice('agree',h('button',{className:'primary',onClick:()=>go('retry',{text:'Agreed. Do what you recommend.'})},'Agree with the recommendation'),`${x.role} does what is still missing for it, then the work is finished.`),
          review?.fixer&&way('fix'),option('Answer & continue','retry',`${x.role} goes on with your answer, then the work is finished.`,true,!review&&(said||listed||!/recommend/i.test(x.question))),option('Finish as it is','next','Nothing more is done. An answer you write is only kept with it.')]:
        x.changes?[review?.fixer&&option('Run one more round','fix',x.stay&&!said?`The Adviser looks for yet another approach, ${review.fixer} follows it, then ${x.role} looks at it again. Write above if you know what to do instead.`:`${review.fixer} changes the work, then ${x.role} looks at it again.`,false,!own1),option('Answer & back to '+x.role,'retry',`Nothing is changed first. ${x.role} looks only at what your answer changes and at what was open.`,true),option('Continue anyway','next',`The work is good enough: you overrule ${x.role}.`),review?.fixer&&!o.unlimited&&option('No round limit for this task','fix','Fix and review in turns until it passes, without asking you. This can use a lot of quota.',false,false,{unlimited:true})]:
        x.research?[option(x.next?'Go on to '+x.next:'Finish with this report','next',(x.next?x.next+' starts with':'The objective ends with')+' this report and your decision.',false,!own1),option('Send back to '+x.role,'retry',`${x.role} looks into what you wrote.`,true)]:
        review?mute?[option('Try again','retry',`Nothing is changed first. ${x.role} checks the work once more.`,false,true),review.fixer&&option('Send to '+review.fixer,'fix',`${review.fixer} changes the work, then ${x.role} looks at it again.`)]:either():
        option(mute?'Try again':'Answer & continue','retry',`${x.role} goes on in a new session with ${mute?'':'your answer and '}its last report.`,!mute,true),
        !x.changes&&!x.research&&(review?mute&&option(x.next?'Go on to '+x.next:'Go on without another review','next',`${mute?'You settle it':'Your decision settles it'}, and ${x.role} does not look again.`):x.next&&option('Skip to '+x.next,'next',`${x.role} is left as it is. Its work so far is kept and goes to ${x.next}.`)),
        !hinted&&again),
      free&&!team&&!x.misfit&&h('details',{className:'other'},h('summary',null,'Change the team from here on'),h(Staffing,{side,o,models,presets,initial:o.items.slice(o.index).filter(y=>!y.merge),send:use})),
      team&&h('details',{open:team.steps.some(y=>!y.selection)},h('summary',null,'Change the suggested team first'),h(Staffing,{side,o,models,presets,initial:team.steps,send:use})))
  }
  // A step whose model is not there any more. It would wait for ever.
  function Lacks({o,item,models,act}){
    const [to,choose]=K('lacks '+o.id+' '+o.index,null),able1=!!item&&o.index>=0&&!item.plan&&o.vet?.phase!=='check'
    return h('section',{className:'decide',role:'alert'},h('h2',null,(item?.role||'The planner')+' needs another model'),able1?row(picker(models,to,choose),h('button',{className:'primary',disabled:!to,onClick:()=>act('remodel',{steps:[{id:o.id,index:o.index,role:item.role,selection:to,fallbacks:[]}]})},'Use this model')):null,h('small',null,able1?'It then starts by itself. Under Team or Teams you can change the models of the later steps too.':'To plan with another model, pause this and continue it with the model you want.'))
  }
  // The same rules as in engine/unplan.js.
  const resting1=o=>!o.live&&!o.twins&&!['accepted','merging','verification','stopping'].includes(o.state)&&!o.items[o.index]?.plan,unbegun=o=>resting1(o)&&!o.runs.some(r=>r.index>=0),unstarted=(p,m)=>parts(p,m).filter(x=>unbegun(x)&&x.state!=='backlog'&&x.index>=0)
  const revocable=(p,o)=>!resting1(o)||o.state==='backlog'&&!o.ready?'':!o.milestone||o.index<0?unbegun(o)?'all':'':o.items[o.index]?'':unbegun(o)&&parts(p,o).every(x=>unbegun(x)&&!x.tree)?'all':unstarted(p,o).length?'rest':''
  // Takes a plan back whose work has not started. Objectives that a milestone already has go with it, so that is asked once more.
  function Unplan({p,o,act}){
    const [sure,ask]=S(false),n=parts(p,o).length
    return sure?h('span',{className:'takeBack'},h('small',null,plural(n,'planned objective')+(n>1?' go':' goes')+' with it. None has started.'),btn('Take the plan back',()=>act('unplan'),'danger'),btn('Keep it',()=>ask(false))):
      h('button',{title:'It goes back to the backlog with its text and files. There you can change it and request a new plan.',onClick:()=>n?ask(true):act('unplan')},'Take plan back')
  }
  function Replan({p,o,act,models,first,vetter,pickVetter}){
    const [planner,choose]=remembered(models,first,'again '+o.id),list=unstarted(p,o);if(!list.length)return null
    return h('details',{className:'revise'},h('summary',null,'Plan the rest again',h('span',{className:'count'},list.length)),h('aside',null,list.map(x=>x.key||title(x)).join(', ')+(list.length>1?' have':' has')+' not started. A planner looks at the code when it is '+(list.length>1?'their':'its')+' turn, and plans the team and what counts as done anew. The goals and the order stay. To change a goal first, open that objective and take its plan back there.'),
      planWith(models,planner,choose,vetter,pickVetter),row(h('button',{className:'primary',disabled:!planner,onClick:()=>act('unplan',{selection:planner,checker:vetter})},'Plan '+plural(list.length,'objective')+' again')))
  }
  // What a saved objective should do. It can be changed until a plan is requested.
  function Wording({p,o,act,rest}){
    const at='words '+o.id+' ',[on,open]=K(at+'on',false),[goal,say]=K(at+'goal',o.goal),[files,give]=K(at+'files',o.files||[]),[whole,turn]=K(at+'kind',!!o.milestone),back=()=>{open(false);say(o.goal);give(o.files||[]);turn(!!o.milestone)}
    if(!on)return h('div',null,h('div',{className:'wordsTop'},headline(p,o),btn('Edit',()=>{back();open(true)})),o.files?.length>0&&h('small',null,'Files: '+o.files.map(f=>f.name).join(', ')),...rest)
    const long=goal.length>textLimit
    // What comes next waits until the text is saved, so that no plan starts from the old one.
    return h('div',{className:'words'},h('div',{className:'wordsTop'},h('h2',null,'Edit '+(o.key||'this')),!o.parent&&h('div',{className:'segments',role:'group','aria-label':'Kind'},...[[false,'Objective'],[true,'Milestone']].map(([k,name])=>h('button',{key:name,className:k===whole?'on':'','aria-pressed':k===whole,onClick:()=>turn(k)},name)))),
      h(Files,{list:files,set:give,box:input('What should it do?',goal,say,true)}),long&&h('small',{role:'alert'},goal.length.toLocaleString('en')+' characters. The limit is 50,000.'),
      row(h('button',{className:'primary',disabled:!goal.trim()||long,onClick:()=>act('goal',{goal,files,milestone:whole}).then(ok=>ok&&open(false))},'Save changes'),btn('Discard changes',back)))
  }
  // Finished work that is not right yet. The Orchestrator plans further steps; nothing that was done is lost.
  function Changes({o,act,models}){
    const at='changes '+o.id+' ',[text,say]=K(at+'text',''),[by,choose]=remembered(models,o.planner,at+'planner'),plan=o.items[o.index]?.plan,long=text.length>textLimit,again=plan&&o.state==='staffing',[files,give]=K(at+'files',[])
    const send=()=>act(again?'replan':'revise',again?{selection:by,feedback:text,files}:{selection:by,text,files}).then(ok=>{if(ok){say('');give([])}})
    const ask=(label,help,go)=>h('div',{className:'asking'},h(Files,{list:files,set:give,box:input(label,text,say,true)}),long&&h('small',{className:'warn'},'Keep it under 50,000 characters.'),h('aside',null,help),row(picker(models,by,choose),h('button',{className:again?'':'primary',disabled:!text.trim()||long||!by,onClick:send},go)))
    if(!plan)return h('details',{className:'revise'},h('summary',null,'Request changes'),ask('What should change?','The Orchestrator looks at the result and plans '+(o.milestone?'further objectives':'further steps')+' for this. What is finished stays.','Plan the changes'))
    return h('section',{className:'wanted'},h('small',null,'You asked for'),h('p',null,o.items[o.index].task),
      again&&!o.milestone&&h('details',{className:'revise'},h('summary',null,'Ask for another plan'),ask('What should be different?','This replaces the steps below, including your edits.','Plan again')),
      !o.live&&row(btn('Keep the result as it was',()=>act('keep')),h('small',null,'Takes your request back. Nothing was changed yet.')))
  }
  // A question in a report that did not stop the work.
  function AskOwner({o,x,act}){
    const report=o.runs.find(r=>r.sid===x.sid),[text,say]=K(`reply ${x.sid}`,''),[files,give]=K(`reply files ${x.sid}`,[]),own=usePicks(x),listed=own.list.length>0,said=!!text.trim()||own.done,advice=!listed&&/recommend/i.test(x.question),send=text=>act('reply',{sid:x.sid,text,files,...own.sent}).then(ok=>{if(ok){say('');give([]);own.clear()}})
    const choice=(button,says)=>h('div',{className:'choice'},button,h('small',null,says))
    return h('section',{className:'decide',role:'alert'},h('h2',null,x.role+' has a question for you'),
      h('p',{className:'todo'},h('strong',null,'What to do: '),own.steps?'follow the steps below, then answer the question. ':advice?'agree with the recommendation, or write what you want instead. ':listed?'pick an option, or write your own answer. ':'answer the question. ',o.state==='accepted'?'This part is finished, and your answer goes to the steps of its milestone that have not started. If there are none left, the milestone is ready to accept after your answer, and you can use “Request changes” there if it means more work.':o.state==='verification'?'All steps are finished. If your answer means more work, use “Request changes” below instead.':o.live||o.state==='queued'?'The work goes on meanwhile. Every step that starts after your answer gets it.':'Every step that starts after your answer gets it.'),
      ...own.first,listed?own.show():h('p',{className:'question'},...inline(x.question)),report&&h('details',{open:own.look},h('summary',null,'Read the whole report'),h('div',{className:'findings prose'},proof(report),...prose(report.reply))),
      h(Files,{list:files,set:give,hint:withAnswer,box:input(listed?own.sent.picks?'Anything to add to the option you picked (optional)':'Or write your own answer instead of picking an option':'Your answer',text,say,true)}),h('div',{className:'choices'},advice&&choice(h('button',{className:said?'':'primary',onClick:()=>send('')},'Agree with the recommendation'),`Tells the team to do what ${x.role} recommends.`),
        choice(h('button',{className:said||!advice?'primary':'',disabled:!said&&!files.length||text.length>textLimit,onClick:()=>send(said?text:'See the attached files.')},'Send answer'),said||files.length?'It counts over the original description where they differ.':listed?'Pick an option or write your answer first.':'Write your answer above first.')))
  }
  // A session that waits for the owner, answered here instead of in the session.
  const sentTo=new Map(),toSession=(r,main)=>r.host?h('span',{className:'pill',title:'This session runs in DeepSeek Harness on that computer'},'On '+hostName(r.host)):btn('Open session',()=>openSession(r.sid),main?'primary':''),answerOf=v=>v&&(v.custom?.trim()||v.selected?.length)
  const wider={'danger-full-access':'outside the sandbox, with your full rights','workspace-write':'with the right to change files in its folder'}
  function SessionAsk({x,act}){
    const [v,fill]=K('prompt '+x.id,{}),[given,give]=K('prompt files '+x.id,{}),[whole,load]=S(null),permit=x.permission,long=!!(permit?.command?.cut||permit?.details?.cut),send=data=>act('prompt',{prompt:x.id,...data}).then(ok=>{if(ok){sentTo.set(x.sid,Date.now());fill({});give({})}}),set=(q,y)=>fill({...v,[q.id]:{...v[q.id],...y}})
    E(()=>{if(long)post('promptText',{prompt:x.id}).then(load).catch(()=>load({failed:true}))},[x.id])
    const parts=permit?(whole&&!whole.failed?[whole.command,whole.details]:[permit.command?.text,permit.details?.text]).filter(Boolean):[],waiting=long&&(!whole||whole.failed)
    if(permit)return h('section',{className:'decide ask',role:'alert'},h('h2',null,x.role+' asks for permission'),
      h('p',{className:'todo'},h('strong',null,'What to do: '),'allow this one action, or refuse it. The session waits until you do, and goes on by itself.'),
      h('p',{className:'question'},permit.paid?`It wants to use ${permit.paid} with ${permit.tool}.`:`It wants to use ${permit.tool}${wider[permit.rights]?' '+wider[permit.rights]:''}.`,(permit.why||permit.reason)&&h('span',null,'\n'+(permit.paid?'':'Reason given: ')+(permit.why||permit.reason))),permit.about&&h('small',null,permit.about),
      ...parts.map((y,i)=>h('pre',{key:i},y)),waiting&&h('p',{className:'warn'},whole?.failed?'This is only the start, because the rest could not be loaded. Open the session to read all of it.':'Loading the rest…'),
      !permit.command&&!permit.details&&h('p',{className:'warn'},'What exactly it wants to do is not known here. Open the session to see it.'),
      row(h('button',{className:'primary',disabled:waiting,onClick:()=>send({allow:true})},'Allow once'),btn('Do not allow',()=>send({allow:false})),(!permit.command&&!permit.details||whole?.failed)&&toSession(x)))
    const many=x.questions.length>1
    return h('section',{className:'decide ask',role:'alert'},h('h2',null,x.role+(many?` has ${x.questions.length} questions for you`:' has a question for you')),
      h('p',{className:'todo'},h('strong',null,'What to do: '),many?'answer each of them here. ':'answer here. ','The session waits until you do, and goes on by itself.'),
      x.kept&&h('small',null,'DeepSeek Harness was restarted after this was asked, so it can no longer be answered in the session itself.'),
      ...x.questions.map((q,i)=>{
        const a=v[q.id]||{},on=a.selected||[],pick=l=>set(q,q.multiSelect?{selected:on.includes(l)?on.filter(y=>y!==l):[...on,l]}:{selected:[l],custom:''})
        return h('div',{key:q.id,className:'asked'},(many||q.header)&&h('small',null,[many&&`${i+1} of ${x.questions.length}`,q.header].filter(Boolean).join(' · ')),h('div',{className:'prose'},...prose(q.question)),q.detail&&h('div',{className:'findings prose'},...prose(q.detail)),
          q.options?.length>0&&h('div',{className:'options',role:'group','aria-label':q.multiSelect?'Choose one or more':'Choose one'},q.multiSelect&&h('small',null,'You can choose more than one.'),...q.options.map(o=>h('button',{key:o.label,className:'option'+(on.includes(o.label)?' on':''),'aria-pressed':on.includes(o.label),onClick:()=>pick(o.label)},h('strong',null,o.label),o.description&&h('small',null,o.description)))),
          q.intent?.kind!=='approval'&&h(Files,{list:given[q.id]||[],set:list=>give({...given,[q.id]:list}),hint:withAnswer,box:input(q.options?.length?q.multiSelect?'Add something of your own':'Or write your own answer':'Your answer',a.custom||'',custom=>set(q,q.multiSelect?{custom}:{custom,...(custom.trim()?{selected:[]}:{})}),true)}))
      }),
      row(h('button',{className:'primary',disabled:!x.questions.every(q=>answerOf(v[q.id])||given[q.id]?.length),onClick:()=>send({answers:x.questions.map(q=>({id:q.id,selected:v[q.id]?.selected||[],custom:v[q.id]?.custom||'',...(given[q.id]?.length?{files:given[q.id]}:{})}))})},many?'Send answers':'Send answer')))
  }
  // DSH says that the session waits, but its request came before this copy of Workstreams could see it.
  const SessionWaits=({r})=>Date.now()-sentTo.get(r.sid)<20000?h('aside',null,`Sent. ${r.role} goes on by itself.`):h('section',{className:'decide ask',role:'alert'},h('h2',null,r.role+' waits for you in its session'),
    h('p',{className:'todo'},h('strong',null,'What to do: '),'open the session and answer it there. It is a question or a request for permission that cannot be shown here. The session then goes on by itself.'),row(toSession(r,true)))
  // A switch with its name and what it does.
  const flip=(key,name,help,state,go)=>h('button',{key,role:'switch','aria-checked':state,'aria-label':name,className:'auto1'+(key==='all'?' all':'')+(state===true?' on':state==='mixed'?' part':''),onClick:go},h('span',null,h('strong',null,name),h('small',null,help)),h('i',{'aria-hidden':true}))
  // What the reviews let pass. The engine names them; the texts are in the reports.
  const gapsOf=(p,o,list=o.gaps||[])=>list.flatMap(({key,in:to,by,needs})=>{
    const [id,sid,n]=key.split('|'),x=p.objectives.find(y=>y.id===id),r=x?.runs.find(y=>y.sid===sid),f=r?.review?.findings[n]
    return f?[{key,x,role:r.role,f,to:to&&p.objectives.find(y=>y.id===to),by,needs}]:[]
  })
  // What the check took off the list, with the reason.
  const settled=(p,o)=>{const on=new Set((o.gaps||[]).map(g=>g.key)),shut=o.closed||{},drop=[...Object.keys(shut),...Object.keys(o.sifted?.drop||{}).filter(key=>!shut[key]&&!on.has(key))];return gapsOf(p,o,drop.map(key=>({key}))).map(g=>({...g,shut:!!shut[g.key],why:shut[g.key]||o.sifted.drop[g.key]}))}
  function Gaps({p,o,list,ticks,tick,show,foot,act}){
    const gone=settled(p,o),reason=({same,in:to,fixed})=>same?'Same as: '+(gapsOf(p,o,[{key:same}])[0]?.f.title||'another gap'):to?'Planned in '+(p.objectives.find(x=>x.id===to)?.key||'another objective'):'Fixed: '+fixed
    const free=list.filter(g=>!g.to),set=(key,on)=>tick(on?[...ticks,key]:ticks.filter(k=>k!==key))
    return h('details',{className:'gaps',open:o.state==='verification'||!!o.unsifted},h('summary',null,'Known gaps',h('span',{className:'count'},free.length||list.length)),
      h('p',null,'The reviews found these and let them pass. '+(free.length?'Choose what you want fixed or closed.':list.length?'All of them have an objective.':'Nothing is left to fix.')),
      h('ul',null,...list.map(({key,x,role,f,to,needs})=>h('li',{key},h('label',null,!to&&h('input',{type:'checkbox',checked:ticks.includes(key),onChange:e=>set(key,e.target.checked)}),
        h('span',null,h('span',{className:'name'},chip({must:'Must fix',should:'Should',idea:'Idea'}[f.severity],tones[f.severity]),h('strong',null,f.title)),h('small',null,[x!==o&&x.key,role,f.where,needs&&(/^owner$/i.test(needs)?'Needs you':'Needs another role: '+needs)].filter(Boolean).join(' · ')))),
        to&&h('button',{className:'link',onClick:()=>show(to.id)},'In '+to.key),f.detail&&h('details',null,h('summary',null,'Details'),h('p',null,...inline(f.detail)))))),
      free.length>1&&row(btn('Choose all',()=>tick(free.map(g=>g.key))),btn('Tick none',()=>tick([]))),foot,
      ticks.length>0&&h('div',{className:'row shutRow'},h('button',{onClick:()=>act('closeGaps',{gaps:ticks}).then(ok=>ok&&tick(null))},`Close ${plural(ticks.length,'gap')}`),h('small',null,ticks.length>1?'They come off the list, and nothing is made for them.':'It comes off the list, and nothing is made for it.')),
      gone.length>0&&h('details',{className:'gone'},h('summary',null,'Taken off the list',h('span',{className:'count'},gone.length)),gone.some(g=>!g.shut)&&h('p',null,'A session compared the list with the finished work.'),h('ul',null,...gone.map(({key,x,role,f,why,shut})=>h('li',{key},h('strong',null,f.title),h('small',null,[x!==o&&x.key,role].filter(Boolean).join(' · ')),h('p',null,...inline(shut?'Closed'+(why.why?': '+why.why:' by you'):reason(why))),shut&&h('button',{className:'link',onClick:()=>act('reopenGaps',{gaps:[key]})},'Put it back'))))))
  }
  function Objective({o,act,models,presets,p,projects,rounds,most,combine,show,prompts=[]}){
    const asks=o.asks,asked=asks&&o.runs.find(r=>r.sid===asks.sid)
    const vets=o.vet?.phase==='check',next=vets?'the plan reviewer':o.items[o.index]?.role??(o.index<0?'the planner':'the next step'),at=`models ${o.id} ${o.runs.length} `,[choice,choose]=remembered(models,o.state==='backlog'?firstPlanner(p,projects):vets?o.checker:o.index<0?o.planner:spareOf(models,o.items[o.index]),at+'next'),[remove,confirmRemoval]=S(false),[fixer,pickFixer]=remembered(models,firstOnes.merger??latest([o],r=>r.index>=0&&r.access?.sandbox!=='read-only'),at+'fixer'),[drop,confirmDrop]=S(false),[vetted,pickVetter]=K('checker '+o.id),vetter=vetted!==undefined?vetted:o.checker!==undefined?o.checker:firstOnes.checker??(o.milestone&&p.checker||null)
    const clash=(o.clash||[]).filter(c=>(c.id??null)===(o.parent??null)),merging=o.items[o.index]?.merge
    const up=o.parent&&p.objectives.find(x=>x.id===o.parent),running=o.milestone&&o.index>=0,resting=running&&!o.items[o.index]
    const rival=up?named(up):'the current project version',asking=['verification','accepted'].includes(o.state)&&!o.merged&&o.tree?.head&&o.scripts
    // Conflicts come first once the owner can do something about them. Hooks stay above every early return.
    const canResolve=o.tree&&!o.tree.removed&&!o.live&&['paused','blocked','verification','accepted'].includes(o.state)
    const hits=merging?[]:clash.filter(c=>c.conflict),shared=merging?[]:clash.filter(c=>!c.conflict),due=hits.length>0&&canResolve&&o.state!=='paused',[view,look]=K('view '+o.id,due&&!asks?'conflicts':'work')
    const known=o.parent?[]:gapsOf(p,o),[marked,tick]=K('gaps '+o.id,null),ticks=known.filter(g=>!g.to&&(marked?marked.includes(g.key):g.f.severity!=='idea')).map(g=>g.key),pick=known.length?{gaps:ticks}:{},here=known.filter(g=>g.by&&ticks.includes(g.key))
    if(o.state==='backlog'){
      const deps=needs(p,o),waits=deps.some(x=>x.state!=='accepted'),plan=o.proposal?.objectives.map(x=>x.goal.trim().split('\n')[0])??o.items.map(x=>x.role+': '+x.task.split('\n')[0])
      const turn=p.auto?.start&&(p.auto.plans||o.ready)&&h('div',null,h('aside',null,o.hold?'On hold: it does not start by itself.':'Starts by itself when it is its turn.'),row(!o.hold&&btn('Do this next',()=>act('first')),btn(o.hold?'Release':'Hold',()=>act('hold',{on:!o.hold}))))
      // Everything that already waits for this one, directly or not, cannot come before it.
      const later=new Set([o.id]);for(let n=0;n!==later.size;){n=later.size;for(const x of p.objectives)if(!x.parent&&needs(p,x).some(y=>later.has(y.id)))later.add(x.id)}
      const before=h(Waits,{p,ids:deps.map(x=>x.id),skip:later,set:after=>act('after',{after})})
      if(o.ready)return h('div',null,h('section',null,headline(p,o),before,h('div',null,h('strong',null,o.milestone?'Approved objectives':'Approved team'),h('ol',null,...plan.map((x,i)=>h('li',{key:i},x)))),!o.milestone&&h(Counts,{o,act,pairs:p.pairs}),
        row(h('button',{className:'primary',disabled:waits,onClick:()=>act('start')},'Start now'),btn('Change plan',()=>act('change')),h(Unplan,{p,o,act})),turn),h(Delete,{p,o,act,show}))
      const up=o.parent&&p.objectives.find(x=>x.id===o.parent)
      if(up)return h('div',null,h('section',null,h(Wording,{key:'words',p,o,act,rest:[h('div',{key:'ask'},h('aside',null,waits?`It is planned when ${deps.filter(x=>x.state!=='accepted').map(x=>x.key||title(x)).join(' and ')} ${deps.filter(x=>x.state!=='accepted').length>1?'are':'is'} merged, so its planner sees what was made there.`:'A planner looks at the code as it is now. '+(up.state==='running'?'It starts as soon as a session is free.':`It starts when ${up.key} goes on.`),' '+(up.key||'The milestone')+' cannot be finished before this is.'),planWith(models,choice,choose,vetter,pickVetter),btn('Request plan',()=>act('startDraft',{selection:choice,checker:vetter}).then(ok=>ok&&choose(undefined)),'primary'))]})),h(Delete,{p,o,act,show}))
      return h('div',null,h('section',null,h(Wording,{key:'words',p,o,act,rest:[before,waits?empty(`Accept the prerequisite${deps.length>1?'s':''} before requesting a plan.`):h('div',null,h('aside',null,`Creates the worktree ${o.key||''} from the project’s latest commit.${deps.some(x=>!x.merged)?' Merge the prerequisites into the project first if this builds on them.':''} Planning requires read-only + Ask.`),o.branch&&h('p',null,'Continues '+branchName(o.branch)),planWith(models,choice,choose,vetter,pickVetter),btn('Request plan',()=>act('startDraft',{selection:choice,checker:vetter}).then(ok=>ok&&choose(undefined)),'primary')),turn]})),h(Delete,{p,o,act,show}))
    }
    const text=goalRest(o),before=needs(p,o),wait=before.filter(x=>x.state!=='accepted'),finished=['verification','accepted'].includes(o.state)
    const line=o.state==='queued'&&!o.live?inLine(projects):[],nth=line.findIndex(x=>x.o===o)+1,passers=nth?overtake(projects,o):0
    const now=h('div',{className:'now','data-tour':'now'},h('section',{className:'head',style:{'--tone':shade(o)}},
      h('div',{className:'headTop'},headline(p,o,true),h('div',{className:'acts'},
        o.state==='verification'&&o.tree?.head&&!asking&&btn('Accept & merge into project',()=>act('accept',{merge:true,...pick}),'primary'),o.state==='verification'&&btn(o.tree?.head?'Accept without merging':'Accept outcome',()=>act('accept',pick),o.tree?.head?'':'primary'),
        o.state==='accepted'&&!up&&!o.merged&&o.tree?.head&&!asking&&btn('Merge into project',()=>act('merge')),
        resting&&o.state==='paused'&&btn('Continue milestone',()=>act('continue'),'primary'),
        nth>0&&h('button',{disabled:nth===1&&!passers,title:'It gets the next free session, also before the next steps of running objectives.',onClick:()=>act('queue',{top:true})},'Move to the top of the queue'),
        o.live&&sessionButton(o.live),!o.still&&(o.live||running&&p.objectives.some(x=>x.parent===o.id&&x.live))&&['running','queued','paused'].includes(o.state)&&h('button',{title:'Stops its sessions, tests and other commands within seconds. They go on later where they were. A test that was running starts again. Other work can use the free places.',onClick:()=>act('pause',{now:true})},'Pause now'),revocable(p,o)==='all'&&h(Unplan,{key:'unplan',p,o,act}),['running','queued'].includes(o.state)&&h('button',{title:running?'Nothing new starts. Sessions that are working finish their step first.':'The session finishes its step first, with any test it still needs.',onClick:()=>act('pause')},running?'Pause after the current steps':o.live?'Pause after this step':'Pause'),pausing(o)&&btn('Do not pause',()=>act('unpause')),o.live&&o.still&&o.state==='paused'&&btn('Continue',()=>act('unpause'),'primary'),o.live&&btn('Stop session',()=>act('cancel'),'danger'))),
      joining(p,o)&&h('aside',null,takesIn(joining(p,o))),
      nth>0&&h('p',{className:'waiting'},`Number ${nth} of ${line.length} in the queue`+(passers?`. ${plural(passers,'running objective')} ${passers>1?'come':'comes'} first, for the steps still to do.`:'.')),
      wait.length>0&&h('p',{className:'waiting'},'Waits for ',...wait.flatMap((x,i)=>[i?', ':'',h('button',{key:x.id,className:'link',title:title(x),onClick:()=>show(x.id)},x.key||title(x))])),
      up&&['paused','blocked'].includes(up.state)&&['queued','waiting'].includes(o.state)&&h('aside',null,`${up.key} is ${status(up).toLowerCase()}, so nothing new starts.`),
      o.stale&&h('aside',{role:'alert'},'Not updated to the latest project version: '+o.stale),
      o.live&&o.away&&h('aside',null,h('strong',null,'No contact with '+hostName(o.live.host)+' for '+Math.max(1,Math.round((Date.now()-o.away)/60000))+' min. '),'The session waits there and goes on by itself when the contact is back. If that computer is gone for good, press Stop.'),
      !o.live&&['queued','blocked','paused'].includes(o.state)&&o.runs.at(-1)?.host&&o.runs.at(-1).void&&!o.runs.at(-1).left&&!o.runs.at(-1).apart&&o.runs.at(-1).index===o.index&&o.runs.at(-1).access?.sandbox!=='read-only'&&savedWork(o.runs.at(-1),act),
      o.live&&o.testing&&!o.input&&h('aside',null,!o.open?.length&&h('strong',null,'Nothing for you to do. '),o.testing==='command'?`${o.live.role} started a command and goes on by itself when it ends${o.job?` (running since ${new Date(o.job.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})})`:''}. `:o.testing==='running'?`${o.live.role} runs a full test and goes on by itself when it ends. `:`${o.live.role} is in line for its turn to run a full test, and goes on by itself. `,pausing(o)&&'You paused this, so nothing new starts after this step. ',o.testing==='command'&&o.job&&h('code',null,o.job.label)),
      finished&&!up&&!o.merged&&o.tree?.head&&h('aside',null,'Merging adds this work to '+(o.tree.trunk||p.trunk?'the branch '+(o.tree.trunk||p.trunk):'the branch open in your project folder')+'. '+(synced(p)?`It gets the newest commits from ${p.sync.remote} first and pushes the result, including commits of yours that are not pushed yet. `:'It is not pushed. ')+'It stops if local edits or conflicts are in the way, or if the work changes scripts that Git hooks run.'),
      finished&&(known.length>0||settled(p,o).length>0)&&h(Gaps,{key:'gaps',p,o,list:known,ticks,tick,show,act,foot:o.state==='verification'?h('div',null,here.length>0&&row(btn(`Fix ${plural(here.length,'gap')} now`,()=>act('mend',{gaps:here.map(g=>g.key)})),h('small',null,`${listOf([...new Set(here.map(g=>g.by))])} did this work and can fix it here. The reviews check it, then the work is ready again.${here.length<ticks.length?' The rest is not for this team and stays on the list.':''}`)),h('p',{className:'then',role:'status'},ticks.length?`Accepting also puts one objective for ${plural(ticks.length,'gap')} in the backlog, under Fixes for known gaps.`:'Accepting creates nothing for these. You can still do it afterwards.')):
        known.some(g=>!g.to)&&row(h('button',{className:'primary',disabled:!ticks.length,onClick:async()=>{const old=new Set(p.objectives.map(x=>x.id)),v=await act('gaps',{gaps:ticks}),made=v&&v.projects?.find(x=>x.id===p.id)?.objectives.find(x=>x.fixes?.of===o.id&&!old.has(x.id));if(made)show(made.id)}},ticks.length?`Create an objective for ${plural(ticks.length,'gap')}`:'Create an objective'),o.unsifted&&btn('None of these',()=>act('gaps',{gaps:[]})))}),
      o.state==='verification'&&!up&&h(Changes,{key:'changes',o,act,models}),o.items[o.index]?.plan&&h(Changes,{key:'wanted',o,act,models}),
      resting&&o.state==='paused'&&!o.still&&h('aside',null,'Sessions that were already running may still finish. Nothing new starts until you continue.')),
      ...prompts.map(x=>h(SessionAsk,{key:x.id,x,act})),o.input&&o.live&&!prompts.length&&h(SessionWaits,{r:o.live}),
      asking&&h('section',{role:'alert',className:'decide'},h('h2',null,'This changes scripts that run by themselves'),
        h('p',null,'Git hooks in this project run these files, outside the sandbox and with your full rights. An agent changed them, so check them before you merge.'),
        h('ul',null,...o.scripts.files.map(x=>h('li',{key:x},h('code',null,x))),o.scripts.more>0&&h('li',{key:'more'},`and ${o.scripts.more} more`)),
        h('small',null,'The changed versions are in ',h('code',null,o.tree.cwd)),
        row(btn('I checked them. Merge into project',()=>act(o.state==='accepted'?'merge':'accept',{merge:true,scripts:o.scripts.at,...(o.state==='accepted'?{}:pick)})))),
      ...(o.open||[]).map(x=>h(AskOwner,{key:'ask'+x.sid,o,x,act})),
      o.lacks&&o.state==='queued'&&h(Lacks,{key:'lacks',o,item:o.items[o.index],models,act}),
      asks&&h(Decide,{key:o.runs.length,side:p.together,o,up,act,report:asked,models,presets}),
      o.items[o.index]?.sift&&!o.live&&['queued','paused','blocked'].includes(o.state)&&h('section',null,h('aside',null,'The work is finished. Before you get the list of known gaps, a session takes off what is already fixed or named twice.'),row(btn('Skip this check',()=>act('unsift')))),
      o.items[o.index]?.mend&&o.items[o.index-1]?.mend?.at!==o.items[o.index].mend.at&&!o.live&&!o.runs.some(r=>r.index>=o.index)&&['queued','paused','blocked'].includes(o.state)&&h('section',null,h('aside',null,'The work passed its reviews. The team that did it fixes the small faults they left, then it is finished.'),row(btn('Skip the fixes',()=>act('unmend')))),
      o.vet&&o.vet.phase!=='done'&&!o.live&&['queued','paused','blocked'].includes(o.state)&&h('section',null,h('aside',null,vets?'The plan is ready. '+(o.checker?.model??'Another model')+' checks it before you get it.':'The plan is ready, but the plan reviewer found points to change. The planner corrects it first.'),row(btn('Show me the plan now',()=>act('unvet')))),
      o.state==='staffing'&&h(Vetted,{key:'vetted',v:o.vet}),
      merging&&['paused','blocked'].includes(o.state)&&h('section',null,h('aside',null,drop?'Discards this merge attempt and its edits. Earlier commits stay.':'A merge is in progress in this worktree.'),
        row(btn(drop?'Confirm cancel merge':'Cancel merge',()=>drop?act('unmerge').then(()=>confirmDrop(false)):confirmDrop(true),drop?'danger':''),drop&&btn('Keep merging',()=>confirmDrop(false)))),
      o.preflight&&o.state==='blocked'&&h('section',null,row(h('small',null,'Reserved session · '+o.preflight.sid),btn('Recheck & start',()=>act('recheck'),'primary'))),
      o.unsaved&&o.state==='blocked'&&h('section',null,row(h('small',null,'Assignment finished, changes not committed'),btn('Retry commit',()=>act('recheck'),'primary'))),
      o.unlanded&&o.state==='blocked'&&h('section',null,row(h('small',null,'Finished, but not merged yet'),btn('Retry merge',()=>act('recheck'),'primary'))),
      !resting&&!o.unlanded&&!(up&&o.index===o.items.length)&&!o.live&&['paused','blocked'].includes(o.state)&&(!asks||asks.done||merging)&&h(asks?'details':'section',null,asks?h('summary',null,'Other options'):h('p',{className:'todo'},h('strong',null,'What to do: '),`nothing goes on until you choose. The work so far is kept, and ${next} starts from there in a new session. You can pick another model for it first.`),row(picker(models,choice,choose),btn(asks?'Start again without an answer':'Continue with '+next,()=>act('resume',{selection:choice}).then(ok=>ok&&choose(undefined)))),o.index>=0&&!merging&&!o.milestone&&h('details',null,h('summary',null,'Revise remaining team'),h(Staffing,{side:p.together,o,models,presets,act}))))
    const conflicts=h('div',null,hits.length>0&&h('aside',null,canResolve?`Resolving merges ${rival} into this objective’s worktree. A session resolves the files, then Workstreams commits. Your project folder is not touched.`:o.tree?.removed?'This worktree was removed. Resolve this in Git, on its branch.':combine?'Nothing to do now. When this is finished, a session combines both versions and the reviews run again.':'Nothing to do now. You can resolve this when the objective is paused or finished.'),
      ...hits.map(c=>h('details',{key:c.id||'head',className:'clash',open:canResolve||c.files.length<4},h('summary',null,'Conflicts with '+rival,h('span',{className:'count'},many(c.files.length,'file'))),
        h('ul',{className:'files'},...c.files.slice(0,20).map(x=>h('li',{key:x},x)),c.files.length>20&&h('li',{key:'more'},`… and ${c.files.length-20} more`)),
        canResolve&&row(picker(models,fixer,pickFixer),btn('Resolve conflict',()=>act('resolve',{other:c.id,selection:fixer}),'primary')))),
      shared.length>0&&h('details',null,h('summary',null,'Changed on both sides, but merges cleanly',h('span',{className:'count'},many(shared[0].files.length,'file'))),h('ul',{className:'files'},...shared[0].files.slice(0,20).map(x=>h('li',{key:x},x)),shared[0].files.length>20&&h('li',{key:'more'},`… and ${shared[0].files.length-20} more`))),
      !clash.length&&!o.unchecked&&empty('No conflicts with '+rival+'.'),
      o.tree?.head&&row(o.unchecked&&h('small',null,'Could not check for conflicts.'),btn('Check conflicts again',()=>act('survey'))))
    const merged=o.tree?h('section',null,row(h('strong',null,o.tree.removed?'Worktree removed, branch kept':o.tree.preparing?'Preparing worktree':'Worktree'),h('span',{className:'pill'},o.tree.base.slice(0,10))),
        h('div',null,o.tree.branch),o.branch&&h('div',null,h('small',null,'Continues '+branchName(o.branch))),!o.tree.removed&&h('small',null,o.tree.cwd),
        h('aside',null,o.merged?`Merged into ${o.merged.into}${o.merged.push==='pending'?'. Not on the remote yet, pushing…':o.merged.push?' and pushed':''}.`:up?`Merged into ${up.key} after its reviews pass.`:o.milestone?'Collects the finished objectives. Your project changes only when you merge this.':'Each passed assignment is committed to this branch. Your project changes only when you merge it.'),
        o.tree.cleaned&&h('small',null,'Worktree cleaned up '+new Date(o.tree.cleaned).toLocaleString()),
        !o.tree.removed&&o.tree.kept&&h('aside',{role:'status'},'Not cleaned up: '+o.tree.kept),
        !o.tree.removed&&o.state==='accepted'&&(remove?h('div',null,
          h('aside',null,o.tree.ignored?.length?'Git ignores these files. They are deleted with the worktree:':'Only committed work is left here.'),
          o.tree.ignored?.length>0&&h('pre',null,o.tree.ignored.join('\n')),
          row(btn('Confirm removal · keep branch',()=>act('cleanup',{confirm:o.tree.cwd}),'danger'),btn('Cancel',()=>confirmRemoval(false)))):
          btn(o.tree.removing?'Finish removal':'Remove worktree',async()=>{if(await act('inspect'))confirmRemoval(true)}))):o.state==='waiting'?h('section',null,h('h2',null,'Worktree'),h('small',null,'Gets its worktree when it starts, from the latest version.')):h('section',null,h('h2',null,'Worktree'),h('small',null,'Planning uses a separate Git worktree from committed HEAD, not local edits. Read-only + Ask required.'))
    const ownWidth=()=>h(Width,{key:'width'+(o.limit??''),value:o.limit??null,most,live:[o,...parts(p,o)].filter(going).length,set:limit=>act('width',{limit})})
    const proposed=o.state==='staffing',main=o.milestone?o.proposal&&proposed?h(Plan,{key:'plan'+o.runs.length,p,o,models,presets,act,most}):running&&h('div',null,o.state!=='accepted'&&ownWidth(),revocable(p,o)==='rest'&&h(Replan,{key:'again',p,o,act,models,first:firstPlanner(p,projects),vetter,pickVetter}),h(Stages,{p,o,show})):proposed&&h('div',null,o.index<0&&!o.parent&&h(Grow,{key:'grow'+o.runs.length,o,models,act}),h(Counts,{o,act,pairs:p.pairs}),h(Staffing,{side:p.together,o,models,presets,act}))
    const steps=h(Steps,{o,asks,rounds,act,models,side:p.together}),decisions=o.decisions||[]
    const about=h('div',null,h('section',null,h('h2',null,title(o)),text?h('div',{className:'goal prose'},...prose(text)):h('small',null,'No further description.')),
      o.state==='accepted'?o.files?.length>0&&h('section',null,h('h2',null,'Files'),...o.files.map(x=>h('p',{key:x.id},x.name,' ',h('small',null,bytes(x.size))))):h('section',null,h('h2',null,'Files'),h(Files,{list:o.files||[],set:files=>act('files',{files}),hint:o.index<0?undefined:o.milestone?'Only the planner opens these, when you ask for changes. To give a file to one objective, open that objective.':'Every step that starts from now on gets what you add here.'})),
      up&&o.state!=='accepted'&&goods(up).length>0&&h('section',null,h('h2',null,'Files of '+up.key),h(PassOn,{list:goods(up),on:o.given,set:files=>act('given',{files})})),
      before.length>0&&h('section',null,h('h2',null,'Starts after'),...before.map(x=>h('button',{key:x.id,className:'piece slim',style:{'--tone':shade(x)},onClick:()=>show(x.id)},h('span',{className:'dot'}),tag(p,x.key),h('span',{className:'what'},title(x)),h('span',{className:'mark'},status(x))))),
      decisions.length>0&&h('section',null,h('h2',null,'Your decisions',h('span',{className:'count'},decisions.length)),...decisions.map((x,i)=>h('div',{key:i,className:'said'},h('small',null,`${stamp(x.at)} · to ${x.role}`),x.about&&h('details',null,h('summary',null,'The question'),h('p',null,...inline(x.about))),h('p',null,x.text),x.files?.length>0&&h('small',null,'With: '+x.files.map(y=>y.name).join(', '))))))
    const details=h('div',null,o.milestone&&!running&&!proposed&&o.state!=='accepted'&&h('section',null,h('h2',null,'Limit'),ownWidth()),merged,o.live?.access&&h('section',null,h('h2',null,'Rights of the running session'),h('small',null,`${o.live.access.sandbox} · ${o.live.access.approval}`)),
      h('details',null,h('summary',null,'History',h('span',{className:'count'},o.history.length)),h('ol',{className:'past'},...[...o.history,...cutOff(o).map(x=>({at:x.from,state:'off',note:wasOff(x)}))].sort((a,b)=>a.at-b.at).reverse().map((x,i)=>h('li',{key:i},h('small',null,stamp(x.at)),h('b',null,x.state),h('span',null,x.note))))),h(Delete,{p,o,act,show}))
    const aside1=ownTools(p,o,act),beside1=x=>aside1?h('div',null,aside1,x):x
    const tabs=[['work',o.milestone?proposed?'Plan':running?'Objectives':'Planning':proposed?'Team':'Steps',beside1(main||(!o.milestone&&o.items.length>0&&(o.checklist||o.state!=='accepted')?h('div',null,h(Counts,{o,act,pairs:p.pairs}),steps):steps))],[o,...parts(p,o)].some(x=>ahead(x).length)&&['team',o.milestone?'Teams':'Team',!o.milestone&&['waiting','queued'].includes(o.state)&&!begun(o)?h(Staffing,{key:'team'+o.history.length,side:p.together,o,models,presets,act,swap:true}):h(Models,{p,o,models,presets,act})],main&&o.runs.length>0&&['sessions','Sessions',steps,o.runs.length],['about','Description',about],
      (o.tree?.head||clash.length>0)&&['conflicts','Conflicts',conflicts,due?hits.length:0,due],['details','Details',details]].filter(Boolean),current=tabs.some(x=>x[0]===view)?view:'work'
    return h('div',{className:'task'},now,h('div',{className:'views',role:'tablist'},...tabs.map(([k,name,,n,warn])=>h('button',{key:k,role:'tab','aria-selected':k===current,className:k===current?'on':'',onClick:()=>look(k)},name,n>0&&h('span',{className:'count'+(warn?' warn':'')},n)))),
      ...tabs.map(([k,,body])=>h('div',{key:k,role:'tabpanel','data-keep':o.id+' '+k,className:'panel',hidden:k!==current},body)))
  }
  // What a project does without a click. Each is on or off by itself.
  const alone=[['start','Auto-start approved plans','A backlog item with an approved plan starts when it is its turn.'],
    ['plans','Auto-approve plans','A plan is approved as it is, also for changes you asked for. With auto-start on, backlog items without a plan are planned too. A plan with a new role or full access to your PC still waits for you.'],
    ['teams','Auto-approve team revisions','When an agent finds that a role is missing, the team it suggests takes over. New roles, full access to your PC and other questions still wait for you.'],
    ['results','Auto-accept results','Finished work goes into your project at once, and is pushed if syncing is on. There is no time to ask for changes first.'],
    ['conflicts','Auto-resolve conflicts','When finished work conflicts with the project, a session of the model that did the work combines both, and the reviews run again. You are asked only when the two goals contradict each other. When this is off, conflicts wait until you choose Resolve conflict.'],
    ['fix','Auto-fix small faults','When only small faults are left, the team that did the work fixes them before the work is finished, and its reviews check that. This happens once. What needs a role that the team does not have stays on the list of known gaps, and so do ideas.'],
    ['gaps','Auto-create objectives for gaps','Reviews let small faults pass. When work is accepted by itself or from Discord, they become one objective in the backlog, under Fixes for known gaps. Automatic starts come to it last. Ideas are left out, and so are gaps found while fixing gaps. You find those on the accepted work.']]
  const aloneFor=[['Planning and starting',['start','plans','teams']],['Finishing',['results','conflicts','fix','gaps']]]
  const automatic=(p,k)=>k==='conflicts'?p.autoresolve!==false:!!p.auto?.[k]
  function Automations({p,act}){
    const now={at:p.auto?.at,...Object.fromEntries(alone.map(([k])=>[k,automatic(p,k)]))},on=alone.filter(([k])=>now[k]).length,all=on===alone.length,set=x=>act('auto',{...Object.fromEntries(alone.map(([k])=>[k,!!now[k]])),at:now.at||1,...x})
    return h('div',{className:'autos'},flip('all','All automations',all?'Everything below is on.':on?`${on} of ${alone.length} are on. Click to turn on all.`:'Everything is off: nothing goes on without you.',all||(on?'mixed':false),()=>set(Object.fromEntries(alone.map(([k])=>[k,!all])))),
      ...aloneFor.flatMap(([head,keys])=>[h('h4',{key:head},head),...keys.flatMap(x=>{const [k,name,help]=alone.find(y=>y[0]===x);return [flip(k,name,help,!!now[k],()=>set({[k]:!now[k]})),
        k==='start'&&now.start&&h('div',{key:'at',className:'under'},h('strong',null,'Backlog items at once'),h(NumberField,{key:'at'+now.at,label:'Backlog items at once',value:now.at,min:1,max:10,save:at=>set({at})}))]})]))
  }
  // --- Project memory: what planners read about a project, and what a new version of it changes.
  const kinds1={Instructions:'Rules for agents',Overview:'What the project is',Progress:'Where it stands',Architecture:'How it is built',Decisions:'What was decided',Pitfalls:'What went wrong before',Reference:'Guides and conventions',Graphify:'An index of the code'}
  const excerpts=s=>(s||'').split(/\n\n(?=[A-Z][a-z]+ · )/).flatMap(x=>{const m=/^([A-Z][a-z]+) · (.+?)(?::(\d+))?(?:\n([\s\S]*))?$/.exec(x);return m?[{kind:m[1],path:m[2],text:m[4]||''}]:[]})
  const memo=p=>noted(p,'memo',()=>{const of=new Map((p.memory?.sources||[]).map(s=>[s.path,s]));return excerpts(p.memory?.draft).map(x=>({...x,time:of.get(x.path)?.time}))})
  function Excerpt({p,x,open}){
    return h('details',{className:'memo',open},h('summary',null,h('strong',null,x.path.split('/').pop().replace(/\.md$/,'')),h('small',null,x.kind+' · '+(kinds1[x.kind]||''))),
      h('small',{className:'memoAt'},h(Place,{to:p.cwd.replace(/[\\/]$/,'')+'/'+x.path,label:x.path}),x.time>0&&' · note changed '+stamp(x.time)),h('div',{className:'memoText'},...inline(x.text)))
  }
  function OwnerNotes({p,act}){
    const [brief,edit]=K(`project ${p.id} brief`,p.brief)
    return h('section',null,h('h2',null,'Owner notes',brief!==p.brief&&h('span',{className:'count warn'},'Unsaved')),h('aside',null,'What every planner should know. Written by you, and sent with each new objective.'),input('Architecture, decisions, constraints and useful paths',brief,edit,true),row(btn('Save notes',()=>act('brief',{brief}))))
  }
  function Memory({p,act,show}){
    const list=memo(p),draft=p.memory?.draft,ask=pending(p),off=!ask&&!p.approved,use=(label,use,cls)=>btn(label,()=>act('memory',{draft,use}),cls)
    const done=p.objectives.filter(o=>o.state==='accepted'&&!o.parent).sort((a,b)=>(b.acceptedAt||0)-(a.acceptedAt||0)).slice(0,3)
    const checked=p.memory?.at&&'Notes last checked '+stamp(p.memory.at)+(p.memory.partial?'. Some folders were too large or could not be read.':'.')
    return h('div',{className:'more memory'},
      h('p',{className:'lead1'},'Short excerpts from the notes in your project. Every new objective gets them as background. Work that was planned before keeps what it had.'),
      p.memoryError?h('section',{className:'decide ask','data-tour':'memory',role:'alert'},h('h2',null,'The project folder cannot be read'),h('p',null,h('strong',null,'What to do: '),'check that '+p.cwd+' is there and that you may open it, then check again.'),row(btn('Check again',()=>act('refresh'),'primary')))
      :ask?h('section',{className:'decide ask','data-tour':'memory'},h('h2',null,'Check what planners may read'),
        h('p',null,h('strong',null,'What to do: '),'look for anything private. The excerpts go to the models you choose, and planning waits until you have decided. You decide once: later they follow your notes by themselves.'),
        row(use('Use excerpts',true,'primary'),use('Use no excerpts',false)))
      :h('section',{'data-tour':'memory'},h('h2',null,off?'Planners read no excerpts':'Planners read '+plural(list.length,'excerpt')),
        h('small',null,[off?'':'They follow your notes by themselves.',p.decided&&'Decided '+stamp(p.decided)+'.',checked].filter(Boolean).join(' ')),
        row(off?draft&&use('Use excerpts',true,'primary'):use('Use no excerpts',false),btn('Check for changes',()=>act('refresh')))),
      list.length?h('section',null,h('h2',null,off?'Found in your project, not in use':'The excerpts',h('span',{className:'count'},list.length)),...list.map(x=>h(Excerpt,{key:x.path,p,x,open:ask&&!p.memoryError}))):h('section',null,empty('No notes found. A README.md, an AGENTS.md or a docs folder in your project is read here.')),
      h(OwnerNotes,{key:'notes',p,act}),
      h('section',null,h('h2',null,'Latest results'),h('aside',null,'The end of the last three accepted reports is sent as well.'),done.length?done.map(o=>h('div',{key:o.id,className:'line'},h('div',null,h('strong',null,named(o)),h('small',null,o.acceptedAt?'Accepted '+stamp(o.acceptedAt):'Accepted')),btn('Open',()=>show(o.id)))):empty('Nothing was accepted yet.')))
  }
  // The settings of one project, with the same menu as the settings of the board. openPart: shows a certain part, also from elsewhere.
  const ownParts=[['work','How work runs','timeline'],['alone','Unattended work','machines'],['roles','Roles','agents'],['general','General','project']]
  let jumps=0
  const openPart=k=>{jumps++;if(k==='work')kept.delete('project part');else kept.set('project part',{v:k,base:JSON.stringify('work')})}
  const syncState=p=>!p.sync?'Local only':!p.sync.known?'Not published':p.sync.problem?'Not in sync':p.push?'Pushing':p.sync.behind?p.sync.behind+' to pull':p.sync.ahead?p.sync.ahead+' to push':p.autosync===false?'Manual':'In sync'
  function ProjectSettings({p,db,act,library}){
    const [part,choose]=K('project part','work'),[typed,type]=S(''),[key,rename]=K(`project ${p.id} key`,p.key||''),on=alone.filter(([k])=>automatic(p,k)).length,sync=p.sync
    const side={alone:h('span',{className:'count'+(p.pilot?' warn':'')},on===alone.length?'All':on?`${on} of ${alone.length}`:'Off'),roles:h('span',{className:'count'},library.length),general:sync?.problem&&p.autosync!==false&&h('span',{className:'dot',style:{'--tone':'#db982f'},title:'Not in sync'})}
    return h('div',{className:'settings own'},h('div',{className:'parts',role:'tablist','aria-label':'Project settings'},...ownParts.map(([k,name,icon])=>h('button',{key:k,role:'tab','aria-selected':k===part,'data-tour':k==='alone'?'auto':undefined,className:k===part?'on':'',onClick:()=>choose(k)},name,navIcon(icon),side[k]))),
      h('div',{key:part,className:'part'},
        part==='work'&&themed('Plans',h('div',{className:'autos'},flip('fast','Split for speed','Planners split milestones into many small objectives that run at the same time, and keep the longest chain short. Every objective is still reviewed. QA and the full test suite come only at checkpoints: where large parts come together, and at the end. A single objective also becomes a milestone if its parts can be done side by side, not only if it is far too big.',!!p.fast,()=>act('fast',{on:!p.fast})),
          p.fast&&h('div',{key:'most',className:'under'},h('strong',null,'Most objectives in a plan'),h(NumberField,{key:'most'+(p.most??25),label:'Most objectives in a plan',value:p.most??25,min:2,max:100,save:most=>act('fast',{on:true,most})}),h('small',null,(n=>`You allow ${n} session${n>1?'s':''} at once${db.machines?.length?' on all computers together':''}. More objectives than that wait for their turn.`)((db.limit||2)+(db.machines||[]).reduce((n,m)=>n+(m.off?0:m.limit||0),0))))),
          h('small',null,'It counts for new plans. A milestone is finished earlier, but your quota is used up faster too, and some faults show only at a checkpoint.')),
        part==='work'&&themed('Reviews',h('div',{className:'autos'},flip('selfcheck','Check own work first','Before a review or test, the session that did the work goes through what counts as done once more, looks for what its change could break, and fixes what it finds. This takes a few more steps, but it can save a whole round.',p.selfcheck!==false,()=>act('selfcheck',{on:p.selfcheck===false})),flip('pairs','Review while building','The reviewer checks finished parts while the work goes on, in its own copy of the code, and what it finds goes straight to the session that builds. The planner chooses the parts from what counts as done, and you can change them. The final review, QA and the merge stay as they are. It counts for new plans.',!!p.pairs,()=>act('pairs',{on:!p.pairs})))),
        part==='work'&&themed('Tests',db.machines?.length>0||p.together?h('div',{className:'autos'},flip('together','Test at the same time','Tests of the same version on different computers start together. The next step, also a fix, begins only when all have reported, and gets every report. If one finds a fault, all of them test again after the fix.',!!p.together,()=>act('together',{on:!p.together}))):h('small',null,'With a second computer on the Machines page, tests on both can run at the same time.'),
          (db.machines?.length>0||p.together)&&h('small',null,'New plans put such tests together by themselves. For work that is planned already, choose it on a test that has not started. These tests only report: what they change in the project is put aside and does not become part of the work.')),
        part==='alone'&&themed('Unattended work',p.pilot&&h('p',{role:'status',className:'warn'},p.pilot),h(Automations,{p,act})),
        part==='alone'&&themed('What starts by itself, and when',h('ul',null,...['You choose for each plan whether its work starts at once or later.','The oldest item goes first, unless you choose Do this next on another one.','Items on hold are skipped, and so are items whose prerequisite is not merged yet.','Work that waits for a model’s quota takes no place, so items that can start on another model go on.','Nothing new starts while three wait for you. Blocked work and questions always stay yours.'].map((x,i)=>h('li',{key:i},x)))),
        part==='roles'&&themed('Role library',h('small',null,'The roles that planners can choose from in this project. You change them on the page Teams.'),...library.map(x=>h('details',{key:x.name},h('summary',null,x.name,h('span',{className:'count'},x.roles.length),x.project?h('small',null,'only this project'):''),...x.roles.map((r,i)=>h('div',{key:i,className:'line'},h('div',null,h('strong',null,r.role),h('small',null,r.mandate),using(r)))))),!library.length&&empty('Create a role or team in Teams.')),
        part==='general'&&[themed('Repository',setting('Main branch',h(MainBranch,{key:p.id,p,act}),'New work starts from this branch, and accepted work is merged into it, also while another one is open in your project folder. Your open files then stay as they are. Work that has begun still goes to the branch it came from.'),
          setting('Sync with the remote',h('div',{className:'row'},h('span',{className:'count'+(sync?.problem?' warn':'')},syncState(p)),sync?.known&&p.autosync!==false&&btn('Sync now',()=>act('sync'))),
            [!sync?(p.trunk?'The branch '+p.trunk:'The branch open in the project folder')+' has no remote, so there is nothing to sync.':!sync.known?`This branch is not on ${sync.remote} yet. Push it once yourself, then Workstreams keeps it in sync.`:`${sync.branch} → ${sync.remote}/${sync.to} · ${sync.url}`,sync?.at&&' · Last synced '+stamp(sync.at)]),
            sync?.problem&&h('p',{role:'alert'},sync.problem),
            sync?.known&&h('div',{className:'autos'},flip('autosync','Sync by itself','Pulls before new work starts and before a merge into your project, and pushes after that merge. Your uncommitted edits are left alone, and nothing is ever force-pushed. Branches of objectives stay on this computer.',p.autosync!==false,()=>act('autosync',{on:p.autosync===false})))),
          themed('Project',setting('Acronym',h('div',{className:'row acro'},input('2–6 letters or digits',key,v=>rename(v.toUpperCase())),h('button',{disabled:key.trim()===p.key||!/^[A-Z][A-Z0-9]{1,5}$/.test(key.trim()),onClick:()=>act('key',{key})},'Save acronym')),`New objectives are numbered ${p.key}-1, ${p.key}-2 and so on. Sessions, worktree folders and branches use the same ID. IDs already given out do not change.`),
          setting('Remove this project',h('div',{className:'row sure'},input('Type '+p.name+' to confirm',typed,type),h('button',{className:'danger',disabled:typed!==p.name,onClick:()=>act('removeProject',{confirm:typed})},'Remove project')),'Deletes its objectives, reports, notes and project teams from Workstreams, and its worktrees including Git-ignored files. Your project folder and Git branches stay. DSH sessions are archived, not deleted. Stops if a worktree has changes that are not committed.',undefined,true))]))
  }
  function Project({p,db,models,run,target,show,create}){
    const at=`project ${p.id} `,[goal,set]=K('new goal',''),[planner,choose]=remembered(models,firstPlanner(p,db.projects),at+'planner'),[wait,depend]=K(at+'after',''),[files,give]=K('new files',[]),[milestone,setKind]=K('new kind',false),forWhole=K(at+'checker milestone'),forOne=K(at+'checker objective'),[vetted,pickVetter]=milestone?forWhole:forOne,vetter=vetted!==undefined?vetted:db.checker??(milestone&&p.checker||null)
    const after=needs(p,{after:wait}).map(x=>x.id),branches=useBranches(p),[from,startFrom]=K('from '+p.id,''),[toPark,askPark]=S(false)
    const o=p.objectives.find(x=>x.id===target)
    const act=(op,data)=>run(op,{project:p.id,id:o?.id,...data})
    const {tone}=identity(p.name),library=available(db,p)
    const freely=!!p.auto?.plans,flows=freely&&p.auto.start
    // Where you are and the way back. The last one is this page.
    const crumbs=(...path)=>h('nav',{className:'crumbs','aria-label':'Path'},h('button',{onClick:()=>show('')},'← '+p.name),...path.map(([label,id])=>h('span',{key:label},h('i',{'aria-hidden':true},'/'),id?h('button',{onClick:()=>show(id)},label):h('b',{'aria-current':'page'},label))))
    const page=(name,...body)=>h('div',{className:'desk solo',style:{'--tone':tone},'data-keep':name},h('div',{className:'task'},...body))
    if(o){
      const up=p.objectives.find(x=>x.id===o.parent)
      return page(o.id,crumbs(...(up?[[named(up,80),up.id]]:[]),[o.key||title(o)]),h(Objective,{key:o.id,show,projects:db.projects,rounds:db.rounds??2,most:db.limit||2,combine:p.autoresolve!==false,o,p,act,models,presets:library,prompts:prompted.filter(x=>o.live&&(o.lives??[o.live]).some(y=>y.sid===x.sid))}))
    }
    // After a plan is requested the new item is opened, so its progress is in view.
    const made=v=>show(v.projects?.find(x=>x.id===p.id)?.objectives.find(x=>!x.parent&&!p.objectives.some(y=>y.id===x.id))?.id||'')
    if(target==='new')return page('new',crumbs(['New objective or milestone']),h('section',{className:'maker','data-tour':'compose'},h('h2',null,'What do you want to get done?'),
      db.projects.length>1&&h('label',{className:'where'},'Project',h('select',{'aria-label':'Project for the new work',value:p.id,onChange:e=>create(e.target.value)},...db.projects.map(x=>h('option',{key:x.id,value:x.id},x.name)))),
      h('div',{className:'kinds'},...[[false,'Objective','One job for one team, in one worktree.'],[true,'Milestone','A bigger goal. It is split into objectives that run in parallel.']].map(([k,name,help])=>h('button',{key:name,className:k===milestone?'on':'','aria-pressed':k===milestone,onClick:()=>setKind(k)},h('strong',null,name),h('small',null,help)))),
      h(Files,{list:files,set:give,box:input(milestone?'What should the milestone deliver? List its requirements.':'What should change? Describe the result you want.',goal,set,true)}),goal.length>8000&&h('small',{className:'length'+(goal.length>textLimit?' over':'')},goal.length>textLimit?`${goal.length.toLocaleString('en')} characters. The limit is 50,000.`:`${goal.length.toLocaleString('en')} characters. The planner gets all of it as a text file, and tells each ${milestone?'objective':'step'} what it needs from it.`),
      p.objectives.length>0&&h(Waits,{p,ids:after,set:depend}),
      p.rest&&h('aside',{key:'rest'},'This project is paused. What you ask for here starts when you resume it.'),
      p.fast&&h('aside',{key:'fast'},milestone?'This project splits for speed: many small objectives side by side, with QA only at checkpoints. ':'This project splits for speed: the planner leaves QA out if the change is small. A reviewer always checks it. ',btn('Change',()=>{openPart('work');show('settings')})),
      branchPicker('Start from the latest project version',branches,from,startFrom),from&&h('aside',null,'Gets its own copy of this branch, so the branch itself stays as it is. The latest project version is merged in before work starts. If that conflicts, you are asked first.'),
      h('div',{className:'ways'},
        !after.length&&h('div',null,h('h3',null,'Plan it now'),h('aside',null,pending(p)?'The project memory waits for you first. It is what the planner reads about your project.':'A model reads your project and proposes a plan. '+(freely?'It is approved by itself, as set under Unattended work, unless it adds a new role or uses one with full access.':'You approve it before any work starts.')+' The plan is based on your latest commit, without uncommitted edits.'),
          pending(p)?btn('Open project memory',()=>show('memory')):h('div',null,planWith(models,planner,choose,vetter,pickVetter),row(btn('Request plan',async()=>{const v=await act('plan',{goal,files,selection:planner,checker:vetter,milestone,branch:from});if(v){set('');give([]);startFrom('');choose(undefined);if(milestone||db.checker)pickVetter(undefined);made(v)}},'primary')))),
        h('div',null,h('h3',null,'Keep it for later'),h('aside',null,after.length?'It waits in the backlog until its prerequisites are done.':flows?'Goes to the backlog and starts by itself when it is its turn, as set under Unattended work.':'Goes to the backlog. No model is used.'),btn('Save to backlog',async()=>{if(await act('backlog',{goal,files,after,milestone,branch:from})){set('');give([]);depend('');startFrom('');show('')}})))))
    // Pausing one project. Its button is in the head of the page, and what it does is said below that.
    const park=(on,now)=>{askPark(false);act('park',{on,now})}
    const halt1=()=>{
      const on=p.rest,mine=p.objectives.flatMap(livesOf).filter(x=>!x.dry),still=quiet(p)?[]:mine.filter(x=>!x.live.rested)
      if(on)return h('div',{key:'park',className:'line attention halt rest',role:'status'},h('div',null,h('strong',null,'⏸ '+(!still.length?'This project is paused':on.now?'Stopping this project…':'This project pauses after the current steps')),
        h('small',null,!still.length?'Nothing in it starts. It is only shown here, under Projects, until you resume it. Then everything goes on where it was. Objectives and milestones that you had paused one by one stay paused.':`${plural(still.length,'session')} ${still.length===1?'is':'are'} still working. Nothing new starts.`)),
        row(!on.now&&still.length>0&&btn('Stop now',()=>park(true,true)),btn('Resume project',()=>park(false),'primary')))
      if(!toPark)return null
      return h('section',{key:'park',className:'restAsk'},h('div',{className:'heading sorted'},h('h2',null,'Pause '+p.name),btn('Close',()=>askPark(false))),
        h('div',{className:'restWays'},h('div',null,h('button',{className:'primary',onClick:()=>park(true,true)},'Stop now'),h('small',null,'Sessions, tests and other commands of this project stop within seconds. Each session goes on later where it was; a test that was running starts again.')),
          h('div',null,h('button',{onClick:()=>park(true,false)},'After the current steps'),h('small',null,'Nothing is interrupted. Sessions finish their step, and nothing new starts.'))),
        h('small',null,'Its places and its share of the quota go to your other projects. It is only shown here, under Projects, until you resume it.'))
    }
    // What needs the owner comes first, accepted work is folded. Every list is in the order of the board.
    const top=p.objectives.filter(x=>orphan(p,x))
    const lots=[2,1,4,0,3].map(i=>[i,top.filter(x=>place(p,x)===i).map(o=>({p,o})).sort(inTurn(i)).map(x=>x.o)]).filter(([,list])=>list.length)
    const inside=['memory','settings'].includes(target)?target:'',lines=(id,list)=>h(Rolls,{key:id,id,items:list.map(x=>({key:x.id,x})),draw:({x})=>piece(p,x,show),size:48})
    // The backlog in the same parts as on the board. One part alone needs no name.
    const parted1=(list,lane,shelves)=>{const lots=onShelves(list.map(o=>({p,o})),shelves);return db.shelves===false||lots.filter(x=>x.length).length<2?[lines(p.id+lane,list)]:lots.flatMap((l,i)=>l.length?[h('details',{key:shelves[i][0],className:'shelf'+(i||lane?'':' mend'),open:true},h('summary',null,shelves[i][0],h('span',{className:'count'},l.length)),lines(p.id+lane+' '+i,l.map(x=>x.o)))]:[])}
    return page('project',h('div',{className:'hero'},h('div',{className:'cover'},scene(identity(p.name)),h('h2',null,p.name,tag(p,p.key)),h('small',{title:p.cwd},p.cwd)),
        h('div',{className:'foot'},...[[top.filter(x=>x.milestone).length,'Milestones'],[p.objectives.filter(x=>!x.milestone).length,'Objectives'],[atIt(p.objectives),'Live sessions']].map(([n,label])=>h('span',{key:label},h('b',null,n),label)),h('span',{className:'doing'},!p.rest&&btn('⏸ Pause project',()=>askPark(!toPark)),creator(()=>create())))),
      halt1(),
      h('div',{className:'views',role:'tablist'},...[['','Work'],['memory','Project memory'],['settings','Project settings']].map(([k,name])=>h('button',{key:k,role:'tab','aria-selected':k===inside,className:k===inside?'on':'',onClick:()=>show(k)},name,k==='memory'&&pending(p)&&h('span',{className:'count warn'},'1')))),
      inside==='memory'?h('div',{key:'memory',className:'panel'},h(Memory,{p,act,show})):inside?h('div',{key:'settings'+jumps,className:'panel'},h(ProjectSettings,{p,db,act,library})):h('div',{key:'work',className:'panel'},
        pending(p)&&h('div',{className:'line attention'},h('div',null,p.memoryError?'The project folder cannot be read':'Check what the planner may read',h('small',null,p.memoryError?'Nothing can be planned until it can.':'Planning waits until you have decided. You decide this once.')),btn('Open project memory',()=>show('memory'))),
        p.pilot&&h('div',{className:'line attention halt',role:'status'},h('div',null,h('strong',null,'⚠ No new work starts by itself'),h('small',null,p.pilot)),btn('Unattended work',()=>{openPart('alone');show('settings')})),
        ...lots.map(([i,list])=>h('details',{key:i,className:'lot',open:i!==3||lots.length===1,style:{'--tone':colors[i]}},h('summary',null,h('span',{className:'dot'}),laneNames[i],h('span',{className:'count'},list.length)),...(i%4===0?parted1(list,i,i?todos:backlogs):[lines(p.id+i,list)]))),
        !top.length&&h('div',{className:'first'},h('h2',null,'Nothing here yet'),h('p',null,'Press New objective or milestone and describe what you want.'+(freely?'':' Nothing starts before you approve a plan.')))))
  }
  // Pausing everything, for when the PC is needed for something else.
  function Rest({db,run,open,show}){
    const [hours,wait]=S('0'),on=db.rest,busy=db.projects.flatMap(p=>p.objectives).flatMap(livesOf).filter(o=>!o.dry),still=busy.filter(o=>!(o.lives?o.live:o.runs.at(-1))?.rested),go=(now,more={})=>{show(false);run('rest',{on:true,now,...(Number(hours)?{hours:Number(hours)}:{}),...more})}
    const when=on?.until&&new Date(on.until),back=when?` It goes on by itself ${when.toDateString()===new Date().toDateString()?'':when.toLocaleDateString([],{weekday:'long'})+' '}at ${when.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}.`:''
    if(on)return h('div',{className:'line attention halt rest',role:'status'},h('div',null,h('strong',null,'⏸ '+(on.now?still.length?'Stopping all work…':'All work is paused':still.length?'All work pauses after the current steps':'All work is paused')),
      h('small',null,(on.now?busy.length?`${plural(busy.length,'session')} ${busy.length===1?'keeps its place and goes':'keep their places and go'} on where ${busy.length===1?'it was':'they were'}.`:'No session was running.':still.length?`${plural(still.length,'session')} ${still.length===1?'is':'are'} still working. Nothing new starts.`:'Nothing new starts.')+back)),
      row(!on.now&&still.length>0&&btn('Stop now',()=>run('rest',{on:true,now:true,keep:true})),btn('Resume all work',()=>run('rest',{on:false}),'primary')))
    if(!open)return null
    return h('section',{className:'restAsk'},h('div',{className:'heading sorted'},h('h2',null,'Pause all work'),btn('Close',()=>show(false))),
      h('div',{className:'restWays'},h('div',null,h('button',{className:'primary',onClick:()=>go(true)},'Stop now'),h('small',null,'Frees the PC within seconds. Sessions, tests and other commands stop. Each session goes on later where it was; a test that was running starts again.')),
        h('div',null,h('button',{onClick:()=>go(false)},'After the current steps'),h('small',null,'Nothing is interrupted. Sessions finish their step, which can take a while, and nothing new starts.'))),
      h('label',{className:'restWhen'},'Goes on',select('Goes on',[['0','when I resume it'],...[1,2,4,8].map(n=>[String(n),n===1?'in 1 hour':`in ${n} hours`])],hours,wait)),
      h('small',null,'This is about the work of Workstreams. Other sessions in DSH are not touched.'))
  }
  let t
  // Discord messages. The token goes to DSH's credential store and never comes back here.
  const zones=typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('timeZone'):[],here=Intl.DateTimeFormat().resolvedOptions().timeZone
  // The daily report has its own channel and works without the others.
  function Daily({s,call,working,pickChannel}){
    const r=s.report||{},[time,type]=S(r.time||'09:00'),zone=r.zone||here,all=[...new Set([zone,here,'UTC',...zones])],save=v=>call('discordReport',{time:r.time||time,zone,...v})
    return themed('Daily report',setting('One message a day',h('div',{className:'digest'},pickChannel('Channel',r.channel,v=>save({channel:v})),
      r.channel&&h('div',{className:'chan'},h('span',null,'Every day at'),h('div',{className:'row'},h('input',{type:'time','aria-label':'Time of the daily report',value:time,disabled:working,onChange:e=>type(e.target.value),onKeyDown:e=>{if(e.key==='Enter')e.target.blur()},onBlur:()=>{if(!time)type(r.time);else if(time!==r.time)save({time})}}),
        h('select',{'aria-label':'Time zone',value:zone,disabled:working,onChange:e=>save({zone:e.target.value})},all.map(z=>h('option',{key:z,value:z},z.replaceAll('_',' ')))))),
      r.channel&&h('div',{className:'row'},h('button',{disabled:working,onClick:()=>call('discordReportNow',{},'Report sent')},'Send one now'),r.next&&h('small',null,'Next: '+new Date(r.next).toLocaleString('en-GB',{timeZone:zone,weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})))),
      r.channel?'What was finished since the last report, where the time went (work, tests, waiting), what it cost at API list prices, what waits for you and what quota is left. Send one now covers the last 24 hours and can take a few minutes the first time; the daily one still comes.':'One message a day with finished milestones, objectives and steps, their cost, and what waits for you. Choose a channel to turn it on.',undefined,true))
  }
  function Discord({db}){
    const [s,load]=S(kept.get('discord')??null),store=v=>{kept.set('discord',v);load(v)},[token,type]=S(''),[note,say]=S(''),[working,lock]=S(false),[who,seek]=S('')
    const call=async(op,data,done)=>{lock(true);say('');try{store(await post(op,data));if(done)say(done);return true}catch(e){say(e.message)}finally{lock(false)}}
    E(()=>{post('discord').then(store).catch(e=>say(e.message))},[])
    const link=(href,label)=>h('a',{href,target:'_blank',rel:'noreferrer'},label),list=s?.channels.map(c=>[c.id,c.name])??[]
    const pickChannel=(label,value,set)=>h('label',{key:label,className:'chan'},label,select('Choose a channel',value&&!list.some(([id])=>id===value)?[...list,[value,'Unavailable channel']]:list,value,set))
    const extra=(note||s?.problem)&&h('div',{role:'status'},note||s.problem)
    if(!s)return themed('Bot',h('small',null,note||'Loading…'))
    if(!s.token)return themed('Bot',setting('Connect your bot',h('div',null,h('input',{type:'password',autoComplete:'off',placeholder:'Bot token','aria-label':'Bot token',value:token,onChange:e=>type(e.target.value)}),
      h('button',{className:'primary',disabled:working||!token.trim(),onClick:async()=>{if(await call('discordToken',{token}))type('')}},'Connect bot'),extra),
      h('span',null,'Create an application in the ',link('https://discord.com/developers/applications','Discord developer portal'),', open its Bot page, choose Reset Token and paste the token here. DSH keeps it with your other keys. It then tells you here when you are needed, and can post a daily report.'),undefined,true))
    return [themed('Bot',setting(s.bot||'Bot',h('div',null,row(s.invite&&link(s.invite,'Add to a server'),h('button',{disabled:working,onClick:()=>call('discord')},'Refresh channels'),h('button',{disabled:working,onClick:()=>call('discordRemove')},'Disconnect'),s.attention&&h('button',{disabled:working,onClick:()=>call('discordTest',{},'Test message sent')},'Send test message')),
        !list.length&&!s.problem&&h('small',null,'The bot is not in a server yet. Add it, then refresh.'),extra),'The bot ignores everything except replies to it and messages that mention it.',undefined,true)),
      list.length>0&&themed('Channels',setting('When you are needed',pickChannel('Channel',s.attention,v=>call('discordChannels',{attention:v})),'A plan is ready, something is blocked, a session waits for your answer or for quota, work is ready to accept, or a project cannot sync with its remote (a lost connection after 15 minutes). Everybody in the channel can read what is posted there. How much that is, you choose below.',undefined,true),
        s.attention&&h('div',{key:'hush'},setting('What the channel shows',select('The reason, without commands and files',[['all','Only the ID and what it is about'],['off','Everything']],s.hush==='details'?'':s.hush,v=>call('discordChannels',{hush:v||'details'}),'What the channel shows'),s.hush==='all'?'For example "WEB-12 · Plan ready to approve". Whoever may reply presses Show it to me and gets the rest in a message that nobody else sees.':s.hush==='off'?'Everybody in the channel can read commands, plans and files too.':'Everybody can read what is asked and why. Commands, code, what a plan holds and files are left out. Whoever may reply presses a button for them and gets them in a message that nobody else sees. Approving and allowing is only possible there.'),h('small',null,'What somebody writes in the channel as a reply stays visible, and so do messages that are there already. The daily report and a progress channel of its own are not changed.'),s.hush!=='off'&&!s.people.some(x=>x.reply)&&h('small',{className:'warn'},'Nobody may reply yet, so nobody gets the button. Turn on May reply below, or show everything if only people you trust can read the channel.')),
        s.attention&&setting('Progress (optional)',h('div',null,pickChannel('All projects',s.progress,v=>call('discordChannels',{progress:v})),...db.projects.map(p=>pickChannel(p.name,s.projects[p.id]||'',v=>call('discordChannels',{project:p.id,channel:v})))),'Posts when an objective is merged or a milestone is accepted. A project without a channel of its own uses the one for all, and without that the channel above.',undefined,true)),
      list.length>0&&s.attention&&themed('People',setting('Who is tagged and may answer',h('div',{className:'people'},
          ...s.people.map(x=>h('div',{key:x.id,className:'row'},h('span',null,x.name),
            h('label',null,h('input',{type:'checkbox',disabled:working,checked:x.tag,onChange:e=>call('discordPerson',{id:x.id,tag:e.target.checked})}),'Tag when needed'),
            h('label',null,h('input',{type:'checkbox',disabled:working,checked:x.reply,onChange:e=>call('discordPerson',{id:x.id,reply:e.target.checked})}),'May reply'),
            x.reply&&h('label',{title:'Allow commands, approve plans and teams, accept and merge results.'},h('input',{type:'checkbox',disabled:working,checked:!!x.decide,onChange:e=>call('discordPerson',{id:x.id,decide:e.target.checked})}),'May approve'),
            h('button',{disabled:working,'aria-label':'Remove '+x.name,onClick:()=>call('discordPerson',{id:x.id,remove:true})},'Remove'))),
          s.owner&&!s.people.some(x=>x.id===s.owner.id)&&h('div',{className:'row'},h('button',{disabled:working,onClick:()=>call('discordPerson',s.owner)},'Add '+s.owner.name)),
          h('div',{className:'path'},input('Find by name',who,seek),h('button',{disabled:working||!who.trim(),onClick:()=>call('discordFind',{query:who})},'Search')),
          s.found?.filter(x=>!s.people.some(y=>y.id===x.id)).map(x=>h('div',{key:x.id,className:'row'},h('span',null,x.name+' (@'+x.user+')'),h('button',{disabled:working,onClick:()=>call('discordPerson',{id:x.id,name:x.name})},'Add')))),
      'People marked May reply get buttons under the messages: answer a question, ask for changes or continue. Replies work too, also with status and pause. People marked May approve can also allow a command, approve a plan or a team, and accept and merge results. If you mark somebody, the messages also hold what is decided on: the command, the plan or the last report, as a file when it is long. Deleting, choosing another team and merging changed hook scripts stay here.',undefined,true)),list.length>0&&h(Daily,{key:'daily',s,call,working,pickChannel})]
  }
  // Saves on Enter or when the field loses focus, so typing 12 never saves 1 first.
  function NumberField({label,value,min,max,unit,save}){
    const [draft,set]=S(String(value)),n=Number(draft),bad=!draft.trim()||!Number.isInteger(n)||n<min||n>max
    return h('div',{className:'numberField'},h('input',{type:'number',min,max,step:1,'aria-label':label,'aria-invalid':bad,value:draft,onChange:e=>set(e.target.value),onKeyDown:e=>{if(e.key==='Enter')e.target.blur()},onBlur:()=>{if(!bad&&n!==value)save(n)}}),unit&&h('span',null,unit),bad&&h('small',{className:'warn'},`Enter a whole number from ${min} to ${max}.`))
  }
  // What each model delivers as a reviewer, so that they can be compared. Research before any work exists is not a review.
  function Reviews({db}){
    const list=new Map(),reviewed=(o,r)=>!planned(o,r)&&r.endedAt&&!r.void&&r.reply&&(r.target||['check','test'].includes(workOf(o.items[r.index]))&&o.items[r.index].role===r.role&&(o.branch||o.items.slice(0,r.index).some(x=>workOf(x)==='make')))
    for(const p of db.projects)for(const o of p.objectives)for(const r of o.runs)if(reviewed(o,r)){
      const key=withEffort(r.selection),x=list.get(key)??{n:0,form:0,back:0,must:0,other:0,tests:0,over:0,time:0,quota:0,read:0}
      const must=r.review?.findings.filter(f=>f.severity==='must').length||0
      x.n++;x.time+=r.endedAt-r.at-dryFor(r,r.endedAt);if(must||/(^|\n)\W*CHANGES_NEEDED\W*$/.test(r.reply))x.back++;if(r.overruled)x.over++
      if(r.review){x.form++;x.must+=must;x.other+=r.review.findings.length-must;x.tests+=r.review.tests.length}
      if(r.quota?.length>1&&r.quota.every(q=>q!=null)&&r.quota[0]>=r.quota[1]){x.read++;x.quota+=r.quota[0]-r.quota[1]}
      list.set(key,x)
    }
    const each=(a,n,digits=1)=>n?(a/n).toFixed(digits):'–',per=(a,n)=>n?a/n:0,big=f=>Math.max(...[...list.values()].filter(x=>x.n>4||list.size<2).map(f),1e-9),head=['Reviews','Sent back','To fix, each','Optional, each','Tests, each','Overruled','Minutes','Quota']
    return card('Reviewers compared',!list.size?empty('No finished reviews yet.'):h('div',{className:'spend'},h('table',null,h('thead',null,h('tr',null,h('th',{scope:'col'},'Model'),...head.map(x=>h('th',{key:x,scope:'col'},x)))),
      h('tbody',null,...[...list].sort((a,b)=>b[1].n-a[1].n).map(([key,x])=>h('tr',{key,className:x.n<5?'few':''},h('th',{scope:'row'},dab(brand(key)),key,x.form<x.n&&h('small',null,`${x.form} in the fixed form`)),...[[x.n,y=>y.n,colors[0]],[`${x.back} (${Math.round(x.back/x.n*100)}%)`,y=>y.back/y.n,hue.back,1],[each(x.must,x.form),y=>per(y.must,y.form),hue.bad],[each(x.other,x.form),y=>per(y.other,y.form),colors[0]],[each(x.tests,x.form),y=>per(y.tests,y.form),hue.good],[x.over,y=>y.over,kinds.plan[1]],[Math.round(x.time/x.n/60000),y=>y.time/y.n,hue.now],[x.read?'≈'+each(x.quota,x.read)+'%':'–',y=>per(y.quota,y.read),hue.now]].map(([v,f,tone,max],i)=>h('td',{key:i},level(Math.min(f(x),max??big(f)),max??big(f),tone,v)))))))),
      h('aside',null,'Averages per review. Longer bars mean more, not better. Pale rows have fewer than five reviews. Findings and tests count only reviews in the fixed form. Overruled: you went on despite the findings. Quota includes other sessions that ran on the same subscription at the time, so compare it only roughly.'))
  }
  const plans={openai:'ChatGPT',anthropic:'Claude'}
  const accountOf=x=>x==='codex-runtime'?'openai':x,freeOf=(db,id)=>db.floors?.[id]??5,onQuota=(db,id)=>db.projects.flatMap(p=>p.objectives).flatMap(livesOf).filter(o=>!o.dry&&accountOf(o.live.selection.provider)===id).length
  // One card per subscription: what is left, and when work may start on it. That is what stays free, what is kept for reviews, how fast it may be used, and which projects may use it. paces: from the engine, see pace.js there.
  const ways=[['off','Off'],['steady','Continuous'],['budget','Budget']],often=[[1,'Every hour'],[2,'Every 2 hours'],[3,'Every 3 hours'],[4,'Every 4 hours'],[6,'Every 6 hours'],[8,'Every 8 hours'],[12,'Every 12 hours'],[24,'Every day']],cash=n=>n>=.005?money(n):'$0'
  function Clock({label,value,save}){
    const [draft,set]=S(value);return h('input',{type:'time','aria-label':label,value:draft,onChange:e=>set(e.target.value),onKeyDown:e=>{if(e.key==='Enter')e.target.blur()},onBlur:()=>{if(!draft)set(value);else if(draft!==value)save(draft)}})
  }
  // How many more steps of a role fit into each subscription, per model. Roles are rows, so one role can be compared across subscriptions.
  // Prices come from the session logs, which are read first after a start. Until then nothing is known, which is not the same as nothing used.
  const counting=paces=>!paces||paces.some(v=>!v.read&&!v.gone),reading1='Being worked out from your session logs. The numbers appear by themselves.'
  function Fits({db,paces,plan,all,show}){
    const cols=new Map(),rows=new Map()
    for(const v of paces||[])if(v.price&&v.left!==undefined)for(const s of v.steps||[]){
      const c=[v.id,s.model,s.effort].join('|'),k=s.role.toLowerCase();if(!cols.has(c))cols.set(c,{v,s,n:0});cols.get(c).n+=s.n
      const row=rows.get(k)??{role:s.role,kind:s.kind,n:0,most:0,cells:{}};if(s.n>row.most){row.most=s.n;row.kind=s.kind;row.role=s.role};row.n+=s.n;row.cells[c]=s;rows.set(k,row)
    }
    if(!rows.size)return db.metered&&counting(paces)?h('section',{className:'pace1 wide fitting'},h('div',{className:'top'},h('h2',null,'What still fits')),h('p',{role:'status'},reading1)):null
    const ids=paces.map(v=>v.id),list=[...rows.values()].sort((a,b)=>b.n-a.n),few=list.filter(r=>r.most<5),shown=all?list:list.filter(r=>r.most>=5),heads=[...cols].filter(([c])=>shown.some(r=>r.cells[c])).sort(([,a],[,b])=>ids.indexOf(a.v.id)-ids.indexOf(b.v.id)||b.n-a.n)
    const cell=([c,{v}],row)=>{
      const s=row.cells[c];if(!s)return h('td',{key:c,className:'none'},'–')
      // Reviews may use what is kept for them
      const each=s.avg/v.price,free=freeOf(db,v.id),floor=s.kind==='review'?free:Math.max(free,db.reserves?.[v.id]||0,db.reserves?.[v.id+'/'+s.model]||0),rest=(v.line===undefined?v.left:v.line+v.spare)-floor,n=Math.max(0,Math.floor(rest/each)),odd=s.avg>s.mid*2
      return h('td',{key:c,className:s.n<5?'few':'',title:`Last ${s.n} steps: ${cash(s.avg)} on average, half of them below ${cash(s.mid)}, the dearest ${cash(s.max)}`},h('strong',{className:n?'':'low'},n>=1000?'over 1,000':n>=100?'≈ '+Math.round(n/10)*10:n||'None'),h('small',null,cash(s.avg)+' · '+(each<.01?'<0.01':each.toFixed(each<1?2:1))+'%'),odd&&h('small',null,'usually '+cash(s.mid)))
    }
    return h('section',{className:'pace1 wide fitting'},h('div',{className:'top'},h('h2',null,'What still fits'),h('small',null,'More steps until your limits, with the average cost of one step')),
      h('div',{className:'spend'},h('table',null,h('thead',null,h('tr',null,h('th',{scope:'col'},'Role'),...heads.map(([c,{v,s}])=>h('th',{key:c,scope:'col'},dab(brand(v.id+' '+s.model)),withEffort({model:s.model,reasoningEffort:s.effort}),h('small',null,(plan.get(v.id)||v.id)+', '+v.left+'% left'))))),
        h('tbody',null,...['plan','edit','review'].filter(k=>shown.some(r=>r.kind===k)).flatMap(k=>[h('tr',{key:k,className:'kindRow'},h('th',{scope:'colgroup',colSpan:heads.length+1},dab(kinds[k][1]),kinds[k][0])),...shown.filter(r=>r.kind===k).map(r=>h('tr',{key:r.role},h('th',{scope:'row'},r.role),...heads.map(x=>cell(x,r))))])))),
      few.length>0&&h('div',null,btn(all?'Hide roles with few steps':'Show '+plural(few.length,'role')+' with few steps',()=>show(!all))),
      h('small',null,'Each number stands for itself: it is how many fit if only that kind of step ran. Running steps, what is always kept free and what is kept for reviews are already taken off. Averages come from up to 30 steps of the last two weeks.'))
  }
  function Quota({db,models,run,busy}){
    // The engine works these out again and again, so they are asked for while the page is open.
    const [paces,store]=S(kept.get('paces')),load=v=>{kept.set('paces',v);store(v)},key=JSON.stringify([db.pacing,db.shares]),[all,show]=K('all fits',false)
    E(()=>{let live=true,timer;const read=()=>post('paces').then(v=>{if(live&&Array.isArray(v))load(v)},()=>{}).then(()=>{if(live)timer=setTimeout(read,counting(kept.get('paces'))?3000:15000)});read();return()=>{live=false;clearTimeout(timer)}},[key])
    const metered=models.filter(m=>m.left!==null),names=new Map(metered.map(m=>[m.account,m.plan])),each=db.each??1
    // Subscriptions that are nearly empty are listed too.
    if(db.metered)for(const o of db.projects.flatMap(p=>p.objectives))for(const s of [o.live?.selection,o.items[o.index]?.selection,o.planner])if(s&&(!db.providers||db.providers.includes(s.provider))){const id=accountOf(s.provider);if(!names.has(id))names.set(id,plans[id]||id)}
    // Used lately, but not offered now
    if(db.metered&&models.length)for(const r of db.projects.flatMap(p=>p.objectives).flatMap(o=>o.runs))if(r.at>Date.now()-7*day&&(!db.providers||db.providers.includes(r.selection?.provider))){const id=accountOf(r.selection?.provider);if(id&&!names.has(id)&&!models.some(m=>m.account===id))names.set(id,plans[id]||id)}
    // Used through tools instead of models. They have cards of their own.
    const tools=(paces||[]).filter(v=>v.tools)
    for(const k of [db.pacing,db.floors,db.reserves].flatMap(x=>Object.keys(x||{})).map(k=>k.split('/')[0]))if(paces&&!names.has(k)&&!Object.hasOwn(db.uses||{},k))names.set(k,plans[k]||k)
    // Nobody can use these now. What was set for them stays saved. One that a session still runs on stays too.
    for(const v of paces||[])if(v.gone&&!onQuota(db,v.id))names.delete(v.id)
    const now=id=>{const n=onQuota(db,id),free=freeOf(db,id),kept=db.reserves?.[id]||0,more=free?n*each:0,most=Math.max(free,kept)+more,least=free+more;return (n?plural(n,'session')+' running now: ':'Nothing running now: ')+(most>least?`planning and building start above ${most}%, reviews above ${least}%`:`a new session starts above ${least}%`)+'.'}
    const reserve=(key,label)=>h(NumberField,{key:key+(db.reserves?.[key]||0),label:'Keep for reviews: '+label,value:db.reserves?.[key]||0,min:0,max:90,unit:'%',save:n=>run('settings',{reserve:{key,keep:n}})})
    // A lower limit for one model of a subscription
    const single=id=>{
      const own=Object.keys(db.reserves||{}).filter(k=>k.startsWith(id+'/')),more=metered.filter(m=>m.account===id&&!own.includes(id+'/'+m.model)).filter((m,i,l)=>l.findIndex(x=>x.model===m.model)===i)
      return own.length+more.length>0&&h('details',{key:'more',className:'more1',open:own.length>0},h('summary',null,'More'),h('div',{className:'picks'},...own.map(k=>field('Reviews on '+k.slice(id.length+1),reserve(k,k.slice(id.length+1))))),
        more.length>0&&select('Keep more for reviews on one model',more.map(m=>[id+'/'+m.model,m.model]),'',key=>key&&run('settings',{reserve:{key,keep:20}})))
    }
    const when=at=>new Date(at).toLocaleString([],{weekday:'short',hour:'2-digit',minute:'2-digit'}),note={keep:'Where the week should end.',last:'Then the rest may be used up.'},field=(name,...control)=>h('label',{key:name,className:'pick'},h('span',null,name),...control)
    // What is left and where it is heading. With Continuous that is the distance to an even pace, otherwise a forecast.
    const gauge=(id,label,v,c)=>{
      const list=metered.filter(m=>m.account===id),least=freeOf(db,id),keep=db.reserves?.[id]||0,name=h('h2',null,dab(brand(id+' '+label)),label),date=at=>new Date(at).toLocaleString([],{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
      if(!list.length)return h('div',{className:'gauge'},h('div',{className:'top'},name),h('p',{className:'low'},least+'% or less left, or no fresh reading'),h('small',null,'Nothing new starts on it until there is more.'))
      const same=new Map();for(const m of list)same.set(m.left,[...same.get(m.left)||[],m])
      const [[left,main],...other]=[...same].sort((a,b)=>b[1].length-a[1].length),y=main.find(m=>m.pace)?.pace,live=c.mode==='steady'&&v?.line!==undefined&&!v.lifted,young=y&&Date.parse(y.resetsAt)-Date.now()>(parseInt(y.window)-1)*day,own=v?.ahead,x=live?undefined:own?{left:Math.round(own.left),rate:own.rate,early:own.early}:young||!y?undefined:{left:y.left,rate:(left-y.left)/Math.max(.1,(Date.parse(y.resetsAt)-Date.now())/36e5)},low=x&&x.left<c.keep
      const reset=y?.resetsAt??v?.resetsAt,room=low&&Date.parse(reset)-(left-c.keep)/x.rate*36e5,out=x&&Date.now()+left/x.rate*36e5
      const facts=[live&&['Even pace now',Math.round(v.line)+'%'],keep>least&&['Kept for reviews',keep+'%'],least>0&&['Always kept free',least+'%'],reset&&['Resets',date(Date.parse(reset))],Number.isFinite(main[0].age)&&['Last read',main[0].age<1?'just now':main[0].age+' min ago'],v?.perHour>0&&['Used in the last day',v.perHour.toFixed(1)+'% an hour'],low&&left>c.keep&&['Back above '+c.keep+'% if unused',date(room)],...other.map(([n,l])=>[l.map(m=>m.model).join(', '),n+'% left'])].filter(Boolean)
      return h('div',{className:'gauge',style:{'--tone':left<=10?hue.bad:left<=25||x?.left<0?hue.back:hue.good}},h('div',{className:'top'},name,h('strong',null,left+'%',h('small',null,' left'))),
        h('div',{className:'tank',role:'img','aria-label':left+'% left'},h('i',{style:{width:left+'%'}})),
        // How much work of any model fits into it
        h('div',{className:'worth',title:'At API list prices, measured from your last 10% used'},...[['1% is worth',1],['The '+left+'% left',left],['A full quota',100]].map(([k,n])=>h('div',{key:k},h('small',null,k),h('strong',null,v?.price?'≈ '+cash(v.price*n):'--')))),!v?.price&&h('small',{role:'status',style:{display:'block',marginTop:8}},v?.read?'What 1% is worth is not known yet. It needs some use of this subscription first.':reading1),
        live?h('p',{className:v.spare>=1?'ahead':'low'},v.spare>=1?Math.floor(v.spare)+'% to spare':'Nothing to spare',h('small',null,v.spare>=1?'Compared with an even pace, running steps counted. New steps start as long as they fit in it.':'New steps start one by one as time passes.'))
          :x?h('p',{className:low?'low':''},x.left<0?'Runs out before the reset, around '+date(out):`On course for ${x.left}% left at the reset`,x.early&&h('small',null,'Mostly from your use before the reset. This week counts more every day.')):h('p',null,young?'Just reset, and use before that is not known yet. The forecast comes after a day.':'No forecast yet. It needs some use since the last reset.'),
        h('div',{className:'facts'},...facts.map(([k,n])=>h('div',{key:k},h('span',null,k),h('b',null,n)))),h('small',null,main.map(m=>m.model).join(', ')))
    }
    const card1=([id,label])=>{
      const c={mode:'off',keep:5,last:0,every:24,at:'08:00',...db.pacing?.[id]},v=paces?.find(x=>x.id===id),b=c.mode==='budget'&&v?.budget,save=x=>run('settings',{pacing:{account:id,...x}}),number=(name,key,unit,min,max,to=n=>({[key]:n}))=>field(name,h(NumberField,{key:key+c[key],label:name+': '+label,value:c[key],min,max,unit,save:n=>save(to(n))}),note[key]&&h('small',null,note[key]))
      const left=b&&b.total-b.spent-b.soon,tone=brand(id+' '+label),part=(n,of)=>Math.max(0,Math.min(100,n/(of||1)*100))+'%'
      return h('section',{key:id,className:'pace1 plan',style:{'--tone':tone}},gauge(id,label,v,c),
        h('div',{className:'top pacer'},h('strong',null,'Limits')),
        h('div',{className:'picks'},field('Always keep free',h(NumberField,{key:'free'+freeOf(db,id),label:'Always keep free: '+label,value:freeOf(db,id),min:0,max:90,unit:'%',save:n=>run('settings',{free:{key:id,keep:n}})}),h('small',null,'No new step starts below this.')),
          field('Keep for reviews',reserve(id,label),h('small',null,'Below this, only reviews and QA start.'))),
        h('small',null,now(id)),
        h('div',{className:'top pacer'},h('strong',null,'Pacing'),h('div',{className:'segments',role:'group','aria-label':'Pacing: '+label},...ways.map(([k,name])=>h('button',{key:k,'aria-pressed':c.mode===k,className:c.mode===k?'on':'',onClick:()=>c.mode!==k&&save({mode:k})},name)))),
        c.mode==='off'&&h('p',null,'No pacing: steps start until the limits above are reached.'),
        c.mode==='steady'&&h('p',null,'Spreads the week evenly down to the target. If more is left than an even pace needs, steps start right away. If not, they start one by one as there is room.'),
        c.mode==='budget'&&h('p',null,'Every timeframe gets an amount. A new step starts only when its expected cost still fits.'),
        c.mode!=='off'&&h('div',{className:'picks'},
          c.mode==='budget'&&field('Amount',h('select',{'aria-label':'Amount: '+label,value:c.amount?'fixed':'auto',onChange:e=>save({amount:e.target.value==='fixed'?Math.max(1,Math.round(b?.total||100)):null})},h('option',{value:'auto'},'Automatic'),h('option',{value:'fixed'},'Fixed'))),
          c.mode==='budget'&&c.amount&&number('Dollars','amount','$',1,100000),
          c.mode==='budget'&&field('New budget',h('select',{'aria-label':'New budget: '+label,value:c.every,onChange:e=>save({every:Number(e.target.value)})},often.map(([k,name])=>h('option',{key:k,value:k},name)))),
          c.mode==='budget'&&field(c.every===24?'At':'Counted from',h(Clock,{key:'at'+c.at,label:'Time: '+label,value:c.at,save:at=>save({at})})),
          !(c.mode==='budget'&&c.amount)&&number('Target at the reset','keep','%',0,90),
          number('Free use before the reset','last','hours',0,72)),
        c.mode==='budget'&&!c.amount&&h('small',null,'Automatic: what is left above the target, spread evenly until the reset.'),
        v?.lifted&&c.mode!=='off'&&h('p',{className:'low'},'Not paced now: the reset is near, so the rest may be used.'),
        b&&!v.lifted&&h('div',{className:'fund'},h('div',{className:'tank',role:'img','aria-label':cash(b.spent)+' of '+cash(b.total)+' used'},h('i',{className:'soon',style:{width:part(b.spent+b.soon,b.total)}}),h('i',{style:{width:part(b.spent,b.total)}})),
          h('p',null,h('strong',null,left>=0?cash(left)+' left':cash(-left)+' over'),' of '+cash(b.total)+' · '+cash(b.spent)+' used'+(b.soon>=.005?', '+cash(b.soon)+' expected for running steps':'')),
          b.projects.length>0&&db.shares&&h('div',{className:'portions'},...b.projects.map(p=>h('div',{key:p.id},h('span',null,dab(identity(p.name).tone),p.name),h('small',null,p.cap===undefined?cash(p.spent+p.soon)+' without a share':cash(p.spent+p.soon)+' of '+cash(p.cap)+(p.owes>=.5?', '+cash(p.owes)+' paid back to the others':p.owes<=-.5?', '+cash(-p.owes)+' given back by the others':''))))),
          h('small',null,'New budget '+when(b.to)+(b.other>=.5?' · '+cash(b.other)+' used by other work on this computer already comes off':'')+(b.last?.over>=.5?' · the last one was exceeded by '+cash(b.last.over):''))),
        c.mode==='budget'&&!b&&!v?.lifted&&h('small',null,paces?(v?.price||c.amount?'The first budget is set within a minute.':'Not enough use yet to know what 1% is worth. A fixed amount works right away.'):'Loading…'),
        single(id))
    }
    // No model runs on these, so there is nothing to keep for reviews and nothing to divide into steps.
    const card2=v=>{
      const id=v.id,label=v.plan||id,c={mode:'off',keep:5,last:0,...db.pacing?.[id]},save=x=>run('settings',{pacing:{account:id,...x}}),known=v.left!==undefined,left=Math.round(v.left),live=c.mode==='steady'&&v.line!==undefined&&!v.lifted,x=!live&&v.ahead,date=at=>new Date(at).toLocaleString([],{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}),room=v.spare>=v.each
      const number=(name,key,unit,max)=>field(name,h(NumberField,{key:key+c[key],label:name+': '+label,value:c[key],min:0,max,unit,save:n=>save({[key]:n})}),h('small',null,key==='keep'?'What should be left at the reset.':note[key])),facts=[live&&['Even pace now',Math.round(v.line)+'%'],['Always kept free',freeOf(db,id)+'%'],v.resetsAt&&['Resets',date(Date.parse(v.resetsAt))],Number.isFinite(v.age)&&['Last read',v.age<1?'just now':Math.round(v.age)+' min ago'],['One use takes about',+v.each.toFixed(1)+'%']].filter(Boolean)
      return h('section',{key:id,className:'pace1 plan',style:{'--tone':brand(id+' '+label)}},
        h('div',{className:'gauge',style:{'--tone':!known||left<=10?hue.bad:left<=25?hue.back:hue.good}},h('div',{className:'top'},h('h2',null,dab(brand(id+' '+label)),label),known&&h('strong',null,left+'%',h('small',null,' left'))),
          known&&h('div',{className:'tank',role:'img','aria-label':left+'% left'},h('i',{style:{width:left+'%'}})),
          !known?h('p',{className:'low'},'No fresh reading',h('small',null,'Until there is one, sessions ask you before every use.')):live?h('p',{className:room?'ahead':'low'},room?(v.spare>=1?Math.floor(v.spare)+'%':'A little')+' to spare':'Nothing to spare',h('small',null,room?'Compared with an even pace. Sessions may use it without asking.':'Sessions ask you first until time has passed.')):x&&h('p',{className:x.left<0?'low':''},x.left<0?'Runs out before the reset':`On course for ${Math.round(x.left)}% left at the reset`),
          h('div',{className:'facts'},...facts.map(([k,n])=>h('div',{key:k},h('span',null,k),h('b',null,n))))),
        h('p',null,'Sessions use this through tools, for example for pictures or sound. If there is no room for a use, it waits and you are asked. Looking things up never asks.'),
        h('div',{className:'top pacer'},h('strong',null,'Limits')),
        h('div',{className:'picks'},field('Always keep free',h(NumberField,{key:'free'+freeOf(db,id),label:'Always keep free: '+label,value:freeOf(db,id),min:0,max:90,unit:'%',save:n=>run('settings',{free:{key:id,keep:n}})}),h('small',null,'Below this, you are asked before every use.'))),
        h('div',{className:'top pacer'},h('strong',null,'Pacing'),h('div',{className:'segments',role:'group','aria-label':'Pacing: '+label},...ways.slice(0,2).map(([k,name])=>h('button',{key:k,'aria-pressed':c.mode===k,className:c.mode===k?'on':'',onClick:()=>c.mode!==k&&save({mode:k})},name)))),
        h('p',null,c.mode==='steady'?'Spreads it evenly up to the reset. If a use would be ahead of that, you are asked first.':'No pacing: sessions may use it until the limit above is reached.'),
        c.mode==='steady'&&h('div',{className:'picks'},number('Target at the reset','keep','%',90),number('Free use before the reset','last','hours',72)))
    }
    // Which projects may use paced subscriptions, and how much of them. Without a share a project gets nothing.
    const mine=p=>db.shares?.[p.id]||0,on=db.projects.filter(p=>mine(p)>0),total=on.reduce((n,p)=>n+mine(p),0),share=list=>run('settings',{shares:list&&Object.fromEntries(list)}),busy1=db.projects.filter(p=>p.objectives.some(o=>o.state!=='accepted'))
    const begin=()=>{const list=busy1.length?busy1:db.projects;share(list.map(p=>[p.id,Math.max(1,Math.round(100/list.length))]))},turn=p=>{const rest=on.filter(x=>x!==p).map(x=>[x.id,mine(x)]);if(!mine(p))share([...rest,[p.id,Math.max(1,Math.round(total/(on.length||1)))]]);else if(rest.length)share(rest)}
    return h('div',null,h('fieldset',{disabled:busy,style:{border:0,padding:0,margin:0,minWidth:0}},h('div',{className:'paces'},...(names.size?[...names].map(card1):tools.length?[]:[empty(models.length?'No subscription with quota data.':'No eligible models right now.')]),...tools.map(card2),
      db.projects.length>1&&h('section',{key:'shares',className:'pace1 wide'},h('div',{className:'autos'},flip('shares','Share between projects','Choose which projects may use paced subscriptions, and how much of them.',on.length>0,()=>on.length?share(null):begin()),
          on.length>0&&h('div',{className:'sharers'},...db.projects.map(p=>h('div',{key:p.id,className:'sharer'},flip(p.id,p.name,!mine(p)?'Starts nothing on paced subscriptions':p.rest&&on.some(x=>!x.rest)?'Paused, so its share goes to the others':on.length>1?'Takes part':'Gets everything. At least one project stays on.',mine(p)>0,()=>turn(p)),
            mine(p)>0&&h(NumberField,{key:p.id+mine(p),label:'Share of '+p.name,value:mine(p),min:1,max:1000,unit:'= '+Math.round(mine(p)/total*100)+'%',save:n=>share(on.map(x=>[x.id,x===p?n:mine(x)]))}))))),
        on.length>0&&h('small',null,'What a project does not need goes to the others that are on, bit by bit. If a step costs more than its project had left, that project pays it back from its next budgets. With Continuous, the project furthest behind its share goes first. New projects are off until you turn them on.'))),
      h(Fits,{key:'fits',db,paces,plan:names,all,show}),
      models.some(m=>m.left===null)&&h('aside',{key:'free'},'No quota data: '+models.filter(m=>m.left===null).map(m=>m.model).join(', ')),
      h('details',{key:'rules'},h('summary',null,'More about limits and pacing'),
        h('div',{className:'line'},h('div',null,h('strong',null,'For each running session'),h('small',null,'Added to what is always kept free while others run on the same subscription, unless it keeps 0% free')),h(NumberField,{key:'each'+each,label:'For each running session',value:each,min:0,max:20,unit:'% more',save:n=>run('settings',{each:n})})),
        h('p',null,'What a quota is worth: what your sessions would have cost at API list prices, for each 1% they used. It is measured from the last 10% used and follows when a provider changes its limits. A model with lower prices gets more done with the same 1%.'),
        h('p',null,'Always keep free: the normal values are 5% and 1% for each running session. They leave room for running sessions to finish, because quota readings lag a little. With 0%, a subscription is used up completely, and sessions are cut off more often. Their work is kept, and they go on after the reset.'),
        h('p',null,'Keep for reviews: planning and building wait below it, and backlog items that can start on another model go first. It counts only when it is higher than what is always kept free.'),
        h('p',null,'Pacing: running steps are never stopped for it. When there is room again, the work that began first goes on first, and nothing overtakes it. Only a step that costs more than a whole budget is passed by the others. Costs come from your own finished steps, so one step can cost more than expected; that comes off the next budget. A budget that is not used up is not saved for later, but an automatic one is worked out again from what is left.'))))
  }
  // What the form for a new plan starts with. Plans that start by themselves use it as well.
  const Defaults=({db,models,run})=>themed('Planning',
    setting('Default planner',anyPicker(models,db.planner,planner=>run('settings',{planner}),'The one used last','Default planner'),'Makes the plan of each new objective or milestone, also when the backlog starts by itself. You can choose another one for each plan.',undefined,true),
    setting('Default plan reviewer',anyPicker(models,db.checker,checker=>run('settings',{checker}),'No default','Default plan reviewer'),'Checks each new plan before you get it. '+(db.checker?'To leave the check out for one plan, choose None there.':'Without a default, an objective starts without one, and a milestone with the one you chose last in that project.'),undefined,true))
  // Sessions that no plan names. Until he chooses, each gets the model of somebody in the team.
  const Helpers=({db,models,run})=>themed('Sessions that Workstreams adds',
    setting('Integrator',anyPicker(models,db.merger,merger=>run('settings',{merger}),'The one that did the work','Integrator'),'Combines work that changed the same lines. '+(db.merger?'If it has no quota left, the model that did the work takes over.':'Without a choice here, it gets the model and effort of the role that built last.'),undefined,true),
    setting('Adviser',anyPicker(models,db.adviser,adviser=>run('settings',{adviser}),'The one that reviews','Adviser'),'Looks for another way when fixes do not help, and reads all findings together after many rounds. '+(db.adviser?'If it has no quota left, the model that reviews takes over.':'Without a choice here, it gets the model and effort of the review that sent the work back.'),undefined,true),
    setting('Gap checker',anyPicker(models,db.sifter,sifter=>run('settings',{sifter}),'The one that reviewed last','Gap checker'),'Compares the known gaps with the finished work before you get the list. '+(db.sifter?'If it has no quota left, the model that reviewed last takes over.':'Without a choice here, it gets the model and effort of the last reviewer.'),undefined,true))
  // What each model can do and may do here. A dash: it cannot, so there is nothing to switch.
  function Abilities({s,run}){
    const [open,show]=S([]),short=n=>n>=1e6?+(n/1e6).toFixed(1)+'M':Math.round(n/1000)+'k'
    const cell=(p,m,kind,can,name)=>h('td',{key:kind},can===false?h('span',{title:'This model cannot do it'},'–'):h('input',{type:'checkbox','aria-label':name+': '+m.model+' ('+p+')',checked:m.on[kind],onChange:e=>run('settings',{able:{provider:p,model:m.model,kind,on:e.target.checked}})}))
    const still=u=>[u.roles&&many(u.roles,'role'),u.steps&&many(u.steps,'open step'),u.plans&&'your default models'].filter(Boolean).join(', ').replace(/, ([^,]*)$/,' and $1')
    return h('div',{className:'ables'},h('table',null,h('thead',null,h('tr',null,...['Model','Use it','Pictures','Sound','Context'].map(x=>h('th',{key:x,scope:'col'},x)))),
      ...s.able.map(({provider:p,models:list})=>{const used=list.filter(m=>m.used),all=open.includes(p),shown=all?[...used,...list.filter(m=>!m.used)]:used,rest=list.length-used.length
        return h('tbody',{key:p},h('tr',{key:'who',className:'who'},h('th',{colSpan:5,scope:'rowgroup'},h('div',{className:'whoRow'},h('span',null,p),!used.length&&!all&&h('small',null,'None is used in your teams'),rest>0&&btn(all?'Show only used ones':'Show all '+list.length,()=>show(all?open.filter(x=>x!==p):[...open,p]))))),
          ...shown.map(m=>h('tr',{key:m.model},h('th',{scope:'row'},m.model,!m.on.use&&m.used&&h('small',{className:'warn'},'Still used by '+still(m.used))),cell(p,m,'use',true,'Use it'),cell(p,m,'see',m.see,'Pictures'),cell(p,m,'hear',m.hear,'Sound'),h('td',{key:'size'},m.context?short(m.context):'?'))))})))
  }
  // Which providers may be used, and what happens without quota data.
  function Sources({db,run}){
    const [s,load]=S(kept.get('supply')??null);E(()=>{post('supply').then(v=>{kept.set('supply',v);load(v)}).catch(()=>{})},[db.providers?.join(),db.unmetered,db.unused?.join(),db.blind?.join(),db.deaf?.join(),db.hear?.at])
    if(!s)return null
    const all=[...new Set([...s.providers,...(db.providers||[])])],on=x=>!db.providers||db.providers.includes(x),set=(x,yes)=>{const next=all.filter(y=>y===x?yes:on(y));if(next.length)run('settings',{providers:next.length===all.length&&!db.providers?null:next})}
    return themed('Models',setting('Providers',h('div',{className:'people'},h('div',{className:'row'},...all.map(x=>h('label',{key:x},h('input',{type:'checkbox',checked:on(x),onChange:e=>set(x,e.target.checked)}),x)))),'Workstreams may use the models of the providers that are on.',undefined,true),
      s.able?.length>0&&setting('What models may do',h(Abilities,{key:'ables',s,run}),h('ul',null,h('li',null,h('b',null,'Use it'),' off: not offered for new teams, plans and suggestions. Steps that have the model keep it.'),h('li',null,h('b',null,'Pictures'),' or ',h('b',null,'Sound'),' off: work that needs it is not moved to this model, and its sessions measure instead. Use this if your account does not get them.'),s.sound&&(!s.sound.tool||!s.sound.known)&&h('li',null,s.sound.tool?'Which models can hear is not known yet. It is looked up once a day.':'Nothing here can hear: no tool plays sound to a model.')),undefined,true),
      setting('Models without quota data',btn(s.unmetered?'Hide models without quota data':'Offer models without quota data',()=>run('settings',{unmetered:!s.unmetered})),(s.source==='none'?'No quota source found. ':'Quota source found. ')+
      (s.unmetered?'Models without quota data start without any limit, so tick only providers whose costs you accept.':'Only models with a fresh quota reading and enough left are used. That keeps work away from providers that bill per use.')),
      setting('Limits',btn('Open limits',()=>openLimits?.()),'How much quota is always kept free, kept for reviews, and how fast it may be used, is on the Quota page.'))
  }
  const arrowUp=()=>h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.4,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M12 20V5M5.5 11.5 12 5l6.5 6.5'}))
  const news=(list,count)=>h('ul',{className:'news'},...list.map((x,i)=>h('li',{key:i},x)),count>list.length&&h('li',{key:'more'},`and ${count-list.length} more`))
  // What versions changed. The browser keeps a dialog on the screen and the focus inside it, and Escape closes it.
  const changeTones={New:'#24ae8b',Better:'#528ff2',Fixed:'#db982f'}
  function Changelog({list,close}){
    return h('dialog',{className:'changelog','aria-label':'What is new in Workstreams',ref:el=>{if(el&&!el.open)el.showModal()},onClose:close,onClick:e=>{if(e.target===e.currentTarget)close()}},h('div',{className:'sheet'},
      h('header',null,h('h2',null,"What's new"),h('small',null,list.length>1?`${list.length} versions, up to ${list[0].version}`:'Version '+list[0].version)),
      h('div',{className:'scroll',tabIndex:0,role:'region','aria-label':'Changes'},...list.map(v=>h('section',{key:v.version},h('h3',null,v.version,v.date&&h('small',null,new Date(v.date+'T12:00').toLocaleDateString([],{day:'numeric',month:'long',year:'numeric'}))),
        ...v.groups.map((g,i)=>h('div',{key:i,className:'changes',style:{'--tone':changeTones[g.name]}},h('b',null,g.name),h('ul',null,...g.points.map((x,j)=>h('li',{key:j},...inline(x))))))))),
      h('footer',null,h('button',{className:'primary',onClick:close},'Close'))))
  }
  // Where new versions come from. now: installs what was found.
  function Updates({found,now,installing}){
    const [s,load]=S(kept.get('updates')??null),[url,type]=S(null),[working,lock]=S(false),[wrong,fail]=S(''),[open,show]=S(false),version=found?.version
    const ask=async(op,data)=>{lock(true);fail('');try{const v=await post(op,data);kept.set('updates',v);load(v);return true}catch(e){fail(e.message)}finally{lock(false)}}
    E(()=>{ask('updates')},[version,found?.next?.sha])
    if(!s)return themed('Updates',h('small',null,wrong||'Looking for a new version…'))
    const typed=url!==null&&url.trim()!==(s.url||'')
    return themed('Updates',setting('Version '+s.version,h('div',{className:'updates'},
        h('div',{className:'row'},h('small',null,[s.head&&s.head.slice(0,7),s.off?'not looking for updates':s.at&&'checked '+clock(s.at)].filter(Boolean).join(' · ')),!s.off&&h('button',{disabled:working,onClick:()=>ask('updateCheck')},working?'Checking…':'Check now'),h('button',{disabled:working,onClick:()=>ask('updateSource',{on:s.off})},s.off?'Look for updates':'Turn off'),s.notes?.length>0&&btn("What's new",()=>show(true))),open&&h(Changelog,{list:s.notes,close:()=>show(false)}),
        !s.off&&h('div',{className:'path'},input('Repository address',url??s.url??'',type),h('button',{disabled:working||!typed||!url.trim(),onClick:async()=>{if(await ask('updateSource',{url}))type(null)}},'Save address'),s.own&&h('button',{disabled:working,onClick:async()=>{if(await ask('updateSource',{url:''}))type(null)}},'Use the original')),
        !s.off&&!typed&&s.heads?.length>0&&h('label',{className:'row'},'Branch',h('select',{'aria-label':'Branch to follow',disabled:working,value:s.heads.includes(s.branch)?s.branch:'',onChange:e=>e.target.value&&ask('updateSource',{branch:e.target.value})},!s.heads.includes(s.branch)&&h('option',{value:''},'Choose a branch'),...s.heads.map(b=>h('option',{key:b,value:b},b)))),
        typed&&h('small',null,'Save the address first. Its branches are listed then.'),
        (wrong||s.problem)&&h('div',{role:'alert'},wrong||s.problem),
        !s.off&&!s.problem&&s.next&&h('div',{className:'found'},h('strong',null,s.next.back?`Version ${s.next.version} is what this branch holds now`:`Version ${s.next.version} is ready to install`),news(s.next.titles.slice(0,8),s.next.count),h('button',{className:'updateNow',disabled:installing||working,onClick:now},arrowUp(),installing?'Updating…':'Update')),
        !s.off&&s.auto&&h('div',{className:'row byItself'},h('label',null,h('input',{type:'checkbox',checked:s.auto.on,disabled:working,onChange:e=>ask('updateAuto',{on:e.target.checked})}),'Update by itself when I have not used Workstreams for'),h(NumberField,{key:'auto'+s.auto.minutes,label:'Minutes without use before an update',value:s.auto.minutes,min:1,max:1440,unit:'minutes',save:minutes=>ask('updateAuto',{minutes})})),
        !s.off&&!s.problem&&!s.next&&s.at>0&&h('small',null,'You have the newest version of this branch.')),
      'Workstreams looks for new commits every two minutes, and installs them when you press Update, or by itself if you allow that. Only your use of this page counts, not of the rest of DSH. If you have another page open then, you stay there. Running sessions go on meanwhile. If a new version does not start, the one before comes back. For a fork, enter its address, for example name/repository. Choose only a repository you trust: its code runs with your full rights.',undefined,true))
  }
  // Settings in parts, one at a time. force: the part a step of the tour is about.
  const parted=[['work','Work','board'],['models','Models','agents'],['folders','Folders','project'],['discord','Discord','discord'],['updates','Updates','updates']]
  const themed=(title,...rows)=>h('section',{key:title,className:'group'},h('h3',null,title),...rows)
  // Computers that work for this one, and this one working for another.
  let hostNames={};const hostName=id=>hostNames[id]||'another computer'
  const amount=gb=>gb>=1024?(gb/1024).toFixed(1).replace('.0','')+' TB':gb+' GB'
  const specs=f=>f?[{windows:'Windows',linux:'Linux',macos:'macOS'}[f.system]||f.system,f.cpu&&f.cpu.replace(/\s+\d+-Core Processor|\(R\)|\(TM\)| CPU.*/g,''),plural(f.threads||0,'thread'),(f.memory||0)+' GB memory',...(f.gpus||[]).map(g=>g.name+(g.memory?' '+g.memory+' GB':'')),f.disk!==undefined&&amount(f.disk)+' free'+(f.space?' of '+amount(f.space):'')].filter(Boolean):[]
  const quietFor=at=>{const m=Math.max(1,Math.round((Date.now()-at)/60000));return m<90?m+' min':m<2880?Math.round(m/60)+' h':Math.round(m/1440)+' days'}
  function Line({label,value,save,placeholder}){
    const [text,set]=S(value),send=()=>{if(text.trim()!==value)save(text.trim())}
    return h('input',{'aria-label':label,placeholder,value:text,maxLength:200,onChange:e=>set(e.target.value),onBlur:send,onKeyDown:e=>{if(e.key==='Enter')e.target.blur()}})
  }
  // Short: the system, the memory and the graphics card tell computers apart.
  const brief=f=>f?[{windows:'Windows',linux:'Linux',macos:'macOS'}[f.system]||f.system,f.memory&&f.memory+' GB',f.gpus&&f.gpus[0]&&f.gpus[0].name.replace(/NVIDIA |GeForce |AMD |Radeon /g,'')].filter(Boolean).join(' · '):''
  const listOf=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1)
  // How much one computer does at once: sessions, and full test runs.
  const atOnce=(m,save,away)=>[h('h4',{key:'once1'},'Sessions at once'),h(NumberField,{key:'l'+m.limit,label:'Sessions at once on '+m.name,value:m.limit,min:1,max:m.here?100:20,save:limit=>save({limit})}),
    h('h4',{key:'once2'},'Full test runs at once'),m.early?h('p',{key:'once3'},'One at a time, until Workstreams is updated on '+m.name+'.'):away?h('p',{key:'once3'},'Up to '+away.suites+'. '+away.main+' decides this.'):h(NumberField,{key:'t'+m.suites,label:'Full test runs at once on '+m.name,value:m.suites,min:1,max:8,save:suites=>save({suites})}),
    h('small',{key:'once4'},'More than one means less waiting, but tests that measure speed can then fail although nothing is wrong.')]
  const toolNews=db=>(db.hosts?.kit?.idle?.length||0)+(db.hosts?.kit?.recipes||[]).filter(r=>r.next?.state==='ask').length
  function Machines({db,run,models}){
    const v=db.hosts||{list:[],here:{},network:{}},[adding,add]=S(false),[code,write]=S(''),[drop,ask]=S(''),[busy,wait]=S(false),[open,show]=K('machine open',''),[part,choose]=K('machine project',''),[find,seek]=S(''),[menu,point]=S(''),[form,draw]=S(null),[panel,flap]=S(''),[tool,type]=S(''),[by,pickBy]=S(null),[hidden,hide]=S(''),[seeks,search]=S(''),[ticks,tick]=S([]),[plus,grow1]=S({}),away=db.works
    const go=async(op,data,seen)=>{wait(true);try{return await run(op,data,seen)}finally{wait(false)}},copy=x=>navigator.clipboard?.writeText(x)
    const runs=id=>db.projects.flatMap(p=>p.objectives.flatMap(livesOf).filter(o=>(o.live.host||'')===id).map(o=>({p,o})))
    const all=[{id:'',name:v.here.name||'This PC',here:true,on:true,facts:v.here.facts,tags:v.here.tags,jobs:v.here.jobs||[],looked:v.here.looked,limit:db.limit||2,suites:db.suites??1,tools:true},...(db.machines||[]).map(m=>{const live=v.list.find(x=>x.id===m.id)||{};return {...m,...live,name:m.name,suites:m.suites??live.suites??1,early:!!live.on&&!live.suites,facts:live.facts||m.facts}})].map(m=>{
      const why=m.here?'':!m.on?(m.gone?'no contact for '+quietFor(m.gone):'not connected'):m.old?'its version does not fit':m.updating?'being updated':m.off?'paused':m.paused?'paused there':''
      const list=runs(m.id),busy=list.filter(x=>going(x.o));return {...m,list,busy,rests:list.length-busy.length,why,key:m.id||'here'}}),named=id=>(all.find(m=>m.id===id)||{name:'a removed computer'}).name
    const fit=(p,m)=>v.fit?.[p.id]?.[m.id]||{},needs=p=>v.needs?.[p.id]||{list:[],hints:[]},takes=(p,m)=>!fit(p,m).no&&(m.here||!fit(p,m).missing)
    const match=m=>!find.trim()||[m.name,brief(m.facts),...(m.tags||[]),...m.list.map(x=>x.p.name+' '+x.o.key)].join(' ').toLowerCase().includes(find.trim().toLowerCase())
    // With a few computers each has its line. With many, only those that work: the others are names below.
    const few=all.length<=6,seen=all.filter(match),rows=seen.filter(m=>few||m.here||m.key===open||m.list.length&&!m.why),free=seen.filter(m=>!rows.includes(m)&&!m.why),gone=seen.filter(m=>!rows.includes(m)&&m.why)
    const bars=m=>h('span',{className:'fBars',title:m.busy.length+' of '+m.limit+' sessions work'+(m.rests?'. '+m.rests+' paused, which take no place':'')},...(m.limit<=12?Array.from({length:Math.max(m.limit,m.busy.length)},(_,k)=>h('i',{key:k,className:k<m.busy.length?'full':''})):[]),h('small',null,m.busy.length+' of '+m.limit))
    // The drive with the copies of the projects. What counts is whether another copy fits, not the part that is used.
    const tight=m=>m.why&&!m.on||m.facts?.disk===undefined?'':m.facts.disk<20?' bad':m.facts.disk<60?' low':'',drive=m=>{const f=m.facts||{};return h('span',{className:'fDisk'+tight(m),title:f.space?'The drive of the worktrees: '+amount(f.space-f.disk)+' of '+amount(f.space)+' used':'The drive of the worktrees'},...(f.disk===undefined||m.why&&!m.on?[]:[f.space?h('i',null,h('b',{style:{width:Math.min(100,Math.max(3,100*(1-f.disk/f.space)))+'%'}})):null,h('small',null,amount(f.disk)+' free')]))}
    // Stopped without contact, let go of what is over there, and started again.
    const elsewhere=async m=>{ask('');let v;for(const {p,o} of m.list){const to={project:p.id,id:o.id},selection=o.live.selection;if(!(v=await go('cancel',to,v))||!(v=await go('machineRelease',to,v))||!(v=await go('resume',{...to,selection},v)))return}}
    const titles={dotnet:'.NET',node:'Node',python:'Python',godot:'Godot',blender:'Blender','git-lfs':'Git LFS',git:'Git',go:'Go',cargo:'Rust',cmake:'CMake',ffmpeg:'FFmpeg',docker:'Docker',java:'Java'}
    const made=v.kit?.recipes||[],nameOfNeed=n=>{for(const p of db.projects){const x=needs(p).list.find(y=>y.need===n);if(x)return x.label}const m=/^(\S+) =(\S+)( \.net)?(?: \+.*)?$/.exec(n);return m?(titles[m[1]]||made.find(r=>r.tool===m[1])?.name||m[1])+' '+m[2]+(m[3]?' (.NET)':''):n}
    // What the owner can do something about, and only that.
    const notes=[
      v.network.trouble&&['net',v.network.trouble,'Other computers cannot take work until this is solved.'],
      ...(v.waits||[]).map(w=>{const p=db.projects.find(x=>x.id===w.project);return p&&['w'+p.id+w.missing.join(),plural(w.count,'step')+' of '+p.name+(w.count===1?' waits':' wait')+', although '+listOf(w.machines.map(named))+(w.machines.length===1?' is free':' are free'),listOf(w.missing)+(w.missing.length===1?' is':' are')+' missing there.',btn('Show',()=>{choose(p.id);point('')},'primary')]}),
      ...all.filter(m=>!m.here&&!m.on&&m.list.some(x=>x.o.away&&!x.o.live.apart)).map(m=>['l'+m.id,listOf(m.list.map(x=>x.o.key))+(m.list.length===1?' stands':' stand')+' still: no contact with '+m.name+(m.gone?' for '+quietFor(m.gone):''),drop==='l'+m.id?m.list.every(x=>x.o.live.kept)?'It goes on elsewhere from what arrived here last, '+many(Math.max(1,Math.round((Date.now()-Math.min(...m.list.map(x=>x.o.live.kept.at)))/60000)),'minute')+' ago. What was changed there later is left out.':'What was changed there since the last finished step is left out. The step starts again on another computer.':'It goes on by itself when the computer is back.',drop==='l'+m.id?btn('Leave that out and go on',()=>elsewhere(m),'danger'):btn('Go on elsewhere…',()=>ask('l'+m.id),'primary'),drop==='l'+m.id?()=>ask(''):undefined]),
      ...all.filter(m=>!m.here&&m.behind&&!m.updating).map(m=>['v'+m.id+m.version,m.name+' runs Workstreams '+m.version,m.behind==='can'?'It changes to the version of this PC as soon as its sessions are done.':m.old?'It gets no work until it is updated there once, under Settings → Updates.':'Update it there once, under Settings → Updates. After that it can be done from here.',m.behind==='can'&&btn('Update it',()=>go('machineUpdate',{id:m.id}),'primary')]),
      ...(v.kit?.idle||[]).map(x=>{const id='u'+x.id+x.name,on=named(x.id);return [id,x.name+' on '+on+' was not used for a month'+(x.size?', '+(x.size>=1?x.size+' GB':'less than 1 GB'):''),drop===id?'Delete its folder on '+on+'? Nothing brings it back, but it can be installed again.':(x.last?'Last used '+quietFor(x.last)+' ago':'No session used it since '+dayName(dayOf(x.from)))+', as far as Workstreams can see. No project needs it.',drop===id?btn('Delete it',async()=>{if(await go('machineIdle',{id:x.id,name:x.name}))ask('')},'danger'):btn('Remove…',()=>ask(id)),drop===id?()=>ask(''):()=>go('machineIdle',{id:x.id,name:x.name,keep:true}),drop===id?'Back':'Keep']}),
      ...all.filter(m=>m.ahead).map(m=>['a'+m.id,m.name+' runs a newer Workstreams than this PC','Update this PC under Settings → Updates.']),
      ...all.filter(m=>m.trouble&&!m.updating).map(m=>['t'+m.id+m.trouble,'The last update of '+m.name+' was not installed',m.trouble]),
      ...all.flatMap(m=>(m.jobs||[]).filter(j=>j.state==='failed').map(j=>['j'+m.id+j.need,(j.there?'The packages of '+nameOfNeed(j.need)+' are missing on ':nameOfNeed(j.need)+' could not be installed on ')+m.name,j.why+'.',j.unfit?btn('Find versions that fit',async()=>{await go('machineTools',{id:m.id,forget:j.need});await go('machineKit',{})},'primary'):btn('Try again',async()=>{await go('machineTools',{id:m.id,forget:j.need});await go('machineTools',{id:m.id})},'primary'),()=>go('machineTools',{id:m.id,forget:j.need})]))
    ].filter(Boolean).filter(x=>!hidden.includes('|'+x[0]+'|'))
    const underway=m=>(m.jobs||[]).filter(j=>j.state!=='failed'),stage=j=>j.state==='waiting'?'waits for the one before it':j.state==='unpacking'?'is being unpacked':j.state==='packages'?'gets its packages':j.state==='setup'?'is being set up':'is being downloaded'+(j.part?' · '+j.part+'%':''),doing=(m,list=underway(m))=>list.map(j=>h('p',{key:'doing '+j.need,className:'fLine'},h('b',null,nameOfNeed(j.need)),h('small',null,stage(j))))
    // The server says which ones Workstreams can install, and gives a command for some of the others.
    // A tool that was just installed by hand does not have to wait for the next look, which comes every ten minutes.
    const checkOn=(of,key=of.map(m=>m.key).join())=>of.length>0&&of.every(m=>m.on&&m.tools)&&h('button',{key:'check',title:'Looks for all tools on '+listOf(of.map(m=>m.name))+' now. Otherwise that happens every ten minutes.',onClick:async()=>{search(key);try{for(const m of of)await go('machineTools',{id:m.id,look:true})}finally{search('')}}},seeks===key?'Checking…':'Check again')
    const lookedAt=m=>m.on&&m.looked&&h('small',{key:'looked'},'Last checked '+(Date.now()-m.looked<60000?'just now':quietFor(m.looked)+' ago')+'.')
    const fetchTools=(list,m,p,of=[m])=>{
      const can=list.some(x=>x.able)&&m&&m.on&&m.tools&&!underway(m).length,hand=list.filter(x=>!x.able&&x.command)
      return [can&&btn('Install',()=>go('machineTools',{id:m.id,...(p?{project:p.id}:{})})),...hand.map(x=>h('button',{key:x.need,title:x.command,onClick:()=>copy(x.command)},hand.length>1||can?'Copy command for '+x.label:'Copy install command')),m&&!underway(m).length&&checkOn(of)]
    }
    const lackOf=m=>{const lack=new Map();for(const p of db.projects)if(!fit(p,m).no)for(const x of fit(p,m).missing||[]){if(!lack.has(x.need))lack.set(x.need,{...x,of:[]});lack.get(x.need).of.push(p.name)}return lack}
    // On the closed line too. Not for this PC, where a tool that was not found stops nothing.
    const shortOf=m=>{const list=m.here?[]:[...lackOf(m).values()].filter(x=>!underway(m).some(j=>j.need===x.need));return list.length>0&&h('span',{className:'fShort',title:list.map(x=>x.label+' for '+listOf(x.of)).join('\n')},list.length===1?list[0].label+' missing':list.length+' tools missing')}
    const inside=m=>{
      const lack=lackOf(m),list=[...lack.values()],now=new Map(underway(m).map(j=>[j.need,j])),extra=underway(m).filter(j=>!lack.has(j.need)),has=[...new Set((m.facts?.tools||[]).filter(t=>titles[t.name]).map(t=>titles[t.name]+(t.version?' '+t.version.split('.').slice(0,2).join('.'):'')+(t.net?' (.NET)':'')).concat((m.facts?.tools||[]).filter(t=>t.other).map(t=>t.name+(t.version?' '+t.version:''))))]
      return h('div',{key:m.key+' in',className:'fIn'},
        !m.here&&list.length>0&&h('div',{className:'fLack'},h('div',null,h('h4',null,'Missing for your projects'),...list.map(x=>h('p',{key:x.need,className:'fLine'},h('b',null,x.label),h('small',null,'for '+listOf(x.of)+(now.has(x.need)?' · '+stage(now.get(x.need)):'')))),list.some(x=>x.able)&&h('small',null,'Install loads it from its makers and puts it into the folder of the worktrees. Nothing else on the computer changes.'),lookedAt(m)),h('div',{className:'fActs'},...fetchTools(list,m))),
        h('div',null,...[['Running',m.busy],['Paused, takes no place',m.list.filter(x=>!m.busy.includes(x))]].flatMap(([name,list])=>list.length?[h('h4',{key:name},name),...list.map(({p,o})=>h('p',{key:o.live.sid,className:'fLine'},h('b',null,o.key),' '+o.live.role+' · '+o.live.selection.model,h('small',null,p.name)))]:[]),
          h('h4',null,'Computer'),h('p',null,specs(m.facts).join(' · ')||'Not seen yet'),
          h('h4',null,'Tools'),has.length?h('div',{className:'fTags'},...has.map(n=>h('span',{key:n},n))):h('small',null,m.facts?.tools?'None found.':m.here?'Looking…':'Its version of Workstreams does not say. Update it to see them.'),
          !list.length&&h('div',{className:'row'},checkOn([m]),lookedAt(m)),
          extra.length>0&&h('h4',null,'Being installed'),...doing(m,extra),...(m.here&&list.length?[h('h4',{key:'not found'},'Not found for your projects'),...list.map(x=>h('p',{key:x.need,className:'fLine'},h('b',null,x.label),h('small',null,'for '+listOf(x.of)+(now.has(x.need)?' · '+stage(now.get(x.need)):'')))),
          h('div',{key:'get',className:'row'},...fetchTools(list,m),h('small',null,'Work here goes on without them: they may be somewhere Workstreams does not look.'),lookedAt(m)),list.some(x=>x.able)&&h('small',{key:'how'},'Install loads it from its makers and puts it into the folder of the worktrees. Nothing else on the computer changes.')]:[])),
        h('div',null,...(m.here?atOnce(m,x=>go('settings',x),away?.suites&&away):[
            h('h4',{key:1},'Name'),h(Line,{key:'n'+m.name,label:'Name',value:m.name,save:name=>name&&go('machineEdit',{id:m.id,name})}),...atOnce(m,x=>go('machineEdit',{id:m.id,...x})),
            m.facts?.screens?.length>0&&h('h4',{key:6},'Windows open on'),m.facts?.screens?.length>0&&h(Screens,{key:7,list:m.facts.screens,value:m.screen,save:screen=>go('machineEdit',{id:m.id,screen})}),
            h('h4',{key:3},'Works on'),h('div',{key:4,className:'fChoice'},h('button',{'aria-pressed':!m.only,onClick:()=>m.only&&go('machineEdit',{id:m.id,projects:null})},'All my projects'),h('button',{'aria-pressed':!!m.only,onClick:()=>!m.only&&go('machineEdit',{id:m.id,projects:db.projects.filter(p=>!fit(p,m).no).map(p=>p.id)})},'Only these')),
            m.only&&h('div',{key:5,className:'fChips'},...db.projects.map(p=>h('button',{key:p.id,className:'fChip','aria-pressed':m.only.includes(p.id),onClick:()=>go('machineEdit',{id:m.id,projects:m.only.includes(p.id)?m.only.filter(x=>x!==p.id):[...m.only,p.id]})},(m.only.includes(p.id)?'✓ ':'')+p.name)))]),
          h('h4',null,'Tags'),h(Line,{key:'t'+(m.tags||[]).join(),label:'Tags of '+m.name,placeholder:'for example headset, fast',value:(m.tags||[]).join(', '),save:tags=>go(m.here?'machineHere':'machineEdit',{...(m.here?{}:{id:m.id}),tags})}),
          m.here?h('small',null,'The board, plans, merges and your decisions always stay on this computer.'):drop===m.id?h('div',{className:'refuse'},h('p',null,'Remove '+m.name+'? It can only come back with a new code.'),row(btn('Remove',async()=>{if(await go('machineRemove',{id:m.id}))ask('')},'danger'),btn('Back',()=>ask('')))):h('div',{className:'row'},btn(m.off?'Give it work again':m.list.length?'Pause after the current steps':'Pause',()=>go('machineEdit',{id:m.id,off:!m.off})),btn('Remove…',()=>ask(m.id)))))
    }
    const line=m=>m.why?m.why.replace(/^./,c=>c.toUpperCase()):[...m.busy.slice(0,3).map(x=>x.o.key+' '+x.o.live.role),m.busy.length>3&&(m.busy.length-3)+' more',m.rests>0&&m.rests+' paused'].filter(Boolean).join(' · ')||'Free'
    const chipOf=(m,more,on)=>h('button',{key:m.key,className:'fChip'+(m.why?' off':''),onClick:on||(()=>show(m.key))},h('b',null,m.name),more&&h('small',null,more))
    const who=r=>r==='Orchestrator'?'Planner':r,sentence=r=>{const s=(r.role?who(r.role)+' ':'')+(r.kind==='any'?'on any computer':(r.kind==='never'?'never on ':'only on ')+(r.words?'computers with '+r.words:listOf(r.on.map(named))));return s[0].toUpperCase()+s.slice(1)}
    const rolesOf=p=>[...new Set(['Orchestrator',...(db.presets||[]).flatMap(x=>x.roles.map(r=>r.role)),...p.objectives.slice(-40).flatMap(o=>o.items.filter(x=>!x.merge&&!x.plan).map(x=>x.role))])]
    const everyRole=()=>[...new Set(['Orchestrator',...(db.roles||[]).map(r=>r.role),...db.projects.flatMap(rolesOf)])].sort((a,b)=>(b==='Orchestrator')-(a==='Orchestrator')||a.localeCompare(b)),sameRole=(a,b)=>(a||'').toLowerCase()===(b||'').toLowerCase()
    const general=r=>(db.rules||[]).filter(x=>sameRole(x.role,r)),places=r=>{const s=sentence({...r,role:undefined});return s[0].toLowerCase()+s.slice(1)}
    const rule=async(p,x)=>{if(await go('machineRule',{...(p?{project:p.id}:{}),...x})){point('');draw(null)}}
    // The computers by what keeps a project from them. A press on one shows what can be done about it.
    const reasons={never:{name:'Not here',help:'You decided this.'},only:{name:'Not used',help:'You chose other computers.'},project:{name:'Not for this project',help:'These work on other projects only.'},modules:{name:'Not possible yet',help:'Projects with Git submodules run only on this PC.'}}
    const where=p=>{
      const groups=new Map(),put=(k,x,m)=>{if(!groups.has(k))groups.set(k,{...x,list:[]});groups.get(k).list.push(m)}
      for(const m of all){
        const f=fit(p,m);if(f.no)put(f.no,reasons[f.no],m)
        else if(!m.here&&f.missing)put('m'+f.missing.map(x=>x.need).join(),{name:listOf(f.missing.map(x=>x.label))+(f.missing.length===1?' is missing':' are missing'),missing:f.missing},m)
        else if(f.unknown)put('u',{good:true,name:'Can probably run it',help:'An older Workstreams there does not tell its tools.'},m)
        else put('ok',{good:true,name:'Can run it'},m)
      }
      return [...groups].sort(([a],[b])=>(b==='ok')-(a==='ok')).map(([k,g])=>{
        const m=g.list.find(m=>menu===p.id+m.key),ready=g.missing?g.list.filter(m=>m.on&&m.tools&&!underway(m).length):[]
        return h('div',{key:k,className:'fWhere'+(g.good?' good':'')},h('div',null,h('strong',null,g.name),g.help&&h('small',null,g.help)),
          h('div',null,h('div',{className:'fChips'},...g.list.map(m=>chipOf(m,underway(m).length?'installing…':m.why,()=>point(menu===p.id+m.key?'':p.id+m.key)))),
            m&&h('div',{className:'fMenu'},...(g.missing?doing(m):[]),...(g.missing&&ready.length>1?fetchTools(g.missing,m,p):[]),
              k==='project'&&btn('Let '+m.name+' work on '+p.name,async()=>{if(await go('machineEdit',{id:m.id,projects:[...(m.only||[]),p.id]}))point('')}),
              k==='never'&&(p.rules||[]).some(r=>r.kind==='never'&&!r.role&&!r.words&&r.on.includes(m.id))&&btn('Allow '+p.name+' on '+m.name+' again',()=>rule(p,{lift:m.id})),
              k==='only'&&btn('Use '+m.name+' too',()=>rule(p,{kind:'only',on:[m.id]})),
              !['project','modules','never','only'].includes(k)&&btn('Never run '+p.name+' on '+m.name,()=>rule(p,{kind:'never',on:[m.id]})),
              !['project','modules','only'].includes(k)&&btn('Run '+p.name+' only on '+m.name,()=>rule(p,{kind:'only',on:[m.id]})),
              !['project','modules'].includes(k)&&btn('Only for one role…',()=>{draw({p:p.id,role:rolesOf(p)[1]||'Orchestrator',kind:'only',to:m.id,words:''});point('')}),
              btn('Show '+m.name,()=>{show(m.key);point('')}))),
          ready.length>1&&g.missing.some(x=>x.able)?btn('Install on '+plural(ready.length,'computer'),async()=>{for(const m of ready)await go('machineTools',{id:m.id,project:p.id})}):h('div',{className:'fActs'},...(g.missing?fetchTools(g.missing,ready[0],p,ready):[])))
      })
    }
    const about=p=>{
      const n=needs(p),q=p.needs?.asking,past=p.needs?.asked,sel=by||lastPlanner(p,db.projects),f=form?.p===p.id?form:null,send=async()=>{if(tool.trim()&&await go('machineNeeds',{project:p.id,add:[tool]}))type('')}
      return h('div',{key:p.id+' in',className:'fAbout'},
        h('div',{className:'fWhere'},h('div',null,h('strong',null,'Needs'),h('small',null,'Read from its files. Change what is not right.')),h('div',{className:'fChips'},...n.list.map(x=>h('span',{key:x.need,className:'fNeed'},x.label,h('button',{title:'Not needed','aria-label':x.label+' is not needed',onClick:()=>go('machineNeeds',{project:p.id,no:[x.need]})},'×'))),h('input',{className:'fTool','aria-label':'Add a tool',placeholder:'+ Python 3.13, 32 GB…',value:tool,maxLength:60,onChange:e=>type(e.target.value),onKeyDown:e=>{if(e.key==='Enter')send()}}),tool.trim()&&btn('Add',send)),h('span')),
        n.hints.length>0&&h('div',{className:'fWhere ask'},h('div',null,h('strong',null,'Needed too?'),h('small',null,'Until you decide, this stops nothing.')),h('div',null,...n.hints.map(x=>h('p',{key:x.need,className:'fLine'},h('b',null,x.label),h('small',null,x.why),h('span',{className:'fActs'},btn('Yes',()=>go('machineNeeds',{project:p.id,add:[x.need]})),btn('No',()=>go('machineNeeds',{project:p.id,no:[x.need]})))))),n.hints.length>1?btn('Yes to all',()=>go('machineNeeds',{project:p.id,add:n.hints.map(x=>x.need)})):h('span')),
        n.more?.length>0&&h('div',{className:'fWhere'},h('div',null,h('strong',null,'Also needed'),h('small',null,'Workstreams cannot check or install these yet, so they stop nothing. Under Tools you can change that.')),h('div',null,...n.more.map(x=>h('p',{key:x.need,className:'fLine more'},h('b',null,x.label),h('small',null,x.why+(x.on?' In the folder for tools on '+listOf(x.on.map(id=>named(id)))+'.':'')),h('button',{title:'Not needed','aria-label':x.label+' is not needed',onClick:()=>go('machineNeeds',{project:p.id,no:[x.need]})},'×')))),h('span')),
      h('div',{className:'fWhere'},h('div',null,h('strong',null,'Not sure?'),h('small',null,'Files do not say everything.')),q?h('p',{className:'fLine'},'A session reads the docs and scripts of '+p.name+'. Its list appears here.',btn('Open',()=>openSession(q.sid))):h('div',{className:'fCheck'},picker(models||[],sel,pickBy),past&&h('small',null,past.failed?'The last check gave nothing: '+past.failed:'Last checked '+quietFor(past.at)+' ago'+(n.hints.length?'.':': nothing is open.'))),q?h('span'):h('button',{disabled:!sel||busy,title:'One short session that only reads. It uses a little quota.',onClick:()=>go('needsAsk',{project:p.id,selection:sel})},'Check what '+p.name+' needs')),
        ...(all.length>1?where(p):[]),
        all.length>1&&(f?ruleForm(f,p):h('div',{className:'fForm'},btn('+ Add an exception',()=>draw({p:p.id,role:'',kind:'only',to:'',words:''})))))
    }
    const ruleForm=(f,p)=>h('div',{className:'fForm'},h('select',{'aria-label':'Role',value:f.role,onChange:e=>draw({...f,role:e.target.value,...(!e.target.value&&f.kind==='any'?{kind:'only'}:{})})},h('option',{value:''},p?'Every role':'Choose a role'),...(p?rolesOf(p):everyRole()).map(r=>h('option',{key:r,value:r},who(r)))),p?' of '+p.name+' runs ':' runs ',h('select',{'aria-label':'Only or never',value:f.kind,onChange:e=>draw({...f,kind:e.target.value})},h('option',{value:'only'},'only on'),h('option',{value:'never'},'never on'),p&&f.role&&h('option',{value:'any'},'on any computer')),
            f.kind!=='any'&&h('select',{'aria-label':'Computer',value:f.to,onChange:e=>draw({...f,to:e.target.value})},...all.map(m=>h('option',{key:m.key,value:m.id},m.name)),h('option',{value:'*'},'computers with…')),f.kind!=='any'&&f.to==='*'&&h('input',{'aria-label':'What they have to have',placeholder:'16 GB graphics, linux, a tag',value:f.words,maxLength:120,onChange:e=>draw({...f,words:e.target.value})}),
            (p||f.role)&&btn('Save',()=>rule(p,{role:f.role,kind:f.kind,...(f.kind==='any'?{}:f.to==='*'?{words:f.words}:{on:[f.to]})}),'primary'),btn('Cancel',()=>draw(null)),f.role&&(p?general(f.role).length>0&&h('small',null,'Overrides for '+p.name+': '+general(f.role).map(places).join(', ')):db.projects.some(q=>(q.rules||[]).some(r=>sameRole(r.role,f.role)))&&h('small',null,'Projects with an exception of their own for this role keep it, unless it says the same.')))
    // Exceptions of roles hold everywhere. Below each one, the projects that say something else. Without one, the same words in several projects can become one.
    const roleRows=()=>{
      const names=[...new Map((db.rules||[]).map(r=>[r.role.toLowerCase(),r.role])).values()],own=db.projects.flatMap(p=>(p.rules||[]).filter(r=>r.role).map(r=>({p,r}))),twice=new Map()
      for(const x of own)if(x.r.kind!=='any'&&!general(x.r.role).length){const k=x.r.role.toLowerCase()+places(x.r);if(!twice.has(k))twice.set(k,[]);twice.get(k).push(x)}
      return [...names.map(n=>{const differ=own.filter(x=>sameRole(x.r.role,n));return h('div',{key:n,className:'kRow rRow'},h('strong',null,who(n)),h('div',{className:'fChips'},...general(n).map(r=>h('span',{key:r.id,className:'fNeed rule'},places(r),h('button',{title:'Remove this exception','aria-label':'Remove: '+sentence(r),onClick:()=>go('machineRule',{drop:r.id})},'×')))),
          h('div',{className:'fChips'},...differ.map(({p,r})=>h('span',{key:r.id,className:'fNeed rule beats',title:p.name+' goes its own way here'},p.name+': '+places(r),h('small',null,'overrides'),h('button',{title:'Use the exception for all projects there too','aria-label':'Remove: '+p.name+' '+sentence(r),onClick:()=>go('machineRule',{project:p.id,drop:r.id})},'×')))))}),
        ...[...twice.values()].filter(l=>l.length>1).map(l=>h('div',{key:l[0].r.id,className:'kRow rRow'},h('strong',null,who(l[0].r.role)),h('div',null,places(l[0].r).replace(/^./,c=>c.toUpperCase())+' in '+listOf(l.map(x=>x.p.name))+'.'),h('div',{className:'fActs'},btn('Use it for all projects',()=>rule(null,{role:l[0].r.role,kind:l[0].r.kind,...(l[0].r.words?{words:l[0].r.words}:{on:l[0].r.on})}))))) ]
    }
    // One version everywhere. What is the same is one chip, only what differs is told.
    const kit=v.kit,wrong=x=>x.able&&x.on.some(y=>!y.same&&!y.unknown&&!y.hand),off=(kit?.rows||[]).filter(wrong),ready1=off.flatMap(x=>x.on.filter(y=>!y.same)).map(y=>all.find(m=>m.id===y.id)).filter(m=>m&&m.on&&m.tools),more1=[...db.projects.reduce((all,p)=>{for(const x of needs(p).more||[]){if(!all.has(x.need))all.set(x.need,{...x,projects:[]});all.get(x.need).projects.push(p.id)}return all},new Map()).values()].filter(x=>!(kit?.others||[]).some(y=>x.need===y.name||x.need.startsWith(y.name+' '))),toolsOn=kit&&(kit.rows.length>0||kit.others.length>0||more1.length>0)
    // What gets a recipe: everything that cannot be installed from here. What has one can get a new one, for example when its makers moved.
    const jobOf=need=>(db.making||[]).find(j=>j.items.some(x=>x.need===need)),recipeOf=(need,tool)=>made.find(r=>r.next?.need===need||tool&&r.tool===tool),lacking=kit?[...kit.rows.filter(x=>!x.able).map(x=>x.need),...kit.others.map(x=>x.name),...more1.map(x=>x.need)].filter(n=>!jobOf(n)&&!recipeOf(n)?.next):[],chosen=ticks.filter(n=>lacking.includes(n)||(kit?.rows||[]).some(x=>x.need===n&&x.made)&&!jobOf(n))
    const box=(need,name,can=true)=>can&&!jobOf(need)&&recipeOf(need)?.next?.state!=='trying'?h('label',{className:'tick'},h('input',{type:'checkbox','aria-label':'Select '+name,checked:chosen.includes(need),onChange:()=>tick(chosen.includes(need)?chosen.filter(x=>x!==need):[...chosen,need])})):h('i')
    const sysNames={windows:'Windows',linux:'Linux',macos:'macOS'}
    // How far the recipe of a tool is, and what the owner has to decide about it.
    const recipeLine=(need,tool)=>{
      const job=jobOf(need),next=recipeOf(need,tool)?.next,it=made.find(r=>r.next===next),no=db.unmade?.[need],say=(k,...x)=>h('div',{key:need+' recipe',className:'kRecipe'+(k?' '+k:'')},...x),yes=()=>go('machineRecipe',{tool:it.tool,yes:true}),drop1=()=>go('machineRecipe',{tool:it.tool})
      if(next?.state==='trying')return say('',h('p',null,'It is tried in an empty folder first'+(next.run?.total?' · '+Math.min(99,Math.round(100*(next.run.got||0)/next.run.total))+'%':next.run?.state==='setup'?' · being set up':'')+'…'))
      if(next?.state==='ask'){const scripted=next.parts.filter(x=>x.script),admin=next.parts.some(x=>x.admin);return say('decide',h('div',null,h('strong',null,'May '+it.name+' '+next.version+' be installed like this?'),h('small',null,(next.from.length?'Loaded from '+listOf(next.from)+'.':'')+(scripted.length?' It runs the script below with your rights'+(admin?', and Windows asks for administrator rights on each computer':'')+'.':' It is only unpacked, and nothing of it runs except to ask for its version.')+(admin?' The trial already installs it on this PC.':'')+' If the trial works, all computers get it.'),
        h('details',null,h('summary',null,scripted.length?'Script and downloads':'Downloads'),...next.parts.map(x=>h('div',{key:x.system},h('h4',null,sysNames[x.system]),x.outside&&h('small',null,'Goes to '+x.outside),...x.files.map(f=>h('small',{key:f},f)),x.script&&h('pre',null,x.script))))),h('div',{className:'fActs'},btn('Allow and try it',yes,'primary'),btn('Put away',drop1)))}
      if(job)return say('',h('p',null,job.state==='writing'?job.round>1?'The first try did not work. Its session corrects the recipe.':'A session looks up how it is installed.':'Waits for the others of its session.'),btn('Open',()=>openSession(job.sid)))
      if(next?.state==='failed')return say('bad',h('div',null,h('strong',null,'The recipe did not work'),h('small',null,next.why)),h('div',{className:'fActs'},btn('Try again',yes),btn('Put away',drop1)))
      return no&&!made.some(r=>r.tool===tool&&r.version)?say('',h('p',null,(no.never?'Cannot be installed from here: ':'No recipe yet: ')+no.why)):null
    }
    const state1=(x,y)=>{const m=all.find(m=>m.id===y.id),j=m&&underway(m).find(j=>j.need.split(' ')[0]===x.need.split(' ')[0]&&!y.same);return j?stage(j).replace(/^is /,''):y.unknown?'not known yet':!y.version?'missing':y.version+(x.able&&!y.own?', installed elsewhere':'')}
    const toolRow=x=>{const addV=()=>{const version=plus[x.need]?.trim();if(version)go('machineVersion',{need:x.need,version}).then(ok=>ok&&grow1({}))},open=x.more||[],same=x.on.filter(y=>y.same),other=x.on.filter(y=>!y.same),versions=new Set(same.map(y=>y.version));return [h('div',{key:x.need,className:'kRow'},box(x.need,x.label,!x.able||!!x.made),h('strong',null,x.label),x.able?h('div',{className:'kVersion'},h(Line,{key:x.need+x.want,label:'Version of '+x.label,placeholder:'not agreed yet',value:x.want||'',save:version=>version&&go('machineKit',{need:x.need,version})}),x.follows&&h('select',{'aria-label':x.label+': pinned or latest',title:x.astray?'The newest version could not be looked up: '+x.astray:x.latest?'Workstreams looks for a newer version every six hours and installs it everywhere. Type a version to stop that.':'It stays at this version until you change it.',value:x.latest?'latest':'pinned',onChange:e=>go('machineKit',{need:x.need,latest:e.target.value==='latest'})},h('option',{value:'pinned'},'Pinned'),h('option',{value:'latest'},x.astray?'Latest (!)':'Latest')),x.several&&x.projects.length>0&&!x.only&&h('button',{className:'kX',title:'This version is not needed any more','aria-label':'Remove '+x.label,onClick:()=>go('machineVersion',{need:x.need,off:true})},'×')):h('small',null,'installed by hand'),
      h('div',{className:'fChips'},same.length>0&&(x.able||versions.size<2)&&h('span',{className:'kChip good',title:same.map(y=>named(y.id)).join('\n')},'✓ '+(same.length>3?plural(same.length,'computer'):listOf(same.map(y=>named(y.id)))),!x.able&&same[0].version&&h('small',null,same[0].version)),
        ...(!x.able&&versions.size>1?same.map(y=>h('span',{key:y.id,className:'kChip'},named(y.id),h('small',null,y.version||'version unknown'))):[]),
        ...other.slice(0,6).map(y=>h('span',{key:y.id,className:'kChip'+(y.unknown?'':' off')},named(y.id),h('small',null,state1(x,y)))),other.length>6&&h('small',null,'and '+(other.length-6)+' more'),...open.map(id=>h('button',{key:'+'+id,className:'fChip',title:'Install it there too',onClick:()=>go('machinePlace',{tool:x.tool,id})},'+ '+named(id))),x.able&&!x.loose&&!x.only&&(plus[x.need]===undefined?h('button',{className:'kPlus',title:'Another version of it beside this one, for the same projects','aria-label':'Another version of '+x.label,onClick:()=>grow1({[x.need]:''})},'+ version'):h('input',{className:'fTool',autoFocus:true,'aria-label':'Another version of '+x.label,placeholder:'such as 3.14',maxLength:30,value:plus[x.need],onChange:e=>grow1({[x.need]:e.target.value}),onKeyDown:e=>{if(e.key==='Enter')addV();if(e.key==='Escape')grow1({})}})),plus[x.need]?.trim()&&btn('Add',addV)),
      h('small',{title:x.only?.length?'Only for '+listOf(x.only)+' until that is accepted':undefined},x.loose?'No project names it':x.only?.length&&x.projects.length<2?'for '+listOf(x.only):listOf(x.projects.map(id=>db.projects.find(p=>p.id===id)?.name).filter(Boolean)))),recipeLine(x.need,x.tool)]}
    const total=all.reduce((n,m)=>n+m.busy.length,0),space=all.filter(m=>!m.why).reduce((n,m)=>n+m.limit,0),pair=v.pair
    return h('div',{className:'fleet'},
      notes.length>0&&h('section',{className:'fAsk'},...notes.map(x=>h('div',{key:x[0]},h('div',null,h('strong',null,x[1]),x[2]&&h('small',null,x[2])),h('div',{className:'fActs'},x[3],btn(x[5]||(x[4]&&x[0][0]==='l'?'Back':'Hide'),x[4]||(()=>hide(hidden+'|'+x[0]+'|'))))))),
      h('header',{className:'fHead'},h('h2',null,'Computers'),h('small',null,total+' of '+plural(space,'session')+' running'),all.length>8&&h('input',{'aria-label':'Search computers',placeholder:'Search',value:find,onChange:e=>seek(e.target.value)}),!adding&&h('button',{disabled:busy,onClick:async()=>{add(true);await go('machineAdd',{})}},'+ Add a computer')),
      adding&&h('section',{className:'fAdd'},
        h('div',null,h('b',null,'1'),h('strong',null,'On the other computer'),h('p',null,'Install DeepSeek Harness and Workstreams. Open Workstreams → Machines there, choose “Let this PC work for another one” and paste this code.'),pair?h('div',{className:'row'},h('code',null,pair.code),btn('Copy code',()=>copy(pair.code),'primary')):h('small',null,busy?'Preparing a code…':'The code was used or has expired.'),pair&&h('small',null,'It works once, until '+new Date(pair.until).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'. Accounts and keys stay on this PC.')),
        h('div',null,h('b',null,'2'),h('strong',null,'What may run there?'),h('button',{className:'fOption','aria-pressed':!!pair&&!pair.only,disabled:!pair,onClick:()=>go('machineAddFor',{projects:null})},h('strong',null,'All my projects'),h('small',null,'Also those you add later. For your own computers.')),h('button',{className:'fOption','aria-pressed':!!pair?.only,disabled:!pair,onClick:()=>!pair.only&&go('machineAddFor',{projects:[]})},h('strong',null,'Only these projects'),h('small',null,'For the computer of someone else. It gets the code of these only.')),
          pair?.only&&h('div',{className:'fChips'},...db.projects.map(p=>h('button',{key:p.id,className:'fChip','aria-pressed':pair.only.includes(p.id),onClick:()=>go('machineAddFor',{projects:pair.only.includes(p.id)?pair.only.filter(x=>x!==p.id):[...pair.only,p.id]})},(pair.only.includes(p.id)?'✓ ':'')+p.name)))),
        h('div',null,h('b',null,'3'),h('strong',null,pair?'Waiting for the computer…':'Done?'),h('p',null,'It appears below by itself, with what it has and what is missing for your projects. Windows may ask here whether DeepSeek Harness may accept connections: allow it for private networks.'),row(btn('New code',()=>go('machineAdd',pair?.only?{projects:pair.only}:{})),btn('Close',()=>{add(false);go('machineAddStop',{})})))),
      h('div',{className:'fList'},...rows.flatMap(m=>[h('button',{key:m.key,className:'fRow '+(m.why?'off':m.list.length||m.here?'':'free'),'aria-expanded':open===m.key,onClick:()=>{show(open===m.key?'':m.key);ask('')}},h('i',{className:'fDot','aria-hidden':true}),h('span',null,h('strong',null,m.name),h('small',null,[m.here&&'This PC',brief(m.facts)].filter(Boolean).join(' · '))),drive(m),bars(m),h('span',{className:'fSay'},h('span',null,line(m)),shortOf(m)),h('span',{className:'fGo','aria-hidden':true},'›')),open===m.key&&inside(m)].filter(Boolean)),
        free.length>0&&h('div',{className:'fRest'},h('span',null,'Free'),h('div',{className:'fChips'},...free.map(m=>chipOf(m,tight(m)?m.limit+' · only '+amount(m.facts.disk)+' free':m.limit)))),gone.length>0&&h('div',{className:'fRest'},h('span',null,'Not available'),h('div',{className:'fChips'},...gone.map(m=>chipOf(m,m.why)))),!seen.length&&h('div',{className:'fRest'},'No computer matches.')),
      toolsOn&&h('header',{key:'tools',className:'fHead kHead'},h('h2',null,'Tools'),h('small',null,'One version for all computers, in the folder '+kit.at+' here.'),off.length>0&&h('button',{className:'primary',disabled:busy||!ready1.length||all.some(m=>underway(m).length),title:'Installs the agreed version in the folder for tools wherever it is missing. What is installed elsewhere stays, but sessions no longer use it.',onClick:()=>go('machineKit',{})},all.some(m=>underway(m).length)?'Installing…':'Install the same everywhere'),h('button',{disabled:busy||!chosen.length||!(by||lastPlanner(db.projects[0]||{objectives:[]},db.projects)),title:'One session looks up how they are installed and writes that down. It uses quota once. After that, every computer installs and updates them without any.',onClick:async()=>{if(await go('recipes',{items:chosen,selection:by||lastPlanner(db.projects[0],db.projects)}))tick([])}},'Make the selected tools installable')),
      toolsOn&&(chosen.length>0||lacking.length>0)&&h('div',{key:'make',className:'kBar'},chosen.length?h('span',null,plural(chosen.length,'tool')+' selected. A session writes down how to install '+(chosen.length===1?'it':'them')+', which uses quota once.'):h('span',null,plural(lacking.length,'tool')+' cannot be installed from here yet.'),chosen.length>0&&picker(models||[],by||lastPlanner(db.projects[0]||{objectives:[]},db.projects),pickBy),lacking.some(n=>!chosen.includes(n))&&btn('Select all of them',()=>tick([...new Set([...chosen,...lacking])])),chosen.length>0&&btn('Select none',()=>tick([]))),
      toolsOn&&h('div',{key:'kit',className:'fList kit'},...kit.rows.flatMap(toolRow),kit.without&&h('p',{key:'without',className:'kNote'},listOf(kit.without)+(kit.without.length===1?' is':' are')+' not made for Python '+kit.python+', so '+(kit.without.length===1?'it is':'they are')+' left out. If a script needs '+(kit.without.length===1?'it':'them')+', type an older version of Python above, such as '+kit.python.replace(/^3\.(\d+).*/,(_,n)=>'3.'+(n-1))+'.'),...kit.others.flatMap(x=>[h('div',{key:x.name+x.version,className:'kRow'},box(x.name,x.name),h('strong',null,x.name),h('small',null,x.version||'no version'),h('div',{className:'fChips'},...x.on.map(id=>h('span',{key:id,className:'kChip'},named(id)))),h('small',{title:x.about},x.about)),recipeLine(x.name,x.name)]),...more1.flatMap(x=>[h('div',{key:'more '+x.need,className:'kRow'},box(x.need,x.label),h('strong',null,x.label),h('small',null,'not checked'),h('small',{className:'kWhy'},x.why),h('small',null,listOf(x.projects.map(id=>db.projects.find(p=>p.id===id)?.name).filter(Boolean)))),recipeLine(x.need)])),
      ...(all.length>1?(rows=>[h('header',{key:'roles',className:'fHead rHead'},h('h2',null,'Roles'),h('small',null,'These exceptions hold in every project. What a project says about the same role goes before.'),form?.p!=='*'&&btn('+ Add an exception',()=>draw({p:'*',role:'',kind:'only',to:'',words:''}))),
        (rows.length>0||form?.p==='*')&&h('div',{key:'rules',className:'fList rules1'},form?.p==='*'&&h('div',{className:'rForm'},ruleForm(form)),...rows)])(roleRows()):[]),
      db.projects.length>0&&h('header',{className:'fHead'},h('h2',null,'Projects'),h('small',null,all.length>1?'A step goes to any free computer that has what its project needs.':'What each one needs. Other computers get only work they have the tools for.')),
      db.projects.length>0&&h('div',{className:'fList'},...db.projects.map(p=>{
        const n=needs(p),k=all.filter(m=>takes(p,m)).length,on=part===p.id
        return h('div',{key:p.id,className:'fProject'},h('div',{className:'fTop'},h('button',{className:'fRow','aria-expanded':on,onClick:()=>{choose(on?'':p.id);point('');draw(null);type('')}},h('strong',null,p.name),h('span',{className:'fTags'},...n.list.map(x=>h('span',{key:x.need},x.label)),!n.list.length&&h('small',null,'No tools found in its files')),h('span',{className:'fFit'+(k*3<=all.length&&all.some(m=>!m.here&&!fit(p,m).no&&fit(p,m).missing)||k===1&&all.some(m=>!m.here&&!fit(p,m).no)?' few':'')},all.length>1?k===all.length?'Runs on all '+k:'Runs on '+k+' of '+all.length:'')),
          h('div',{className:'fRules'},n.hints.length>0&&h('span',{className:'fHint'},plural(n.hints.length,'question')),p.needs?.asking&&h('small',null,'Being checked…'),...(p.rules||[]).map(r=>h('span',{key:r.id,className:'fNeed rule'+(r.role&&general(r.role).length?' beats':''),title:r.role&&general(r.role).length?'For all projects: '+general(r.role).map(places).join(', '):undefined},sentence(r),r.role&&general(r.role).length>0&&h('small',null,'overrides'),h('button',{title:'Remove this exception','aria-label':'Remove: '+sentence(r),onClick:()=>go('machineRule',{project:p.id,drop:r.id})},'×')))),h('span',{className:'fGo','aria-hidden':true},'›')),on&&about(p))
      })),
      h('div',{className:'fFoot'},h('button',{'aria-expanded':panel==='work',onClick:()=>flap(panel==='work'?'':'work')},away?'Works for '+away.main+(away.state==='on'?'':' · not connected'):'Let this PC work for another one'),h('button',{'aria-expanded':panel==='net',onClick:()=>flap(panel==='net'?'':'net')},'Network and address')),
      panel==='work'&&h('section',{className:'group'},h('h3',null,'Let this PC work for another one'),...(away?[
          h('p',{key:1},(away.state==='on'?'Works for '+away.main+'. ':'Not connected to '+away.main+'. ')+(away.error||(away.running?plural(away.running,'session')+' '+(away.running===1?'runs':'run')+' here for it.':'Nothing runs here for it now.'))),
          h('div',{key:2,className:'autos'},flip('paused','Take new work','Turn this off when you need this computer yourself or take it with you. What runs now goes on.',!away.paused,()=>go('workerSet',{paused:!away.paused})),flip('full','Allow full access','Lets '+away.main+' run roles here without a sandbox. They can change anything on this computer.',!!away.full,()=>go('workerSet',{full:!away.full}))),
          drop==='leave'?h('div',{key:3,className:'refuse'},h('p',null,'Disconnect? Sessions that run here for '+away.main+' are stopped.'),row(btn('Disconnect',async()=>{if(await go('workerLeave',{}))ask('')},'danger'),btn('Back',()=>ask('')))):row(btn('Disconnect…',()=>ask('leave')))]:[
          h('p',{key:1},'Paste the code from the other computer. It can then run sessions here, in DeepSeek Harness’s sandbox, and install the tools its projects need into the folder of the worktrees. The sessions use the models of the other computer, not accounts that are signed in here. Only do this for a computer you trust.'),h('div',{key:2,className:'row'},input('Code from the other computer',code,write),btn(busy?'Connecting…':'Connect',async()=>{if(await go('workerJoin',{code}))write('')},'primary'))])),
      panel==='net'&&h('section',{className:'group'},h('h3',null,'Network and address'),h('p',null,'Other computers reach this one at '+((v.network.addresses||[]).join(', ')||'no address yet')+', port '+v.network.port+'. The connection is encrypted, and each computer has its own key. Enter an address only if they should use another one, for example a name on the internet.'),
        h('div',{className:'picks'},h('label',{className:'pick'},'Address',h(Line,{key:v.network.address||'',label:'Address of this computer',placeholder:'Automatic',value:v.network.address||'',save:address=>go('machinePort',{port:v.network.port,address})})),h('label',{className:'pick'},'Port',h(NumberField,{key:'p'+v.network.port,label:'Port',value:v.network.port||47821,min:1024,max:65535,save:port=>go('machinePort',{port,address:v.network.address})})))))
  }
  // The monitors as they stand on the desk. Which one is chosen: the same rule as in machines/screens.js.
  const sameScreen=(list,c)=>c&&(list.find(s=>s.x===c.x&&s.y===c.y&&s.w===c.w&&s.h===c.h)??list.find(s=>s.name===c.name&&s.w===c.w&&s.h===c.h))
  function Screens({list=[],value,save,look,size=1}){
    const on=sameScreen(list,value);if(!list.length&&!value)return h('small',null,'This computer does not say which monitors it has.')
    const left=Math.min(...list.map(s=>s.x)),top=Math.min(...list.map(s=>s.y)),wide=Math.max(1,...list.map(s=>s.x+s.w-left)),high=Math.max(1,...list.map(s=>s.y+s.h-top)),k=size*Math.min(300/wide,170/high)
    return h('div',{className:'screens'},
      list.length>0&&h('div',{className:'monitors',role:'group','aria-label':'Monitors',style:{width:wide*k,height:high*k}},...list.map((s,i)=>h('button',{key:s.name+i,'aria-pressed':s===on,'aria-label':'Monitor '+(i+1)+', '+s.w+' by '+s.h+(s.main?', main':''),className:s===on?'on':'',style:{left:(s.x-left)*k,top:(s.y-top)*k,width:s.w*k-4,height:s.h*k-4},onClick:()=>save({name:s.name,x:s.x,y:s.y,w:s.w,h:s.h})},h('b',null,/(\d+)$/.exec(s.name)?.[1]??i+1),h('small',null,s.main?'Main':s.w+' × '+s.h)))),
      value&&!on&&h('p',{role:'status',className:'warn'},'The monitor you chose is not connected. Until it is back, sessions open windows anywhere.'),
      row(h('button',{'aria-pressed':!value,className:value?'':'on',onClick:()=>value&&save(null)},'No preference'),look&&btn('Look again',look)))
  }
  function Settings({db,models,run,pick,found,upgrade,installing,force,tour}){
    const [chosen,choose]=K('settings part','work'),part=force||chosen
    return h('div',{className:'settings'},h('div',{className:'parts',role:'tablist','aria-label':'Settings'},...parted.map(([k,name,icon])=>h('button',{key:k,role:'tab','aria-selected':k===part,className:k===part?'on':'',onClick:()=>choose(k)},name,navIcon(icon),k==='updates'&&found?.next&&h('span',{className:'dot',title:'A new version is ready'})))),
      h('div',{key:part,className:'part'},
        part==='work'&&[themed('Sessions',
        setting(db.machines?.length?'Sessions at once on this PC':'Sessions at once',h(NumberField,{key:'limit'+(db.limit||2),label:'Sessions at once',value:db.limit||2,min:1,max:100,save:limit=>run('settings',{limit})}),'1 to 100, across all projects. Press Enter to save. The rest wait in the queue. A session that ran out of quota does not count while it waits. A milestone can have a lower limit of its own, on its page. How much quota has to be left is set on the Quota page. Many builds or tests at once can slow this computer down and upset timing tests. Lowering this never stops a running session.'),
        h('div',{className:'autos'},flip('warm','Keep waiting sessions ready','Claude forgets a conversation after 5 minutes, and the next step then pays for all of it again. While a session waits for a test or a command, Workstreams renews it every 4 minutes with a tiny request, for up to an hour. Nothing is added to the conversation. What it saved is under Costs → Efficiency.',db.warm!==false,()=>run('settings',{warm:db.warm===false})))),
        themed('Reviews',
        setting('Extra review rounds',h(NumberField,{key:'rounds'+(db.rounds??2),label:'Extra review rounds',value:db.rounds??2,min:0,max:100,save:rounds=>run('settings',{rounds})}),'0 to 100. Press Enter to save. When a reviewer asks for changes, the engineer fixes them and the review runs again. After this many extra rounds you decide. With 0 you are always asked.'),
        setting('Extra rounds for a plan',h(NumberField,{key:'planRounds'+(db.planRounds??2),label:'Extra rounds for a plan',value:db.planRounds??2,min:0,max:10,save:planRounds=>run('settings',{planRounds})}),'0 to 10. When a plan reviewer finds something that has to change, the planner corrects the plan and it is checked again. After this many extra rounds you get it with the points that are still open.'),
        setting('Fresh look after so many rounds',h(NumberField,{key:'fresh'+(db.fresh??5),label:'Fresh look after so many rounds',value:db.fresh??5,min:0,max:100,save:fresh=>run('settings',{fresh})}),'0 to 100, 0 for never. An Adviser then reads the findings of all rounds together, finds out why the work keeps coming back, and tells the next session how to finish. It uses the model of the reviewer and changes nothing.'),
        h('div',{className:'autos'},flip('sift','Check known gaps before you get the list','When a milestone is finished, or several reviews of one objective left gaps, one read-only session compares the list with the finished work. Gaps that are already fixed, named twice or planned in another objective come off the list.',db.sift!==false,()=>run('settings',{sift:db.sift===false})))),
        themed('Tests',
        setting(db.machines?.length?'Full test runs at once on this PC':'Full test runs at once',db.works?.suites?h('p',null,'Up to '+db.works.suites+'. '+db.works.main+' decides this, because this PC works for it.'):h(NumberField,{key:'suites'+(db.suites??1),label:'Full test runs at once',value:db.suites??1,min:1,max:8,save:suites=>run('settings',{suites})}),'1 to 8, across all projects. Press Enter to save. '+(db.machines?.length?'Your other computers have their own number, on the Machines page. ':'')+'More runs mean less waiting, but they share this computer: with more than one, tests that measure speed can fail although nothing is wrong. Lowering this never stops a run.'),
        setting('Longest full test run',h(NumberField,{key:'slot'+(db.slot??60),label:'Longest full test run',value:db.slot??60,min:5,max:600,unit:'minutes',save:slot=>run('settings',{slot})}),'The next session starts as soon as a run has ended. A run that takes longer than this is stopped, but only when others wait.')),
        themed('Your screen',setting(db.machines?.length?'Windows of sessions on this PC':'Windows of sessions',h(Screens,{list:db.hosts?.here?.facts?.screens,value:db.screen,save:screen=>run('settings',{screen}),look:()=>run('machineScreens'),size:1.4}),'Click the monitor on which sessions may open windows, for example to test a game. They are told to stay there and never to take the focus. A program can still ignore it. A rule in your project goes first.'+(db.machines?.length?' The other computers have their own choice on the Machines page.':''),undefined,true)),
        themed('Start page',setting('Start page',select(t('board'),['lead','timeline','activity','teams','quota','costs','project','machines','audit'].map(k=>[k,t(k)]),pageNow(db.front)||'',v=>run('settings',{front:v||'board'}),'Start page'),'The page that Workstreams opens with, and that a click on its name at the top brings you back to.'))],
        part==='models'&&[h(Defaults,{key:'planning',db,models,run}),h(Helpers,{key:'helpers',db,models,run}),h(Sources,{key:'sources',db,run})],
        part==='folders'&&themed('Worktrees',h(Home,{home:db.home||'',run,pick}),
        setting('Clean up worktrees',row((db.cleanup??24)>0&&h(NumberField,{key:'cleanup'+(db.cleanup??24),label:'Hours until a merged worktree is removed',value:db.cleanup??24,min:1,max:8760,unit:'hours after the merge',save:cleanup=>run('settings',{cleanup})}),btn((db.cleanup??24)>0?'Turn off':'Turn on',()=>run('settings',{cleanup:(db.cleanup??24)>0?0:24}))),
        (db.cleanup??24)>0?'Removes the folder of finished work this long after it was merged into its milestone or your project. Its branch, commits and reports stay. Files that Git ignores, such as build output and logs, are deleted with it. A folder with changes that are not committed, or that a program is using, is kept.':'Worktrees stay until you remove them on the page of the objective.')),
        part==='discord'&&h(Discord,{db}),
        part==='updates'&&h(Updates,{found,now:upgrade,installing}),part==='updates'&&themed('Help',setting('Tour',btn('Take the tour',tour),'Shows the way from adding a project to finished work, with the real controls.'),setting('Wiki',h('a',{href:'https://github.com/Hayaweh/dsh-workstreams/wiki',target:'_blank',rel:'noreferrer'},'Open the wiki'),'Explains every page and setting, with pictures, and what to do when something does not start.'))))
  }
  // A guided first round. It points at the real controls, and every step can be skipped.
  const word=(name,help)=>h('li',{key:name},h('strong',null,name),' '+help)
  const since=(db,base)=>db.projects.flatMap(p=>p.objectives.filter(o=>o.history[0].at>=base.at&&!o.parent))
  const steps=[
    {title:'Welcome to Workstreams',body:()=>[h('p',{key:1},'You describe what you want. AI sessions plan it, build it and check each other’s work. You decide what starts and what goes into your project.'),
      h('ul',{key:2},word('Project','A folder with your files.'),word('Milestone','A bigger goal. It is split into objectives.'),word('Objective','One job that one team can finish.'),word('Team','Roles that take turns, such as Engineer, then Reviewer.')),
      h('p',{key:3},'This tour takes you through your first milestone. What you do is real. Models are used only after you press Request plan.')]},
    {title:'Choose where the work happens',tab:'settings',part:'folders',spot:'home',body:()=>[h('p',{key:1},'Every objective gets its own copy of your project, called a worktree. Your own files stay as they are until you merge finished work.'),h('p',{key:2},'Check the folder for these copies. The suggested one is usually fine. A drive with plenty of space is best.')]},
    {title:'Add your project',tab:'project',spot:'add',open:true,task:'Choose the folder, give it a name and press Add project.',done:(db,base)=>db.projects.length>base.projects,
      body:()=>[h('p',{key:1},'The folder must be a Git repository with at least one commit. Git keeps the history of your files, and each worktree starts from the latest commit.'),h('details',{key:2},h('summary',null,'No Git in this folder yet?'),h('p',null,'Install Git, open a terminal in the folder and run these lines:'),h('pre',null,'git init\ngit add -A\ngit commit -m "Start"'))]},
    {title:'Check what the planner may read',tab:'project',to:'memory',spot:'memory',task:'Choose Use excerpts or Use no excerpts, if you are asked.',done:db=>!!db.projects[0]&&!pending(db.projects[0]),
      body:()=>[h('p',{key:1},'Workstreams looks for notes such as a README and collects short excerpts. They are sent to the models you choose, so check them for anything private.'),h('p',{key:2},'Planning waits until you have decided. When your notes change later, this page shows what is different.')]},
    {title:'Set up a team',tab:'teams',spot:'starter',task:'Open Feature team, choose a model for each role and press Save preset.',done:db=>db.presets.length>0,
      body:()=>[h('p',{key:1},'A team is a list of roles that work one after another. Later milestones reuse it.'),h('ul',{key:2},word('Workspace edits','for roles that change files.'),word('Read only','for reviewers. They can still build and test in their own copy.'),word('Full access','for work outside the project folder. Risky, so it asks you first.')),h('p',{key:3},'Tip: give the reviewer another model than the engineer. It notices other things.')]},
    {title:'Describe a milestone',tab:'project',to:'new',spot:'compose',task:'Choose Milestone, describe the result, pick a model and press Request plan.',done:(db,base)=>since(db,base).length>0,
      body:()=>[h('p',{key:1},'Say what should be true at the end, not how to do it. For example:'),h('pre',{key:2},'Visitors can search the recipe pages.\n- Results appear while typing\n- Works on a phone\n- The search has tests'),h('p',{key:3},'Request plan uses the model. Save to backlog keeps the idea for later and uses nothing.')]},
    {title:'Approve the plan',tab:'project',spot:'now',task:'Wait for the plan, check it and press Approve plan & start.',done:(db,base)=>since(db,base).some(o=>o.ready||o.index>=0&&!['backlog','staffing'].includes(o.state)),
      body:()=>[h('p',{key:1},'The planner reads your project and proposes objectives, their order and a team for each. That takes a few minutes. You can close this page meanwhile.'),h('p',{key:2},'Change anything you like. Use Revise plan if the whole direction is wrong.')]},
    {title:'Follow the work',tab:'board',spot:'lanes',body:()=>[h('ul',{key:1},word('Backlog','is not planned yet.'),word('To do','has an approved plan, or was paused by you.'),word('In progress','is being planned, built or reviewed.'),word('Needs attention','waits for you.'),word('Accepted','is done.')),h('p',{key:2},'Look at Needs attention first. Timeline shows the same work over time.')]},
    {title:'Read a review',tab:'project',spot:'now',body:()=>[h('p',{key:1},'A reviewer reports which version it checked, which tests ran and what has to change. You find that under Steps, when you open the step of the reviewer.'),h('p',{key:2},'If something must change, the engineer fixes it and the review runs again by itself. After a few rounds, or when a decision is yours, the objective asks you and waits.')]},
    {title:'Accept the result',tab:'project',spot:'now',task:'When everything has passed, press Accept & merge into project.',done:(db,base)=>since(db,base).some(o=>o.state==='accepted'),
      body:()=>[h('p',{key:1},'Finished objectives are collected in the milestone. Only this last step changes your own project folder. Try the result first: its folder is shown under Details.')]},
    {title:'Let it run by itself',tab:'project',to:'settings',spot:'auto',body:()=>[h('p',{key:1},'In the project settings, under Unattended work, you choose what happens without a click: starting approved plans, approving plans, approving other teams and accepting results. Each has its own switch.'),h('p',{key:2},'Quota shows what is left of your subscriptions. There you can keep some for reviews and spread it over the week. Settings can connect Discord, so that you hear when you are needed.')]},
    {title:'That was the whole round',tab:'board',body:()=>[h('p',{key:1},'Add ideas to the backlog whenever you have them. You find this tour again under Settings → Updates.')]}
  ]
  function Tour({db,at,go}){
    const [small,fold]=S(false),x=steps[at.step],{step,base}=at,done=x.done?.(db,base)
    E(()=>{
      const el=root,clear=keep=>{for(const y of el?.querySelectorAll('[data-spot]')||[])if(y!==keep)y.removeAttribute('data-spot')}
      const mark=()=>{
        const y=x.spot&&!small?[...el.querySelectorAll('[data-tour="'+x.spot+'"]')].find(y=>y.offsetParent):undefined;clear(y)
        if(!y||y.dataset.spot)return
        y.dataset.spot='on';for(let d=y.closest('details');d;d=d.parentElement.closest('details'))d.open=true
        y.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
      }
      if(!el)return;mark();const timer=setInterval(mark,500);return()=>{clearInterval(timer);clear()}
    },[step,small])
    if(small)return h('button',{className:'tourPill',onClick:()=>fold(false)},`Tour · ${step+1} of ${steps.length}`+(done?' ✓':''))
    return h('section',{className:'tour',role:'dialog','aria-label':'Tour'},h('div',{className:'tourTop'},h('small',null,`${step+1} of ${steps.length}`),h('span',null,btn('Hide',()=>fold(true)),btn('End tour',()=>go(-1)))),
      h('progress',{value:step+1,max:steps.length,'aria-label':'Tour progress'}),h('h2',null,x.title),...x.body(),
      x.task&&h('p',{className:'todo'+(done?' ok':''),role:'status'},done?'✓ Done':x.task),
      h('div',{className:'tourTop'},step>0?btn('Back',()=>go(step-1)):h('span'),btn(step===steps.length-1?'Finish':x.task&&!done?'Skip this step':'Next',()=>go(step+1),x.task&&!done?'':'primary')))
  }
  // One header, then one kind of information at a time.
  const taskCSS=`
  .wsb .task>div{min-width:0}.wsb .desk .task .head{padding:20px 24px;margin:0 0 14px;background:var(--surface);border-top:3px solid var(--tone)}.wsb .task .headTop{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:14px 28px}.wsb .task .headTop>.headline{flex:1 1 400px;min-width:0;margin:0;gap:12px}.wsb .task .headline h2{font-size:20px}.wsb .task .headline progress{max-width:560px}.wsb .task .acts{display:flex;flex-wrap:wrap;gap:8px}.wsb .task .acts button{margin:0}
  .wsb .task .head>aside,.wsb .task .head>p{margin:14px 0 0}.wsb .task .waiting{color:var(--quiet);font-size:13px}.wsb .task button.crumb,.wsb .task button.link{border:0;background:none;padding:0;margin:0;color:var(--quiet);font-size:13px;text-align:left}.wsb .task button.crumb{display:block;margin:0 0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .task button.link{color:inherit;text-decoration:underline;text-underline-offset:3px}.wsb .task button.crumb:hover{color:inherit;text-decoration:underline}
  .wsb :is(.task,.leads) .views{display:flex;flex-wrap:wrap;gap:2px 22px;border-bottom:1px solid var(--edge);margin:22px 0 18px}.wsb :is(.task,.leads) .views button{display:flex;align-items:center;gap:7px;margin:0 0 -1px;padding:9px 2px;border:0;border-bottom:2px solid transparent;border-radius:0;background:none;color:var(--quiet);font-size:14px;font-weight:550}.wsb :is(.task,.leads) .views button:hover,.wsb :is(.task,.leads) .views .on{color:inherit}.wsb :is(.task,.leads) .views .on{border-bottom-color:#6292ef}.wsb :is(.task,.leads) .views .count.warn{padding:0 7px;border-radius:7px;color:#db982f}.wsb .panel[hidden]{display:none}
  .wsb .task .stages{display:grid;gap:26px;margin:0}.wsb .task .stage h3{display:flex;align-items:center;gap:10px;margin:0 0 6px;font-size:13px;color:inherit}.wsb .task .stage .count{font-weight:500;color:var(--quiet)}
  .wsb .task .piece{display:grid;grid-template-columns:9px 58px minmax(0,1fr) 132px 128px;gap:14px;align-items:center;width:100%;margin:0;padding:11px 12px;border:0;border-top:1px solid var(--edge);border-radius:0;background:none;text-align:left;font-size:14px}.wsb .task .piece:is(:last-child,.rolls>:nth-last-child(2)){border-bottom:1px solid var(--edge)}.wsb .task .piece:hover{background:var(--soft)}.wsb .task .piece .dot{margin:0}.wsb .task .piece .key{justify-self:start}.wsb .task .piece .what{display:grid;gap:2px;min-width:0}.wsb .task .piece strong{font-weight:550}.wsb .task .piece .far{display:flex;align-items:center;gap:9px}.wsb .task .piece progress{flex:1;min-width:0;height:4px}.wsb .task .piece small,.wsb .task .time{font-variant-numeric:tabular-nums}.wsb .task .piece.slim{grid-template-columns:9px 58px minmax(0,1fr) auto;padding:9px 4px}
  .wsb .task .mark{font-size:13px;color:color-mix(in srgb,var(--tone) 70%,var(--dsw-alias-label-primary))}.wsb .task .mark small{color:inherit}
  .wsb .desk .task .step{margin:0;padding:0;border:0;border-top:1px solid var(--edge);border-radius:0;box-shadow:none;background:none}.wsb .desk .task .step:last-of-type{border-bottom:1px solid var(--edge)}.wsb .desk .task .step>summary{display:grid;grid-template-columns:9px minmax(0,1.1fr) minmax(0,1.2fr) minmax(0,1fr) 78px 12px;gap:14px;align-items:center;margin:0;padding:12px;font-size:14px;letter-spacing:0}.wsb .desk .task .step>summary:hover{background:var(--soft)}.wsb .task .step .dot{margin:0}.wsb .task .step strong{font-weight:550}.wsb .task .step .time{text-align:right}.wsb .desk .task .step[open]{background:var(--soft)}.wsb .task .step.off>summary>:is(strong,.mark){color:var(--quiet);font-weight:450}
  .wsb .task .task1,.wsb .task .report{margin:0 12px 0 35px;padding:14px 0;border-top:1px solid var(--edge)}.wsb .task .task1 h4{margin:0 0 4px;font-size:12px;color:var(--quiet)}.wsb .task .task1 .prose{max-width:95ch}.wsb .desk .task details.task1{border-width:1px 0 0;border-radius:0;box-shadow:none;background:none}.wsb .desk .task details.task1>summary{margin:0;font-size:13px;color:var(--quiet)}.wsb .task .report .by{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px}.wsb .task .report .by button{margin:0;padding:5px 10px}.wsb .task .report .prose{max-width:100ch}
  .wsb .desk .task details.past{margin:0;padding:0;border:0;border-top:1px solid var(--edge);border-radius:0}.wsb .desk .task details.past>summary{margin:0;padding:12px 12px 12px 35px;font-size:14px;color:var(--quiet)}.wsb .ran td:nth-child(2){min-width:min(230px,28vw)}.wsb .task .limit{display:flex;align-items:center;gap:12px;margin:16px 0 0}.wsb .task .limit:has(input){flex-wrap:wrap;margin:16px 0}.wsb .task .limit label{display:flex;align-items:center;gap:10px;margin:0}.wsb .task .limit input{width:96px;margin:0}.wsb .task .limit .warn{color:#db982f}
  .wsb .desk .task .clash{padding:14px 18px;margin:0 0 12px;border-color:color-mix(in srgb,#db982f 45%,transparent)}.wsb .desk .task .clash>summary{font-size:14px}.wsb .task .files{margin:0 0 12px;padding:0;list-style:none;font:12.5px/1.8 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
  .wsb .desk .task .panel section{padding:18px 22px}.wsb .task .panel section .goal{max-width:100ch;line-height:1.65;margin:10px 0 0;overflow-wrap:anywhere}.wsb .task .said{padding:12px 0;border-top:1px solid var(--edge)}.wsb .task .said p{margin:4px 0 0;max-width:95ch;white-space:pre-wrap}.wsb .task ol.past{margin:0;padding:0;list-style:none}.wsb .task ol.past li{display:grid;grid-template-columns:170px 96px minmax(0,1fr);gap:12px;padding:8px 0;border-top:1px solid var(--edge);font-size:13px}.wsb .task ol.past b{font-weight:550}
  .wsb .create{display:inline-flex;align-items:center;gap:9px;margin:0;padding:11px 18px;border-color:#2f6fe4;background:#2f6fe4;color:#fff;font-weight:650;white-space:nowrap;box-shadow:0 3px 14px #2f6fe455}.wsb .create span{display:grid;place-items:center;height:16px;margin-top:-3px;font-size:21px;line-height:1;font-weight:500}.wsb .create:hover{background:#2560cd;border-color:#2560cd}.wsb .projects .create{font-size:14px}
  .wsb .desk.solo{display:block;margin-top:14px}.wsb .hero .foot .create{margin-left:auto}.wsb .hero .foot{align-items:center}
  .wsb .crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:4px 0;margin:0 0 14px;font-size:13px}.wsb .crumbs>span{display:inline-flex;align-items:center;min-width:0}.wsb .crumbs i{margin:0 10px;color:var(--quiet);font-style:normal}.wsb .crumbs b{font-weight:600}.wsb .crumbs button{margin:0;padding:0;border:0;background:none;color:var(--quiet);text-align:left}.wsb .crumbs button:hover{color:inherit;text-decoration:underline;text-underline-offset:3px}
  .wsb .desk .task .lot{margin:0 0 26px;padding:0;border:0;border-radius:0;box-shadow:none;background:none}.wsb .desk .task .lot>summary{padding:4px 0;font-size:15px;font-weight:600}.wsb .desk .task .lot[open]>summary{margin:0 0 6px}.wsb .lot>summary .dot{margin:0}.wsb .task .piece .count{margin-left:9px;font-size:11px;font-weight:500}
  .wsb .task .first{padding:44px 20px;border:1px dashed var(--edge);border-radius:14px;text-align:center}.wsb .task .first :is(h2,p){margin:0 0 8px}
  .wsb .takeBack{display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center}.wsb .wordsTop{display:flex;justify-content:space-between;align-items:flex-start;gap:12px 20px}.wsb .wordsTop>button{margin:0;flex:none}.wsb .words{display:grid;gap:14px}.wsb .words h2{margin:0;align-self:center}.wsb .words textarea{min-height:320px}.wsb .more{max-width:1000px}.wsb .desk .task .maker{max-width:1000px;padding:24px 28px}.wsb .desk .maker>h2{margin:0 0 16px;font-size:20px}.wsb .maker .where{display:flex;align-items:center;gap:12px;margin:0 0 12px;font-size:13px;color:var(--quiet)}.wsb .maker .kinds button{padding:14px 16px}.wsb .maker .kinds small{margin-top:3px}.wsb .maker .length{display:block;text-align:right}.wsb .maker .over{color:#e06d49}
  .wsb .maker .waits{display:grid;gap:4px;justify-items:start;margin-top:14px}.wsb .maker .waits>.line{width:100%}.wsb .maker .ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:14px;margin-top:20px}.wsb .maker .ways>div{padding:16px 18px;border:1px solid var(--edge);border-radius:12px}.wsb .maker .ways h3{margin:0;font-size:14px}
  @container(max-width:760px){.wsb .task .piece{grid-template-columns:9px 52px minmax(0,1fr) auto}.wsb .task .piece .far{display:none}.wsb .desk .task .step>summary{grid-template-columns:9px minmax(0,1fr) auto 12px}.wsb .task .step .model,.wsb .task .step .time{display:none}.wsb .task ol.past li{grid-template-columns:1fr}.wsb .task .task1,.wsb .task .report{margin-left:12px}}`
  const usageCSS=`
  .wsb .metric .asks{padding:2px 9px;border-radius:99px;color:color-mix(in srgb,#d89433 72%,CanvasText);background:color-mix(in srgb,#d89433 16%,transparent);white-space:nowrap}.wsb .question{white-space:pre-line}.wsb .mailbox{display:grid;gap:10px;margin:12px 0 4px;justify-items:start}.wsb .mailbox>div{width:100%;box-sizing:border-box}.wsb .mailrow{padding:10px 14px;border-left:3px solid #568ee9;border-radius:4px 10px 10px 4px;background:color-mix(in srgb,#568ee9 9%,transparent)}.wsb .mailrow p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.wsb .mailrow small span{margin-left:10px;color:color-mix(in srgb,#db982f 80%,CanvasText)}.wsb .mailrow small span.read{color:color-mix(in srgb,#24ae8b 80%,CanvasText)}.wsb .optlist{display:grid;gap:14px;margin:0 0 14px}.wsb .optlist>div{display:grid;gap:8px}.wsb .optlist .question{margin:0}.wsb .optrow{display:flex;align-items:center;gap:14px;width:100%;margin:0;padding:12px 15px;border:1px solid var(--edge);border-radius:12px;background:var(--surface,transparent);text-align:left;font-weight:400;line-height:1.5;white-space:normal}.wsb .optrow::before{content:'';box-sizing:border-box;flex:none;width:18px;height:18px;border:2px solid color-mix(in srgb,CanvasText 38%,transparent);border-radius:50%}.wsb .optrow>span:first-of-type{flex:1;min-width:0}.wsb .optrow>span>small{display:block;margin-top:3px}.wsb .optrow>.pill{flex:none}.wsb .optrow.on{border-color:#24ae8b;background:color-mix(in srgb,#24ae8b 13%,transparent)}.wsb .optrow.on::before{border:5px solid #24ae8b}.wsb .choices{display:grid;gap:8px;margin-top:4px}.wsb .choice{display:grid;grid-template-columns:minmax(190px,max-content) 1fr;align-items:center;gap:6px 14px}.wsb .choice button{margin:0;width:100%}.wsb .todo{margin:0 0 12px}@media(max-width:640px){.wsb .choice{grid-template-columns:1fr}}
  .wsb .files1{display:grid;gap:8px;min-width:0}.wsb .files1 textarea{max-height:38vh}.wsb .given{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.wsb .file{display:inline-flex;align-items:center;gap:8px;max-width:100%;padding:3px 4px 3px 11px;border:1px solid var(--edge);border-radius:9px;font-size:13px;overflow-wrap:anywhere}.wsb .file button{margin:0;padding:0 8px;min-height:24px;border:0;background:none;font-size:16px;line-height:1}.wsb .attach{position:relative;display:inline-flex;overflow:hidden;padding:6px 12px;border:1px dashed var(--edge);border-radius:9px;font-size:13px;cursor:pointer}.wsb .attach:is(:hover,:focus-within){border-color:#528ff2}.wsb .attach input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
  .wsb .pill.armed{display:inline-block;margin:0 0 0 8px;padding:1px 9px;font-weight:600;color:#fff;background:#c43d33}.wsb :is(.builder,.panel,.card,section) small.warn{color:#e06d49}.wsb .risk{margin:4px 0 12px;padding:12px 16px;border:1px solid #c43d33;border-radius:10px;background:color-mix(in srgb,#c43d33 11%,transparent)}.wsb .risk ul{margin:8px 0 12px;padding-left:20px;display:grid;gap:5px;font-weight:400}
  .wsb .tlGrid b{position:absolute;top:30px;bottom:0;background:color-mix(in srgb,currentColor 9%,transparent)}.wsb .tlGrid b.rest{background:repeating-linear-gradient(135deg,color-mix(in srgb,#9a7f63 34%,transparent) 0 5px,color-mix(in srgb,#9a7f63 16%,transparent) 5px 10px)}.wsb .track .nap{position:absolute;top:0;bottom:0;display:grid;place-items:center;overflow:hidden;font-size:11.5px;font-weight:500;color:var(--quiet);white-space:nowrap}
  .wsb .autos{display:grid;gap:8px;margin:4px 0 10px}.wsb .autos .auto1{display:flex;align-items:center;justify-content:space-between;gap:18px;width:100%;margin:0;padding:13px 16px;text-align:left;border-radius:12px}.wsb .autos .auto1 span{min-width:0}.wsb .autos .auto1 strong{display:block;font-weight:600}.wsb .autos .auto1 small{display:block;margin-top:2px;font-weight:400;color:var(--quiet)}.wsb .autos .auto1 i{flex:none;position:relative;width:40px;height:22px;border-radius:22px;background:color-mix(in srgb,var(--quiet) 38%,transparent);transition:background .15s}.wsb .autos .auto1 i:after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}.wsb .autos .on i{background:#2f9e6d}.wsb .autos .on i:after{left:21px}.wsb .autos .part i{background:#c98a2b}.wsb .autos .part i:after{left:12px}.wsb .autos .on{border-color:color-mix(in srgb,#2f9e6d 55%,transparent);background:color-mix(in srgb,#2f9e6d 9%,transparent)}.wsb .autos .all{margin-bottom:6px;background:var(--soft)}.wsb .autos .all.on{background:color-mix(in srgb,#2f9e6d 16%,transparent)}.wsb .now .revise{margin-top:14px}.wsb .asking{display:grid;gap:8px;margin-top:10px}.wsb .asking>*{margin:0;min-width:0}.wsb .asking .warn{color:#e06d49}.wsb .now .wanted,.wsb .head .wanted,.wsb .wanted{margin-top:14px;padding:12px 16px;border-left:3px solid #db982f}.wsb .wanted p{margin:4px 0 10px;white-space:pre-wrap;overflow-wrap:anywhere}@media(prefers-reduced-motion:reduce){.wsb .autos i,.wsb .autos i:after{transition:none!important}}
  .wsb .planItem .teamBar .pill{white-space:nowrap}.wsb .pill.fresh{display:inline-block;margin:0 0 0 8px;padding:1px 9px;background:color-mix(in srgb,#db982f 24%,transparent)}.wsb .planItem .role .why{margin:4px 0;color:var(--dsw-alias-label-primary)}
  .wsb .swaps>.planItem{margin:10px 0 4px}.wsb .swaps .role{grid-template-columns:minmax(110px,25%) minmax(0,1fr)}.wsb .swaps .role .row{gap:8px}.wsb .swaps .role .row select{margin:3px 0}
  .wsb .tile.dry,.wsb .kids .tile.dry{border-color:color-mix(in srgb,var(--tone) 60%,transparent);background:color-mix(in srgb,var(--tone) 13%,var(--surface))}.wsb .tile.dry .top small{color:color-mix(in srgb,var(--tone) 70%,var(--dsw-alias-label-primary));font-weight:600}
  .wsb .heading.sorted{justify-content:space-between}.wsb .heading.sorted>.heading{margin:0}.wsb .heading.sorted>select{width:auto;margin:0;font-size:12px;padding:5px 26px 5px 10px}.wsb .usage>div:first-child>.heading{margin-top:4px}.wsb .usage section{margin:0 0 14px;padding:18px 22px}.wsb .usage aside{font-size:13px}.wsb .usage .top{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin:0 0 14px}.wsb .usage .top h2{margin:0}.wsb .usage .top>small,.wsb .usage .top>strong{margin-left:auto}
  .wsb .spot{display:inline-block;width:10px;height:10px;margin-right:9px;border-radius:3px;background:var(--tone)}.wsb .usage .keys{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:12.5px;color:var(--quiet)}.wsb .usage .keys span{display:flex;align-items:center;gap:7px}.wsb .usage .keys i{width:10px;height:10px;border-radius:3px;background:var(--tone)}.wsb .usage .under{margin:0 2px 8px}
  .wsb .usage .plan{border-top:3px solid var(--tone,var(--edge))}.wsb .gauge .top>strong{font-size:30px;line-height:1.1;font-weight:650;color:var(--tone);font-variant-numeric:tabular-nums}.wsb .gauge .top strong small{font-size:13px;font-weight:400}.wsb .plan .gauge .top{margin:0 0 12px}.wsb .plan .gauge p{margin:13px 0 9px;font-size:15px;font-weight:600}.wsb .plan .gauge p small{margin-top:3px;font-weight:400}.wsb .plan .gauge p.ahead{color:color-mix(in srgb,#24ae8b 80%,var(--dsw-alias-label-primary))}.wsb .worth{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0 0}.wsb .worth>div{padding:9px 13px;border-radius:11px;background:var(--soft)}.wsb .worth small{display:block}.wsb .worth strong{font-size:19px;line-height:1.35;font-weight:650;font-variant-numeric:tabular-nums}.wsb .worth>div:first-child{background:color-mix(in srgb,#528ff2 14%,transparent)}.wsb .fitting td strong{display:block;font-size:16px;line-height:1.3;font-weight:650}.wsb .fitting td strong.low{color:color-mix(in srgb,#e8962c 72%,var(--dsw-alias-label-primary))}.wsb .fitting td small{display:block;font-size:12px}.wsb .fitting td.none{color:var(--quiet)}.wsb .fitting td.few{opacity:.6}.wsb .usage .fitting thead th small{margin-left:0}.wsb .usage .fitting tbody th{padding-left:27px}.wsb .usage .fitting .kindRow th{padding:15px 8px 6px;font-size:12px;color:var(--quiet)}.wsb .usage .fitting tbody .kindRow:hover{background:none}.wsb .facts{margin:0 0 9px}.wsb .facts>div{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-top:1px solid var(--edge);font-size:13px}.wsb .facts span{color:var(--quiet)}.wsb .facts b{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}.wsb .plan .gauge p.low{color:color-mix(in srgb,#e8962c 72%,var(--dsw-alias-label-primary))}.wsb .gauge>small{display:block}
  .wsb .tank{position:relative;height:14px;border-radius:7px;background:var(--soft);overflow:hidden}.wsb .tank i{position:absolute;inset:0 auto 0 0;background:var(--tone)}.wsb .tank .soon{opacity:.38}
  .wsb .bills{display:grid;grid-template-columns:1.5fr repeat(3,1fr);gap:14px;margin:0 0 12px}.wsb .bills>div{padding:14px 18px;border:1px solid var(--edge);border-radius:14px}.wsb .bills small{display:block}.wsb .bills strong{font-size:24px;line-height:1.3;font-weight:650;font-variant-numeric:tabular-nums}.wsb .bills .all{background:color-mix(in srgb,#528ff2 13%,transparent);border-color:color-mix(in srgb,#528ff2 40%,transparent)}.wsb .bills .all strong{font-size:32px;line-height:1.15}
  .wsb .chart{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px}.wsb .scale{display:flex;flex-direction:column;justify-content:space-between;height:170px;text-align:right}.wsb .scale small{line-height:1;font-size:11.5px;font-variant-numeric:tabular-nums}
  .wsb .plot{display:flex;gap:4px;height:170px;margin:5px 0 24px;background:linear-gradient(var(--edge),var(--edge)) 0 0/100% 1px no-repeat,linear-gradient(var(--edge),var(--edge)) 0 50%/100% 1px no-repeat,linear-gradient(var(--edge),var(--edge)) 0 100%/100% 1px no-repeat}.wsb .col{position:relative;display:flex;flex:1 1 0;flex-direction:column;justify-content:flex-end;min-width:0}.wsb .col:hover{background:var(--soft)}
  .wsb .stack{display:flex;flex-direction:column-reverse;gap:1px;min-height:0;border-radius:4px 4px 0 0;overflow:hidden}.wsb .stack i{flex:1 1 0;min-height:1px;background:var(--tone);opacity:.88}.wsb .col.now .stack i{opacity:1}.wsb .col>small{position:absolute;top:calc(100% + 7px);left:50%;transform:translateX(-50%);font-size:11.5px;white-space:nowrap}.wsb .col.now>small{color:var(--dsw-alias-label-primary);font-weight:600}
  .wsb .level{display:inline-block;min-width:62px}.wsb .level.none{color:var(--quiet)}.wsb .level>i{display:block;height:4px;margin-top:5px;border-radius:9px;background:var(--soft);overflow:hidden}.wsb .level>i>i{display:block;height:4px;margin-left:auto;border-radius:9px;background:var(--tone)}.wsb .spend .model .level>i{height:3px;opacity:.7}.wsb .spend .few{opacity:.55}.wsb .usage .spend th small{margin-left:19px}.wsb .usage .spend .model th{padding-left:27px}.wsb .usage .spend tbody tr:hover{background:var(--soft)}
  .wsb .usage button.plain{margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:600}.wsb .usage button.plain:hover{text-decoration:underline}.wsb .usage .bills+aside{margin:0 0 14px}.wsb .usage .spend :is(th,td){vertical-align:top}.wsb .usage .spend .model :is(th,td){padding-block:3px 5px;border:0}.wsb .usage .spend tr:has(+.model) :is(th,td){border:0;padding-bottom:4px}.wsb .usage .spend .model:has(+tr:not(.model)) :is(th,td),.wsb .usage .spend .model:last-child :is(th,td){padding-bottom:11px;border-bottom:1px solid var(--edge)}
  .wsb .start{display:grid;grid-template-columns:200px minmax(0,1fr) 90px;gap:18px;align-items:center;padding:7px 0}.wsb .start strong{font-weight:600}.wsb .start>b{font-variant-numeric:tabular-nums}.wsb .start b small{font-weight:400}.wsb .start .bar{display:flex;gap:3px;height:26px}.wsb .start .bar i{display:grid;place-items:center;flex:1 1 0;min-width:4px;border-radius:5px;background:color-mix(in srgb,var(--tone) 78%,transparent);color:#fff;font-size:12.5px;font-style:normal;font-weight:600}
  @container(max-width:760px){.wsb .bills{grid-template-columns:repeat(3,1fr);gap:10px}.wsb .bills>div{padding:10px 12px}.wsb .bills .all{grid-column:1/-1}.wsb .bills strong{font-size:19px}.wsb .usage section{padding:14px}.wsb .plot{gap:2px}.wsb .start{grid-template-columns:minmax(0,1fr) auto;gap:4px 12px}.wsb .start .bar{grid-column:1/-1;order:2}.wsb .spend :is(th,td){padding-inline:6px}.wsb .level{min-width:44px}}
  .wsb .usage .segments.parted{margin:0 0 6px}.wsb .usage .efficiency>.heading{margin:14px 0 12px;flex-wrap:wrap;gap:10px}.wsb .sift{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.wsb .sift>select{width:auto;max-width:210px;margin:0}.wsb .efficiency .bills{grid-template-columns:repeat(4,minmax(0,1fr))}.wsb .usage .efficiency .top>button{margin:0}.wsb .efficiency .spread{align-items:stretch}
  .wsb .efficiency .plot{position:relative;margin-bottom:28px}.wsb .col.few .stack{opacity:.32}.wsb .flag{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid color-mix(in srgb,#9a7ce8 85%,CanvasText);font-style:normal;z-index:2}.wsb .flag:before{content:'';position:absolute;inset:0 -5px}.wsb .flag.soft{border-left:1px dashed var(--quiet);opacity:.55}.wsb .flag b,.wsb .flagNo{display:grid;place-items:center;min-width:19px;height:19px;border-radius:99px;background:#7c5fd3;color:#fff;font-size:11.5px;line-height:1;font-weight:650;font-variant-numeric:tabular-nums}.wsb .flag b{position:absolute;left:0;transform:translate(-50%,-6px)}
  .wsb .curve{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}.wsb .bead{position:absolute;left:50%;width:9px;height:9px;border-radius:50%;background:var(--tone);box-shadow:0 0 0 2px var(--surface);transform:translate(-50%,50%);z-index:1}.wsb .bead.few{background:var(--surface);box-shadow:inset 0 0 0 2px var(--tone)}.wsb .usage button.pin{margin:0;padding:0;border:0;border-radius:4px 4px 0 0;background:none;box-shadow:none;align-items:stretch;height:100%}.wsb .usage button.pin:hover{background:var(--soft)}.wsb .stack.cut{border-radius:0}.wsb .stack.cut:before{content:'';order:9;flex:none;height:3px;background:repeating-linear-gradient(90deg,var(--surface) 0 3px,transparent 3px 6px)}.wsb .over{position:absolute;top:24px;left:50%;transform:translateX(-50%);z-index:1;writing-mode:vertical-rl;color:#fff;font-size:11.5px;font-weight:650;line-height:1;font-variant-numeric:tabular-nums;text-shadow:0 0 3px rgba(0,0,0,.55)}.wsb .ends{display:flex;justify-content:space-between;margin:-20px 0 6px 40px}
  .wsb .usage .efficiency .spend th[scope=row]{white-space:normal;min-width:240px}.wsb .usage .efficiency .spend th small{display:block;margin:2px 0 0}.wsb .what{display:flex;gap:11px;align-items:flex-start;text-wrap:pretty}.wsb .flagNo{flex:none;margin-top:1px}.wsb .efficiency td{white-space:nowrap;font-variant-numeric:tabular-nums}.wsb .efficiency td .few{opacity:.45}.wsb .efficiency .to{margin:0 6px;color:var(--quiet)}.wsb .verdict.good{color:color-mix(in srgb,#24ae8b 80%,var(--dsw-alias-label-primary))}.wsb .verdict.bad{color:color-mix(in srgb,#e8962c 72%,var(--dsw-alias-label-primary))}.wsb .verdict.mixed{color:#e0a03c}.wsb .usage button.drop{margin-top:4px;font-size:12px;font-weight:400;color:var(--quiet)}.wsb .tweak{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}.wsb .tweak input{margin:0;width:auto}.wsb .tweak input:first-child{flex:1 1 280px}.wsb .tweak button{margin:0}
  .wsb .ideas article{display:flex;justify-content:space-between;gap:20px;padding:14px 0;border-top:1px solid var(--dsw-alias-border-l1)}.wsb .ideas article>div:first-child{flex:1;min-width:0;max-width:760px}.wsb .ideas p{margin:4px 0 8px;color:var(--quiet);text-wrap:pretty}.wsb .ideas ol{margin:4px 0 10px;padding-left:20px}.wsb .ideas li{margin:3px 0}.wsb .ideas .row{display:flex;flex-wrap:wrap;gap:8px}.wsb .usage .ideas button{margin:0}.wsb .gain{flex:none;text-align:right}.wsb .gain b{display:block;font-size:19px;font-variant-numeric:tabular-nums;color:color-mix(in srgb,#24ae8b 80%,var(--dsw-alias-label-primary))}
  .wsb .ideas dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 18px;margin:0;padding:12px 0 4px;border-top:1px solid var(--dsw-alias-border-l1);font-size:13px}.wsb .ideas dt{font-weight:600}.wsb .ideas dd{margin:0;color:var(--quiet)}.wsb .usage .ideas dd button{margin-left:10px;font-size:12px}
  @container(max-width:760px){.wsb .efficiency .bills{grid-template-columns:repeat(2,minmax(0,1fr))}.wsb .efficiency .bills .all{grid-column:auto}.wsb .efficiency .bills .all strong{font-size:19px}}
  `
  const newCSS=`
  .wsb .hush{display:grid;justify-items:start;gap:10px;margin:18px 0;padding:26px;border:1px dashed var(--edge);border-radius:14px}.wsb .hush>*{margin:0}.wsb .hero+.halt,.wsb .hero+.restAsk{margin-top:16px}.wsb .hero .doing{display:flex;flex-direction:row;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}.wsb .hero .doing button{margin:0}.wsb .restAsk{margin:0 0 18px;padding:16px 20px;border:1px solid color-mix(in srgb,CanvasText 14%,transparent);border-radius:14px}.wsb .restAsk .heading,.wsb .restAsk .heading h2{margin:0}.wsb .restAsk .heading button{margin:0 0 0 auto}.wsb .restWays{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:16px 24px;margin:14px 0}.wsb .restWays>div{display:grid;gap:8px;align-content:start}.wsb .restWays button{margin:0;justify-self:start}.wsb .restWhen{display:flex;align-items:center;gap:10px;margin:0 0 10px}.wsb .restWhen select{width:auto;margin:0}.wsb .count.round{white-space:nowrap}.wsb .count.round.warn{color:color-mix(in srgb,#d89433 78%,CanvasText);background:color-mix(in srgb,#d89433 18%,transparent)}.wsb .halt{border-bottom:0;margin:0 0 16px;padding:10px 14px;border-radius:0 12px 12px 0;background:color-mix(in srgb,#d89433 9%,transparent)}.wsb .sifters{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}.wsb :is(.choices,.sifters) button{display:flex;align-items:center;gap:7px;margin:0;padding:6px 12px;border-radius:99px;font-size:13px}.wsb :is(.choices,.sifters) .count{font-size:11px}
  .wsb .journal{margin-top:14px}.wsb .journal section{margin:0 0 18px;padding:20px 22px}.wsb .journal h2{display:flex;align-items:center;gap:9px;margin:0 0 12px}.wsb .journal .day{margin:0 0 22px}.wsb .journal .day h3{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin:0;padding:8px 0;font-size:14px;font-weight:600}.wsb .journal .day h3 small{font-weight:400}.wsb .journal .later{display:block;margin:6px auto 0}
  .wsb .journal .entry{display:grid;grid-template-columns:9px 58px minmax(0,1fr) 170px 190px 118px var(--last,auto);gap:14px;align-items:center;box-sizing:border-box;width:100%;margin:0;padding:7px 10px;border:0;border-top:1px solid var(--edge);border-radius:0;background:none;text-align:left;font-size:13.5px}.wsb .journal .entry:hover{background:var(--soft)}.wsb .journal .entry .dot{margin:0}.wsb .journal .entry .key{justify-self:start}.wsb .journal .entry>button:last-child{margin:0;padding:5px 10px;font-size:12.5px}
  .wsb .banded .entry{border-top-color:transparent}.wsb .banded :is(.entry,.event){border-radius:8px}.wsb .banded .band1{background:color-mix(in srgb,currentColor 5%,transparent)}.wsb .banded .entry:hover{background:color-mix(in srgb,currentColor 10%,transparent)}.wsb .journal .sideBy0{display:none;margin:0 0 14px}.wsb .sideBy{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start}.wsb .sideBy1{container-type:inline-size;min-width:0}.wsb .wsBody{container-name:whole}@container whole (max-width:1540px){.wsb .journal .sideBy0{display:inline-flex}.wsb .sideBy{display:block}.wsb .sideBy1:not(.on),.wsb .journal .sideBy1 h2{display:none}}.wsb .journal.hosted{--last:158px}.wsb .hosted .entry>:is(button,.pill):last-child{justify-self:end;box-sizing:border-box;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .journal .live{padding:11px 10px}.wsb .journal .mark{color:color-mix(in srgb,var(--tone) 72%,var(--dsw-alias-label-primary))}.wsb .journal .time{text-align:right;font-variant-numeric:tabular-nums}.wsb .journal .time small{display:block}.wsb .journal .time .warn{color:#db982f}.wsb .journal .model{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wsb .journal div.entry>.what{display:flex;gap:10px;align-items:baseline;margin:0;padding:0;border:0;background:none;text-align:left;min-width:0}.wsb .journal div.entry>.what:hover span{text-decoration:underline;text-underline-offset:3px}.wsb .journal .what strong{flex:none;font-weight:600}.wsb .journal .what>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--quiet)}.wsb .journal .why{grid-column:4/-1}
  .wsb .journal .event>.entry{grid-template-columns:9px 58px minmax(0,1fr) auto 62px 10px;padding:10px}.wsb .journal .event .what{display:grid;gap:2px;min-width:0}.wsb .journal .event .what strong{font-weight:550}.wsb .journal .event .what .count{flex:none;display:inline-block;margin-left:9px;color:inherit;font-size:11px}.wsb .journal .turn{font-style:normal;color:var(--quiet);transition:transform .15s}.wsb .journal .open .turn{transform:rotate(90deg)}.wsb .journal .event.open{background:var(--soft)}
  .wsb .steps1{padding:2px 10px 14px 91px}.wsb .line1{display:grid;grid-template-columns:62px minmax(0,1fr) auto auto;gap:14px;align-items:center;min-height:34px;border-top:1px solid var(--edge);font-size:13px}.wsb .line1 button{margin:3px 0;padding:4px 10px;font-size:12.5px}
  .wsb .statHead{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:22px 0 10px}.wsb .statHead:first-child{margin-top:0}.wsb .statHead h2{margin:0;font-size:18px}.wsb .statHead select{flex:0 1 220px;min-width:0;margin:0 0 0 auto}.wsb .roles .group{margin:18px 0 26px}.wsb .roles .head,.wsb .roles .score{display:grid;grid-template-columns:210px minmax(0,1fr) 118px 118px;gap:20px;align-items:center}.wsb .roles .head{padding:0 0 8px}.wsb .roles .head h3{margin:0;font-size:14px;font-weight:600}.wsb .roles .head>small{grid-column:4}
  .wsb .roles .keys{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:12.5px;color:var(--quiet)}.wsb .roles .keys span{display:flex;align-items:center;gap:7px}.wsb .roles .keys i{width:10px;height:10px;border-radius:3px;background:var(--tone)}
  .wsb .roles .score{padding:5px 0}.wsb .roles .score.first{border-top:1px solid var(--edge);padding-top:10px;margin-top:5px}.wsb .roles .who strong{display:block;font-weight:600}.wsb .roles .who small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wsb .roles .bar{display:flex;gap:3px;height:26px}.wsb .roles .bar i{display:grid;place-items:center;flex:1 1 0;min-width:24px;border-radius:5px;background:color-mix(in srgb,var(--tone) 62%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;font-style:normal;font-weight:600;font-variant-numeric:tabular-nums}
  .wsb .roles .few{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;padding-top:12px;border-top:1px solid var(--edge)}.wsb .roles .few>small{margin-right:6px}.wsb .roles .few span{display:flex;gap:5px;align-items:center;padding:4px 5px 4px 11px;border:1px solid var(--edge);border-radius:99px;font-size:12.5px;color:var(--quiet)}.wsb .roles .few i{display:grid;place-items:center;min-width:20px;height:20px;border-radius:99px;background:color-mix(in srgb,var(--tone) 62%,transparent);color:var(--dsw-alias-label-primary);font-size:11.5px;font-style:normal;font-weight:600}
  .wsb .roles .share strong{display:block;font-size:16px;font-weight:600;line-height:1.2}.wsb .roles .usual{font-size:13px;font-variant-numeric:tabular-nums}.wsb .roles .usual span{display:block;height:4px;margin-top:5px;border-radius:9px;background:var(--soft)}.wsb .roles .usual i{display:block;height:4px;border-radius:9px;background:#528ff2}
  .wsb button.metric{margin:-14px 0;padding-block:14px;background:none;text-align:left;font-weight:400;color:inherit;opacity:1}.wsb button.metric:first-child{border-radius:13px 0 0 13px}.wsb button.metric:last-child{border-radius:0 13px 13px 0}.wsb button.metric:not(:disabled):hover,.wsb button.metric.on{background:var(--soft)}.wsb button.metric.on{box-shadow:inset 0 -2px #528ff2}.wsb button.metric:disabled{cursor:default}
  .wsb .counted{margin-top:-10px}.wsb .counted>section{padding:8px 14px 12px}.wsb .counted .event:first-child .entry{border-top:0}.wsb .counted .event>.entry{grid-template-columns:9px 58px minmax(0,1fr) auto 78px 10px}.wsb .counted aside{margin:4px 0 8px}
  .wsb .counted .queued{display:flex;align-items:center;gap:8px;border-top:1px solid var(--edge);cursor:grab}.wsb .counted .queued>.entry{flex:1 1 0;min-width:0;border-top:0;cursor:pointer}.wsb .queued .grip{flex:none;color:var(--quiet);user-select:none}.wsb .queued .nth{flex:none;min-width:18px;text-align:right;font-variant-numeric:tabular-nums}.wsb .queued .moves{flex:none;display:flex;gap:6px}.wsb .queued .moves button{margin:0;padding:5px 10px;font-size:12.5px}
  .wsb .queued.held{opacity:.45}.wsb .queued.above{box-shadow:0 -2px 0 #528ff2}.wsb .queued.below{box-shadow:0 2px 0 #528ff2}@container(max-width:760px){.wsb .counted .queued{flex-wrap:wrap;padding-bottom:9px}.wsb .queued .moves{box-sizing:border-box;padding-left:52px;flex-basis:100%}}
  .wsb .counted .what small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  @container(max-width:900px){.wsb .metrics button.metric{margin:0;border-radius:0}}
  @container(max-width:1100px){.wsb .journal .entry{grid-template-columns:9px 58px minmax(0,1fr) 150px 105px var(--last,auto)}.wsb .journal div.entry{row-gap:0}.wsb .journal div.entry>*{grid-row:1/3}.wsb .journal div.entry>.what{grid-row:1}.wsb .journal .entry>.model{grid-column:3;grid-row:2}}
  @container(max-width:760px){.wsb .roles .head,.wsb .roles .score{grid-template-columns:minmax(0,1fr) 104px 76px;gap:8px 18px}.wsb .roles .head .keys,.wsb .roles .score .bar{grid-column:1/-1}.wsb .roles .head .keys{order:2}.wsb .roles .head>small{grid-column:3}.wsb .roles .score .bar{order:2}.wsb .journal section{padding:14px}.wsb .journal .entry{grid-template-columns:9px 50px minmax(0,1fr) auto;gap:6px 10px}.wsb .journal div.entry{row-gap:6px}.wsb .journal div.entry>:is(*,.what){grid-row:auto}.wsb .journal .entry>.model,.wsb .journal div.entry>.time{display:none}.wsb .journal .entry>:is(button,.pill):last-child{grid-column:3/-1;justify-self:start}.wsb .hosted .entry>:is(button,.pill):last-child{justify-self:start}.wsb .journal div.entry>.what{display:grid;gap:0}.wsb .journal .why{grid-column:3/-1}.wsb .journal .event>.entry{grid-template-columns:9px 50px minmax(0,1fr) auto}.wsb .journal .event .time,.wsb .journal .turn{display:none}.wsb .steps1{padding-left:10px}.wsb .line1{grid-template-columns:52px minmax(0,1fr) auto;padding:5px 0}.wsb .line1 button{grid-column:2;justify-self:start}}
  .wsb .proof{display:grid;gap:10px;margin:4px 0 12px}.wsb .proof .chips{display:flex;flex-wrap:wrap;gap:6px}.wsb .proofChip{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap;color:color-mix(in srgb,var(--tone) 72%,CanvasText);background:color-mix(in srgb,var(--tone) 15%,transparent)}
  .wsb .either{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch}.wsb .either button{margin:0}.wsb .either button:has(small){display:grid;gap:2px;text-align:left;flex:1 1 230px;padding:11px 15px}.wsb .offer .mailrow .prose{margin-top:10px;padding-top:10px;border-top:1px solid var(--edge)}.wsb .offer details{margin:0}.wsb .offer details .versus{margin-top:8px}
  .wsb .doFirst{margin:0 0 16px;padding:14px 18px;border:1px solid color-mix(in srgb,#528ff2 45%,transparent);border-radius:12px;background:color-mix(in srgb,#528ff2 8%,transparent)}.wsb .doFirst h3{margin:0 0 8px;font-size:15px}.wsb .doFirst .prose>:first-child{margin-top:0}.wsb .doFirst .prose>:last-child{margin-bottom:0}.wsb .doFirst li{margin:0 0 7px}
  .wsb .copied{color:#24ae8b}
  .wsb .onHost{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:var(--quiet)}.wsb .onFar,.wsb .onHost.far{color:color-mix(in srgb,#8b7cf0 75%,var(--dsw-alias-label-primary));font-weight:600}.wsb .journal.counted .entry.placed{grid-template-columns:9px 58px minmax(0,1fr) 130px 190px 78px 10px}
  @container(max-width:820px){.wsb .journal.counted .entry.placed{grid-template-columns:9px 50px minmax(0,1fr) auto}.wsb .entry.placed .onHost{grid-column:3/-1;grid-row:2}}
  .wsb .memory .lead1{margin:0 0 14px;color:var(--quiet)}.wsb .memory section>p{margin:8px 0}.wsb .desk .memory .memo{margin:0;padding:13px 0;border:0;border-top:1px solid var(--edge);border-radius:0;background:none}.wsb .memory .row+.memo,.wsb .memory h2+.memo{margin-top:14px}.wsb .desk .memory .memo:last-child{padding-bottom:0}.wsb .memory .memo>summary strong{font-weight:600}.wsb .memory h2 .count{margin-left:8px}.wsb .memory section>.row{margin-top:12px}.wsb .memory .memo>summary small{color:var(--quiet);font-weight:400}.wsb .memory .memo>*:not(summary){display:block;margin:8px 0 0}.wsb .memory .memoAt{overflow-wrap:anywhere}.wsb .memory .memoText{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}.wsb .memory .memoText.gone{color:var(--quiet)}.wsb .memory .versus .gap1{opacity:.7}
  .wsb .offers{display:grid;gap:12px;margin:0 0 18px}.wsb .leads h3{margin:0}.wsb .offer{border:1px solid var(--edge);border-radius:12px;min-width:0}.wsb .offer.open{border-color:color-mix(in srgb,#528ff2 45%,transparent);background:color-mix(in srgb,#528ff2 6%,transparent)}.wsb .offerHead{display:flex;align-items:flex-start;gap:12px;width:100%;margin:0;padding:12px 16px;border:0;border-radius:12px;background:none;text-align:left}.wsb .offerHead:hover{background:var(--soft)}.wsb .offerHead svg{flex:none;margin:6px 0 0}.wsb .offer.open .offerHead svg{transform:rotate(90deg)}.wsb .offerHead>span{flex:1;min-width:0}.wsb .offerHead b{display:block;font-size:15px;overflow-wrap:anywhere}.wsb .offerHead span small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .offerHead .when{flex:none;margin:3px 0 0}.wsb .offerBody{display:grid;gap:12px;padding:0 16px 16px 40px;min-width:0}.wsb .offerBody>*{margin:0;min-width:0}.wsb .offerWhy{max-width:95ch}.wsb .offerNo{margin:0 0 10px;padding-left:10px;border-left:3px solid #d89433}.wsb .offerWhy{white-space:pre-wrap;overflow-wrap:anywhere}.wsb .offered,.wsb .versus{max-height:440px;overflow:auto;padding:10px 14px;border:1px solid var(--edge);border-radius:10px;background:var(--surface)}.wsb .offered>*:first-child{margin-top:0}.wsb .offered>*:last-child{margin-bottom:0}.wsb .versus{white-space:pre-wrap;overflow-wrap:anywhere;padding:8px 0}.wsb .versus>div{padding:1px 14px;border-left:3px solid transparent}.wsb .versus .plus{border-color:#24ae8b;background:color-mix(in srgb,#24ae8b 15%,transparent)}.wsb .versus .minus{border-color:#e0574a;background:color-mix(in srgb,#e0574a 13%,transparent);text-decoration:line-through;opacity:.8}.wsb .offer textarea{min-height:140px;field-sizing:content;max-height:420px}.wsb .versusAll{display:grid;gap:10px;justify-items:start}.wsb .versusAll>.versus{width:100%;box-sizing:border-box}.wsb .versusAll>button{margin:0;padding:5px 11px;font-size:13px}.wsb .versus>.gap1{margin:6px 0;padding:4px 14px;color:var(--quiet);font-size:12.5px;background:var(--soft)}.wsb .refuse{display:grid;gap:8px}.wsb .leads details{margin:0;padding:10px 14px}.wsb .nothing{margin:6px 0;color:var(--quiet);max-width:80ch}.wsb .decided{margin:14px 0 0}.wsb .past1{display:grid;grid-template-columns:16px minmax(0,1fr) auto minmax(110px,auto);align-items:center;gap:12px;min-height:40px;padding:4px 0;border-top:1px solid var(--edge)}.wsb .past1>b{color:var(--quiet)}.wsb .past1>.yes{color:#24ae8b}.wsb .past1>span{overflow-wrap:anywhere}.wsb .past1 button{margin:0;padding:4px 10px;font-size:13px;justify-self:end}
  .wsb .talkGo{align-items:center}.wsb .talkGo .talkModel .row{margin:0;padding:0;gap:6px;flex-wrap:nowrap;align-items:center}.wsb .talkGo .talkModel select{width:auto;max-width:270px;height:38px;margin:0;padding-top:0;padding-bottom:0;font-size:12.5px}.wsb .talkGo button{margin:0}.wsb .leads{border:0;margin:0;padding:0;min-width:0;container-type:inline-size}.wsb .leadSide.several{display:grid;grid-template-columns:190px minmax(0,1fr);gap:28px;align-items:start}.wsb .leadSide .parts button>span:not(.count){flex:1;min-width:0;overflow-wrap:anywhere}.wsb .leadDot{flex:none;width:10px;height:10px;border-radius:99px}.wsb .leadTop{display:grid;gap:12px;padding:16px 18px;border:1px solid var(--edge);border-top:3px solid var(--tone);border-radius:12px}.wsb .leads .teamBar{margin:0}.wsb .leads .teamBar .row{margin:0}.wsb .leads .teamBar .row button{margin:0}.wsb .leadIn>.views{margin:18px 0 16px}.wsb .begin{display:grid;gap:12px;max-width:80ch}.wsb .begin>*{margin:0}.wsb .courseTop{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin:0 0 14px}.wsb .courseTop small{max-width:95ch}.wsb .courseTop button{flex:none;margin:0}.wsb .course.long{display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:36px;align-items:start}.wsb .leads .course section{margin:0;padding:0;border:0;border-radius:0;background:none;scroll-margin-top:12px}.wsb .leads .course section+section{margin-top:24px}.wsb .course h2{margin:0;font-size:18px}.wsb .leads .course h3{margin:0 0 10px;padding:0 0 6px;border-bottom:1px solid var(--edge);font-size:16px}.wsb .inside1{position:sticky;top:12px;display:grid;gap:2px}.wsb .inside1 small{padding:0 10px 4px}.wsb .inside1 button{margin:0;padding:6px 10px;border:0;border-left:2px solid var(--edge);border-radius:0;background:none;color:var(--quiet);font-size:13px;text-align:left}.wsb .inside1 button:hover{color:inherit;border-color:var(--tone)}.wsb .leads h2{display:flex;align-items:center;gap:10px}.wsb .leads h2 .dot{width:10px;height:10px;border-radius:99px;background:var(--tone)}.wsb .leads h3{display:flex;gap:10px;margin:0 0 6px;font-size:15px}.wsb .leads .row{margin:12px 0 0}.wsb .talk{display:grid;gap:10px}.wsb .talkNow{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--edge);border-radius:10px;font-size:13px}.wsb .talkNow>div{flex:1;min-width:0;display:flex;align-items:baseline;gap:10px}.wsb .talkNow strong,.wsb .talkNow>small{flex:none}.wsb .talkNow>div small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .talkNow>i{flex:none;width:9px;height:9px;border-radius:9px;background:var(--quiet)}.wsb .talkNow.busy{border-color:color-mix(in srgb,#24ae8b 50%,transparent);background:color-mix(in srgb,#24ae8b 9%,transparent)}.wsb .talkNow.busy>i{background:#24ae8b;animation:talking 1.6s ease-in-out infinite}.wsb .talkNow.asks{border-color:#db982f}.wsb .talkNow.asks>i{background:#db982f}@keyframes talking{50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.wsb .talkNow.busy>i{animation:none}}.wsb:has(.talk):not(:has(.tour)) .wsBody{padding-bottom:14px}.wsb:has(.talk):not(:has(.tour)) .wsBody>article{display:flex;flex-direction:column;min-height:100%}.wsb:has(.talk) .wsBody>article>*{flex:none}.wsb:has(.talk) .wsBody>article>.leads{display:contents;container-type:normal}.wsb .leadSide:has(.talk){flex:1 0 auto}.wsb .leadSide:has(.talk):not(.several),.wsb .leadIn:has(.talk),.wsb .leadIn>[role=tabpanel]:has(.talk){display:flex;flex-direction:column}.wsb .leadIn:has(.talk){align-self:stretch}.wsb .leadSide:not(.several)>.leadIn:has(.talk),.wsb .leadIn>[role=tabpanel]:has(.talk),.wsb .leadIn .talk{flex:1 0 auto}.wsb .leadIn .talk{display:flex;flex-direction:column}.wsb .talk>*{flex:none}.wsb .talk>.talkBox{position:sticky;bottom:0;z-index:2;margin-top:auto;background-color:Canvas;background-image:linear-gradient(var(--surface),var(--surface))}.wsb .talk>.talkLines{flex:1 0 0px;min-height:150px}
  .wsb .talk>:is(.course,textarea){flex:1 0 0px;min-height:180px;max-height:none;margin:0;overflow:auto;overscroll-behavior:contain;field-sizing:fixed;resize:none}.wsb .talk>.course{padding:14px 18px;border:1px solid var(--edge);border-radius:12px}.wsb .talk>.courseTop{margin:0}.wsb .talk .inside1{top:0}.wsb .talk>.row{margin:0}
  .wsb .talkLines,.wsb .talkLines :not(.dsh-emote,.dsh-emote *){line-height:round(1.6em,1px)}.wsb .talkLines{display:flex;flex-direction:column-reverse;gap:10px;overflow:auto;padding:0 6px 0 0}.wsb .talkLines .talkMore{flex:none;align-self:center;margin:0;padding:5px 12px;font-size:13px}.wsb .said.waits{border:1px dashed color-mix(in srgb,var(--tone) 55%,transparent);background:none}.wsb .said .given{margin:6px 0 0}.wsb :is(.said,.offer) .file{padding:3px 11px}.wsb .said .prose>:last-child{margin-bottom:0}.wsb .talkBox{display:grid;gap:8px;padding:6px 12px 12px;border:1px solid var(--edge);border-radius:12px;background:var(--surface)}.wsb .talkBox:focus-within{border-color:color-mix(in srgb,var(--tone) 60%,var(--edge))}.wsb .talkBox .files1 textarea{min-height:58px;max-height:34vh;field-sizing:content;margin:0;padding:8px 4px;resize:none;border:0;background:none;box-shadow:none;outline:0}.wsb .talkBox .given{gap:8px 10px}.wsb .talkGo{display:flex;gap:8px;margin-left:auto}.wsb .talkGo button{margin:0}.wsb .talkBox>p{margin:0}.wsb .talkLines>*{flex:none;max-width:100ch}.wsb .said{flex:none;padding:8px 12px;border-radius:10px;background:color-mix(in srgb,var(--quiet) 9%,transparent);font-size:14px;overflow-wrap:anywhere}.wsb .said.you{background:color-mix(in srgb,var(--tone) 13%,transparent);margin-left:28px;align-self:flex-end;min-width:min(100%,40ch)}.wsb .leads .talkTools{flex:none;margin:0;padding:4px 12px;border:0;background:none;font-size:13px}.wsb .talkTools small{display:block;margin:4px 0 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsb .leadIn{min-width:0}.wsb .leadIn [role=tabpanel]>textarea{min-height:min(420px,60vh);max-height:75vh;field-sizing:content;margin:0}@container(max-width:900px){.wsb .leadSide.several{grid-template-columns:minmax(0,1fr);gap:16px}.wsb .leadSide.several:has(.talk){grid-template-rows:auto 1fr}.wsb .leadSide .parts{position:static;display:flex;flex-wrap:wrap}.wsb .leadSide .parts button{width:auto}.wsb .course.long{grid-template-columns:minmax(0,1fr)}.wsb .inside1{position:static;order:-1;display:flex;flex-wrap:wrap}.wsb .inside1 small{display:none}.wsb .offerBody{padding-left:16px}.wsb .offerHead .when{display:none}}
  .wsb .planWith{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:8px 14px;margin:12px 0}.wsb .planWith .row{margin:0;flex-wrap:nowrap}.wsb .planWith select{margin:0;min-width:0}.wsb .planWith>small{grid-column:2}
  .wsb .proof .found{display:grid;gap:10px;margin:0;padding:0;list-style:none}.wsb .proof .found li{display:grid;gap:4px;margin:0;padding:10px 12px;border:1px solid var(--edge);border-radius:10px;min-width:0;overflow-wrap:anywhere}.wsb .proof .found li>div{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}.wsb .proof .found p{margin:0}.wsb .proof .found code{justify-self:start}
  .wsb .revise{margin:0 0 16px}
  .wsb [data-spot]{scroll-margin-top:24px;outline:3px solid #528ff2;outline-offset:4px;border-radius:12px;animation:wsSpot 1.6s ease-in-out 3}@keyframes wsSpot{50%{outline-color:color-mix(in srgb,#528ff2 25%,transparent)}}@media(prefers-reduced-motion:reduce){.wsb [data-spot]{animation:none}}
  .wsb .changelog{width:min(660px,calc(100vw - 32px));max-width:none;max-height:min(780px,calc(100vh - 48px));margin:auto;padding:0;border:1px solid var(--edge);border-radius:18px;overflow:hidden;color:inherit;background-color:Canvas;background-image:linear-gradient(var(--surface),var(--surface));box-shadow:0 18px 60px #0007}.wsb .changelog::backdrop{background:#0008}
  .wsb .changelog .sheet{display:flex;flex-direction:column;max-height:min(778px,calc(100vh - 50px))}.wsb .changelog header{flex:none;display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0;padding:18px 22px 14px;border-bottom:1px solid var(--edge)}.wsb .changelog h2{margin:0;font-size:20px}.wsb .changelog small{color:var(--quiet);font-size:13px;font-weight:400}
  .wsb .changelog .scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 22px 18px;outline:none}.wsb .changelog section{margin:0;padding:14px 0 4px;border:0;border-radius:0;box-shadow:none;background:none}.wsb .changelog section+section{border-top:1px solid var(--edge);margin-top:12px}.wsb .changelog h3{display:flex;align-items:baseline;gap:10px;margin:0 0 8px;font-size:16px}
  .wsb .changelog .changes{margin:10px 0}.wsb .changelog .changes>b{display:inline-block;padding:1px 9px;border-radius:99px;font-size:12px;font-weight:600;background:color-mix(in srgb,var(--tone) 22%,transparent)}.wsb .changelog ul{margin:7px 0 0;padding-left:20px;display:grid;gap:5px}.wsb .changelog li{overflow-wrap:anywhere}.wsb .changelog li::marker{color:var(--tone)}.wsb .changelog footer{flex:none;display:flex;justify-content:flex-end;padding:10px 22px;border-top:1px solid var(--edge)}
  .wsb .tour{position:fixed;right:24px;bottom:24px;z-index:30;width:min(390px,calc(100vw - 32px));max-height:min(620px,calc(100vh - 48px));overflow:auto;margin:0;padding:16px 18px;border:1px solid var(--edge);border-radius:16px;background-color:Canvas;background-image:linear-gradient(var(--surface),var(--surface));box-shadow:0 14px 44px #0005}.wsb:has(.tour) .wsBody>article{padding-bottom:min(640px,80vh)}.wsb .tour h2{margin:10px 0 6px;font-size:18px}.wsb .tour p{margin:8px 0}.wsb .tour ul{display:grid;gap:5px;margin:8px 0;padding-left:18px}.wsb .tour progress{width:100%;margin-top:8px}.wsb .tour pre{white-space:pre-wrap}
  .wsb .tourTop{display:flex;align-items:center;justify-content:space-between;gap:8px}.wsb .tourTop button{margin:0 0 0 6px}.wsb .tour .todo{padding:9px 12px;border-radius:10px;font-weight:600;background:color-mix(in srgb,#528ff2 13%,transparent)}.wsb .tour .todo.ok{background:color-mix(in srgb,#24ae8b 17%,transparent)}
  .wsb .wsTop>div>:not(.bar){margin:12px 0 0}.wsb .ask{display:grid;gap:14px}.wsb .ask>*{margin:0}.wsb .asked{display:grid;gap:8px}.wsb .asked+.asked{padding-top:14px;border-top:1px solid var(--edge)}.wsb .ask .prose{font-size:15px}.wsb .ask .prose>*:first-child{margin-top:0}.wsb .ask .prose>*:last-child{margin-bottom:0}.wsb .ask textarea{min-height:0;height:58px;field-sizing:content;max-height:300px}.wsb .ask pre{white-space:pre-wrap;overflow:auto;max-height:340px;padding:12px;border:1px solid var(--edge);border-radius:10px;background:var(--soft);font:13px/1.5 ui-monospace,Consolas,monospace}.wsb .options{display:grid;gap:8px}.wsb button.option{display:grid;gap:2px;margin:0;padding:10px 14px;text-align:left}.wsb button.option strong{font-weight:600}.wsb button.option small{color:var(--quiet)}.wsb button.option.on{border-color:#528ff2;background:color-mix(in srgb,#528ff2 14%,transparent)}
  .wsb button.updateNow{display:inline-flex;align-items:center;gap:7px;border-color:transparent;background:repeating-linear-gradient(90deg,#2563eb 0%,#9333ea 25%,#2563eb 50%) border-box;background-size:200% 100%;color:#fff;font-weight:600;box-shadow:0 0 14px color-mix(in srgb,#8b5cf6 50%,transparent);animation:wsb-flow 3.5s linear infinite}.wsb button.updateNow:not(:disabled):hover{filter:brightness(1.12);box-shadow:0 0 20px color-mix(in srgb,#8b5cf6 75%,transparent)}@keyframes wsb-flow{to{background-position:200% 50%}}@media(prefers-reduced-motion:reduce){.wsb button.updateNow{animation:none}}.wsb .updates{display:grid;gap:10px;justify-items:start}.wsb .updates .row,.wsb .updates .path{margin:0}.wsb .updates .path{width:100%}.wsb .updates .byItself{gap:8px 12px}.wsb .updates .byItself label{display:flex;align-items:center;gap:8px;margin:0;font-weight:400}.wsb .updates .byItself input[type=checkbox]{width:auto;min-height:0;margin:0}.wsb .updates .found{display:grid;gap:8px;justify-items:start;width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid color-mix(in srgb,#528ff2 45%,transparent);border-radius:12px;background:color-mix(in srgb,#528ff2 8%,transparent)}.wsb .news{display:grid;gap:3px;margin:4px 0 0;padding-left:18px;font-size:13px;color:var(--quiet)}.wsb .updated.done{border-left-color:#24ae8b}.wsb .updated.failed{border-left-color:#e0544d}
  .wsb .bar{align-items:stretch;flex-wrap:nowrap;gap:clamp(14px,1.8cqw,34px);margin:0;border-bottom:1px solid var(--edge)}.wsb .bar h1{display:flex;align-items:center;flex:none;margin:0;line-height:1.3}.wsb.wsb .bar .home1 svg{width:19px;height:19px;flex:none}.wsb.wsb .bar .home1{display:flex;align-items:center;gap:8px;margin:0 0 0 -6px;padding:6px;border:0;background:none;box-shadow:none;border-radius:8px;font-size:16px;font-weight:650;letter-spacing:-.2px}.wsb.wsb .bar .home1:hover{background:var(--wash)}
  .wsb .lanes{grid-template-columns:repeat(5,minmax(0,1fr))}.wsb .askedTag{color:#d99a35;font-weight:600}.wsb .goOn{position:relative;display:flex;justify-content:flex-end;margin-top:-37px;padding:0 11px 11px;pointer-events:none}.wsb .goOn button{pointer-events:auto}.wsb.wsb .goOn button{margin:0;padding:5px 13px;font-size:12.5px;font-weight:600;border-color:color-mix(in srgb,var(--tone) 55%,transparent);background:color-mix(in srgb,var(--tone) 18%,transparent)}.wsb.wsb .goOn button:hover{background:color-mix(in srgb,var(--tone) 32%,transparent)}
  @container(max-width:1080px){.wsb .lanes{grid-template-columns:repeat(3,minmax(0,1fr))}}@container(max-width:760px){.wsb .lanes{grid-template-columns:repeat(2,minmax(0,1fr))}}@container(max-width:500px){.wsb .lanes{grid-template-columns:minmax(0,1fr)}}
  .wsb .bar h1 svg{color:#6292ef}.wsb .bar .tabs{flex:1 1 auto;flex-wrap:nowrap;gap:clamp(10px,1.35cqw,24px);min-width:0;margin:0;padding:0;border:0}.wsb .bar .tabs button{padding:13px 2px 11px;margin:0 0 -1px;white-space:nowrap}.wsb .bar .barGo{flex:none;flex-wrap:nowrap;margin:0;padding:6px 0}.wsb .bar .barGo button{margin:0;white-space:nowrap}
  @container(max-width:1720px){.wsb .bar .tabs svg,.wsb .bar .barGo>small{display:none}}@container(max-width:1290px){.wsb .bar{flex-wrap:wrap;justify-content:space-between;gap:0 14px}.wsb .bar .tabs{order:3;flex:1 0 100%;flex-wrap:wrap;gap:0 18px}.wsb .bar .tabs button{padding:8px 2px 9px}}
  .wsb .tourPill{position:fixed;right:24px;bottom:24px;z-index:30;margin:0;border-radius:99px;box-shadow:0 8px 24px #0004}.wsb .denied pre{user-select:all;white-space:pre-wrap;margin:8px 0}`
  const sheet=()=>css+dashboardCSS+polish+machineCSS+projectCSS+finish+wideCSS+timeCSS+taskCSS+newCSS+usageCSS+teamCSS+auditCSS
  // What the lead of a project asks him in its chat.
  const asksOf=p=>prompted.filter(x=>p.lead&&x.sid===p.lead.sid)
  const toDecide=db=>db.projects.filter(p=>!quiet(p)).reduce((n,p)=>n+(p.cards||[]).filter(x=>x.state==='open'&&!(x.wish&&!x.wish.back)).length+asksOf(p).length,0)
  // Two texts as one list of lines: [mark, line], mark is + for new, - for gone.
  function compared(a,b){
    a=a?a.split('\n'):[];b=b?b.split('\n'):[];let i=0,end=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++
    while(end<a.length-i&&end<b.length-i&&a.at(-1-end)===b.at(-1-end))end++
    const x=a.slice(i,a.length-end),y=b.slice(i,b.length-end),out=a.slice(0,i).map(l=>['',l])
    if(x.length*y.length>90000)out.push(...x.map(l=>['-',l]),...y.map(l=>['+',l]))
    else{
      const n=Array.from({length:x.length+1},()=>new Uint16Array(y.length+1));for(let j=x.length-1;j>=0;j--)for(let k=y.length-1;k>=0;k--)n[j][k]=x[j]===y[k]?n[j+1][k+1]+1:Math.max(n[j+1][k],n[j][k+1])
      let j=0,k=0;while(j<x.length||k<y.length)if(j<x.length&&k<y.length&&x[j]===y[k]){out.push(['',x[j]]);j++;k++}else if(k===y.length||j<x.length&&n[j+1][k]>=n[j][k+1])out.push(['-',x[j++]]);else out.push(['+',y[k++]])
    }
    return [...out,...a.slice(a.length-end).map(l=>['',l])]
  }
  // Only what is different, with the two lines around it. Each gap says how much is left out, and under which heading it goes on.
  function Versus({lines}){
    const [all,whole]=S(false),near=lines.map(()=>false);lines.forEach(([m],i)=>{if(m)for(let k=i-2;k<=i+2;k++)if(k>=0&&k<lines.length)near[k]=true})
    const skips=near.filter(x=>!x).length>3,out=[];let i=0,head=''
    while(i<lines.length){
      const [m,l]=lines[i];if(/^#{1,6} /.test(l)&&m!=='-')head=l.replace(/^#+ /,'').replace(/[*`]/g,'')
      if(near[i]||all||!skips){out.push(h('div',{key:i,className:m==='+'?'plus':m==='-'?'minus':''},...(l?inline(l):[' '])));i++;continue}
      const at=i;while(i<lines.length&&!near[i]){const l1=lines[i][1];if(/^#{1,6} /.test(l1))head=l1.replace(/^#+ /,'').replace(/[*`]/g,'');i++}
      out.push(h('div',{key:'gap'+at,className:'gap1'},plural(i-at,'unchanged line')+(i<lines.length&&head?' · '+head:'')))
    }
    return h('div',{className:'versusAll'},h('div',{className:'versus'},...out),skips&&btn(all?'Show only the changes':'Show the whole text',()=>whole(!all)))
  }
  // One proposal of the lead. The words that say what happens come from the engine, not from the lead.
  function Offer({p,x,run,visit,open=true,toggle}){
    const body=['add','edit'].includes(x.kind)?'goal':'text',lists=x.lists,[own,write]=K('card '+p.id+' '+x.n,x.gaps?[]:lists?Object.fromEntries(lists.map(y=>[y.id,y.done.join('\n')])):x[body]||''),[big,size]=S(!!x.milestone),[mode,turn]=S(''),[note,say]=S(''),[wish,ask]=K('card wish '+p.id+' '+x.n,''),w=x.wish,busy=w&&!w.back
    const editable=!!lists||x[body]!==undefined,send=more=>run('card',{project:p.id,n:x.n,...more}),target=x.id&&p.objectives.find(o=>o.id===x.id)
    const lines=mode!=='edit'&&x.kind==='edit'&&x.was!==x.goal?noted(p,'card '+x.n,()=>compared(x.was,x.goal)):x.kind==='direction'&&mode!=='edit'&&noted(p,'card '+x.n,()=>compared(p.direction?.text||'',x.text),p.direction?.at)
    const left1=(x.gaps||[]).flatMap(y=>y.list).filter(g=>!g.gone&&!own.includes(g.gap)).map(g=>g.gap)
    const told=()=>send({wish}).then(ok=>{if(ok){ask('');turn('')}})
    return h('div',{className:open?'offer open':'offer'},h('button',{className:'offerHead','aria-expanded':open,onClick:toggle},arrow1(),h('span',null,h('b',null,x.head),!open&&h('small',null,busy?'The lead is working on it':x.no?'Cannot be done now: '+x.no:x.why)),h('small',{className:'when'},'#'+x.n+' · '+quietFor(x.at)+' ago')),open&&h('div',{className:'offerBody'},x.no&&h('p',{className:'offerNo',role:'status'},h('b',null,'It cannot be done now: '),x.no),x.what&&!x.no&&(x.press?h('p',{className:'offerNo',role:'status'},x.what):h('small',null,x.what)),
      h('p',{className:'offerWhy'},h('b',null,'Why: '),x.why),x.asked&&h('p',{className:'offerWhy'},h('b',null,'You asked: '),x.asked),
      lists?h('div',null,...lists.map(y=>h('div',{key:y.id,className:'goalOf'},h('b',null,(y.key?y.key+' ':'')+y.name),y.gone?h('small',null,'Finished or deleted meanwhile, so it is left out.'):mode==='edit'?h('div',{className:'goalForm'},input('What counts as done for '+y.key,own[y.id]??'',v=>write({...own,[y.id]:v}),true)):goalList(y.done),y.was&&h('details',null,h('summary',null,'The list it has now'),goalList(y.was)))),mode==='edit'&&h('small',null,'One point per line. Empty a list to leave that one as it is.')):
      x.gaps&&h('div',{className:'gaps closing'},...x.gaps.map(y=>h('div',{key:y.id,className:'goalOf'},h('b',null,y.key+' '+y.name),h('ul',null,...y.list.map(g=>h('li',{key:g.gap},h('label',null,h('input',{type:'checkbox',disabled:!!g.gone,checked:!g.gone&&!own.includes(g.gap),onChange:e=>write(e.target.checked?own.filter(k=>k!==g.gap):[...own,g.gap])}),h('span',null,h('span',{className:'name'},g.severity&&chip({must:'Must fix',should:'Should',idea:'Idea'}[g.severity],tones[g.severity]),h('strong',null,g.title)),h('small',null,g.gone?'Off the list already':g.why))))))))),
      mode==='edit'?[input('Text',own,write,true),x.kind==='add'&&h('label',{key:'big',className:'row flip'},h('input',{type:'checkbox',checked:big,onChange:e=>size(e.target.checked)}),'Milestone')]:
        lines?h(Versus,{lines}):editable&&h('div',{className:'prose offered'},...prose(x[body])),
      x.files?.length>0&&h('div',{className:'given'},h('small',null,x.files.length>1?'Attaches these files:':'Attaches this file:'),...x.files.map(f=>h('span',{key:f.id,className:'file'},f.name,h('small',null,bytes(f.size))))),
      x.prior&&mode!=='edit'&&h('details',null,h('summary',null,'What is different'),h(Versus,{lines:noted(p,'prior '+x.n,()=>compared(x.prior,x[body]))})),
      w&&h('div',{className:'mailbox'},h('div',{className:'mailrow'},h('small',null,'You, '+stamp(w.at),h('span',null,busy?'The lead is working on it':w.failed?'The lead was stopped before it finished':'The lead answered without a new version')),h('p',null,w.text),w.reply&&h('div',{className:'prose'},...prose(w.reply)))),
      busy?h('div',{className:'row'},btn('Open chat',()=>openSession(p.lead?.sid)),btn('Do not wait',()=>send({wish:''}))):
      mode==='choose'?h('div',{className:'either'},h('button',{onClick:()=>turn('edit')},h('b',null,'Edit it myself'),h('small',null,'Change the text here, then press Do it.')),h('button',{onClick:()=>turn('tell')},h('b',null,'Tell the lead'),h('small',null,'Say what should be different. The lead makes a new version.')),btn('Back',()=>turn(''))):
      mode==='tell'?h('div',{className:'refuse'},input('What should be different?',wish,ask,true),h('small',null,'It goes to the chat of the lead and uses quota, as any message there.'),h('div',{className:'row'},h('button',{className:'primary',disabled:!wish.trim()||wish.length>4000,onClick:told},'Send to the lead'),btn('Back',()=>turn(editable?'choose':'')))):
      mode==='no'?h('div',{className:'refuse'},input('Reason, if the lead should know it',note,say),h('div',{className:'row'},btn('Turn it down',()=>send({yes:false,note})),btn('Back',()=>turn('')))):
        h('div',{className:'row'},x.open&&target?btn('Open '+x.key,()=>visit(p,target),'primary'):h('button',{className:'primary',disabled:!!x.no||x.gaps&&!left1.length||mode==='edit'&&!(lists?Object.values(own).some(y=>y.trim()):own.trim()),onClick:()=>send({yes:true,...(x.to!==undefined?{to:x.to}:{}),...(x.gaps?{gaps:left1}:mode==='edit'?lists?{lists:lists.map(y=>({id:y.id,done:lineList(own[y.id]??'')}))}:{[body]:own,...(x.kind==='add'?{milestone:big}:{})}:{})})},x.gaps?'Close '+plural(left1.length,'gap'):x.press||'Do it'),
          mode!=='edit'&&btn('Change',()=>turn(editable?'choose':'tell')),mode==='edit'&&(lists?lists.some(y=>own[y.id]!==y.done.join('\n')):own!==x[body]||x.kind==='add'&&big!==!!x.milestone)&&btn('Undo my changes',()=>{write(lists?Object.fromEntries(lists.map(y=>[y.id,y.done.join('\n')])):x[body]);size(!!x.milestone)}),mode==='edit'&&btn('Back',()=>turn('choose')),btn('No',()=>turn('no')))))
  }
  const arrow1=()=>h('svg',{width:12,height:12,viewBox:'0 0 12 12',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M4 2l4 4-4 4'}))
  // The end of that chat, and what the lead does now. Asked for only while the page shows it.
  function useTalk(p){
    const sid=p.lead?.sid,[v,set]=K('lead talk '+sid,null),[hold]=S({})
    E(()=>{
      if(!sid)return
      let on=true,timer,busy=false,once=false,last=kept.get('lead talk '+sid)?.v
      // A line that did not change stays the same object, so it is not drawn again.
      const same=x=>{const had=new Map((last?.lines||[]).map(l=>[l.id,l]));return {...x,lines:(x.lines||[]).map(l=>{const o=had.get(l.id);return o&&o.who===l.who&&o.text===l.text&&o.n===l.n?o:l})}}
      const look=async()=>{
        clearTimeout(timer);if(busy){once=true;return}
        busy=true;if(document.visibilityState!=='hidden')try{const x=await post('leadTalk',{project:p.id,have:last?.tag,...(hold.most?{most:hold.most}:{})});if(on&&!x.same){last=same(x);set(last)}}catch{ /* Shown again with the next answer. */ }
        busy=false;if(!on)return
        if(once){once=false;return look()}
        timer=setTimeout(look,last?.running||last?.queue?1500:8000)
      }
      hold.look=look;hold.earlier=()=>{hold.most=Math.min(200,(hold.most||14)+45);return look()};look();return()=>{on=false;clearTimeout(timer)}
    },[sid])
    return [sid&&v?.lines?v:null,hold]
  }
  const callOf=x=>x.name+(x.what?' · '+x.what:''),clockOf=at=>new Date(at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  // Always one line, so what is under it stays where it is.
  const TalkNow=({v})=>h('div',{className:'talkNow'+(v.asks?' asks':v.running?' busy':'')},h('i',{'aria-hidden':true}),h('div',null,h('strong',null,v.asks?'Has a question for you':v.running?{room:'Sums up the conversation to make room',tools:'Working',thinks:'Thinking or writing'}[v.now]:v.cut==='error'?'Stopped by an error':v.cut?'Was stopped':v.lines.length?'Waits for your next message':'Nothing was said yet'),
    v.running&&!v.asks&&v.calls?.length>0&&h('small',{title:v.calls.map(callOf).join('\n')},v.calls.map(callOf).join(', ')+(v.more>0?' and '+v.more+' more':''))),v.at>0&&h('small',null,(v.running?'since ':'')+clockOf(v.at)))
  const Said=(l,key,when)=>h('div',{key,className:'said '+(l.who||'you waits')},h('small',null,(l.who==='lead'?'Lead':'You')+' · '+when),l.text&&h('div',{className:'prose'},...prose(l.text)),l.files?.length>0&&h('div',{className:'given'},...l.files.map((x,i)=>h('span',{key:i,className:'file'},x.name,h('small',null,x.size)))))
  // Whole pixels for the box of the chat, as for its lines (.talkLines). On fractions, Chromium rounds the text in one part of a bubble
  // up and in another down, and the words beside an animated emote jump by a pixel.
  const snapped=el=>{if(!el||typeof ResizeObserver==='undefined')return
    const fit=()=>{el.style.margin='0';const r=el.getBoundingClientRect(),k=window.devicePixelRatio||1,a=Math.ceil(r.top*k-.02)/k-r.top,b=r.bottom-Math.floor(r.bottom*k+.02)/k;el.style.margin=Math.max(0,a)+'px 0 '+Math.max(0,b)+'px'}
    new ResizeObserver(fit).observe(el);fit()}
  const TalkLines=({v,earlier,last=[]})=>h('div',{className:'talkLines',ref:snapped,tabIndex:0,role:'log','aria-label':'Chat with the lead'},...last.slice().reverse(),...(v.queue||[]).map(l=>noted(l,'line',()=>Said(l,'q'+l.id,'not read yet'))).reverse(),...v.lines.map((l,i)=>noted(l,'line',()=>l.who==='tools'?
    h('details',{key:'t'+(l.id??i),className:'talkTools'},h('summary',null,plural(l.n,'tool call')),...l.calls.map((x,k)=>h('small',{key:k},callOf(x)))):
    Said(l,'l'+(l.id??i),clockOf(l.at)))).reverse(),
    v.older&&(v.lines.length<200?h('button',{key:'more',className:'talkMore',onClick:earlier},'Show earlier messages'):h('small',{key:'more',className:'talkMore'},'Everything before this is in DSH.')))
  // Where he writes to the lead. What he wrote stays until it was sent.
  function TalkBox({p,v,hold,gone,models,run}){
    const [text,write]=K('lead says '+p.id,''),[files,give]=K('lead files '+p.id,[]),[bad,tell]=S(''),[busy,lock]=S(false),[adding,wait]=S(false),[mine]=S({}),ready=!busy&&!adding&&(text.trim()||files.length>0)
    // The list grows upwards from its end, so 0 is the newest line, and it stays there while lines are added.
    const newest=()=>{const at=typeof document==='undefined'?null:document.querySelector?.('.wsb .talkLines');if(at)at.scrollTop=0}
    const send=async()=>{
      if(!ready)return
      // The same message keeps its name when it is sent again, so DSH takes it once.
      const what=JSON.stringify([text,files]);if(mine.what!==what){mine.what=what;mine.n='say-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
      lock(true);tell('')
      try{const x=await post('leadSay',{project:p.id,text,files,n:mine.n});if(x.gone)return gone();mine.what='';write('');give([]);newest();await hold.look?.();newest()}catch(e){tell(e.message)}finally{lock(false)}
    }
    // What the chat really uses, also when it was changed in DSH. Another model keeps the effort, if it has it.
    const uses1=v?.model??p.lead.selection,turnTo=s=>{if(!s)return;const same=s.model===uses1.model&&s.provider===uses1.provider,effort=same?s.reasoningEffort:s.efforts?.includes(uses1.reasoningEffort)?uses1.reasoningEffort:'';run('leadModel',{project:p.id,selection:{provider:s.provider,model:s.model,...(effort?{reasoningEffort:effort}:{})}}).then(()=>hold.look?.())}
    return h('div',{className:'talkBox'},h(Files,{list:files,set:give,wait,hint:v?.running?'The lead reads your message before its next step.':'Or drop or paste them. Enter sends, Shift+Enter starts a new line.',
      box:h('textarea',{'aria-label':'Message to the lead',placeholder:'Write to the lead…',value:text,maxLength:20000,readOnly:busy,onChange:e=>write(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent?.isComposing){e.preventDefault();send()}}}),
      more:h('div',{className:'talkGo'},h('div',{className:'talkModel',title:'Model and effort of this lead. A change counts from its next step.'},picker(models,uses1,turnTo,true)),v?.running&&h('button',{title:'Stop what the lead is doing',onClick:()=>post('leadStop',{project:p.id}).then(()=>hold.look?.()).catch(e=>tell(e.message))},'Stop'),h('button',{className:'primary',disabled:!ready,onClick:send},busy?'Sending…':'Send'))}),
      bad&&h('p',{role:'alert',className:'warn'},bad))
  }
  // A long text in its parts, by its headings: [heading, text].
  function outline(text){
    const out=[['',[]]];let code=false
    for(const l of text.split('\n')){if(/^\s*```/.test(l))code=!code;const m=!code&&/^#{1,2} (.+)/.exec(l);if(m)out.push([m[1].trim(),[]]);else out.at(-1)[1].push(l)}
    return out.map(([name,lines])=>[name,lines.join('\n').trim()]).filter(([name,body])=>name||body)
  }
  // The direction to read. With several headings there is a list of them beside it.
  function Course({p}){
    const list=noted(p,'course',()=>outline(p.direction.text).map(([name,body])=>({name:name.replace(/[*`]/g,''),body:body&&prose(body)})),p.direction.text),named=list.map((x,i)=>[x,i]).filter(([x])=>x.name&&x.body)
    const show=e=>{const k=e.currentTarget.value;e.currentTarget.closest('.course').querySelectorAll('section')[k]?.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
    return h('div',{className:'course'+(named.length>2?' long':''),tabIndex:0,role:'region','aria-label':'Direction'},h('div',{className:'prose'},...list.map((x,i)=>h('section',{key:i},x.name&&h(x.body?'h3':'h2',null,x.name),x.body))),
      named.length>2&&h('nav',{className:'inside1','aria-label':'Parts of the direction'},h('small',null,'On this page'),...named.map(([x,i])=>h('button',{key:i,value:i,onClick:show},x.name))))
  }
  // Work that was planned before there were lists of what counts as done. The lead writes them, the owner decides on its card.
  function Listless({p,done}){
    const list=noted(p,'listless',()=>p.objectives.filter(listless)),[busy,lock]=S(false),[bad,tell]=S(''),[sent,mark]=K('lists asked '+p.id,0),[mine]=S({})
    if(!list.length||(p.cards||[]).some(x=>x.state==='open'&&x.kind==='done'))return null
    const ask=async()=>{
      lock(true);tell('');mine.n??='say-'+Date.now()+'-'+Math.random().toString(36).slice(2)
      try{const x=await post('leadSay',{project:p.id,files:[],n:mine.n,text:'Some objectives were planned before Workstreams had a list of what counts as done. Please write these lists for: '+list.slice(0,20).map(o=>o.key).join(', ')+'.\n\nRead the goal, the assignments, my decisions and the latest reviews of each one, and look into the code where you need it. Then propose all lists in one card (kind done). Add nothing that was not asked for, and tell me here if a goal is unclear or if two of them contradict each other.'});mine.n=undefined;if(x.gone)tell('The chat with the lead is gone. Start a new one first.');else{mark(Date.now());done()}}catch(e){tell(e.message)}finally{lock(false)}
    }
    const lately=Date.now()-sent<36e5
    return h('div',{className:'unlisted'},h('strong',null,plural(list.length,'objective')+' under way '+(list.length>1?'have':'has')+' no list of what counts as done'),h('small',null,'Such a list keeps the goal fixed: the team works by it, and reviews send work back only for what is on it or is broken. The lead can write '+(list.length>1?'them':'it')+' for work that was planned earlier. You get one card with all of it, and can change every point.'+(list.length>20?' It starts with 20.':'')),
      h('small',null,list.slice(0,20).map(o=>o.key).join(', ')),row(h('button',{className:lately?'':'primary',disabled:busy,onClick:ask},busy?'Sending…':lately?'Ask the lead again':'Let the lead write '+(list.length>1?'them':'it')),lately&&h('small',null,'Asked '+quietFor(sent)+' ago. The card appears here.')),bad&&h('p',{role:'alert',className:'warn'},bad))
  }
  // The chat with the lead of a project, its proposals, and the direction that its planners get.
  function LeadCard({p,models,run,visit,projects}){
    const lead=p.lead,[model,choose]=remembered(models,lead?.selection??lastPlanner(p,projects),'lead '+p.id),course=p.direction?.text||'',[draft,write]=K('draft of direction '+p.id,null),text=draft?draft.text:course,[anew,again]=S(false),[lost,lose]=S(false),[edit,change]=S(false)
    const you=noted(p,'lead you',()=>p.objectives.filter(attention).length),live=noted(p,'lead live',()=>p.objectives.flatMap(livesOf).length),saved=text.trim()===course,writes=edit||!saved||!course
    const cards=(p.cards||[]).filter(x=>x.state==='open'),past=(p.cards||[]).filter(x=>x.state!=='open'),asked=asksOf(p),[view,look]=S(cards.length&&!asked.length?'proposals':'chat'),[talk,hold]=useTalk(p),act=(op,data)=>run(op,data).then(x=>{hold.look?.();return x})
    // One proposal is open at a time. After a decision that is the next one. null: the owner closed it.
    const [one,unfold]=S(undefined),shown=one===null?null:cards.some(x=>x.n===one)?one:cards[0]?.n
    const begin=async s=>{const v=await run('lead',{project:p.id,selection:s});if(v){again(false);lose(false)}}
    // An empty chat is gone after a restart of DSH, so a new one takes its place.
    const vanished=()=>{lose(true);again(true);look('chat')}
    const enter=async()=>{let gone;try{gone=(await post('open',{sid:lead.sid})).gone}catch{ /* It opens anyway, to read. */ }if(gone)vanished();else openSession(lead.sid)}
    const now=[live&&plural(live,'live session'),you&&you+' need'+(you===1?'s':'')+' you'].filter(Boolean).join(' · ')
    const views=[['proposals','Proposals',cards.length],['chat','Chat',asked.length],['direction','Direction',!saved&&'Unsaved']]
    // A question is the newest message, so it scrolls with the chat and the text box never covers it.
    const cardsNow=asked.length?asked.map(x=>h(SessionAsk,{key:x.id,x,act})):lead&&talk?.asks?[h(SessionWaits,{key:'asks',r:{sid:lead.sid,role:'The lead'}})]:[]
    return h('div',{className:'leadIn',style:{'--tone':identity(p.name).tone}},
      h('div',{className:'leadTop'},h('div',{className:'teamBar'},h('div',null,h('h2',null,h('span',{className:'dot'}),p.name),h('small',null,lead?withEffort(talk?.model??lead.selection)+' · chat since '+stamp(lead.at):'No lead yet')),
        h('div',{className:'row'},now&&h('button',{title:'Open the project',onClick:()=>visit(p)},now),lead&&!lost&&btn('New chat',()=>{again(true);look('chat')}),lead&&!lost&&btn('Open in DSH',enter))),talk&&h(TalkNow,{v:talk})),
      h('div',{className:'views',role:'tablist','aria-label':'Lead of '+p.name},...views.map(([k,name,n])=>h('button',{key:k,role:'tab','aria-selected':k===view,className:k===view?'on':'',onClick:()=>look(k)},name,!!n&&h('span',{className:'count'+(k==='proposals'?'':' warn')},n)))),
      view==='proposals'&&h('div',{className:'offers',role:'tabpanel'},lead&&!lost&&h(Listless,{p,done:()=>hold.look?.()}),...cards.map(x=>h(Offer,{key:x.n,p,x,run,visit,open:x.n===shown,toggle:()=>unfold(x.n===shown?null:x.n)})),
        !cards.length&&h('p',{className:'nothing'},'Nothing to decide. When the lead wants to change something, it proposes it here, and nothing happens before you press Do it.'),
        past.length>0&&h('div',{className:'decided'},h('h3',null,'Decided lately'),...past.map(x=>{const o=x.id&&p.objectives.find(o=>o.id===x.id);return h('div',{key:x.n,className:'past1'},h('b',{className:x.state==='done'?'yes':'',title:x.state==='done'?'Done':'Turned down'},x.state==='done'?'✓':'✕'),h('span',null,x.result),h('small',null,x.done?quietFor(x.done)+' ago':''),o?btn('Open '+x.key,()=>visit(p,o)):h('span',null))}))),
      view==='chat'&&h('div',{role:'tabpanel'},lead&&!anew?h('div',{className:'talk'},(cardsNow.length||talk?.lines.length||talk?.queue?h(TalkLines,{v:talk??{lines:[]},earlier:hold.earlier,last:cardsNow}):talk&&h('p',{className:'nothing'},'Nothing was said yet. Ask what is stuck, what exists already or what should come next.')),h(TalkBox,{key:'box',p,v:talk,hold,gone:vanished,models,run})):
        h('div',{className:'begin'},h('p',null,lost?'The last chat was empty and is gone since DSH restarted. Start a new one. What you wrote is still there.':lead?'It starts over with the direction and the board. The old chat stays in DSH, but can no longer read the board.':'The lead is a chat that knows the board, reports, files and quota of this project. Ask it what is stuck, what exists already or what should come next. You write to it here, or in DSH next to your other chats. It uses quota only when you write to it.'),picker(models,model,choose),h('div',{className:'row'},h('button',{className:'primary',disabled:!model,onClick:()=>begin(model)},lead?'Start new chat':'Talk to the lead'),lead&&!lost&&btn('Cancel',()=>again(false))))),
      view==='direction'&&h('div',{role:'tabpanel'},h('div',{className:'talk'},h('div',{className:'courseTop'},h('small',null,'Goals, what comes first, what waits, and decisions with their reason. Every planner and plan reviewer of this project gets it, and so does a role whose own assignment mentions the direction.'+(p.direction&&saved?' Changed '+stamp(p.direction.at)+'.':'')),!writes&&btn('Edit',()=>change(true))),
        !writes?h(Course,{p}):[input('For example: The race mode comes first. Online play waits until it is finished.',text,x=>write(x===course?null:{text:x,of:draft?draft.of:course}),true),
          // An accepted proposal changes the text too. Without a draft it is simply shown; a draft is never thrown away for it.
          draft&&!saved&&draft.of!==course&&h('aside',{key:'newer'},'The direction was changed while you were writing. Saving replaces it with your text. ',btn('Show the new one',()=>write(null))),
          h('div',{key:'save',className:'row'},h('button',{className:'primary',disabled:saved||text.length>12000,onClick:async()=>{if(await run('direction',{project:p.id,text})){write(null);change(false)}}},'Save direction'),(course||!saved)&&btn(saved?'Back':'Discard changes',()=>{write(null);change(false)}),text.length>10000&&h('small',null,text.length.toLocaleString('en')+' of 12,000 characters'))])))
  }
  // One project at a time. It starts with the one that has something to decide.
  function Leads({db:all2,models,run,visit,pid}){
    const db={...all2,projects:all2.projects.filter(x=>!quiet(x))},waits=p=>(p.cards||[]).filter(x=>x.state==='open').length+asksOf(p).length,[last,keep]=K('lead project',''),[id,pick]=S(()=>{const l=[last,pid].map(id=>db.projects.find(p=>p.id===id)).filter(Boolean);return (l.find(waits)??db.projects.find(waits)??l[0]??db.projects[0])?.id}),p=db.projects.find(p=>p.id===id)??db.projects[0]
    if(!p)return empty(all2.projects.length?'Every project is paused. Resume one under Projects to talk to its lead.':'Add a project first.')
    return h('div',{className:'leadSide'+(db.projects.length>1?' several':'')},db.projects.length>1&&h('div',{className:'parts',role:'group','aria-label':'Projects'},...db.projects.map(x=>h('button',{key:x.id,'aria-pressed':x===p,className:x===p?'on':'',onClick:()=>{keep(x.id);pick(x.id)}},h('i',{className:'leadDot','aria-hidden':true,style:{background:identity(x.name).tone}}),h('span',null,x.name),waits(x)>0&&h('span',{className:'count',title:plural(waits(x),'proposal or question','proposals and questions')+' for you'},waits(x))))),
      h(LeadCard,{key:p.id,p,models,run,visit,projects:db.projects}))
  }
  // All projects with what goes on in them, beside every page of a project. Paused ones come last.
  const goingOn=p=>{
    if(quiet(p))return [(n=>n?n+' open':'Nothing open')(p.objectives.filter(o=>orphan(p,o)&&o.state!=='accepted').length)];if(p.rest)return ['Pausing after this step','busy']
    const n=atIt(p.objectives);if(n)return [n+' working','busy']
    const q=p.objectives.filter(o=>o.state==='queued').length;if(q)return [q+' waiting to start']
    return [p.objectives.some(o=>o.state!=='accepted')?'Nothing running':p.objectives.length?'All done':'No work yet']
  }
  const projNav=(db,p,go,add)=>{
    const one=x=>{const [says,look='']=goingOn(x),off=quiet(x),due=off?0:x.objectives.filter(o=>orphan(x,o)&&place(x,o)===2).length+(pending(x)?1:0),who=identity(x.name)
      return h('button',{key:x.id,'aria-pressed':x===p,className:'pick2'+(x===p?' on':'')+(off?' parked':''),style:{'--tone':who.tone},title:x.cwd,onClick:()=>go(x)},h('span',{className:'view1'},scene(who)),h('span',{className:'who2'},h('b',null,x.name),h('small',{className:look},says)),due>0&&h('span',{className:'due',title:plural(due,'thing')+' under Needs attention'},due))}
    const off=db.projects.filter(quiet)
    return h('nav',{key:'nav',className:'projNav','aria-label':'Projects'},...db.projects.filter(x=>!off.includes(x)).map(one),off.length>0&&h('h3',{key:'off'},'Paused'),...off.map(one),add)
  }
  function Page(){
    // The last known board is shown at once; rev -1 lets any answer replace it.
    const [db,board]=S(()=>kept.get('board')?.projects?{...kept.get('board'),rev:-1,update:undefined}:{projects:[],presets:[]}),[models,offer]=S(()=>{const v=kept.get('models');return Array.isArray(v)?v:[]}),[error,fail]=S(''),[busy,lock]=S(false),[pid,focus]=K('project',''),[name,setName]=K('new name',''),[cwd,path]=K('new folder','')
    const store=v=>offer(old=>{const now=typeof v==='function'?v(old):v;kept.set('models',now);return now})
    const p=db.projects.find(x=>x.id===pid)??db.projects[0]
    const [seat1,change]=K('tab',''),front=pageNow(db.front)||'board',tab=pageNow(seat1)||front,[target,point]=K('objective','')
    const [adding,add]=K('adding',false),[acro,setAcro]=K('new acronym',''),[moved,setTour]=S(null)
    // Offered by itself on an empty board. step -1: ended, so only the button brings it back.
    firstOnes={planner:db.planner,checker:db.checker,merger:db.merger};downs=db.off||[];naps=joined([...db.rests||[],...db.rest?[{from:db.rest.at,to:Date.now()}]:[]]);timeKey=JSON.stringify([downs,naps.map(x=>x.to>Date.now()-1000?[x.from]:[x.from,x.to])]);prompted=db.prompts||[]
    under=new Map();for(const x of db.projects)for(const m of x.objectives)if(m.milestone&&m.aside&&m.state==='paused')for(const o of parts(x,m))under.set(o.id,m)
    const loaded=db.rev>=0,tour=moved??db.tour,touring=tour?.step>=0?tour:!tour&&loaded&&!db.projects.length?{step:0,base:{at:0,projects:0}}:null
    const go=n=>{
      const step=n<steps.length?n:-1,base=touring&&step>0&&tour?.base||{at:Date.now(),projects:db.projects.length},v={step,base},x=steps[step];setTour(v);post('tour',v).then(update).catch(()=>{})
      if(x?.tab)change(x.tab);if(x?.open)add(true)
      if(x?.tab==='project'){const o=x.spot==='now'&&since(db,base)[0];if(o)focus(db.projects.find(y=>y.objectives.includes(o)).id);point(o?o.id:x.to||'')}
    }
    useReturn(db.projects.length>0,[tab,p?.id,target].join());E(()=>inPieces(warmUp(db),undefined,400),[db])
    const create=id=>{if(id)focus(id);point('new');add(false);change('project')},deep=p&&(target==='new'||p.objectives.some(x=>x.id===target))
    // Each project remembers where the owner was in it. Choosing the open one leads to its first page.
    const spots=kept.get('spots')??{},leave=()=>{if(p)kept.set('spots',{...spots,[p.id]:target==='new'?'':target})}
    const turn2=x=>calmly(()=>{const was=spots[x.id];leave();add(false);focus(x.id);point(x!==p&&(['memory','settings'].includes(was)||x.objectives.some(o=>o.id===was))?was:'')})
    const visit=(project,o)=>calmly(()=>{if(project!==p)leave();focus(project.id);point(o?.id||'');add(false);change('project')})
    // One line that leads to the list on the board. The board has that list already, and an open page shows its own question.
    hostNames=Object.fromEntries((db.machines||[]).map(m=>[m.id,m.name]))
    const waiting=tab==='board'?[]:noted(db,'asks',()=>db.projects.filter(p=>!quiet(p)).flatMap(p=>p.objectives.filter(o=>asksYou(o)&&attention(o)))).filter(o=>!(tab==='project'&&o.id===target)).map(o=>({o})),[turn,again]=S(0),[toRest,askRest]=S(false)
    resting=db.rest;ownerPicks=db.picks;openLimits=()=>change('quota')
    const showAsks=()=>{kept.delete('board filter');kept.delete('board query');kept.set('counter open',{v:'Need attention',base:'""'});again(turn+1);change('board')}
    // Teams and Project stay in place while another tab is open, with what was typed there. Nobody sees them then, so they are not
    // drawn again, and not at all before the first visit.
    const [drawn]=S(()=>({})),behind=(key,on,draw)=>on?drawn[key]=draw():drawn[key]??null
    // An update turns this page off and on again. It is opened again by itself, see apply.
    single1=db.roles||[];jobs1=db.jobs||[]
    const found=db.update,[read,setRead]=S(''),fresh=found?.changes?.length>0&&read!==found.version?found.changes:null,seen=()=>{setRead(found.version);post('updateSeen').then(()=>post('state')).then(update).catch(e=>fail(e.message))}
    const [installing,setInstalling]=S(false),upgrade=async()=>{setInstalling(true);fail('');kept.set('reopen',Date.now());try{await post('updateInstall')}catch(e){kept.delete('reopen');setInstalling(false);fail(e.message)}}
    E(()=>{if(installing&&found?.last&&found.last.state!=='installing'){setInstalling(false);kept.delete('reopen')}},[found?.last?.at,found?.last?.state])
    const reread=()=>{askedAt=Date.now();return post('models',{all:true}).then(list=>{const out=list.filter(m=>m.empty),same=JSON.stringify(out)===JSON.stringify(drained);drained=out;calmly(()=>store(old=>{const now=list.filter(m=>!m.empty);return same&&JSON.stringify(old)===JSON.stringify(now)?old:now}))})},refresh=()=>reread().catch(e=>fail(e.message))
    // What is left is read again when a tab is opened and while it is open. The source decides how often it asks the provider.
    E(()=>{let live=true,timer;const wait=()=>{if(live)timer=setTimeout(()=>reread().catch(()=>{}).then(wait),tab==='quota'?15000:60000)};if(!models.length||Date.now()-askedAt>5000)(models.length?reread().catch(()=>{}):refresh()).then(wait);else wait();return()=>{live=false;clearTimeout(timer)}},[tab])
    E(()=>{if(models.length)reread().catch(()=>{})},[db?.unused?.join()])
    // Anything that is not a board would break the page, also the next time it is opened.
    const update=v=>{if(!v?.projects)throw Error('Unexpected answer. Nothing on this page was changed.');calmly(()=>board(old=>{const now=old.rev>v.rev?old:v;kept.set('board',now);return now}))}
    E(()=>{let live=true;let quiet=0;const load=first=>post('state').then(v=>{if(!live)return;if(first&&v.same)board(kept.get('board'));else if(!v.same){quiet=0;update(v)}else if(++quiet%6===0)board(old=>({...old}))}).catch(e=>{if(!(Date.now()-kept.get('reopen')<60000))fail(e.message)});load(true);const timer=setInterval(()=>load(),5000);return()=>{live=false;clearInterval(timer);kept.set('left',Date.now())}},[])
    // seen: the board that the click is about. One click with several steps gives the answer of the step before.
    async function run(op,data,seen=db){
      lock(true);fail('');const p=seen.projects.find(x=>x.id===data?.project),o=p?.objectives.find(x=>x.id===data.id)
      try{const v=await post(op,{...data,prev:p?.rev||0,orev:o?.rev||0});update(v);return v}catch(e){fail(e.message);await post('state').then(update).catch(()=>{});return false}finally{lock(false)}
    }
    async function pick(){
      lock(true);fail('')
      try{return (await post('pickFolder')).cwd}catch(e){fail(e.message)}finally{lock(false)}
    }
    async function browse(){
      const folder=await pick();if(!folder)return
      path(folder)
      if(!name.trim())setName(folder.split(/[\\/]/).pop()||'')
    }
    return h('div',{className:'wsb'},h('style',null,sheet()),touring&&h(Tour,{key:'tour',db,at:touring,go}),fresh&&h(Changelog,{key:'changelog',list:fresh,close:seen}),h('div',{className:'wsTop',onWheel:steer,onKeyDown:steer},h('div',null,h('header',{className:'bar'},h('h1',null,h('button',{className:'home1',title:`To ${t(front)}. You choose this page under Settings.`,onClick:()=>calmly(()=>{change(front);if(front==='project')point('');add(false)})},h(Icon,{size:19}),t('panel'))),h('nav',{className:'tabs'},...['board','lead','timeline','activity','teams','quota','costs','project','machines','audit','settings'].map(k=>h('button',{key:k,className:k===tab?'on':'','aria-pressed':k===tab,onClick:()=>calmly(()=>{change(k);if(k==='project')point('')})},t(k),k==='lead'&&toDecide(db)>0&&h('span',{className:'count warn'},toDecide(db)),k==='machines'&&toolNews(db)>0&&h('span',{className:'count amber',title:'Recipes for tools that wait for your word, and tools that were not used for a month'},toolNews(db)),k==='audit'&&odd(db).length>0&&h('span',{className:'count amber',title:'Something did not go as set'},'⚠ '+odd(db).length),navIcon(k==='teams'?'agents':k)))),h('div',{className:'row barGo'},h('small',null,many(models.length,'eligible model')),db.projects.length>0&&!db.rest&&btn('⏸ Pause all work',()=>askRest(!toRest)),h('button',{onClick:refresh,title:'The page does this by itself, every 15 seconds on Quota. How often a provider is asked depends on your quota source.'},'Refresh quotas'),(installing||found?.busy||found?.next)&&h('button',{className:'updateNow',disabled:installing||found?.busy,title:found?.next?`Version ${found.next.version}: ${found.next.titles[0]||''}`:undefined,onClick:upgrade},arrowUp(),installing||found?.busy?'Updating…':'Update'))),
      found?.last&&found.last.state!=='installing'&&!(found.changes&&found.last.state==='done')&&h('div',{className:'line attention updated '+found.last.state,role:'status'},h('div',null,found.last.state==='done'?`Workstreams was updated to ${found.last.to}`:found.last.state==='restart'?`Restart DSH to finish the update to ${found.last.to}`:`The update to ${found.last.to} was not installed. Version ${found.version} still runs.`,found.last.state==='failed'?h('small',null,found.last.problem):found.last.titles?.length>0&&news(found.last.titles.slice(0,5),found.last.count)),btn('OK',seen)),
      ...db.projects.filter(x=>x.sync?.problem&&x.autosync!==false).map(x=>h('div',{key:'sync'+x.id,className:'line attention',role:'status'},h('div',null,x.name+' · Not in sync with '+x.sync.remote,h('small',null,x.sync.problem)),btn('View project',()=>{openPart('general');visit(x);point('settings')}))),
      waiting.length>0&&h('div',{key:'asks',className:'line attention',role:'status'},h('div',null,plural(waiting.length,'question')+' for you',h('small',null,waiting.slice(0,6).map(({o})=>o.key||title(o)).join(', ')+(waiting.length>6?` and ${waiting.length-6} more`:''))),btn('Show',showAsks)),
      error&&h('div',{role:'alert'},error),!models.length&&h('aside',null,'No model can start work now. Either no fresh quota data has arrived yet, or nothing has more left than you always keep free (Quota). Settings → Models shows which providers are used.'),
      db.projects.length>0&&h(Rest,{key:'rest',db,run,open:toRest,show:askRest}),
      db.stopped&&h('div',{role:'alert',className:'denied'},h('strong',null,'Workstreams stopped: the board could not be saved'),h('p',null,(db.stopped.code==='ENOSPC'?'The disk is full. Make some room':'Windows reported '+db.stopped.code+' for its folder. Check that the disk is there and that your account may write to it')+', then restart DSH. Sessions that run go on, and Workstreams picks them up again. Nothing new starts until then.')),
      db.denied&&h('div',{role:'alert',className:'denied'},h('strong',null,'No session can start in '+db.denied.path),h('p',null,'Windows does not give your account full control of this folder, and DSH needs that to protect your files while agents run commands. Run this line in PowerShell, or choose another folder in Settings. Work then goes on by itself.'),h('pre',null,db.denied.fix),btn('Check again',()=>run('settings',{recheck:true}))))),
      h('div',{className:'wsBody','data-keep':tab,ref:el=>{root=el}},h('article',null,
      !['project','teams','settings','lead','machines','audit'].includes(tab)&&safely('board',h(Dashboard,{key:'board'+turn,db,models,visit,tab,change,run,busy,create}),tab),
      tab==='lead'&&safely('lead',h('fieldset',{disabled:busy,className:'leads'},h(Leads,{db,models,run,visit,pid}))),
      tab==='audit'&&safely('audit',h(Audit,{db,run,busy,visit})),
      tab==='machines'&&safely('machines',h(Machines,{db,run,models})),
      tab==='settings'&&h('fieldset',{disabled:busy,className:'options',style:{border:0,padding:0,margin:0,minWidth:0}},
        safely('settings',h(Settings,{db,models,run,pick,found,upgrade,installing,tour:()=>go(0),force:steps[touring?.step]?.part}))),
      h('div',{hidden:tab!=='teams'},behind('teams',tab==='teams',()=>safely('teams',h(Teams,{db,models,run,busy})))),
      h('div',{hidden:tab!=='project','data-keep':p?.id},behind('project',tab==='project',()=>h('fieldset',{disabled:busy,className:'projects'+(db.projects.length>1?' atProject':''),style:{border:0,minWidth:0,padding:0}},
      db.projects.length>1?projNav(db,p,turn2,btn(adding?'Cancel':'+ Add project',()=>add(!adding),'add')):p&&(!deep||adding)&&h('div',{className:'switcher'},btn(adding?'Cancel':'+ Add project',()=>add(!adding),'add')),
      h('div',{key:'shown',className:'shown'},
      (adding||!p)&&h('section',{className:'addForm','data-tour':'add'},h('h2',null,'Add project'),h('div',{className:'grid'},input('Project name',name,setName),input('Acronym, e.g. WEB (optional)',acro,v=>setAcro(v.toUpperCase())),input('Absolute folder path',cwd,path)),row(btn(t('browse'),browse),btn('Add project',async()=>{if(await run('project',{name,cwd,key:acro})){focus('');point('');setName('');setAcro('');path('');add(false)}},'primary'))),
      p?safely('project',h(Project,{key:p.id,target,show:point,create,p,db,models,run}),p.id+target):card('Start with a project',h('p',null,'Add the folder of a project that uses Git. Nothing runs until you ask for a plan.'),!touring&&btn('Take the tour',()=>go(0))))))))))
  }
  function Icon({size}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7},h('path',{d:'M6 5h5v14h6M11 12h6'}),...[ [4,5],[19,12],[19,19] ].map(([cx,cy])=>h('circle',{key:cy,cx,cy,r:2})))}
  return {inject:['slots','locale','uiWorkspace'],apply(ctx){
    resting=undefined;openLimits=null
    openSession=async sid=>{try{if((await post('open',{sid}))?.host)return}catch{ /* It opens anyway, to read. */ }ctx.uiWorkspace.openSession(sid)}
    ctx.effect(()=>ctx.locale.register(id,'en',{lead:'Lead',timeline:'Timeline',teams:'Teams',panel:'Workstreams',browse:'Browse…',board:'Board',activity:'Activity',quota:'Quota',costs:'Costs',project:'Projects',machines:'Machines',audit:'Audit',settings:'Settings',open:'Open session'}));ctx.effect(()=>ctx.locale.register(id,'sv',{lead:'Projektledare',timeline:'Tidslinje',teams:'Team',panel:'Arbetsflöden',browse:'Bläddra…',board:'Tavla',activity:'Aktivitet',quota:'Kvot',costs:'Kostnader',project:'Projekt',machines:'Datorer',audit:'Granskning',settings:'Inställningar',open:'Öppna session'}));t=ctx.locale.bind(id)
    ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:id},Guard?()=>safely('page',h(Page)):Page))
    // Back to this page after an update, if the owner was on it.
    kept.get('unwait')?.();if(Date.now()-kept.get('reopen')<60000){
      kept.delete('reopen');let n=0;ctx.effect(()=>{const timer=setInterval(()=>{try{ctx.get('layout').selectPanel(id);clearInterval(timer)}catch{if(++n>30)clearInterval(timer)}},100);return ()=>clearInterval(timer)})
    }
    // However the plugin is taken down (an update, a reload, switched off and on again), an open page is opened again. DSH may have
    // removed it a moment before this runs. Whoever clicks or types elsewhere meanwhile is not called back.
    ctx.effect(()=>()=>{
      if(typeof document==='undefined'||!document.addEventListener)return
      const at=Date.now();if(!(document.querySelector('.wsb')?.getClientRects().length>0)&&!(at-kept.get('left')<1000))return
      kept.set('reopen',at)
      const moved=e=>{if(e.type==='pointerdown'&&Date.now()-at<1000)return;kept.delete('reopen');stop()},stop=()=>{clearTimeout(timer);kept.delete('unwait');for(const x of ['pointerdown','keydown'])document.removeEventListener(x,moved,true)}
      const timer=setTimeout(stop,60000);timer.unref?.();for(const x of ['pointerdown','keydown'])document.addEventListener(x,moved,true);kept.set('unwait',stop)
    })
    // Updates that install themselves while nobody uses this page. The page is asked, and not the plugin itself, because DSH does
    // not let a plugin's own timer reload it. Someone on another page of DSH stays there: only an open page is opened again.
    ctx.effect(()=>{
      if(typeof document==='undefined'||!document.addEventListener)return()=>{}
      const events=['pointerdown','pointermove','keydown','wheel','input','drop'],use=e=>{if(e.target?.closest?.('.wsb'))kept.set('used',Date.now())}
      if(!kept.has('used'))kept.set('used',Date.now())
      const ago=()=>Date.now()-kept.get('used'),check=async()=>{
        if(!(await post('updateIdle',{idle:ago()})).go)return
        const seen=document.querySelector('.wsb')?.getClientRects().length>0
        if(seen)kept.set('reopen',Date.now());try{await post('updateInstall',{auto:true})}catch{if(seen)kept.delete('reopen')}
      }
      for(const x of events)document.addEventListener(x,use,{capture:true,passive:true})
      const timer=setInterval(()=>check().catch(()=>{}),30000)
      return()=>{clearInterval(timer);for(const x of events)document.removeEventListener(x,use,{capture:true})}
    })
    ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id,order:41,label:()=>t('panel')},Icon))
  }}
}})
