import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reader} from './idle.mjs';
test('并发共享连接，闲置后自动恢复，不能中断任务和回答',async()=>{
 let n=0,closed=0,time=0;
 const a=reader(async()=>{n++;return {alive:()=>true,rpc:async m=>m,close:()=>closed++}},()=>time);
 assert.deepEqual(await Promise.all([a.rpc('a'),a.rpc('b')]),['a','b']);
 assert.equal(n,1);
 time=45000;
 assert.equal(a.idle(30000,[]),false);
 for(const k of ['pending','worker','busy','question','waitTurn','polling'])assert.equal(a.idle(0,[{[k]:true}]),false);
 assert.equal(a.idle(0,[]),true);
 assert.equal(a.idle(0,[]),false);
 assert.equal(closed,1);
 assert.equal(await a.rpc('c'),'c');assert.equal(n,2);
});
test('读取期间不回收',async()=>{
 let release;
 const hold=new Promise(r=>release=r);
 const a=reader(async()=>({alive:()=>true,rpc:()=>hold,close:()=>assert.fail()}),()=>99999);
 const request=a.rpc('a');
 await new Promise(r=>setImmediate(r));
 assert.equal(a.idle(0,[]),false);
 release('ok');assert.equal(await request,'ok');
});
