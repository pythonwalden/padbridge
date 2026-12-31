import test from 'node:test';
import assert from 'node:assert/strict';
import {insert,target} from './steering.mjs';
const desktop={active:true,liveTurnId:'t',threadId:'session'};
const unavailable=()=>{throw Error('thread not found: session')};
test('only a live, unblocked turn permits input',()=>{
 assert.equal(target(desktop),'t');
 for(const change of [{active:false},{pending:{}},{desktopQuestion:'Q'},{question:{}},{pad:{stopped:true}},{owned:true}])
  assert.equal(target({...desktop,...change}),null);
});
test('owned turn gets immediate input exactly once',async()=>{
 let count=0;
 const s={...desktop,owned:true,busy:true,runningId:'t',worker:{rpc(m,p){assert.equal(m,'turn/steer');assert.equal(p.expectedTurnId,'t');count++}}};
 assert.equal(await insert(s,'t',[],'n'),null);
 assert.equal(count,1);
});
test('desktop queue carries original input and nonce',async()=>{
 const input=[{type:'text',text:'hello'},{type:'localImage',path:'test.png'}];
 const rpc=(m,p)=>{if(m==='turn/steer')unavailable();assert.equal(m,'thread/queue/add');assert.deepEqual(p,{threadId:'session',input,clientUserMessageId:'n'});return {queuedSubmission:{id:'q'}}};
 assert.equal(await insert({...desktop},'t',input,'n',{rpc},()=>true),'q');
});
test('no resubmission on timeout, turn change or stale request',async()=>{
 let count=0;
 const rpc=m=>{if(m!=='turn/steer')count++;unavailable()};
 await assert.rejects(insert({...desktop},'t',[],'n',{rpc},()=>false));
 await assert.rejects(insert({...desktop},'old',[],'n',{rpc},()=>true));
 await assert.rejects(insert({...desktop},'t',[],'n',{rpc(){throw Error('timeout')}},()=>true),/timeout/);
 assert.equal(count,0);
});
