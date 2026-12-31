// The monitors of a computer, and the one on which sessions may open windows. The owner chooses it for each computer.
// A monitor is {name,x,y,w,h,main}, in real pixels. The order is the one in which programs number them, such as Godot.
import {execFile} from 'node:child_process'
import {ok} from './copy.js'

const ask=(file,args)=>new Promise(done=>{try{execFile(file,args,{windowsHide:true,timeout:15000},(e,out)=>done(e?'':String(out)))}catch{done('')}})
// Without the first two lines, Windows gives scaled numbers when a monitor shows everything larger.
const script=`Add-Type -Namespace W -Name D -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);'
$null=[W.D]::SetProcessDpiAwarenessContext([IntPtr](-4))
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Screen]::AllScreens | ForEach-Object { $b=$_.Bounds; ($_.DeviceName,$b.X,$b.Y,$b.Width,$b.Height,[int]$_.Primary) -join '|' }`
const whole=n=>Number.isInteger(n)&&Math.abs(n)<=100000
const shaped=s=>typeof s?.name==='string'&&s.name.length<=100&&whole(s.x)&&whole(s.y)&&whole(s.w)&&whole(s.h)&&s.w>0&&s.h>0
export const fromWindows=out=>out.split(/\r?\n/).map(l=>l.trim().split('|')).filter(p=>p.length===6).map(([name,x,y,w,h,main])=>({name:name.replace(/^\\\\\.\\/,''),x:+x,y:+y,w:+w,h:+h,...(main==='1'?{main:true}:{})})).filter(shaped).slice(0,16)
export const fromLinux=out=>[...out.matchAll(/^\s*\d+:\s+\+(\*?)(\S+)\s+(\d+)\/\d+x(\d+)\/\d+([+-]\d+)([+-]\d+)/gm)].map(([,main,name,w,h,x,y])=>({name,x:+x,y:+y,w:+w,h:+h,...(main?{main:true}:{})})).filter(shaped).slice(0,16)
/** The monitors of this computer. Empty when it does not say. */
export async function screens(){
  if(process.platform==='win32')return fromWindows(await ask('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')]))
  return process.platform==='linux'?fromLinux(await ask('xrandr',['--listactivemonitors'])):[]
}
/** What the owner chose, checked. null: no preference. */
export function chosen(x){
  if(x===null)return
  ok(shaped(x),'Choose a monitor from the picture');return {name:x.name,x:x.x,y:x.y,w:x.w,h:x.h}
}
/** The chosen monitor among those that are connected now. A game that changes the resolution of one monitor moves the others,
 *  so the same name and size are enough. The same function is in client.js. */
export const same=(list,c)=>c&&(list?.find(s=>s.x===c.x&&s.y===c.y&&s.w===c.w&&s.h===c.h)??list?.find(s=>s.name===c.name&&s.w===c.w&&s.h===c.h))
/** What a session is told. Nothing without a choice, or while that monitor is not connected. */
export function windowsOn(list,c){
  const s=same(list,c);if(!s)return ''
  const left=Math.min(...list.map(x=>x.x)),top=Math.min(...list.map(x=>x.y))
  return `If you open a window, open it only on this monitor of the computer: ${s.w} by ${s.h} pixels, with its top left corner at (${s.x}, ${s.y}) of the desktop. Counted from 0 it is monitor ${list.indexOf(s)}, so start Godot with --screen ${list.indexOf(s)}. If you set a position in Godot instead, it counts from the top left corner of all monitors together, where this one starts at (${s.x-left}, ${s.y-top}). Set the place before the window appears and do not move it there afterwards. If the project has a rule of its own about where windows open, follow that one. `
}
