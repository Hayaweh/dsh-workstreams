// Which models can take in sound. OpenRouter's public list knows what a model can do. Whether sound reaches it here also needs a
// tool that plays it to the model, and an account where that works, so the owner can switch a model off.
export const plain=x=>String(x??'').toLowerCase().replace(/^.*\//,'').replace(/:.*$/,'').replace(/-(fast|500k)$/,'').replace(/[^a-z0-9]/g,'')
/** The names of all models that accept sound, from OpenRouter's list. */
export async function audible(get=fetch){
  const {data}=await (await get('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(20000)})).json()
  const list=[...new Set(data.filter(x=>x?.architecture?.input_modalities?.includes('audio')).map(x=>plain(x.id)))].filter(Boolean).sort()
  if(!list.length)throw Error('The list has no model that accepts sound');return list
}
/** The name of a tool that plays sound to a model, or nothing. */
export const player=ctx=>{try{return (ctx.tools?.getAll?.()??[]).find(t=>/audio|video|sound|listen/i.test(t.name)&&/\baudio\b/i.test(t.description??''))?.name}catch{ /* No tools yet. */ }}
const words=x=>[x?.role,x?.mandate,x?.task].filter(Boolean).join('\n')
/** Whether a step has to do with sound, and whether its own work is to listen. */
export const sonic=x=>/\b(audio|sounds?|listen(s|ing|er)?|hear(s|ing)?|audible|music|acoustics?)\b|\bby ear\b/i.test(words(x))
export const listens=x=>/\b(listen(ing|er)?|hearing)\b/i.test(x?.role??'')||/\b(by ear|listen(s|ing)? (blind|to (the |all |each |every )?(\w+ )?(clips?|recordings?|sounds?|audio|voices?|music))|blind listening)\b/i.test(words(x))
/** What a session is told about its own hearing. */
export const hearingNote=(can,tool)=>can?`\nYou can hear: ${tool} plays a part of a recording to you. If nothing reaches you, write that plainly and go on by measuring: a spectrogram, loudness over time, peaks, pitch and harmonics, repetition, and jumps at transitions.`:
  `\nYou cannot hear sound in this session, whatever your assignment says about listening. Do that part by measuring: make or take the recordings, look at a spectrogram, and measure loudness over time, peaks and clipping, pitch and harmonics, repetition, jumps at transitions, and the difference to a reference if there is one. Name the measurement that stands for each point of the assignment. Never write that you heard something. That you cannot hear is no reason for BLOCKED or CHANGES_NEEDED, and none to ask for another model. What only an ear can decide goes into a short list "To listen to" in your report, with the file, the time in it and what to listen for: the owner can do that.`
/** What a session that may suggest another team is told about the models. */
export const hearers=(names,tool,away)=>names.length&&tool?` Only ${names.join(', ')} can hear sound here${away?', and only on the main computer, where such a step goes by itself':''}. For a step that has to listen, name no other model.`:' No model can hear sound here, so do not ask for another one because of that: sound is checked by measuring.'