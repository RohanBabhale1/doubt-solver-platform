const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recordView } = require('../src/services/viewService');
test('view and reply reuse one viewer record; distinct viewers increment', async () => {
 const keys=new Set(); let count=0;
 const tx={doubtView:{createMany:async ({data})=>{const key=data[0].viewerKey;if(keys.has(key))return {count:0};keys.add(key);return {count:1};}},doubt:{update:async()=>({viewCount:++count}),findUniqueOrThrow:async()=>({viewCount:count})}};
 assert.equal((await recordView('d','user:a',tx)).viewCount,1);
 assert.equal((await recordView('d','user:a',tx)).viewCount,1);
 assert.equal((await recordView('d','user:b',tx)).viewCount,2);
 assert.equal((await recordView('d',undefined,tx)).viewCount,2);
});
