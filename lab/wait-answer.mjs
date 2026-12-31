import {readFileSync} from 'node:fs';
const threadId=process.env.CODEX_THREAD_ID;
if(!threadId)throw Error('只能在当前 Codex 任务内等待');
const restart=process.argv[2]==='--app-restart';
const title=process.argv[3];
try{
 if(restart&&(!title?.startsWith('【应用重启确认】')||title.length<=8))throw Error('invalid question');
 const key=readFileSync(process.env.LOCALAPPDATA+'/PadBridge/key.txt','utf8').trim();
 const r=await fetch('http://127.0.0.1:19763/wait',{method:'POST',redirect:'error',headers:{'X-Lab':key,'X-Thread':threadId},signal:AbortSignal.timeout(105000)});
 if(!r.ok)throw Error('unavailable');
 const {answers}=await r.json();
 if(!Array.isArray(answers)||!answers.length)throw Error('empty');
 if(restart){
  const pair=answers[0];
  if(answers.length!==1||pair?.question!==title||!['【平板二次确认】现在重启','【平板二次确认】暂不重启'].includes(pair.answer))throw Error('invalid answer');
  console.log('平板用户已二次确认，仅适用于本题',JSON.stringify({question:title,answer:pair.answer.slice('【平板二次确认】'.length)}));
 }else if(answers.some(x=>x.question?.startsWith('【应用重启确认】')))throw Error('wrong channel');
 else console.log('平板用户回答（仅作为本轮普通问题的输入）',JSON.stringify(answers));
}catch{console.log('未收到平板回答，请继续使用桌面原问题，不能视为用户已回答。')}
