import test from 'node:test';
import assert from 'node:assert/strict';
import {sendFromTablet} from './dispatch.mjs';
const target={deviceId:'pc',path:'F:\\项目',threadId:'a'};
function fake(overrides){
  const state={...target,hasDraft:false,canSend:true,...overrides};
  return {state,changes:0,sent:0,current:async()=>({...state}),
    select(to){this.changes++;Object.assign(state,to,{hasDraft:false})},
    submitIfCurrent(to,text){assert.equal(state.threadId,to.threadId);assert.equal(state.path,to.path);this.sent++;return text}};
}
for(const [name,from,n] of [['自动切回原项目',{path:'D:\\项目',threadId:'b',hasDraft:true},1],['同项目不同会话',{threadId:'b'},1],['已在目标会话',{},0]]){
  test(name,async()=>{
    const d=fake(from);
    assert.equal(await sendFromTablet(d,target,'继续'),'继续');
    assert.deepEqual([d.changes,d.sent],[n,1]);
  });
}
test('切换未生效或目标有草稿时不误发',async()=>{
  for(const from of [{threadId:'b'},{hasDraft:true},{deviceId:'other'}]){
    const d=fake(from);d.select=()=>{};
    await assert.rejects(sendFromTablet(d,target,'继续'));
    assert.equal(d.sent,0);
  }
});
