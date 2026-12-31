import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from './activity-summary.mjs';
const a={type:'agentMessage',text:'更新'},cmd={type:'commandExecution',command:'private',status:'completed'},img={type:'imageView',path:'private'};
const lines=(items,live)=>summarize(items,live).filter(i=>i.type==='activitySummary').map(i=>i.text);
test('group between messages without paths, commands, reasoning or duplicate events',()=>{
 const event={...cmd,id:'id'};
 const items=[a,cmd,img,event,event,{type:'reasoning'},a,img,{type:'userMessage'},cmd];
 assert.deepEqual(lines(items),['已运行 2 条命令 · 已查看 1 张图片','已查看 1 张图片','已运行 1 条命令']);
 assert.ok(!JSON.stringify(summarize(items)).includes('private'));
});
test('no phantom progress on closed tasks, rejected commands or stdin',()=>{
 const items=[{...cmd,status:'inProgress'},{...cmd,status:'declined'},{...cmd,source:'unifiedExecStdin'}];
 assert.deepEqual(lines(items,true),['正在执行 1 条命令']);
 assert.deepEqual(lines(items,false),[]);
});
test('preserve file cards and count tools and searches separately',()=>{
 const file={type:'fileChange',changes:[]};
 const items=[a,{type:'webSearch'},file,{type:'mcpToolCall',status:'completed'},a];
 assert.deepEqual(lines(items),['搜索 1 次 · 已调用 1 次工具']);
 assert.ok(summarize(items).includes(file));
 assert.deepEqual(lines([a,a]),[]);
});
