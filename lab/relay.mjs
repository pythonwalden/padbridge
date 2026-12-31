import {randomUUID} from 'node:crypto';
export function liveQuestion(turn,waiting=false){
 // Desktop-owned running turns may be read as interrupted by a second app-server.
 if(!turn||(!waiting&&turn.status==='interrupted')||['completed','failed','cancelled'].includes(turn.status))return;
 const index=turn.items.findLastIndex(i=>i.type==='agentMessage'&&i.delivery==='async');
 if(index<0||turn.items.slice(index+1).some(i=>i.type==='userMessage'))return;
 const item=turn.items[index];
 if(!item.id||!item.questions?.length||item.questions.some(q=>!q.title||q.isSecret))return;
 return item;
}
export function attachWaiter(s,turn,res,timeout=95000){
 const item=structuredClone(liveQuestion(turn,true));
 if(!item||s.pending||s.answered===item.id||res.destroyed)return false;
 const p={relay:true,turnId:turn.id,itemId:item.id,answers:[],sending:false};
 const display=()=>{
  const q=item.questions[p.answers.length];
  s.question={id:randomUUID(),question:q.title,options:q.options??[],other:true};
  s.status='桌面原任务正在等待平板回答';
 };
 const finish=(status,reason)=>{
  if(s.pending!==p)return;
  clearTimeout(timer);
  s.pending=null;s.question=null;s.desktopQuestion=null;s.answered=item.id;s.status=reason;if(status!==200)s.waitTurn=null;
  if(!res.destroyed){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(status===200?{answers:p.answers}:{error:reason}));}
 };
 const timer=setTimeout(()=>finish(408,'等待超时，请在电脑确认'),timeout);
 res.once('close',()=>finish(409,'电脑已结束等待'));
 p.cancel=()=>finish(409,'原问题已失效');
 p.submit=async(id,value,read)=>{
  if(s.pending!==p||id!==s.question.id||p.sending||!value.trim())throw Error('回答已失效');
  p.sending=true;
  try{
   const current=(await read(s.threadId)).turns.at(-1);
   if(s.pending!==p||current?.id!==p.turnId||liveQuestion(current,true)?.id!==p.itemId||JSON.stringify(liveQuestion(current,true)?.questions)!==JSON.stringify(item.questions)||res.destroyed){
    p.cancel();throw Error('原问题已变化');
   }
   p.answers.push({question:s.question.question,answer:value.trim()});
   if(p.answers.length===item.questions.length)finish(200,'回答已交给桌面任务 · 等待完成');
   else display();
  }finally{p.sending=false}
 };
 s.pending=p;display();return true;
}


