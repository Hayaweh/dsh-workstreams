import assert from 'node:assert/strict'
import {fault} from '../src/engine/fault.js'
// Errors as providers really send them
const picture='400 {"type":"error","error":{"type":"invalid_request_error","message":"messages.12.content.1.image.source.base64.data: At least one of the image dimensions exceed max allowed size for many-image requests: 3000 pixels","details":{"error_code":"image_dimensions_too_large"}}}'
assert.deepEqual(fault({message:picture,code:'INVALID_REQUEST',status:400}),{text:'At least one of the image dimensions exceed max allowed size for many-image requests: 3000 pixels',refused:true})
assert.ok(fault({message:picture}).refused);assert.match(fault({message:picture.slice(0,230)}).text,/^At least one of the image dimensions/,'cut short')
assert.deepEqual(fault({message:'Our servers are currently overloaded. Please try again later.',code:'PI_AI_ERROR'}),{text:'Our servers are currently overloaded. Please try again later.'})
assert.deepEqual(fault({message:'502 {"title":"Error 502: Bad gateway","status":502,"detail":"The origin web server returned an invalid response."}',code:'SERVER',status:502}),{text:'The origin web server returned an invalid response.'})
assert.equal(fault({message:'Tool call "read": Expected double-quoted property name in JSON at position 100\n\nReceived arguments:\n{"file_path": "C:/private"',code:'MALFORMED_RESPONSE'}).text,'Tool call "read": Expected double-quoted property name in JSON at position 100')
assert.equal(fault({message:'<html><body><h1>Bad gateway</h1></body></html>'}).text,'Bad gateway');assert.doesNotMatch(fault({message:'bad key sk-ant-abcdefghijkl123'}).text,/abcdef/)
assert.ok(fault({message:'x '.repeat(900)}).text.length<270);assert.equal(fault().text,'no reason given');assert.equal(fault({}).refused,undefined)
// The conversation itself is too big: nothing gets through any more
for(const message of ['Codex media input exceeds 32 MiB. Start a shorter conversation.','400 {"error":{"message":"prompt is too long: 1012000 tokens > 1000000 maximum"}}','This model\'s maximum context length is 400000 tokens'])assert.equal(fault({message}).full,true,message)
for(const message of ['Our servers are currently overloaded.','Picture too large',picture])assert.equal(fault({message}).full,undefined,message)
console.log('PASS what a provider said, short and without secrets')