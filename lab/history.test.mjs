import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pages,projectFor,bindLab} from './history.mjs';
const cwd='F:\\目录';
const project={id:'P',roots:[{path:cwd}]};
test('读取所有页并阻止重复游标',async()=>{
 const a=await pages(async(_,p)=>p.cursor?{data:[2]}:{data:[1],nextCursor:'x'},'list',{});
 assert.deepEqual(a,[1,2]);
 await assert.rejects(pages(async()=>({data:[],nextCursor:'same'}),'list',{}),/重复/);
});
test('处理 Windows 路径前缀，拒绝歧义的项目根目录',async()=>{
 const root='\\\\?\\F:\\目录';
 assert.equal((await projectFor(async()=>({data:[project]}),root)).id,'P');
 await assert.rejects(projectFor(async()=>({data:[project,project]}),root),/唯一/);
});
function fixture(){
 const thread={cwd,id:'T',turns:[{items:[{type:'agentMessage',text:'冷启动基线就绪'}]}]};
 const writes=[];
 async function rpc(method,p){
  if(method==='project/list')return {data:[project]};
  if(method==='thread/read')return {thread};
  if(method==='thread/list')return {data:thread.projectId===p.projectId?[thread]:[]};
  if(method==='thread/metadata/update'){writes.push(p);thread.projectId=p.projectId;return {}}
  throw Error(method);
 }
 return {thread,rpc,writes};
}
test('只绑定一次，按项目读回原 ID',async()=>{
 const {rpc,writes}=fixture();
 assert.equal((await bindLab(rpc,'T',cwd)).before,false);
 assert.equal((await bindLab(rpc,'T',cwd)).before,true);
 assert.deepEqual(writes,[{threadId:'T',projectId:'P'}]);
});
test('拒绝改动归属其他项目或非测试会话',async()=>{
 const {rpc,thread,writes}=fixture();
 thread.projectId='other';
 await assert.rejects(bindLab(rpc,'T',cwd),/其他/);
 thread.projectId=null;thread.turns=[];
 await assert.rejects(bindLab(rpc,'T',cwd),/非本项目/);
 assert.equal(writes.length,0);
});
test('历史保留六轮之前的内容和一轮中的追问、回答',async()=>{
 const {conversationText}=await import('./history.mjs');
 const msg=text=>({type:'userMessage',content:[{type:'text',text}]});
 const reply=text=>({type:'agentMessage',text});
 const t=[{items:[msg('开始'),reply('选哪种？'),msg('Latte'),reply('已选Latte')]}];
 for(let i=0;i<7;i++)t.push({items:[msg(String(i)),reply('完成')]});
 assert.match(conversationText(t),/开始.*选哪种？.*你    Latte.*已选Latte.*你    6/s);
});
