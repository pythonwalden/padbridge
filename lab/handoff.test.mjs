import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {requestLedger} from './reliability.mjs';
import {upload} from './uploads.mjs';

const app=readFileSync(new URL('./ui/app.js',import.meta.url),'utf8');
const extras=readFileSync(new URL('./ui/extras.js',import.meta.url),'utf8');
const load=(src,a,b,globals)=>Function(...Object.keys(globals),'let uploading;'+src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))+';return '+a.split(' ').at(-1))(...Object.values(globals));
const delivery=rpc=>load(app,'async function deliver','let checkingOutbox',{rpc,ready(){},delayDelivery:async()=>{}});
test('receipt survives restart, claimed does not imply delivered',t=>{
 const dir=mkdtempSync(join(tmpdir(),'ledger-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const f=join(dir,'db');let ledger=requestLedger(f);
 assert.equal(ledger.receipt('a').delivery,'missing');
 ledger.claim('a');assert.equal(ledger.receipt('a').delivery,'pending');
 ledger.accept('a','thread');ledger.close();ledger=requestLedger(f);
 assert.deepEqual(ledger.receipt('a'),{delivery:'accepted',id:'thread'});
 assert.throws(()=>ledger.claim('a'));ledger.close();
});
const lost=()=>Object.assign(Error('offline'),{network:true});
for(const op of ['new','send','steer'])test(op+' lost acknowledgement is never dispatched twice',async()=>{
 let sent=0,queries=0;
 const call=delivery(async(a,q)=>{
  if(a==='receipt'){assert.equal(q.requestId,'n');return ++queries===1?{delivery:'pending'}:{delivery:'accepted',id:'t'}}
  if(a==='state')return {id:q.tab};
  sent++;throw lost();
 });
 assert.equal((await call(op,{nonce:'n',tab:'t'})).id,'t');assert.equal(sent,1);
});
test('loss before dispatch keeps nonce',async()=>{
 const ids=[];await delivery(async(a,q)=>{
  if(a==='receipt')return {delivery:'missing'};
  ids.push(q.nonce);if(ids.length===1)throw lost();return {};
 })('send',{nonce:'original'});assert.deepEqual(ids,['original','original']);
});
test('non-network failure is not retried',async()=>{
 let calls=0;await assert.rejects(delivery(async()=>{calls++;throw Error('changed')})('steer',{}),/changed/);assert.equal(calls,1);
});
test('resume after lost second large block and switching block sizes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'upload-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const bytes=Buffer.alloc(245760);for(let i=0;i<bytes.length;i++)bytes[i]=i%251;
 const f={name:'test.bin',id:'12345678-1234-1234-1234-123456789012',size:bytes.length},offsets=[];
 const part=(offset,n)=>bytes.subarray(offset,offset+n).toString('base64');
 const window={linkRoute:'局域网'};
 const sendFiles=load(extras,'async function sendFiles','function quotaPanel',{window,ready(){},delayDelivery:async()=>{},Pad:{largeChunk:(id,o)=>part(o,92160),chunk:(id,o)=>part(o,30720)},rpc:async(a,q)=>{
  offsets.push(q.offset);const result=upload(dir,q);
  if(offsets.length===2){window.linkRoute='蓝牙';throw lost()}
  return result;
 }});
 await sendFiles([f]);assert.deepEqual(offsets,[0,92160,92160,184320,215040]);
 assert.deepEqual(readFileSync(join(dir,'uploads',f.id,'pad-test.bin')),bytes);
});

test('only the latest running activity shimmers and stops when inactive',()=>{
 const highlight=Function(app.slice(app.indexOf('let glowingRow='),app.indexOf('function ready(){'))+';return highlightActivity')();
 const row=(textContent,previousElementSibling)=>{
  const s=new Set(['activityLine']);
  return {textContent,previousElementSibling,style:{setProperty(){}},classList:{contains:x=>s.has(x),add:x=>s.add(x),remove:x=>s.delete(x)}};
 };
 const a=row('正在执行 1 条命令'),b=row('已运行 1 条命令 · 正在调用 2 次工具',a);
 const live=x=>x.classList.contains('liveActivity');
 highlight({lastElementChild:a},true);assert.equal(live(a),true);
 highlight({lastElementChild:b},true);assert.equal(live(a),false);assert.equal(live(b),true);
 highlight({lastElementChild:b},false);assert.equal(live(b),false);
 b.textContent='已运行 4 条命令 · 已查看 1 张图片';
 const after=kind=>({previousElementSibling:b,classList:{contains:k=>k===kind}});
 for(const kind of ['assistant','files']){
  highlight({lastElementChild:after(kind)},true);assert.equal(live(b),true);
 }
 highlight({lastElementChild:after('user')},true);assert.equal(live(b),false);
 highlight({lastElementChild:b},true);assert.equal(live(b),true);
 highlight({lastElementChild:b},false);assert.equal(live(b),false);
});
test('a missing receipt can be retried after a second network outage',async()=>{
 let calls=0,checks=0;
 const r=await delivery(async(a,q)=>{
  if(a==='receipt'){if(!checks++)throw lost();return {delivery:'missing'}}
  if(!calls++)throw lost();return q;
 })('new',{nonce:'stable'});
 assert.equal(r.nonce,'stable');assert.equal(calls,2);assert.equal(checks,2);
});
