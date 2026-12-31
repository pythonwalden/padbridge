import test from 'node:test';
import assert from 'node:assert/strict';
import {requestLedger,sharedRead} from './reliability.mjs';
import {windowOfTurns} from './window.mjs';
import {group} from './projects.mjs';
import {interrupt,insert} from './steering.mjs';

test('10,000 turns retain exact order across all page boundaries',async()=>{
 const data=Array.from({length:10000},(_,id)=>({id,items:[]})).reverse();
 const rpc=async(method,{cursor,limit,sortDirection})=>{
  assert.equal(method,'thread/turns/list');
  assert.equal(sortDirection,'desc');
  const offset=Number(cursor);
  return {data:data.slice(offset,offset+limit),nextCursor:offset+limit<data.length?String(offset+limit):null};
 };
 let cursor=null,next=data.length;
 do{
  const page=await windowOfTurns(rpc,'fixture',cursor);
  assert.ok(page.turns.length>0);
  for(const row of page.turns.reverse())assert.equal(row.id,--next);
  cursor=page.older;
 }while(cursor);
 assert.equal(next,0);
});

test('10,000 threads across 500 projects resolve by ID or normalized directory',()=>{
 const projects=Array.from({length:500},(_,i)=>({id:'p'+i,paths:['C:/sample/'+i]}));
 const rows=Array.from({length:10000},(_,i)=>({
  id:i,projectId:i%3?'p'+(i%500):null,cwd:'c:/SAMPLE/'+(i%500),updatedAt:i
 }));
 const list=group(rows,projects);
 assert.equal(list.length,rows.length);
 list.forEach(({id,project},i)=>{
  assert.equal(id,9999-i);
  assert.equal(project,'p'+(id%500));
 });
});

test('1,000 request IDs reject replay in reverse order',()=>{
 const ledger=requestLedger(':memory:');
 try{
  for(let i=0;i<1000;i++)ledger.claim('req-'+i);
  for(let i=999;i>=0;i--)assert.throws(()=>ledger.claim('req-'+i),/重复提交/);
 }finally{ledger.close()}
});

test('concurrent readers share a failed fetch and recover independently for 100 threads',async()=>{
 const counts=new Map();
 const load=sharedRead(async key=>{
  const n=(counts.get(key)||0)+1;
  counts.set(key,n);
  if(n===1)throw Error('offline');
  return key;
 });
 const burst=()=>Array.from({length:1000},(_,i)=>load(i%100));
 const failed=await Promise.allSettled(burst());
 assert.ok(failed.every(x=>x.status==='rejected'&&x.reason.message==='offline'));
 (await Promise.all(burst())).forEach((key,i)=>assert.equal(key,i%100));
 assert.equal(counts.size,100);
 for(const n of counts.values())assert.equal(n,2);
});

test('late stop and steer never reach a subsequent turn across 500 transitions',async()=>{
 let calls=0;
 const worker={rpc:async()=>{calls++}};
 const s={owned:true,busy:true,worker,threadId:'sample'};
 for(let i=1;i<=500;i++){
  s.runningId='turn-'+i;
  const stale='turn-'+(i-1);
  await assert.rejects(interrupt(s,stale,worker),/变化/);
  await assert.rejects(insert(s,stale,[],'req',worker),/变化/);
 }
 assert.equal(calls,0);
});

test('100 simultaneous stop taps dispatch once and release the stop lock',async()=>{
 const calls=[];
 const worker={rpc:async(method,args)=>{calls.push([method,args])}};
 const s={owned:true,busy:true,worker,threadId:'sample',runningId:'active'};
 const results=await Promise.allSettled(Array.from({length:100},()=>interrupt(s,'active',worker)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.deepEqual(calls,[['turn/interrupt',{threadId:'sample',turnId:'active'}]]);
 assert.equal(s.stopping,false);
});
