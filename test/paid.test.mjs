import assert from 'node:assert/strict'
import {accounts,free,pays,purse,times} from '../src/quota/paid.js'
import {pacer} from '../src/quota/pace.js'
import {asks} from '../src/engine/asks.js'
import {permissionCard} from '../src/discord/cards.js'

// Subscriptions that sessions use through tools: what is free, when there is room, and what the owner is asked.
const H=3600000,D=24*H,now=Date.now(),at=d=>new Date(now+d*D).toISOString()
const reading=(left,more={})=>({provider:'higgsfield',label:'Higgsfield',measuredMinutesAgo:3,windows:[{window:'month',leftPct:left,resetsAt:at(15)}],...more})

// Looking something up is free, making something is not
for(const x of ['balance','job_status','jobs_wait','models_explore','show_generations','list_voices','get_preset_instructions','load_tools','tool_info','media_upload','getCost','estimate_cost'])assert.equal(free(x),true,x)
for(const x of ['generate_image','generate_video','generate_audio','upscale','create_character','remove_background','generate_and_wait','reframe'])assert.equal(free(x),false,x)

// What the quota source says
{
  const [a]=accounts([reading(70),{provider:'anthropic',measuredMinutesAgo:1,windows:[]},{provider:'tavily',measuredMinutesAgo:1,windows:[{window:'month',leftPct:50}]}],['anthropic'],now)
  assert.equal(a.left,70);assert.ok(a.week.days>=28&&a.week.days<=31,a.week.days);assert.equal(accounts([reading(70),{provider:'tavily'}]).length,1,'only what is used through tools')
  assert.equal(accounts([reading(70)],['higgsfield']).length,0,'with models it is paced by steps');assert.equal(accounts([reading(70,{active:false})]).length,0)
  for(const bad of [{measuredMinutesAgo:16},{stale:true},{error:'x'},{windows:[]},{windows:[{window:'month',leftPct:70,resetsAt:at(-1)}]}])assert.equal(accounts([reading(70,bad)])[0].left,undefined,JSON.stringify(bad))
  const open=accounts([reading(70,{windows:[{window:'month',leftPct:70}]})])[0];assert.deepEqual([open.left,open.week],[70,undefined],'no reset known, so no pacing')
  assert.deepEqual(accounts([{provider:'mine',tools:['mcp__mine__'],measuredMinutesAgo:0,windows:[{window:'30d budget',leftPct:5,resetsAt:at(3)}]}])[0].week.days,30);assert.deepEqual(accounts(undefined),[])
}
// A reset on the 31st goes back to the end of a shorter month
{
  const days=iso=>accounts([reading(70,{windows:[{window:'month',leftPct:70,resetsAt:iso}]})],[],Date.parse('2027-01-01'))[0].week.days
  assert.equal(days('2027-03-31T00:00:00Z'),31);assert.equal(days('2027-02-10T00:00:00Z'),31)
}

