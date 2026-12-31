import test from 'node:test';
import assert from 'node:assert/strict';
import {ownedRows,cancelRow} from './followups.mjs';
import {requestLedger} from './reliability.mjs';
function fixture(t){
 const ledger=requestLedger(':memory:');t.after(()=>ledger.close());ledger.claim('our-nonce');
 const input=[{type:'text',text:'<response-annotations>test</response-annotations>\n补充说明\n[平板附件 · 电脑路径]\nfile'}];
 const data=[{id:'a',clientUserMessageId:'our-nonce',input},{id:'b',clientUserMessageId:'other',input}];
 const s={threadId:'chat',followups:new Map([['a','A']])};
 return {data,s,ledger}
}
test('recover only tablet messages and omit attachment paths',t=>{
 const {data,ledger}=fixture(t);
 assert.deepEqual(ownedRows(data,ledger),[{id:'a',text:'补充说明'}]);
});
test('cancel only the selected queue entry, never the active turn',async t=>{
 const {data,s,ledger}=fixture(t),calls=[];
 const rpc=async(method,args)=>{calls.push([method,args]);return {data,deleted:true}};
 assert.equal(await cancelRow(s,'a',rpc,ledger),true);
 assert.deepEqual(calls,[['thread/queue/list',{threadId:'chat'}],['thread/queue/delete',{threadId:'chat',queuedSubmissionId:'a'}]]);
 await assert.rejects(cancelRow(s,'b',rpc,ledger));
 await assert.rejects(cancelRow(s,'a',rpc,ledger));
});
test('if consumed while tapping, do not interrupt or delete another message',async t=>{
 const {s,ledger}=fixture(t);
 assert.equal(await cancelRow(s,'a',async m=>{assert.equal(m,'thread/queue/list');return {data:[]}},ledger),false);
});
test('timeout keeps the unconfirmed row until reconciliation',async t=>{
 const {s,ledger}=fixture(t);
 await assert.rejects(cancelRow(s,'a',async()=>{throw Error('timeout')},ledger));
 assert.ok(s.followups.has('a'));
});
