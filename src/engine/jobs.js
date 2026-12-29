// What a role does here. Its job says it, not its name, its rights or its tools. The owner keeps the list of jobs (db.jobs) and can
// add his own; each belongs to one of four kinds of work, and only the kind decides how a step is treated. No I/O here.

const low=s=>String(s??'').trim().toLowerCase()
/** make: changes the work, findings come back to it. check: passes it or sends it back. test: like check, and runs the full test
 *  suite once. research: delivers a report and changes nothing. */
export const kinds={make:'makes',check:'checks',test:'tests',research:'researches'}
export const isKind=k=>Object.hasOwn(kinds,k)
// Planners write the words, the board keeps the keys.
const kindNamed=s=>Object.keys(kinds).find(k=>k===low(s)||kinds[k]===low(s))

/** The list a new board starts with. area: work that only this job may do, with the endings of its files. how: told to every role with this job. */
export const starters=[
  {name:'Engineer',kind:'make',about:'Builds, changes and repairs code, scripts, data and settings.'},
  {name:'Designer',kind:'make',about:'Designs what people see and use, such as pages, menus and texts, and builds it.'},
  {name:'3D Artist',kind:'make',about:'Makes and changes 3D models with their UVs, materials and textures.',
    area:'3D art content (models, meshes, UVs, their materials and textures, rigs, 3D animation, and scripts that generate them)',
    files:['blend','glb','gltf','fbx','obj','dae','usd','usda','usdc','usdz','abc','stl','ply'],
    how:'Judge your work from renders and in-engine views next to the references, not only from numbers, and name the images in your report.'},
  {name:'Audio Designer',kind:'make',about:'Makes and changes sounds and music.'},
  {name:'Reviewer',kind:'check',about:'Checks changes for mistakes, side effects and missing tests.'},
  {name:'Look reviewer',kind:'check',about:'Judges pictures, renders and pages against what was asked for.'},
  {name:'QA',kind:'test',about:'Tries out the finished work, runs the full test suite and compares the result with what was agreed.'},
  {name:'Researcher',kind:'research',about:'Finds facts, causes and sources, and reports them.'},
  {name:'Analyst',kind:'research',about:'Weighs evidence and recommends what to do next.'}
]
export const jobOf=(jobs,name)=>name?jobs?.find(j=>low(j.name)===low(name)):undefined

// For roles from before there were jobs: what their name says, and otherwise their rights.
function guess(x){
  const n=low(x.role),locked=x.scope==='read only',is=(job,kind)=>({job,kind})
  if(/\bqa\b|quality assurance|\btester\b|\btest runner\b/.test(n))return is('QA','test')
  if(/review/.test(n))return /\b(look|visual|art)\b/.test(n)?is('Look reviewer','check'):is('Reviewer','check')
  if(/\b3d\b.*\bartist\b/.test(n))return is('3D Artist','make')
  if(/analyst/.test(n))return is('Analyst','research')
  if(/research|investigat/.test(n))return is('Researcher','research')
  if(/\b(audio|sound|music)\b/.test(n)&&!locked)return is('Audio Designer','make')
  if(/design/.test(n))return is('Designer','make')
  return locked?is('Reviewer','check'):is('Engineer','make')
}
/** The kind of work of a step. Steps that Workstreams adds itself have a fixed one. */
export function kindOf(x){
  if(!x||x.merge)return 'make'
  if(x.plan||x.advice||x.sift)return 'research'
  return isKind(x.kind)?x.kind:guess(x).kind
}
/** A role with the job it has in the list. One that is not in there stays as it is: it is new, or was removed after a plan was approved. */
export function dress(x,jobs){
  const own=jobOf(jobs,x.job);if(own){const {jobFor,...rest}=x;return {...rest,job:own.name,kind:own.kind}}
  if(x.job&&isKind(x.kind))return x
  const {job,...g}=guess(x),fit=jobs?.find(j=>j.name===job&&j.kind===g.kind)??jobs?.find(j=>j.kind===g.kind)
  return {...x,...(fit?{job:fit.name}:{}),...g}
}
const str=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
/** The job a planner or a session gave to a role that is not in the library: one of the list, or a new one with jobFor. */
export function duty(x,jobs){
  const own=jobOf(jobs,str(x.job,60)),kind=kindNamed(x.jobKind)
  if(own)return {job:own.name,kind:own.kind}
  if(kind&&str(x.job,60))return {job:str(x.job,60),kind,jobFor:str(x.jobFor,300)||str(x.mandate,300)}
  const {job,kind:k}=dress({role:str(x.role,80),scope:x.scope},jobs);return {...(job?{job}:{}),kind:k}
}
/** Jobs with work of their own, which no other role does. */
export const areas=jobs=>(jobs??[]).filter(j=>j.area)
export const inArea=(x,j)=>!!x&&!x.merge&&low(x.job)===low(j.name)
/** Whether a role has work of its own like that. */
export const special=(x,jobs)=>areas(jobs).some(j=>inArea(x,j))
/** Finds the endings of such files in a text or a path. */
export const endings=j=>j.files?.length?new RegExp(`\\.(?:${j.files.join('|')})\\b(?!\\.\\w)`,'i'):/$^/

/** Text for those who choose roles. */
export const jobList=jobs=>!jobs?.length?'':`
Jobs, a list the owner keeps: ${JSON.stringify(jobs.map(j=>({job:j.name,work:kinds[j.kind],for:j.about})))}. The kind of work decides what happens to a step. "makes": it changes the work, and findings come back to it. "checks": it passes the work or sends it back. "tests": like checks, and it runs the full test suite once at the end. "researches": it delivers a report and changes nothing. First decide which jobs the work needs, and only then take roles that have them.`
export const areaRules=jobs=>areas(jobs).map(j=>`
All ${j.area} belongs to the job "${j.name}". Give it to a team in the library that has a role with this job. If there is none, define a new team with such a role ("workspace edits") and an independent review that can judge its work. No other role makes or changes that.`).join('')
export const newJob='"job":"a job from the list","jobKind":"only if no job in the list fits: makes, checks, tests or researches","jobFor":"only for such a new job: when to use it, in one sentence"'

/** Checks a job the owner enters. */
export function job(x,check,text){
  check(isKind(x?.kind),'Choose what kind of work it is')
  const files=[...new Set((Array.isArray(x.files)?x.files:[]).map(f=>low(f).replace(/^\*?\./,'')).filter(Boolean))]
  check(files.length<=40&&files.every(f=>/^[a-z0-9]{1,12}$/.test(f)),'Write file endings like glb or fbx, 40 at most')
  check(x.area?.trim()||!files.length,'Say what work belongs only to this job, or leave out the file endings')
  return {name:text(x.name,60),kind:x.kind,about:text(x.about,300),...(x.area?.trim()?{area:text(x.area,300)}:{}),...(files.length?{files}:{}),...(x.how?.trim()?{how:text(x.how,600)}:{})}
}
