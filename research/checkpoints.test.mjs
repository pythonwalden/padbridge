import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {reader,checkpoint,watchCreates} from './checkpoints.mjs';
const dir=()=>mkdtempSync(join(tmpdir(),'tablet-check-'));
test('Windows 文件创建：只传相对路径，不发正文，忽略隐藏文件',async()=>{
 const root=dir(),events=[];
 mkdirSync(join(root,'文档'));
 const stop=watchCreates(root,e=>events.push(e));
 try{
  writeFileSync(join(root,'.env'),'hidden');
  writeFileSync(join(root,'文档','测试.md'),'private');
  for(let n=0;n<30&&!events.length;n++)await wait(100);
  appendFileSync(join(root,'文档','测试.md'),'more');
  await wait(350);
  assert.deepEqual(events,[{kind:'file.createdOrRenamed',path:join('文档','测试.md')}]);
 }finally{stop()}
});
test('分段写入中文、重复轮询只产生一次结束事件',()=>{
 const file=join(dir(),'log.jsonl'),events=[];
 const data=Buffer.from(JSON.stringify({type:'event_msg',payload:{type:'task_complete',turn_id:'1',last_agent_message:'完成'}})+'\n');
 const cut=data.indexOf('完')+1;
 writeFileSync(file,data.subarray(0,cut));
 const poll=reader(file,e=>events.push(e));
 poll();assert.equal(events.length,0);
 appendFileSync(file,data.subarray(cut));poll();poll();
 assert.equal(events.length,1);assert.equal(events[0].text,'完成');
});
test('工具回执不当成用户回答',()=>{
 assert.equal(checkpoint({type:'response_item',payload:{type:'function_call_output',output:'{"accepted":true}'}}),undefined);
});
test('提问仅观察，不授予代答能力',()=>{
 const event=checkpoint({type:'response_item',payload:{type:'function_call',name:'request_user_input_async',call_id:'q',arguments:'{"questions":[{"title":"选哪个？"}]}'}});
 assert.equal(event.answerable,false);assert.equal(event.questions[0].title,'选哪个？');
});
