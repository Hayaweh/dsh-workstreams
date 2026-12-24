import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {changelog,between,compare,kinds} from '../src/changelog.js'

const list=changelog('# Log\n\nWords\n\n## 1.10.0 - 2026-01-02\r\n\r\n### New\r\n- One\r\n  goes on\r\n* Two\r\n### Other\n- Hidden\n### Fixed\n\n## 1.9.0\n### Better\n- Three\n## Later\n### New\n- Not a version\n## v1.2\n### Fixed\n- Four\n')
assert.deepEqual(list,[{version:'1.10.0',date:'2026-01-02',groups:[{name:'New',points:['One goes on','Two']}]},{version:'1.9.0',groups:[{name:'Better',points:['Three']}]},{version:'1.2',groups:[{name:'Fixed',points:['Four']}]}])
assert.ok(compare('1.10.0','1.9.9')>0);assert.equal(compare('1.2','1.2.0'),0);assert.ok(Number.isNaN(compare('fork','1.0')))
const names=(a,b)=>between(list,a,b).map(x=>x.version)
assert.deepEqual(names('1.2.0','1.10.0'),['1.10.0','1.9.0']);assert.deepEqual(names('1.9.0','1.9.0'),[]);assert.deepEqual(names('2.0','1.10.0'),[]);assert.deepEqual(names('fork','1.10.0'),[]);assert.deepEqual(names('1.0','1.9.5'),['1.9.0','1.2'])
// The file in this repository: every version up to this one is in order, and this one has its points
const read=x=>readFileSync(new URL('../'+x,import.meta.url),'utf8'),own=read('CHANGELOG.md'),all=changelog(own)
assert.equal(all[0].version,JSON.parse(read('package.json')).version,'CHANGELOG.md needs the points of this version')
all.slice(1).forEach((x,i)=>assert.ok(compare(all[i].version,x.version)>0,x.version))
assert.equal(all.length,own.match(/^## /gm).length);assert.equal(all.flatMap(x=>x.groups).length,own.match(/^### /gm).length,'only '+kinds.join(', '))
console.log('PASS the changelog and its versions')