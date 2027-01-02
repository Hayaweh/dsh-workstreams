import {createHash,randomBytes} from 'node:crypto'
import {engine,suiteBy} from './engine/core.js'
import {refuse,stay} from './guards/guard.js'
import {trimmer} from './guards/spare.js'
import {warmer} from './quota/warm.js'
import {budget} from './quota/budget.js'
import {efficiency} from './quota/efficiency.js'
import {ideas} from './quota/ideas.js'
import {notifier,needs} from './discord/notify.js'
import {gatekeeper} from './engine/gatekeeper.js'
import {leads} from './engine/lead.js'
import {shown} from './engine/proposals.js'
import {slot,slotTool,jobsOf} from './engine/slot.js'
import {take} from './engine/import.js'
import {largest} from './engine/files.js'
import {pulse} from './engine/pulse.js'
import {updater} from './update.js'
import {asks} from './engine/asks.js'
import {changes} from './changed.js'
import {picks} from './engine/choices.js'
import {auditor} from './engine/audit.js'
import {seek,show} from './open.js'
import {pays} from './quota/paid.js'
import {hub} from './machines/hub.js'
import {worker} from './machines/worker.js'
import {toolbox} from './machines/tools.js'
import {needsOf,equipped,surroundings} from './machines/match.js'
import {audible} from './engine/hearing.js'
import {facing,squads} from './engine/together.js'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createRequire} from 'node:module'

