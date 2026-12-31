import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {attachWaiter,liveQuestion} from './relay.mjs';
function fixture(count=1){
 const s={threadId:'demo'};
 const item={id:'q',type:'agentMessage',delivery:'async',questions:Array.from({length:count},(_,i)=>({title:'Q'+i,options:['A','B']}))};
 const turn={id:'t',status:'inProgress',items:[item]};
 const res=Object.assign(new EventEmitter(),{sent:0,writeHead(code){this.code=code},end(raw){this.sent++;this.body=JSON.parse(raw)}});
 return {s,turn,res,read:async()=>({turns:[turn]})};
}
test('重复点击只回传一次',async()=>{
 const {s,turn,res,read}=fixture();
 assert.ok(attachWaiter(s,turn,res));
 const send=()=>s.pending.submit(s.question.id,'A',read);
 const settled=await Promise.allSettled([send(),send()]);
 assert.deepEqual(settled.map(x=>x.status),['fulfilled','rejected']);
 assert.equal(res.sent,1);assert.equal(res.code,200);
 assert.equal(attachWaiter(s,turn,res),false);
});
test('连续两题拒绝前一题的旧按钮',async()=>{
 const {s,turn,res,read}=fixture(2);
 attachWaiter(s,turn,res);const old=s.question.id;
 await s.pending.submit(old,'双栏',read);
 assert.equal(res.sent,0);
 await assert.rejects(s.pending.submit(old,'双栏',read));
 await s.pending.submit(s.question.id,'PadQ781',read);
 assert.deepEqual(res.body.answers.map(x=>x.answer),['双栏','PadQ781']);
});
for(const [name,change] of [
 ['电脑已回答',t=>t.items.push({type:'userMessage'})],
 ['任务已切换',t=>t.id='new'],
 ['任务已完成',t=>t.status='completed'],
 ['问题已更新',t=>t.items[0].id='new']
])test(name+'时拒绝过期提交',async()=>{
 const {s,turn,res,read}=fixture();
 attachWaiter(s,turn,res);change(turn);
 await assert.rejects(s.pending.submit(s.question.id,'B',read));
 assert.equal(res.code,409);assert.equal(s.question,null);assert.ok(!res.body.answers);
});
test('超时清理问题',async()=>{
 const {s,turn,res}=fixture();attachWaiter(s,turn,res,10);
 await new Promise(r=>setTimeout(r,35));assert.equal(res.code,408);assert.equal(s.pending,null);
});
test('连接退出后不复用回答',()=>{
 const {s,turn,res}=fixture();attachWaiter(s,turn,res);res.destroyed=true;res.emit('close');
 assert.equal(res.sent,0);assert.equal(s.question,null);
});
test('拒绝标记为保密的题目以及审批',()=>{
 const {turn}=fixture();turn.items[0].questions[0].isSecret=true;
 assert.equal(liveQuestion(turn),undefined);
 assert.equal(liveQuestion({items:[{type:'commandExecution'}]}),undefined);
});
test('回答后清除桌面备用卡片',async()=>{
 const {s,turn,res,read}=fixture();
 s.desktopQuestion='Q0';
 attachWaiter(s,turn,res);
 await s.pending.submit(s.question.id,'B',read);
 assert.equal(s.desktopQuestion,null);
 assert.equal(s.question,null);
});
test('桌面持有的任务在后台副本标记 interrupted 时，仅活跃等待连接可接收回答',async()=>{
 const {s,turn,res,read}=fixture();turn.status='interrupted';
 assert.equal(liveQuestion(turn),undefined);
 assert.equal(attachWaiter(s,turn,res),true);
 await s.pending.submit(s.question.id,'A',read);assert.equal(res.code,200);
});
