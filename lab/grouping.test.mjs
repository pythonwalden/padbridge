import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupResult,syncThroughDesktop} from './desktop-sync.mjs';
import {desktopTarget} from './grouping.mjs';
import {randomUUID} from 'node:crypto';
const job={threadId:randomUUID(),path:'F:/src/demo',project:randomUUID()};
const thread={id:job.threadId,cwd:job.path,projectId:job.project};
const p={id:randomUUID(),rootPaths:['f:/SRC/DEMO']};
test('only exact desktop root qualifies, not a same-named sibling on another disk',()=>{
 const r=desktopTarget(job,thread,[{...p,id:randomUUID(),rootPaths:['D:/src/demo']},p]);
 assert.deepEqual(r,{threadId:thread.id,desktopId:p.id});
});
test('reject stale, moved or ambiguous destinations',()=>{
 for(const change of [{archived:true},{cwd:'F:/src/other'},{projectId:null},{id:randomUUID()}])
  assert.equal(desktopTarget(job,{...thread,...change},[p]),null);
 assert.equal(desktopTarget(job,thread,[p,p]),null);
 assert.equal(desktopTarget({...job,desktopId:randomUUID()},thread,[p]),null);
});
test('a desktop title or backend project never counts as desktop confirmation',()=>{
 const target=desktopTarget(job,thread,[p]);
 const record={...thread,kind:"codex",hostId:'local',title:'demo'};
 assert.equal(groupResult(target,record),'moved');
 assert.equal(groupResult(target,{...record,projectId:null}),'pending');
 assert.equal(groupResult(target,{...record,projectId:p.id,status:'notLoaded'}),'confirmed');
 assert.equal(groupResult(target,{...record,projectId:p.id,hostId:'remote'}),'unknown');
});
test('same title only once followed by desktop readback',async()=>{
 const target=desktopTarget(job,thread,[p]);let reads=0,writes=0;
 const api={lookup:async id=>({id,kind:'codex',hostId:'local',title:'测试',projectId:++reads>2?p.id:null}),
 setTitle:async(id,title)=>{writes++;assert.equal(id,thread.id);assert.equal(title,'测试')},delay:async()=>{}};
 assert.equal(await syncThroughDesktop(target,api),'confirmed');
 assert.equal(await syncThroughDesktop(target,api),'confirmed');
 assert.equal(writes,1);
});
test('no forced move if desktop still has no assignment',async()=>{
 const target=desktopTarget(job,thread,[p]);
 assert.equal(await syncThroughDesktop(target,{lookup:async id=>({id,kind:'codex',hostId:'local',title:'t'}),setTitle:async()=>{},delay:async()=>{}}),'pending');
});
import {message,receipts} from './desktop-batch.mjs';
test('batch prompt includes IDs but no local paths or conversation text',()=>{
 const s=message('batch',[{...job,desktopId:p.id,title:'secret-title'}]);
 assert.ok(s.includes(job.threadId)&&s.includes(p.id));
 assert.ok(!s.includes(job.path)&&!s.includes('secret-title'));
});
test('only accept final receipts from the current batch',()=>{
 const t={status:'completed',items:[{type:'agentMessage',text:'SYNC batch a b'}]};
 assert.deepEqual([...receipts(t,'batch')],['a','b']);
 assert.equal(receipts(t,'other').size,0);
 assert.equal(receipts({...t,status:'inProgress'},'batch').size,0);
});

import {batches,serviceName} from './desktop-batch.mjs';
import {mkdtempSync,writeFileSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
test('group during execution without overwriting status, expire only own undelivered submission',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'padbatch-'))+sep;
 const service=randomUUID(),state={...job,busy:true,status:'运行中'};
 let now=100,queued,deleted;
 writeFileSync(dir+'group-service.json',JSON.stringify({id:service,path:job.path}));
 const rpc=async(method,args)=>{
  if(method==='thread/read')return {thread:args.threadId===service?{name:serviceName,cwd:job.path}:thread};
  if(method==='thread/turns/list')return {data:[{status:'completed',items:[]}]};
  if(method==='thread/queue/list')return {data:queued?[{id:'unrelated'},queued]:[]};
  if(method==='thread/queue/add')return {queuedSubmission:queued={id:randomUUID(),clientUserMessageId:args.clientUserMessageId}};
  if(method==='thread/queue/delete'){deleted=args.queuedSubmissionId;return {deleted:true}}
  throw Error(method)
 };
 const b=batches(dir,rpc,{[job.threadId]:state},{clock:()=>now,desktop:()=>[p],schedule:false});
 b.add(state);now+=6000;await b.tick();assert.ok(queued);assert.equal(state.status,'运行中');
 now+=91000;await b.tick();assert.equal(deleted,undefined);
 now+=86400000;await b.tick();assert.equal(deleted,queued.id);
 assert.equal(JSON.parse(readFileSync(dir+'group-outbox.json')).batch,null);
 for(const file of ['group-outbox.json','group-service.json'])unlinkSync(dir+file);
 rmdirSync(dir);
});
