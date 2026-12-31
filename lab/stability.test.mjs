import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {batches,serviceName} from './desktop-batch.mjs';
import {liveQuestion} from './relay.mjs';
function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'pad-test-'))+sep;
 t.after(()=>rmSync(base,{recursive:true,force:true}));
 const service=randomUUID(),path='F:/test',desktop=randomUUID(),project=randomUUID();
 writeFileSync(base+'group-service.json',JSON.stringify({id:service,path}));
 const states={},calls=[],threads={},outbox=base+'group-outbox.json';
 let now=100000000,turn={status:'completed',items:[]},busy=false,lost=false;
 const rpc=async(method,p)=>{
  if(method==='thread/read'){
   if(p.threadId===service)return {thread:{name:serviceName,cwd:path}};
   const thread=threads[p.threadId];if(!thread)throw Error('thread not found');
   return {thread};
  }
  if(method==='thread/turns/list')return {data:[turn]};
  if(method==='thread/queue/list')return {data:busy?[{id:'q'}]:[]};
  if(method==='thread/queue/add'){calls.push(p);if(lost)throw Error('timeout');return {queuedSubmission:{id:'q'}}}
  throw Error(method);
 };
 const start=()=>batches(base,rpc,states,{clock:()=>now,desktop:()=>[{id:desktop,rootPaths:[path]}],schedule:false});
 const create=()=>{
  const threadId=randomUUID();threads[threadId]={id:threadId,cwd:path,projectId:project};
  return states[threadId]={threadId,project,path};
 };
 const complete=(...ids)=>{
  const p=calls.at(-1);turn={status:'completed',items:[{type:'userMessage',content:p.input},{type:'agentMessage',text:'SYNC '+p.clientUserMessageId+' '+ids.join(' ')}]};
 };
 return {start,create,complete,calls,threads,outbox,advance:(ms=20000)=>now+=ms,setBusy:x=>busy=x,lose:()=>lost=true};
}
test('损坏的归组文件不拖垮聊天，保留原件',t=>{
 const f=fixture(t);writeFileSync(f.outbox,'{broken');
 assert.equal(f.start().service,null);
 assert.equal(readFileSync(f.outbox,'utf8'),'{broken');
});
test('多次点击、同时轮询、发出后重启都不重复付费',async t=>{
 const f=fixture(t),g=f.start(),s=f.create();g.add(s);g.add(s);f.advance();
 await Promise.all(Array.from({length:20},()=>g.tick()));
 g.add(s);f.advance();const again=f.start();await again.tick();
 f.complete(s.threadId);await again.tick();f.advance();await again.tick();
 assert.equal(f.calls.length,1);assert.match(s.status,/已归组/);
});
test('合批前重启，专用会话忙时推迟，恢复后只提交一批',async t=>{
 const f=fixture(t),g=f.start(),a=f.create(),b=f.create();g.add(a);g.add(b);
 const h=f.start();await h.tick();assert.equal(f.calls.length,0);
 f.setBusy(true);f.advance();await h.tick();assert.equal(f.calls.length,0);
 f.setBusy(false);await h.tick();assert.equal(f.calls.length,1);
 f.complete(b.threadId);await h.tick();assert.match(a.status,/未确认/);assert.match(b.status,/已归组/);
});
test('队列已接收但响应丢失，重启后不重投',async t=>{
 const f=fixture(t),g=f.start(),s=f.create();g.add(s);f.lose();f.advance();await g.tick();
 const h=f.start();f.complete(s.threadId);await h.tick();f.advance();await h.tick();assert.equal(f.calls.length,1);
});
test('已删除的会话不阻塞同批其他任务',async t=>{
 const f=fixture(t),g=f.start(),a=f.create(),b=f.create();g.add(a);g.add(b);delete f.threads[a.threadId];
 f.advance();await g.tick();assert.equal(f.calls.length,1);const msg=f.calls[0].input[0].text;
 assert.ok(msg.includes(b.threadId)&&!msg.includes(a.threadId));
});
test('9 条按 8+1 分批，超过一天的请求不再投递',async t=>{
 const f=fixture(t),g=f.start();const jobs=Array.from({length:9},f.create);jobs.forEach(g.add);
 f.advance();await g.tick();f.complete(...jobs.slice(0,8).map(s=>s.threadId));await g.tick();await g.tick();
 assert.equal(f.calls.length,2);f.complete(jobs[8].threadId);await g.tick();
 g.add(f.create());f.advance(86401000);await g.tick();assert.equal(f.calls.length,2);
});
test('中断的任务不可继续回答',()=>{
 assert.equal(liveQuestion({status:'interrupted',items:[{type:'agentMessage',delivery:'async',id:'q',questions:[{title:'选哪个'}]}]}),undefined);
});
import {sharedRead,requestLedger,monitorFailures} from './reliability.mjs';
test('100 个首次并发访问只加载同一份会话状态',async()=>{
 let reads=0;
 const get=sharedRead(async id=>({id,seq:++reads}));
 const rows=await Promise.all(Array.from({length:100},()=>get('a')));
 assert.equal(new Set(rows).size,1);
 assert.equal((await get('b')).id,'b');assert.equal(reads,2);
});
test('首次加载失败后能恢复，旧请求不污染另一会话',async()=>{
 let fail=true;
 const get=sharedRead(async id=>{if(id==='x'&&fail)throw Error('offline');return id});
 const rows=await Promise.allSettled([get('x'),get('y'),get('x')]);
 assert.equal(rows[1].value,'y');assert.equal(rows[2].status,'rejected');
 fail=false;assert.equal(await get('x'),'x');
});
test('跨重启拦截相同请求编号，不写入正文',t=>{
 const f=fixture(t),db=f.outbox+'.sqlite',id=randomUUID();
 let ledger=requestLedger(db);
 ledger.claim(id);ledger.close();ledger=requestLedger(db);
 try{
  assert.throws(()=>ledger.claim(id),/重复提交/);
  assert.throws(()=>ledger.claim(''),/无效/);
  ledger.claim(randomUUID());
 }finally{ledger.close()}
});
test('进度查询瞬断不结束任务，连续失败达到上限才停止',()=>{
 const m=monitorFailures(),e=Error('offline');
 for(let i=0;i<5;i++)assert.match(m.failed(e,true),/重试/);
 m.ok();
 for(let i=0;i<5;i++)m.failed(e,true);
 assert.throws(()=>m.failed(e,true),/offline/);
 m.ok();assert.throws(()=>m.failed(e,false),/offline/);
});
