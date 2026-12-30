import assert from 'node:assert/strict'
import {check,published} from '../tools/wiki.mjs'

// Every link, heading and picture of the wiki is there, and every setting and automation is explained.
const x=check();assert.deepEqual(x.bad,[]);assert.ok(x.names.length>15,'the settings were found');assert.ok(x.names.includes('Sessions at once')&&x.names.includes('Auto-fix small faults')&&x.names.includes('Start page'),x.names.join())
assert.equal(published('![A](../images/a.webp) [b](Quota.md#limits) [c](Home.md) [d](https://x.y/z.md)'),'![A](https://raw.githubusercontent.com/Hayaweh/dsh-workstreams/main/docs/images/a.webp) [b](Quota#limits) [c](Home) [d](https://x.y/z.md)')
console.log('ok')