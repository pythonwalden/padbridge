import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,randomBytes} from 'node:crypto';
import {parts,upload} from './uploads.mjs';
import {activeTurn} from './activity.mjs';
function scratch(t){
 const dir=mkdtempSync(join(tmpdir(),'pad-uploads-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;
}
test('断点续传与重复分块不会改变原始内容',t=>{
 const dir=scratch(t),bytes=randomBytes(98765),f={id:randomUUID(),size:bytes.length,name:'样本.png'};
 for(let i=0;i<bytes.length;i+=30720){
  const block={...f,offset:i,data:bytes.subarray(i,i+30720).toString('base64')};
  if(!i)assert.throws(()=>parts(dir,[f]));
  const r=upload(dir,block);
  assert.equal(r.next,Math.min(bytes.length,i+30720));
  assert.deepEqual(upload(dir,block),r);
 }
 const [file]=parts(dir,[f]);assert.ok(file.image);assert.deepEqual(readFileSync(file.path),bytes);
});
test('拒绝目录穿越、过大附件与未完成的上传',t=>{
 const dir=scratch(t),args={id:randomUUID(),size:2,name:'a.txt',offset:0,data:'YQ=='};
 for(const invalid of [{name:'../x'},{id:'..'},{size:21*1024*1024},{data:'%xx'},{name:'x:y'}])assert.throws(()=>upload(dir,{...args,...invalid}));
 upload(dir,args);assert.throws(()=>parts(dir,[args]));
});
test('桌面读取器的 interrupted 需要核对原会话生命周期',t=>{
 const path=join(scratch(t),'test.jsonl'),turn={id:randomUUID(),status:'interrupted'};
 const line=type=>JSON.stringify({type:'event_msg',payload:{type,turn_id:turn.id}})+'\n';
 writeFileSync(path,line('task_started'));
 assert.equal(activeTurn({path},turn),true);
 for(const type of ['task_complete','turn_aborted']){
  writeFileSync(path,line('task_started')+line(type));assert.equal(activeTurn({path},turn),false);
 }
});

test('large screenshots cannot hide the running turn or a subsequent stop',async t=>{
 const {appendFileSync}=await import('node:fs');
 const path=join(scratch(t),'large.jsonl'),turn={id:randomUUID(),status:'interrupted'};
 const event=type=>JSON.stringify({type:'event_msg',payload:{type,turn_id:turn.id}})+'\n';
 writeFileSync(path,event('task_started')+'x'.repeat(17*1024*1024)+'\n');
 assert.equal(activeTurn({path},turn),true);
 appendFileSync(path,'x'.repeat(1200000)+'\n');
 assert.equal(activeTurn({path},turn),true);
 appendFileSync(path,event('turn_aborted'));
 assert.equal(activeTurn({path},turn),false);
});
