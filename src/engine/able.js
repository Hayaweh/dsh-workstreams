import {plain} from './hearing.js'

// What the owner lets a model do. DSH knows what a model can, but not whether it works on his account, or whether he wants it.
// use: offered for new work, for exactly this model. see, hear: for a provider's model in all its sizes.
const kept={use:'unused',see:'blind',hear:'deaf'}
export const abilities=Object.keys(kept)
const idOf=(kind,s)=>s.provider+'/'+(kind==='use'?s.model:plain(s.model))
// Until 0.11, sound was switched off by the name of the model alone, for every provider.
const ids=(kind,s)=>[idOf(kind,s),...(kind==='hear'?[plain(s.model)]:[])]
export const barred=(db,kind,s)=>!!s&&!!db[kept[kind]]?.some(x=>ids(kind,s).includes(x))
export function permit(db,kind,s,on){
  const rest=(db[kept[kind]]||[]).filter(x=>!ids(kind,s).includes(x));if(!on)rest.push(idOf(kind,s))
  if(rest.length)db[kept[kind]]=rest;else delete db[kept[kind]]
}
/** Whether a step judges what something looks like. */
export const sighted=x=>/\b(look|visual|picture) (reviewer|judge|director|qa)\b/i.test(x?.role??'')||/\b(by eye|visually|(judge|compare|check|review|inspect|examine|look (closely )?at)\w*\b[^.\n]{0,60}\b(screenshots?|captures?|pictures?|photos?|images?|renders?))\b/i.test([x?.mandate,x?.task].filter(Boolean).join('\n'))
/** What a session is told whose model does not get pictures. */
export const blindNote=`\nYou cannot see pictures in this session, whatever your assignment says about looking. Do not open image files. Do that part by measuring: sizes and positions, colours and contrast at certain points, the difference between two pictures, or the layout as data or text. Name the measurement that stands for each point of the assignment. Never write that you saw something. That you cannot see is no reason for BLOCKED or CHANGES_NEEDED, and none to ask for another model. What only an eye can decide goes into a short list "To look at" in your report, with the file and what to look for: the owner can do that.`
/** What a session that may suggest another team is told about them. */
export const unseeing=names=>names.length?` ${names.join(', ')} cannot see pictures here. For a step that has to judge pictures, name another model.`:''