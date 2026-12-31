import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {controller,actions,localFile} from './control.mjs';
import {sidebar} from './sidebar.mjs';
import {mkdtempSync,rmSync,writeFileSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const delay=n=>new Promise(r=>setTimeout(r,n));
async function setup(){
 const calls=[],id=randomUUID();
 const c=controller('',async()=>({verify:async()=>{},run:async a=>{calls.push(a);return 'ok'}}));
 const signal=(op,sequence)=>c.control({id,mode:'pad',op,sequence});
 await signal('begin');
 const job=c.claim({nonce:id,mode:'pad'});
 function use(action,token=job.token){
  const body=JSON.stringify({id:1,method:'tools/call',params:{name:'tablet',arguments:{action}}});
  const req=Object.assign(Readable.from([body]),{method:'POST',url:'/tool/'+token,headers:{}});
  return new Promise(resolve=>c.tool(req,{writeHead(){},end:r=>resolve(r&&JSON.parse(r).result)}));
 }
 return {job,signal,calls,c,use,id}
}
test('一次一台，未授权会话和过期工具无法操作',async()=>{
 const {c,signal,use,calls,job,id}=await setup();
 await assert.rejects(signal('begin'));
 assert.throws(()=>c.claim({nonce:id,mode:'pad'}));
 assert.equal(c.claim({mode:'pc'}),undefined);
 assert.equal(await use('battery','other'),undefined);
 c.release(job);assert.equal(await use('battery'),undefined);
 assert.equal(calls.length,0);
});
test('暂停挡住下一步，乱序心跳不能恢复，手动继续只执行一次',async()=>{
 const {signal,use,calls}=await setup();
 await signal('pause',3);const result=use('battery');
 await signal('beat',2);await delay(190);assert.equal(calls.length,0);
 await signal('beat',4);await result;assert.equal(calls.length,1);
});
test('停止后不继续排队指令，失联不能再调用工具',async()=>{
 const {signal,job,use,calls}=await setup();
 await signal('pause',1);const r=use('storage');await delay(30);await signal('stop',2);
 assert.ok((await r).isError);assert.equal(calls.length,0);
 const other=await setup();other.job.seen=0;assert.ok((await other.use('battery')).isError);
});
test('目标范围与文件边界',()=>{
 assert.ok(!actions('pad').includes('install'));
 assert.ok(actions('both').includes('export'));
 assert.throws(()=>localFile(join(process.cwd(),'lab','ui'),'../server.mjs'));
});
test('长对话增量读取，完成和中止状态不同',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pad-status-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'events'),id='one';let now=Date.now();
 const line=type=>JSON.stringify({timestamp:new Date(now).toISOString(),type:'event_msg',payload:{type}})+'\n';
 writeFileSync(path,line('task_started')+'a'.repeat(2400000)+'\n');
 const s=sidebar(()=>now);s.register([{id,path}]);assert.deepEqual(s.list({}).live,[id]);
 now+=4000;appendFileSync(path,line('task_complete'));assert.equal(s.list({}).done[id],now);
 now+=4000;appendFileSync(path,line('turn_aborted'));assert.deepEqual(s.list({}),{live:[],done:{}});
});
import {wasAborted} from './activity.mjs';
test('重启后仅接受同一轮的明确中止事件',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pad-abort-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'test.jsonl'),turn={id:randomUUID(),status:'interrupted'};
 const event=type=>JSON.stringify({type:'event_msg',payload:{type,turn_id:turn.id}})+'\n';
 writeFileSync(path,event('turn_aborted'));assert.ok(wasAborted({path},turn));
 assert.ok(!wasAborted({path},{...turn,id:randomUUID()}));
 appendFileSync(path,event('task_started'));assert.ok(!wasAborted({path},turn));
});
test('失联后迟到的心跳不得重新激活控制',async()=>{
 const {signal,job,calls}=await setup();job.seen=Date.now()-9000;
 assert.ok((await signal('beat',4)).ended);assert.equal(calls.length,0);
});

import {endpoints} from './control.mjs';
test('match exact paired guid even with duplicate mDNS suffix',()=>{
 assert.deepEqual(endpoints('adb-test (2) _adb-tls-connect._tcp 10.0.0.1:1000\nadb-testX _adb-tls-connect._tcp 10.0.0.2:2000\nadb-test _adb-tls-connect._tcp 10.0.0.3:3000','adb-test'),['10.0.0.1:1000','10.0.0.3:3000']);
});

import {confirmTool} from './control.mjs';
const form={method:'mcpServer/elicitation/request',params:{threadId:'t',turnId:'r',serverName:'pad6',mode:'form',requestedSchema:{type:'object',properties:{}},_meta:{codex_approval_kind:'mcp_tool_call',tool_name:'tablet',tool_params:{action:'storage'}}}};
test('only the current device prompt can grant one call, without persistence',async()=>{
 const {job,c,id,use,calls}=await setup(),s={pad:job,busy:true,owned:true,threadId:'t',runningId:'r'};
 const replies=[];
 assert.equal(confirmTool(s,form,r=>replies.push(r)),true);
 assert.match(job.confirm.text,/运行内存/);
 const decide=(sequence,key,ok)=>c.control({op:'beat',id,sequence,decision:{id:key,ok}});
 await decide(1,'stale',true);await delay(180);assert.equal(replies.length,0);
 await decide(2,job.confirm.id,true);await delay(180);
 assert.deepEqual(replies,[{action:'accept',content:{},_meta:null}]);
 await use('storage');assert.deepEqual(calls,[['shell','df','/data'],['shell','cat','/proc/meminfo']]);
 assert.equal(confirmTool(s,form,r=>replies.push(r)),true);
 await decide(3,job.confirm.id,false);await delay(180);
 assert.equal(replies[1].action,'decline');
});
test('do not relay other servers, turns, schemas or sensitive verification',async()=>{
 const {job}=await setup(),s={pad:job,busy:true,owned:true,threadId:'t',runningId:'r'};
 for(const change of [{serverName:'other'},{mode:'openai/userVerification'},{turnId:'old'},{requestedSchema:{type:'object',properties:{key:{}}}}])
  assert.equal(confirmTool(s,{...form,params:{...form.params,...change}},()=>{}),false);
 const replies=[];confirmTool(s,form,r=>replies.push(r));job.stopped=true;await delay(180);
 assert.equal(replies[0].action,'cancel');
});

import {targetContext,turnConfig} from './control.mjs';
test('切回电脑时重新声明目标及项目权限，不继承平板模式',()=>{
 for(const mode of ['pad',undefined,'both','pc']){
  const c=turnConfig(mode),v=targetContext(mode).target.value;
  assert.equal(c.approvalPolicy,'on-request');
  assert.equal(c.sandbox,mode==='pad'?'read-only':'workspace-write');
  assert.match(v,mode==='pad'?/仅操作小米平板/:mode==='both'?/双端协作/:/Windows 电脑/);
 }
 assert.throws(()=>turnConfig('other'));
});
