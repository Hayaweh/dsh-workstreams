import assert from 'node:assert/strict'
import {screens,fromWindows,fromLinux,chosen,same,windowsOn} from '../src/machines/screens.js'

const list=fromWindows('\\\\.\\DISPLAY1|0|0|2560|1440|1\r\n\\\\.\\DISPLAY2|-1440|-1130|1440|2560|0\r\n\\\\.\\DISPLAY3|2560|0|2560|1440|0\r\nnoise\r\n')
assert.deepEqual(list.map(s=>s.name),['DISPLAY1','DISPLAY2','DISPLAY3']);assert.deepEqual(list[0],{name:'DISPLAY1',x:0,y:0,w:2560,h:1440,main:true})
assert.deepEqual(fromLinux('Monitors: 2\n 0: +*DP-1 2560/597x1440/336+0+0  DP-1\n 1: +HDMI-1 1920/509x1080/286-1920+200  HDMI-1\n'),[{name:'DP-1',x:0,y:0,w:2560,h:1440,main:true},{name:'HDMI-1',x:-1920,y:200,w:1920,h:1080}])
assert.equal(chosen(null),undefined);assert.throws(()=>chosen({name:'x',x:0,y:0,w:0,h:5}),/Choose a monitor/);assert.throws(()=>chosen('DISPLAY3'),/Choose a monitor/)
const right=chosen(list[2]);assert.equal(same(list,right),list[2])
// Another resolution of the main one moves it, and it is still the same. A different monitor in its place is not.
const moved=[{...list[0],w:1920,h:1080},list[1],{...list[2],x:1920}];assert.equal(same(moved,right),moved[2]);assert.equal(same([list[0],{...list[1],name:'DISPLAY3'}],right),undefined)
assert.equal(windowsOn(list,undefined),'');assert.equal(windowsOn(undefined,right),'');assert.equal(windowsOn([list[0]],right),'')
assert.match(windowsOn(list,right),/2560 by 1440 pixels, with its top left corner at \(2560, 0\)[\s\S]*--screen 2[\s\S]*starts at \(4000, 1130\)/)
assert.ok(Array.isArray(await screens()))
console.log('PASS the monitor for windows')