async function pickFolder(){
  if(process.versions.electron && process.type==='browser'){
    const {dialog}=createRequire(import.meta.url)('electron')
    const result=await dialog.showOpenDialog({properties:['openDirectory']})
    return result.filePaths[0]??''
  }
  // A separate Node host has no Electron main-process dialog API.
  const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-STA','-Command',`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Windows.Forms
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $picker = [Windows.Forms.FolderBrowserDialog]::new()
    $picker.Description = 'Choose a project folder'
    $picker.ShowNewFolderButton = $false
    try { if ($picker.ShowDialog() -eq 'OK') { [Console]::Write($picker.SelectedPath) } }
    finally { $picker.Dispose() }
  `],{windowsHide:true})
  return stdout
}

// Calls the owner allowed on the board. Another plugin that asks for the same can look here, so that he is not asked twice.
const granted=globalThis[Symbol.for('dsh-workstreams.granted')]??=new WeakSet()
export const inject=['agents','sessionController','tools','webServer','llm','permissionPresets','sandboxPolicy','workspaceRegistry','workingDirectory','systemPrompt']
// Settings for this computer that are not on the page: {"worktrees":"D:\\Worktrees","sharedFolders":["name"]}.
function machine(ctx,dir){
  try{
    const {worktrees,sharedFolders,listen}=JSON.parse(readFileSync(join(dir,'config.json'),'utf8').replace(/^\uFEFF/,''))
    return {...(typeof worktrees==='string'?{worktrees}:{}),...(typeof listen==='string'?{listen}:{}),shared:(Array.isArray(sharedFolders)?sharedFolders:[]).filter(x=>typeof x==='string').map(x=>x.toLowerCase())}
  }catch(e){if(e.code!=='ENOENT')ctx.logger.warn('config.json could not be read, so its settings are not used');return {shared:[]}}
}
export function apply(ctx){
  const dir=join(homedir(),'.dsh','workstreams')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const own=machine(ctx,dir)
  ctx.effect(()=>{
    // Other computers that work for this one, and this one working for another.
    let far,gates,spare;const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version,asked=()=>prompts.open
    const vault=ref=>{const store=()=>{const c=ctx.get('credentials');if(!c)throw new RangeError('DSH credential storage is not available');return c};return {get:async()=>(await store().resolve(ref).catch(()=>undefined))?.value,set:v=>store().set(ref,v),unset:()=>store().unset(ref)}}
    const kit=toolbox({dir:()=>join(app.db.home,'tools'),changed:()=>far?.tell(),log:x=>ctx.logger.warn(x)})
    const hosts=hub({ctx,kit,bind:own.listen,dir,db:()=>app.db,save:()=>app.save(),version,secrets:vault('WORKSTREAMS_MACHINES'),prompts:asked,over:(sid,id)=>app.over(sid,id),sha:()=>fresh.sha()})
    const commands=jobsOf(ctx),app=engine(ctx,join(dir,'board.json'),own.worktrees??join(homedir(),'dsh-worktrees'),{settle:20000,chase:true,equip:sid=>{gates?.look(sid);spare?.start(sid)},tests:{of:sid=>slots.testing(sid),job:sid=>commands.of(sid),stop:sid=>slots.drop(sid),quiet:sid=>{slots.drop(sid);commands.all(sid,'The owner paused all work.')}},money:()=>spend.ledger(),hosts})
    const spend=budget(join(homedir(),'.dsh','sessions'),join(dir,'usage.json'),()=>app.db.projects.map(p=>({...p,objectives:p.objectives.map(facing)})),own.shared)
    const atWork=sid=>{if(app.db.projects.some(p=>p.lead?.sid===sid))return {role:'Lead'};for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===sid)return o.live;return far.live(sid)}
    const prompts=asks({live:atWork,hand:(sid,list)=>app.hand(sid,list),over:(sid,id)=>app.over(sid,id)});app.recall(prompts);app.ran(version)
    far=worker(ctx,{kit,started:sid=>spare?.start(sid),dir,home:()=>app.db.home,version,secrets:vault('WORKSTREAMS_WORKER'),prompts:asked,tests:{most:()=>app.db.suites??1,of:sid=>slots.testing(sid),job:sid=>commands.of(sid),stop:sid=>slots.drop(sid),quiet:sid=>{slots.drop(sid);commands.all(sid,'The owner stopped this work.')}},update:{pick:sha=>fresh.pick(sha),async install(sha){await outside(await fresh.prepare(false,sha))},failed:()=>{const {last}=fresh.state;return last?.state==='failed'?String(last.problem??'It did not start.'):undefined}},log:x=>ctx.logger.warn(x)})
    const audit=auditor({db:()=>app.db,save:app.save,version,named:(...a)=>hosts.named(...a),folders:()=>[join(homedir(),'.dsh','sessions'),join(dir,'machines')],log:x=>ctx.logger.warn(x)}),inspect=setInterval(()=>audit.tick().catch(()=>{}),20000)
    const whose=s=>app.find(s)||far.find(s)
    spare=trimmer(ctx,{of(sid){for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===sid)return o.live.access?.sandbox!=='danger-full-access';const j=far.live(sid);return !!j&&!j.free}})
    // An hour at most, and less while the owner has a question: nobody knows when he answers. The computer where a session runs does this.
    const warm=warmer(ctx,{file:join(dir,'warm.json'),of(sid){
      for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===sid&&!o.live.host)return app.db.warm===false||app.db.rest?.now||p.rest?.now||o.runs.at(-1)?.rested||o.dry||o.state==='stopping'?0:o.input?4:14
      const j=far.live(sid);return j?app.db.warm===false?0:14:undefined
    }})
    // Every command of a session finds the tools of its project. DSH puts these on top of what the computer itself sets, only for that command.
    const shell=ctx.get('shellEnv'),bare=shell?.[Symbol.for('cordis.original')]??shell,plain=bare?.collect
    const suited=function(exec){const v=plain.call(this,exec);try{const s=exec.agent?.session,more=s&&equipment(s.id);return more&&Object.keys(more).length?Object.freeze({...v,...more}):v}catch{return v}}
    const equipment=sid=>{for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===sid)return {...surroundings(needsOf(equipped(p,o)),kit.list()??[],true,app.db.kit),WORKSTREAMS_TOOLS:join(app.db.home,'tools')};return far.env(sid)}
    if(plain)bare.collect=suited
    const discord=notifier({asked:prompts.open,give:prompts.give,attach:app.attach,offer:o=>app.offer(o),file:join(dir,'discord.json'),board:()=>app.db,credentials:()=>ctx.get('credentials'),run:serial,action:a=>app.action(a),off:()=>alive.off,spent:spend.spent,tests:()=>spend.testing().sessions,quotas:()=>app.route(true)})
    const alive=pulse(join(dir,'pulse.json')),board=()=>({...app.db,projects:app.db.projects.map(p=>p.cards?{...p,cards:shown(p)}:p),off:alive.off,update:fresh.state,prompts:prompts.list(),hosts:hosts.view(),works:far.view()??null,picks:picks(app.db.projects)}),heart=setInterval(alive.beat,30000),since=changes(o=>app.saved(o))
    // DSH hands out services in the name of the plugin that asks. This plugin ends in the middle of an update, so the service itself is used.
    const fresh=updater({file:join(dir,'update.json'),board:join(dir,'board.json'),manager:()=>{const pm=ctx.get('pluginManager');return pm?.[Symbol.for('cordis.original')]??pm},used:()=>app.db.projects.length>0,log:x=>console.info(x)})
    // An update must not start from anything this plugin began itself: DSH counts that as part of the reload that made it, and
    // refuses another. A request to its own web server comes from outside. The key is good for one start.
    let leave;const hatch=ctx.webServer.register({kind:'exact',path:'/local-workstreams-go',auth:'anonymous',handler(req,res){
      const x=leave,mine=!!x&&req.method==='POST'&&req.headers['x-workstreams']===x.key;if(mine)leave=undefined;res.writeHead(mine?204:404);res.end();if(mine)setImmediate(x.go)
    }})
    async function outside(go){
      const web=ctx.webServer,{request}=await import(web.protocol==='https:'?'node:https':'node:http'),key=randomBytes(24).toString('base64url'),host=[undefined,'0.0.0.0','::'].includes(web.host)?'127.0.0.1':web.host
      await new Promise((yes,no)=>{leave={key,go:()=>Promise.resolve(go()).then(yes,no)};const r=request({host,port:web.port,path:'/local-workstreams-go',method:'POST',headers:{'x-workstreams':key},rejectUnauthorized:false},x=>{x.resume();if(x.statusCode!==204)no(new RangeError('DSH did not let the update start there. Open Workstreams on that computer and press Update.'))});r.on('error',no);r.end()})
    }
    let tail=Promise.resolve(),pending=false,picking=false
    function serial(fn){const next=tail.then(fn);tail=next.catch(()=>{});return next}
    serial(app.onboard).catch(()=>ctx.logger.warn('Project onboarding unavailable'))
    const unguard=ctx.on('tools/pre-execute',async(exec,next)=>{
      const reason=await refuse(ctx,whose,exec)
      return reason?{kind:'deny',reason}:next()
    })
    // Tools and commands that spend a subscription, such as Higgsfield. A helper of a session counts as that session.
    const payer=s=>{for(let i=0;s&&i<5;i++){if(atWork(s.id))return s.id;s=ctx.agents.get(s.header?.parentSession)?.session}}
    const unspend=ctx.on('tools/pre-execute',async(exec,next)=>{
      if(pays(exec.name,exec.arguments))return {kind:'deny',reason:'Workstreams blocks this for good, because it can charge your owner\'s payment method or leads to a checkout. Nobody can approve it. Do not try another way. Go on without it, and say in your report what is missing.'}
      const sid=payer(exec.agent?.session),x=sid&&await app.charge(exec,!!far.live(sid))
      if(x){
        if(!await prompts.spend(sid,exec,x))return {kind:'deny',reason:`The owner did not allow this use of ${x.plan}. ${x.why} Nothing was spent. Do not get the same in another way. Go on without it, or say in your report what is missing.`}
        x.note();granted.add(exec)
      }
      return next()
    })
    const unstay=ctx.on('working-directory/access',async({agent,path},next)=>{stay(whose,agent.session,path);return next()})
    const slots=slot({max:()=>(app.db.slot??60)*60000,count:()=>far.suites()??app.db.suites??1,jobs:commands}),maySuite=s=>{for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===s.id)return !o.live.vets&&!o.pair&&suiteBy(o,o.items[o.live.index]);return far.live(s.id)?.suite??true},name=s=>{for(const p of app.db.projects)for(const o of squads(p))if(o.live?.sid===s.id)return `${o.key} ${o.live.role}`;return far.live(s.id)?.role??'Another session'}
    const untool=ctx.tools?.register(slotTool(slots,name,maySuite)),unslot=ctx.on('session/event',(session,event)=>{if(event?.type==='turn/end'){slots.ended(session.id,event.data?.reason?.kind==='aborted');app.used(session.id)}})
    const watch=setInterval(()=>slots.look(),3000)
    const lead=leads(ctx,{db:()=>app.db,suggest:app.suggest,gave:app.gave,save:app.save,ask:o=>needs(o,facing(o).live&&[...prompts.open.values()].find(x=>x.sid===facing(o).live.sid)),paces:app.paces,costs:spend.read,cost:r=>spend.ledger()?.sessions.get(r.sid)})
    // Reviewed while building: the session that builds has a tool to say so. What it built is copied beside everything else.
    gates=gatekeeper(ctx,{of:sid=>app.gated(sid),async report(sid,n,note){const job=await serial(()=>app.reach(sid,n,note));await job.fill();return serial(()=>job.done())}})
    // First in line, so they see a request before DSH's own card does. DSH 0.4 ignores the short form, which was true.
    const first={prepend:true},unasks=[ctx.on('tools/pre-execute',(exec,next)=>{prompts.saw(exec);return next()},first),ctx.on('user-questions/request',(request,next)=>prompts.question(request,next),first),ctx.on('approval/request',(request,next)=>prompts.permission(request,next),first)]
    const off=ctx.webServer.register({kind:'exact',path:'/local-workstreams',auth:'required',async handler(req,res){
      function reply(body,status=200){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(typeof body==='string'?body:JSON.stringify(body))}
      // The header says which board the page has. A page from before 0.2.74 does not send it and gets all of it.
      const have=req.headers['x-workstreams-have'],full=calm=>have===undefined?board():since(board(),have,calm)
      if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.headers['x-workstreams']!=='1'||req.method!=='POST'||(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`))return reply({error:'Local access only'},403)
      try{
        // A file for an objective comes as it is, with its name in a header.
        if(req.headers['x-file-name']){
          const parts=[];let size=0
          for await(const part of req){size+=part.length;if(size>largest)return reply({error:'A file can be up to 25 MB'},413);parts.push(Buffer.from(part))}
          return reply(app.attach(decodeURIComponent(req.headers['x-file-name']),Buffer.concat(parts)))
        }
        let body='';req.setEncoding('utf8')
        for await(const part of req){body+=part;if(body.length>1000000)return reply({error:'Request too large'},413)}
        const a=JSON.parse(body)
        if(a.op==='pickFolder'){
          if(picking)return reply({error:'A folder picker is already open.'},409)
          picking=true
          try{return reply({cwd:await pickFolder()})}
          catch{return reply({error:'Could not open the folder picker. Enter the path manually.'},500)}
          finally{picking=false}
        }
        if(a.op==='models')return reply(await app.route(a.all===true))
        if(a.op==='supply')return reply(await app.supply())
        if(a.op==='open')return reply(await app.peek(a.sid))
        // A chat with the lead does not wait for the engine either.
        if(a.op==='leadTalk')return reply(await app.overhear(a.project,a.have,a.most))
        if(a.op==='leadSay'){fresh.touch();return reply(await app.speak(a.project,a))}
        if(a.op==='leadStop')return reply(await app.hush(a.project))
        if(a.op==='branches')return reply(await app.sources(a.project))
        if(a.op==='trunks')return reply(await app.mains(a.project))
        if(a.op==='paces')return reply(await app.paces())
        if(a.op==='usage')return reply(spend.read())
        if(a.op==='audit')return reply(audit.view())
        if(a.op==='auditSeen'){audit.seen(a.ids,a.on!==false);return reply(full())}
        if(a.op==='efficiency')return reply(spend.look(usage=>{const project=a.project||undefined,e=efficiency(usage,app.db,{by:a.by,project,model:a.model||undefined});return {...e,warm:warm.sums(usage.prices),ideas:ideas(usage,app.db,{project,model:e.model})}}))
        if(a.op==='show'){
          const found=await seek(a.path,app.db.projects,{fetch:hosts.fetch,known:id=>hosts.find(id)?.name})
          if(a.copy!==true)await show(found);return reply(found)
        }
        if(a.op==='testing'){const v=spend.testing(),tag=createHash('sha1').update(JSON.stringify(v)).digest('base64');return reply(a.have===tag?{same:true}:{...v,tag})}
        if(a.op==='updateInstall'){
          // Started from a click, never from a timer of this plugin: DSH counts those as part of the reload that made them, and refuses another.
          const go=await fresh.prepare(a.auto===true);reply(full());return void setImmediate(go)
        }
        if(a.op==='prompt'){prompts.settle(a);return reply(full())}
        if(a.op==='promptText')return reply(prompts.text(a.prompt))
        if(a.op==='updateIdle')return reply({go:fresh.idle(a.idle)})
        if(/^update/.test(a.op))return reply(await fresh.action(a))
        // It asks the other computer to look for the version, which can take a while.
        if(a.op==='machineUpdate'||a.op==='machineTools'){await hosts.action(a);return reply(full())}
        if(/^machine/.test(a.op)){await serial(()=>hosts.action(a));return reply(full())}
        if(a.op==='workerJoin'){await far.join(a.code);return reply(full())}
        if(a.op==='workerLeave'){await far.leave();return reply(full())}
        if(a.op==='workerSet'){far.set(a);return reply(full())}
        if(/^discord/.test(a.op))return reply(await discord.action(a))
        // Reading does not wait for the engine, which can be busy with Git or a slow session for a while.
        if(a.op==='state'&&have!==undefined)return reply(full(true))
        await serial(async()=>{
          if(a.op!=='state'){fresh.touch();await app.action(a);lead.look();return reply(full())}
          // The page asks every few seconds. It gets the board again only when something in it changed.
          const tag=createHash('sha256').update(JSON.stringify(board())).digest('hex').slice(0,16)
          reply(a.seen===tag?{same:true}:{...board(),tag})
        })
      }catch(e){reply({error:e instanceof RangeError?e.message:'Operation failed. Check folder, provider and DSH session.'},400)}
    }})
    const timer=setInterval(()=>{
      if(pending)return
      pending=true;serial(()=>take(app,dir)).catch(()=>ctx.logger.warn('Could not read the backlog import'));serial(app.tick).catch(()=>ctx.logger.warn('Workstreams scheduler stopped; inspect board storage')).finally(()=>{pending=false})
    },3000)
    const herald=setInterval(()=>discord.tick().catch(()=>{}),5000)
    // Hourly, so usage survives sessions and worktrees that are deleted later.
    const meter=setInterval(()=>{spend.scan();sounds()},3600000)
    // Once a day, which models can hear.
    const sounds=()=>{if(Date.now()-(app.db.hear?.at??0)>86400000)audible().then(app.hear).catch(()=>{})},soon=setTimeout(sounds,60000)
    return ()=>{if(plain&&bare.collect===suited)delete bare.collect;kit.close();clearInterval(heart);clearInterval(inspect);audit.close();alive.beat();clearInterval(watch);clearInterval(timer);clearInterval(meter);clearTimeout(soon);clearInterval(herald);hosts.close();far.close();discord.close();lead.close();gates.close();spare.close();warm.close();spend.close();fresh.close();app.close();slots.close();untool?.();unslot();unguard();unspend();unstay();for(const x of unasks)x();hatch();off()}
  },'Workstreams board')
}
