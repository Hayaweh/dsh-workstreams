import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {address,updater} from '../src/update.js'

// Real Git repositories, and a stand-in for DSH's plugin manager.
const base=mkdtempSync(join(tmpdir(),'ws-update-')),site=join(base,'site'),dir=join(base,'plugin'),file=join(base,'update.json'),board=join(base,'board.json')
writeFileSync(board,'the board')
const git=(cwd,...a)=>execFileSync('git',['-C',cwd,'-c','user.name=T','-c','user.email=t@t',...a],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
const release=(version,title,more={})=>{writeFileSync(join(site,'package.json'),JSON.stringify({name:'@local/dsh-workstreams',version,...more}));writeFileSync(join(site,'code.js'),version);git(site,'add','-A');git(site,'commit','-qm',title);return git(site,'rev-parse','HEAD')}
mkdirSync(site);git(site,'init','-q','-b','main');release('1.0.0','First');git(base,'clone','-q',site,dir)
let on=true,calls=[],refuse=()=>{},row={entryId:'include:x',moduleName:'@local/dsh-workstreams'}
const now=()=>readFileSync(join(dir,'code.js'),'utf8'),saved=()=>JSON.parse(readFileSync(file,'utf8'))
let ahead=0,app;const start=()=>{app?.close();return app=updater({clock:()=>Date.now()+ahead,file,board,root:dir,manager:()=>pm,protocols:'file',valid:x=>{if(!existsSync(x))throw new RangeError('bad address');return x}})}
const pm={listPlugins:async()=>[row],setPluginEnabled:async(id,yes)=>{assert.equal(id,'include:x');const no=refuse(yes);calls.push(yes?`on ${now()}`:'off');if(no)return no;on=yes;if(yes){start();await app.arrived()}else app.close();return {application:'applied'}}}
const install=async()=>{calls=[];const old=app;await (await old.prepare())();return old}
try{
  // --- Addresses: nothing that lets Git run a program, and no passwords
  assert.equal(address('me/fork'),'https://github.com/me/fork');assert.equal(address('git@github.com:me/fork.git'),'git@github.com:me/fork.git')
  for(const bad of ['ext::sh -c x','file:///c:/x','--upload-pack=x/y','https://u:p@x.y/a','C:/x/y','','https://x.y'])assert.throws(()=>address(bad),RangeError,bad)

  // --- Nothing new, then a new commit
  start();await app.peek();assert.equal(app.state.version,'1.0.0');assert.ok(!app.state.next);await assert.rejects(app.prepare(),/up to date/)
  const sha=release('1.1.0','Second');await app.peek();assert.deepEqual([app.state.next.version,app.state.next.count,app.state.next.titles],['1.1.0',1,['Second']]);assert.equal(now(),'1.0.0','only looked')
  assert.equal(git(dir,'status','--porcelain'),'')

  // --- Things that say no before anything changes
  writeFileSync(join(dir,'code.js'),'mine');await assert.rejects(app.prepare(),/changed by hand: code\.js/);git(dir,'checkout','-q','code.js');writeFileSync(join(dir,'notes.md'),'private')
  row={...row,readOnlyReason:'unaddressable'};await assert.rejects(app.prepare(),/does not let/);delete row.readOnlyReason;assert.deepEqual(calls,[])

  // --- The update itself: off, new files, on. The newest commit is taken, also when it came after the last look.
  release('1.2.0','Third');const old=await install();assert.deepEqual(calls,['off','on 1.2.0']);assert.equal(on,true);assert.ok(old!==app);assert.equal(app.state.version,'1.2.0');assert.equal(old.state.busy,false)
  assert.deepEqual([app.state.last.state,app.state.last.from,app.state.last.to,app.state.last.titles],['done','1.0.0','1.2.0',['Third','Second']]);assert.equal(git(dir,'branch','--show-current'),'main');assert.equal(readFileSync(join(dir,'notes.md'),'utf8'),'private')
  assert.equal(readFileSync(join(base,'board.before-update.json'),'utf8'),'the board')
  await app.action({op:'updateSeen'});assert.ok(!app.state.last);await app.peek();assert.ok(!app.state.next)
  {
    // What changed: every version since the one the owner read about, however the update came. Seen once, it stays away.
    const own=join(base,'notes'),mine=join(base,'notes.json'),was=()=>JSON.parse(readFileSync(mine,'utf8')),at=(version,used=true)=>{writeFileSync(join(own,'package.json'),JSON.stringify({name:'n',version}));const a=updater({file:mine,manager:()=>pm,root:own,used:()=>used});a.close();return a},names=a=>(a.state.changes??[]).map(x=>x.version)
    mkdirSync(own);writeFileSync(join(own,'CHANGELOG.md'),['1.4.0','1.3.0','1.2.0','1.1.0'].map(v=>'## '+v+'\n### New\n- In '+v+'\n').join('\n'))
    assert.deepEqual(names(at('1.3.0',false)),[]);assert.equal(was().known,'1.3.0','a first installation has nothing to catch up on')
    rmSync(mine);const a=at('1.3.0');assert.deepEqual(names(a),['1.3.0'],'without a memory, only the newest');await a.action({op:'updateSeen'});assert.deepEqual(names(a),[]);assert.deepEqual(names(at('1.3.0')),[]);assert.deepEqual(names(at('1.4.0')),['1.4.0'],'updated by hand')
    writeFileSync(mine,JSON.stringify({last:{state:'done',from:'1.1.0',to:'1.4.0'}}));const b=at('1.4.0');assert.deepEqual(names(b),['1.4.0','1.3.0','1.2.0']);assert.deepEqual(names(at('1.1.0')),[],'an older version has no news');await at('1.4.0').action({op:'updateSeen'});assert.deepEqual([was().known,was().last.state],['1.4.0','seen'])
    writeFileSync(mine,JSON.stringify({known:'1.2.0',last:{state:'installing',from:'1.2.0'}}));assert.deepEqual(names(at('1.4.0')),[],'not before it is installed')
    rmSync(join(own,'CHANGELOG.md'));assert.deepEqual(names(at('1.4.0')),[]);assert.deepEqual(names(at('fork')),[])
  }
  console.log('PASS a new version is found and installed')

  // --- A version that does not start: the one before comes back, and the reason is shown
  release('1.3.0','Broken');refuse=yes=>yes&&now()==='1.3.0'&&{application:'failed',error:{code:'x',diagnostic:'boom'}}
  await install();assert.deepEqual(calls,['off','on 1.3.0','off','on 1.2.0']);assert.equal(on,true);assert.deepEqual([app.state.version,app.state.last.state,app.state.last.problem],['1.2.0','failed','boom']);assert.equal(git(dir,'status','--porcelain'),'?? notes.md')
  await app.peek();assert.equal(app.state.next.version,'1.3.0','it can be tried again');release('1.3.1','Fixed');await install();assert.equal(app.state.last.state,'done');assert.equal(now(),'1.3.1')
  // DSH refuses to turn it off, or wants a restart
  release('1.4.0','Fourth');refuse=yes=>!yes&&{application:'failed',error:{diagnostic:'HMR transactions cannot be nested'}};await install();assert.deepEqual(calls,['off']);assert.equal(now(),'1.3.1');assert.match(app.state.last.problem,/nested/);assert.equal(app.state.busy,false)
  refuse=yes=>yes&&{application:'restart-required',restartReason:'moved'};await install();assert.equal(saved().last.state,'restart');assert.equal(now(),'1.4.0');refuse=()=>{};start()
  // Cut off halfway
  writeFileSync(file,JSON.stringify({last:{state:'installing',sha:'x',to:'9'}}));start();await app.arrived();assert.match(app.state.last.problem,/interrupted/)
  // A new file that is in the way of one of the owner's: Git refuses, nothing is lost
  writeFileSync(join(site,'notes.md'),'theirs');release('1.5.0','Fifth');await install();assert.equal(app.state.last.state,'failed');assert.equal(readFileSync(join(dir,'notes.md'),'utf8'),'private');assert.equal(on,true);assert.equal(now(),'1.4.0');rmSync(join(dir,'notes.md'));await install();assert.equal(now(),'1.5.0')
  // By itself: only when switched on, after a while without use on any page, and never a second time for a version that failed
  {
    await app.action({op:'updateSeen'});release('1.5.1','Quiet');await app.peek();assert.ok(app.state.next);ahead+=36e5;assert.equal(app.idle(36e5),false,'off at first');await assert.rejects(app.prepare(true),/in use/)
    const s=await app.action({op:'updateAuto',on:true});assert.deepEqual(s.auto,{on:true,minutes:5});assert.equal(app.idle(36e5),false,'the click was use');ahead+=299000;assert.equal(app.idle(36e5),false);ahead+=2000;assert.equal(app.idle(1000),false,'another page is in use');assert.equal(app.idle(36e5),false);ahead+=300000;assert.equal(app.idle(36e5),true)
    await app.action({op:'updateAuto',minutes:30});ahead+=6e5;assert.equal(app.idle(36e5),false);await assert.rejects(app.action({op:'updateAuto',minutes:0}),/minutes/);ahead+=18e5;assert.equal(app.idle(36e5),true)
    // A refusal waits half an hour. Then it goes through, and the setting stays
    writeFileSync(join(dir,'code.js'),'mine');await assert.rejects(app.prepare(true),/changed by hand/);assert.equal(app.idle(36e5),false);git(dir,'checkout','-q','code.js');ahead+=18e5+1000;assert.equal(app.idle(36e5),true)
    refuse=yes=>yes&&now()==='1.5.1'&&{application:'failed',error:{diagnostic:'boom'}};await (await app.prepare(true))();assert.equal(app.state.last.state,'failed');refuse=()=>{};await app.peek();ahead+=1e8;assert.ok(app.state.next);assert.equal(app.idle(1e8),false,'it failed before')
    release('1.5.2','Better');await app.peek();assert.equal(app.idle(1e8),true);await (await app.prepare(true))();assert.equal(now(),'1.5.2');assert.deepEqual((await app.action({op:'updates'})).auto,{on:true,minutes:30});assert.equal(app.idle(1e8),false);await app.action({op:'updateAuto',on:false})
  }
  console.log('PASS updates that fail leave the version from before')

  // --- Another branch, and back
  git(site,'checkout','-qb','try/new');release('2.0.0','Experiment');git(site,'checkout','-q','main');await app.peek();assert.ok(!app.state.next)
  const info=await app.action({op:'updates'});assert.deepEqual(info.heads.sort(),['main','try/new']);assert.equal(info.branch,'main');await assert.rejects(app.action({op:'updateSource',branch:'no'}),/from the list/)
  await app.action({op:'updateSource',branch:'try/new'});assert.equal(app.state.next.version,'2.0.0');await install();assert.equal(now(),'2.0.0')
  await app.action({op:'updateSource',branch:'main'});assert.deepEqual([app.state.next.version,app.state.next.back],['1.5.2',true]);await install();assert.equal(now(),'1.5.2');assert.equal(app.state.last.state,'done')
  // A fork, with a history of its own, then the first address again
  const fork=join(base,'fork');git(base,'clone','-q','-b','main',site,fork);writeFileSync(join(fork,'code.js'),'fork');git(fork,'commit','-qam','Mine');writeFileSync(join(site,'x.txt'),'x');release('1.6.0','Sixth')
  await assert.rejects(app.action({op:'updateSource',url:join(base,'nowhere')}),/bad address/);const f=await app.action({op:'updateSource',url:fork});assert.equal(f.own,true);assert.deepEqual(app.state.next.titles,['Mine']);await install();assert.equal(now(),'fork')
  const back=await app.action({op:'updateSource',url:''});assert.equal(back.own,false);assert.equal(app.state.next.version,'1.6.0');await install();assert.equal(now(),'1.6.0')
  // Work of the owner's own is never thrown away
  writeFileSync(join(dir,'code.js'),'own');git(dir,'commit','-qam','Own');await app.peek();assert.ok(!app.state.next,'ahead is not behind');release('1.7.0','Seventh');await assert.rejects(app.prepare(),/1 commit of its own/);git(dir,'reset','-q','--hard','HEAD~1')
  // Something else at the address, no answer, and turned off
  git(site,'checkout','-qb','other');writeFileSync(join(site,'package.json'),'{"name":"other"}');git(site,'commit','-qam','Other');git(site,'checkout','-q','main');await app.action({op:'updates'});await app.peek()
  const o=await app.action({op:'updateSource',branch:'other'});assert.match(o.problem,/does not hold Workstreams/);assert.ok(!app.state.next);await app.action({op:'updateSource',branch:''});assert.equal(app.state.next.version,'1.7.0')
  const quiet=await app.action({op:'updateSource',on:false});assert.ok(quiet.off&&!quiet.next&&!app.state.next);await app.action({op:'updateSource',on:true});assert.ok(app.state.next)
  rmSync(fork,{recursive:true,force:true});rmSync(join(dir,'.git'),{recursive:true,force:true});
  console.log('PASS other branches, forks and own work')

  // --- Added with DSH's own button: an unpacked copy without Git. Its first update makes a clone, and DSH uses that from then on.
  app.close();app=undefined;rmSync(file);refuse=()=>{};ahead=0;const profile=join(base,'profile'),unpacked=join(profile,'node_modules','.pnpm','x','node_modules','@local','dsh-workstreams'),copy=join(base,'app'),from='git+'+site.replaceAll('\\','/')
  const one=release('2.0.0','Two',{repository:{url:from}});mkdirSync(unpacked,{recursive:true});writeFileSync(join(unpacked,'package.json'),readFileSync(join(site,'package.json')));writeFileSync(join(unpacked,'code.js'),'2.0.0')
  const lock=sha=>writeFileSync(join(profile,'pnpm-lock.yaml'),"packages:\n\n  '@local/dsh-workstreams@https://codeload.example.com/a/b/tar.gz/"+sha+"':\n    resolution: {}\n");lock(one)
  let used=unpacked,did=[],removable=true,no=()=>{};const open=()=>{app?.close();return app=updater({clock:()=>Date.now()+ahead,file,board,root:used,manager:()=>dsh,protocols:'file',valid:x=>{if(!existsSync(x))throw new RangeError('bad address');return x}})}
  const dsh={listBundles:async({names})=>names.map(name=>({name,removable})),listPlugins:async()=>[{entryId:'include:y',moduleName:'@local/dsh-workstreams'}],setBundleEnabled:async()=>{did.push('back on');return {application:'applied'}},
    removeBundle:async()=>{const x=no('remove');did.push('remove');if(x)return x;app.close();used=undefined;return {application:'applied'}},
    installBundle:async(path,{enabled})=>{assert.ok(enabled);const v=readFileSync(join(path,'code.js'),'utf8'),x=no('install',v);did.push('install '+v);if(x)return x;used=path;open();await app.arrived();return {application:'applied'}},
    setPluginEnabled:async(id,on)=>{did.push(on?'on':'off');if(on){open();await app.arrived()}else app.close();return {application:'applied'}}}
  const go=async()=>{did=[];await (await app.prepare())()}
  open();await app.peek();assert.equal((await app.action({op:'updates'})).problem,'');assert.ok(!app.state.next);assert.equal(await app.sha(),one)
  release('2.1.0','Bad');await app.peek();assert.deepEqual([app.state.next.version,app.state.next.titles],['2.1.0',['Bad']]);assert.equal(used,unpacked,'only looked')
  removable=false;await assert.rejects(app.prepare(),/does not let Workstreams replace itself/);removable=true
  no=k=>k==='remove'&&{application:'failed',error:{diagnostic:'in use'}};await go();assert.deepEqual(did,['remove','back on']);assert.equal(app.state.last.problem,'in use');assert.equal(used,unpacked)
  // The new version does not start: the version from before comes back, from the clone.
  no=(k,v)=>v==='2.1.0'&&{application:'failed',error:{diagnostic:'boom'}};await go();assert.deepEqual(did,['remove','install 2.1.0','remove','install 2.0.0']);assert.deepEqual([app.state.version,app.state.last.state,app.state.last.problem],['2.0.0','failed','boom']);assert.equal(used,copy)
  // Added again by the owner, without a lock file that says which commit it is.
  no=()=>{};used=unpacked;rmSync(join(profile,'pnpm-lock.yaml'));open();const third=release('2.2.0','Good');await app.peek();assert.equal(await app.sha(),one);assert.equal(app.state.next.sha,third);await go();assert.deepEqual(did,['remove','install 2.2.0']);assert.deepEqual([app.state.version,app.state.last.state],['2.2.0','done'])
  // From here on it is a clone like any other.
  const fourth=release('2.3.0','Next');release('2.4.0','Too new');await app.peek();await assert.rejects(app.prepare(false,'a'.repeat(40)),/not at the address/);await assert.rejects(app.prepare(false,third),/already has this version/);await assert.rejects(app.prepare(false,one),/not older/)
  did=[];await (await app.prepare(false,fourth))();assert.deepEqual(did,['off','on']);assert.deepEqual([app.state.version,app.state.last.to],['2.3.0','2.3.0'],'the version that was asked for, not the newest')
  // Unpacked again at a version that is nowhere to be found.
  used=unpacked;writeFileSync(join(unpacked,'package.json'),JSON.stringify({name:'@local/dsh-workstreams',version:'9.9.9',repository:{url:from}}));open();await app.peek();assert.match((await app.action({op:'updates'})).problem,/does not hold Workstreams 9\.9\.9/)
  console.log('PASS a copy that DSH unpacked updates itself')
}finally{app?.close();rmSync(base,{recursive:true,force:true})}