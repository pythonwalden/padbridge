import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {seal,unseal,accept} from './network.mjs';
import {windowOfTurns} from './window.mjs';
const key=randomBytes(32);
const request=(time=Date.now(),body='平板回复')=>seal(key,JSON.stringify({time,body}),'pad-request-v1');
test('中转端双向封装，回答只能对应本次请求',()=>{
 const wire=request(),decoded=accept(key,wire,new Map());
 assert.equal(decoded.body,'平板回复');
 const aad='pad-response-v1:'+decoded.id;
 const reply=seal(key,'电脑回复',aad);
 assert.equal(unseal(key,reply,aad),'电脑回复');
 assert.throws(()=>unseal(key,reply,aad+'other'));
});
test('拒绝过期、重复、错误配对及格式异常的转发',()=>{
 const cache=new Map(),wire=request();
 assert.throws(()=>accept(key,request(Date.now()-301000),cache));
 assert.throws(()=>accept(key,request(Date.now()+301000),cache));
 assert.throws(()=>accept(randomBytes(32),wire,cache));
 assert.throws(()=>accept(key,'',cache));
 assert.throws(()=>accept(key,request(Date.now(),'a'.repeat(8001)),cache));
 accept(key,wire,cache);assert.throws(()=>accept(key,wire,cache),/duplicate/);
});
test('长对话按倒序获取，单页内部恢复正序，隔离线程',async()=>{
 const read=async(m,p)=>{
  assert.equal(m,'thread/turns/list');assert.equal(p.threadId,'my-id');
  assert.equal(p.limit,24);assert.equal(p.deferImages,true);
  return p.cursor?{data:[{id:1}]}:{data:[{id:3},{id:2}],nextCursor:'old'};
 };
 const a=await windowOfTurns(read,'my-id'),b=await windowOfTurns(read,'my-id',a.older);
 assert.deepEqual([...b.turns,...a.turns].map(t=>t.id),[1,2,3]);
 assert.equal(b.older,null);
});
test('拒绝重复游标及不兼容的历史返回格式',async()=>{
 await assert.rejects(windowOfTurns(async()=>({data:[],nextCursor:'old'}),'t','old'));
 await assert.rejects(windowOfTurns(async()=>({}),'t'));
});
