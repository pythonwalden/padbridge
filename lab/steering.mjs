export function target(s){
 if(s.pending||s.question||s.desktopQuestion||s.pad?.stopped)return null;
 if(s.owned)return s.busy&&s.runningId||null;
 return s.active&&s.liveTurnId||null;
}

export async function insert(s,id,input,nonce,reader,verify){
 if(!id||id!==target(s)||s.steering)throw Error('任务状态已变化，草稿已保留');
 const threadId=s.threadId,worker=s.owned?s.worker:null;
 s.steering=true;
 try{
  try{
   await (worker||reader).rpc('turn/steer',{threadId,expectedTurnId:id,input});
   return null;
  }catch(e){
   if(worker||e.message!=='thread not found: '+threadId)throw e;
  }
  if(!await verify()||target(s)!==id||s.owned)throw Error('任务已切换或结束，请核对后再次发送');
  const result=await reader.rpc('thread/queue/add',{threadId,input,clientUserMessageId:nonce});
  return result.queuedSubmission.id;
 }finally{s.steering=false}
}
