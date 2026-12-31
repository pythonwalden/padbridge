import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,appendFileSync,rmSync,utimesSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {desktopPhase} from './activity.mjs';
import {summarize,visiblePartial} from './activity-summary.mjs';

function sample(t){
 const dir=mkdtempSync(join(tmpdir(),'phase-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'session.jsonl');
 const event=(type,turn_id='a')=>JSON.stringify({type:'event_msg',payload:{type,turn_id}})+'\n';
 writeFileSync(path,event('task_started'));
 return {path,append:(...args)=>appendFileSync(path,event(...args))};
}
const turn={status:'interrupted',id:'a',items:[]};
test('a reader interruption cannot override active work or normal completion',t=>{
 const log=sample(t),s={};
 assert.equal(desktopPhase(s,log,turn),'running');
 log.append('task_complete');
 assert.equal(desktopPhase(s,log,{...turn,status:'completed'}),'idle');
 assert.equal(desktopPhase(s,log,{...turn,status:'failed'}),'failed');
});
test('missing history tolerates a brief gap then becomes unknown, never aborted',()=>{
 const s={};
 assert.equal(desktopPhase(s,{}, {...turn,status:'inProgress'},0),'running');
 assert.equal(desktopPhase(s,{},turn,20000),'running');
 assert.equal(desktopPhase(s,{},turn,50000),'unknown');
 assert.equal(desktopPhase(s,{}, {...turn,items:[{}]},51000),'running');
 assert.equal(desktopPhase(s,{}, {...turn,id:'b'},52000),'unknown');
});
test('five minutes of silence cannot prove a stop',t=>{
 const log=sample(t);
 utimesSync(log.path,1,1);
 assert.equal(desktopPhase({},log,turn),'unknown');
});
test('only a matching abort overrides recent activity',t=>{
 const log=sample(t),s={};
 assert.equal(desktopPhase(s,log,turn),'running');
 log.append('turn_aborted');
 assert.equal(desktopPhase(s,log,turn),'stopped');
 assert.equal(desktopPhase(s,log,{...turn,id:'b'}),'unknown');
});
const title='已检查导出状态';
const text='::browser-complete{title="'+title+'"}';
test('standalone browser events are compact activity rows even while streaming',()=>{
 for(let n=1;n<=text.length;n++)assert.equal(visiblePartial({text:text.slice(0,n)}),null);
 assert.deepEqual(summarize([{type:'agentMessage',text}]),[{type:'activitySummary',text:title}]);
 assert.equal(visiblePartial({text:'正常回复'}).text,'正常回复');
});
test('quotes, code and user text are preserved',()=>{
 const items=[{type:'agentMessage',text:'示例\n'+text},{type:'userMessage',text},{type:'agentMessage',text:'```\n'+text+'\n```'}];
 assert.deepEqual(summarize(items),items);
});
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('legacy bridge displays browser titles and never invents a stop or control ID',()=>{
 const normalize=vm.runInNewContext(readFileSync(new URL('./ui/display.js',import.meta.url),'utf8')+'\n;normalizeDesktop');
 const state={messages:[{role:'assistant',text}],status:'上次任务已中断 · 发送消息即可继续',badges:{live:['a']}};
 normalize(state,'a');
 assert.equal(state.messages[0].text,title);
 assert.equal(state.messages[0].role,'activity');
 assert.ok(state.busy&&!state.interruptId);
 const other={...state,status:'桌面任务已中断',busy:false};
 normalize(other,'b');
 assert.equal(other.status,'暂时无法确认电脑任务状态');
 assert.equal(other.busy,false);
});
