import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Run the helper against an isolated paired-device response, without contacting a desktop.
const body=readFileSync(new URL('./wait-answer.mjs',import.meta.url),'utf8').replace(/^import .*?;/,'');
const helper=new vm.Script('(async()=>{'+body+'})()');
const title='【应用重启确认】重启示例应用将断开当前连接，是否重启？';
async function check(answers,mode=true){
 const log=[];
 await helper.runInNewContext({
  process:{env:{CODEX_THREAD_ID:'fixture'},argv:mode?['node','script','--app-restart',title]:[]},
  readFileSync:()=>'fixture',AbortSignal,
  fetch:async()=>({ok:true,json:async()=>({answers})}),
  console:{log:(...args)=>log.push(args.join(' '))}
 });
 assert.equal(log.length,1);
 return log[0];
}
test('restart reply requires the original title and a second confirmation',async()=>{
 for(const choice of ['现在重启','暂不重启']){
  const pair={question:title,answer:'【平板二次确认】'+choice};
  assert.match(await check([pair]),/^平板用户已二次确认/);
  for(const invalid of [[{...pair,answer:choice}],[{...pair,question:title+'?'}],[pair,pair],[]])
   assert.match(await check(invalid),/^未收到/);
  assert.match(await check([pair],false),/^未收到/);
 }
});
test('ordinary choices remain separate from application restart confirmation',async()=>{
 const pair={question:'请选择颜色',answer:'蓝色'};
 assert.match(await check([pair],false),/^平板用户回答/);
 assert.match(await check([pair]),/^未收到/);
});