const tool=(name,a={})=>({name:'mcp__higgsfield__'+name,arguments:a}),shell=command=>({name:'pwsh',arguments:{command}})
function setup(plans,pacing){
  const db={projects:[],pacing,uses:undefined,marks:{}},x={db,clock:now,plans,saved:0},commit=()=>x.saved++,clock=()=>x.clock
  const pace=pacer({db,commit,running:()=>[],reads:()=>false,clock});x.pace=pace;x.purse=purse({read:async()=>accounts(x.plans,[],x.clock),db,commit,floor:id=>db.floors?.[id]??5,pace,clock});return x
}
// Nobody ever reported it: no questions, except from a session that works for another computer
{
  const x=setup([]);assert.equal(await x.purse.charge(tool('generate_image')),undefined);assert.match((await x.purse.charge(tool('generate_image'),true)).why,/not known right now/)
  x.plans=[reading(70)];assert.equal(await x.purse.charge(tool('generate_image')),undefined);x.plans=[];assert.match((await x.purse.charge(tool('generate_image'))).why,/not known right now/,'seen once, so a missing reading asks')
  assert.equal(await x.purse.charge(tool('balance')),undefined);assert.equal(await x.purse.charge({name:'read',arguments:{}}),undefined)
}
// The limit, and uses that the last reading cannot know yet
{
  const x=setup([reading(7.5)]);assert.equal(await x.purse.charge(tool('generate_image')),undefined);assert.equal(await x.purse.charge(tool('generate_image')),undefined)
  const no=await x.purse.charge(tool('generate_image'));assert.match(no.why,/^Higgsfield has 7\.5% left, this takes about 1%, other uses since the last reading took about 2%, and 5% is always kept free\.$/);assert.equal(x.db.uses.higgsfield.length,2,'asked, so not counted yet')
  no.note();assert.equal(x.db.uses.higgsfield.length,3);x.db.floors={higgsfield:0};assert.equal(await x.purse.charge(tool('generate_image')),undefined);x.clock+=10*60000;assert.equal(await x.purse.charge(tool('generate_image')),undefined,'a newer reading has them')
  // Several at once
  const y=setup([reading(7.5)]),all=await Promise.all([1,2,3,4].map(()=>y.purse.charge(tool('generate_image'))));assert.equal(all.filter(Boolean).length,2)
  // What one use takes is learned
  y.db.uses={higgsfield:[10,9.8,9.6,9.4,9.2].map((left,i)=>({at:now-H+i,left}))};assert.ok(Math.abs(y.purse.each('higgsfield')-.2)<.001);y.db.uses={higgsfield:[1,0,100,99,98].map((left,i)=>({at:i,left}))};assert.equal(y.purse.each('higgsfield'),.75,'a refill is no use')
}
// An even pace: half of the month is gone
{
  const x=setup([reading(80)],{higgsfield:{mode:'steady',keep:5,last:0}});assert.equal(await x.purse.charge(tool('generate_image')),undefined)
  x.db.marks={higgsfield:[[now-14*D,99],[now-H,40]]};x.plans=[reading(40)];const no=await x.purse.charge(tool('generate_video'));assert.match(no.why,/^Higgsfield has 40% left\. That is ahead of an even pace until the reset, which has room for this around \w+/)
  x.db.pacing.higgsfield.last=72;x.plans=[reading(40,{windows:[{window:'month',leftPct:40,resetsAt:at(2)}]})];assert.equal(await x.purse.charge(tool('generate_video')),undefined,'free use before the reset')
  x.pace.gauge(await x.purse.rows());assert.equal(x.db.marks.higgsfield.at(-1)[1],40,'readings are noted');const v=x.pace.view(await x.purse.rows())[0];assert.deepEqual([v.id,v.tools,v.left,v.lifted],['higgsfield',true,40,true])
}
// Higgsfield's own list. Nothing left, so whatever costs credits asks
{
  const x=setup([reading(1)]),asked=async(name,a)=>!!await x.purse.charge(tool(name,a))
  for(const n of ['generate_image','generate_image_batch','generate_video','generate_audio','generate_3d','upscale_video','motion_control','reframe','voice_change','execute_preset','apps_invoke','canvas_run','ads_studio_generate','scene_builder_3d_generate_video','gpu_rental_generate','moodboard_train','soul_train_wizard','edit_image_objects','gpu_rent'])assert.equal(await asked(n),true,n)
  for(const n of ['balance','estimate_image_cost','job_status','jobs_wait','show_generations','get_generation_placements','create_project','create_folder','transactions','prepare_generation','media_confirm','editing_room_render_timeline','gpu_list_models','gpu_rental_stop','ads_studio_quote','ads_studio_get_run','show_characters','load_tools','something_new'])assert.equal(await asked(n),false,n)
  assert.equal(await asked('show_characters',{params:{action:'train'}}),true);assert.equal(await asked('edit_image_objects',{get_cost:true}),false);assert.equal(await asked('canvas_run',{confirm:false}),false)
  // Rented computers, also with a full quota or when nobody reported it
  for(const y of [setup([reading(99)]),setup([])]){(await y.purse.charge(tool('gpu_rent'))).note();assert.ok(!y.db.uses?.higgsfield?.length,'says nothing about what a picture takes')}
}
// Something that rents by itself asks as well, unless it names a rented computer that runs
{
  const x=setup([reading(99)]);assert.match((await x.purse.charge(tool('gpu_generate',{model_id:'m'}))).why,/this rents one/);assert.equal(await x.purse.charge(tool('gpu_generate',{model_id:'m',session_id:'s'})),undefined)
}
// Real money: never, whatever is left and whoever asks
{
  for(const t of ['confirm_billing_purchase','renew_trial_auto_renewal','show_plans_and_credits','use_higgsfield','get_account_overview','schedule_trial_downgrade','meta_ads_write'])assert.equal(pays('mcp__Higgsfield__'+t),true,t)
  for(const t of ['mcp__shop__createCheckout','mcp__x__buy_credits','mcp__x__top_up','mcp__x__enable_auto_refill'])assert.equal(pays(t),true,t)
  assert.equal(pays('mcp__higgsfield__apps_invoke',{action:'buy_credits'}),true);assert.equal(pays('mcp__higgsfield__apps_invoke',{action:'resize'}),false)
  for(const t of ['mcp__higgsfield__cancel_trial_auto_renewal','mcp__higgsfield__generate_image','mcp__higgsfield__balance','mcp__higgsfield__transactions','mcp__godot-ai__node_get_properties','pwsh','read',undefined])assert.equal(pays(t),false,t)
}
// One call can make many
{
  for(const [a,n] of [[{},1],[undefined,1],[{params:{model:'x',count:4}},4],[{params:{batch_size:3}},3],[{params:{medias:[{value:'a'},{value:'b'}]}},1],[{requests:[{prompt:'a'},{prompt:'b',count:2}]},3],[{params:[{prompt:'a'},{prompt:'b'}]},2],[{params:{requests:[{params:{count:2}},{}]}},3],[{params:{count:1e9}},100],[{params:{count:'x'}},1]])assert.equal(times(a),n,JSON.stringify(a))
  const x=setup([reading(10)]);assert.match((await x.purse.charge(tool('generate_image_batch',{requests:Array(12).fill({prompt:'a'})}))).why,/this takes about 12%/);assert.equal(await x.purse.charge(tool('generate_image',{params:{count:4}})),undefined);assert.match((await x.purse.charge(tool('generate_image',{params:{count:2}}))).why,/this takes about 2%, other uses since the last reading took about 4%/)
  x.db.uses={higgsfield:[[10,4],[9.2,1],[9,1],[8.8,1]].map(([left,n],i)=>({at:i,left,n}))};assert.ok(Math.abs(x.purse.each('higgsfield')-.2)<.001)
}
// A server that the owner gave a name with capitals
{const x=setup([reading(4)]);assert.ok(await x.purse.charge({name:'mcp__Higgsfield__generate_image',arguments:{}}));assert.equal(await x.purse.charge({name:'mcp__Higgsfield__balance',arguments:{}}),undefined)}
// Commands of its program
{
  const x=setup([reading(4)]),asked=async c=>!!await x.purse.charge(shell(c))
  for(const c of ['higgsfield generate create seed_audio --prompt "x"','cmd /c "higgsfield generate create x"','& "C:\\a\\vendor\\hf.exe" generate create x','cd a; hf generate create x','higgsfield product-photoshoot create'])assert.equal(await asked(c),true,c)
  for(const c of ['higgsfield generate cost x','higgsfield generate create --help','higgsfield model list','hf download x','git commit -m "generate create"','rg higgsfield'])assert.equal(await asked(c),false,c)
}
// The question: the owner allows or refuses it, or the session is stopped
{
  const open=new Map(),over=[],a=asks({open,over:(...x)=>over.push(x),live:sid=>sid==='s1'?{role:'Artist'}:undefined}),x={plan:'Higgsfield',why:'Higgsfield has 4% left.'},exec=(more={})=>({...tool('generate_image',{prompt:'A red car'}),...more})
  let got=a.spend('s1',exec(),x),[q]=a.list();assert.deepEqual([q.role,q.guarded,q.permission.paid,q.permission.reason,q.permission.details.text],['Artist',true,'Higgsfield',x.why,'prompt: A red car']);assert.equal(a.of('s1').length,1)
  const card=permissionCard({role:q.role,permission:{...q.permission,details:q.permission.details.text}}).text;assert.match(card,/wants to use \*\*Higgsfield\*\* with `mcp__higgsfield__generate_image`/);assert.match(card,/Why you are asked\*\*\nHiggsfield has 4% left/)
  a.settle({prompt:q.id,allow:true});assert.equal(await got,true);assert.equal(over.length,1)
  got=a.spend('s1',exec({arguments:{justification:'Needed',sandbox_permissions:'workspace-write',command:'c'}}),x);[q]=a.list();assert.equal(q.permission.about,'Needed');assert.equal(q.permission.rights,undefined,'this question is not about rights');a.settle({prompt:q.id,allow:false});assert.equal(await got,false)
  const stop=new AbortController();got=a.spend('s1',exec({signal:stop.signal}),x);stop.abort();assert.equal(await got,false);assert.equal(open.size,0);assert.equal(await a.spend('other',exec(),x),false)
}
console.log('PASS subscriptions that tools use: free calls, limits, pace, commands and the question')
