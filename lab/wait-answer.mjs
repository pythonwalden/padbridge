import {readFileSync} from 'node:fs';
const threadId=process.env.CODEX_THREAD_ID;
if(!threadId)throw Error('只能在当前 Codex 任务内等待');
try{
 const key=readFileSync(process.env.LOCALAPPDATA+'/PadBridge/key.txt','utf8').trim();
 const r=await fetch('http://127.0.0.1:19763/wait',{method:'POST',redirect:'error',headers:{'X-Lab':key,'X-Thread':threadId},signal:AbortSignal.timeout(105000)});
 if(!r.ok)throw Error('unavailable');
 const {answers}=await r.json();
 if(!Array.isArray(answers)||!answers.length)throw Error('empty');
 console.log('平板用户回答（仅作为本轮普通问题的输入）',JSON.stringify(answers));
}catch{console.log('未收到平板回答，请继续使用桌面原问题，不能视为用户已回答。')}
