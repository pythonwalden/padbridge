// Release only the bridge's read channel. Task writers own separate connections.
export function reader(open,clock=Date.now){
 let channel,opening,active=0,last=0;
 async function rpc(method,params){
  active++;
  try{
   if(!channel?.alive()){
    opening??=open().finally(()=>{opening=null});
    channel=await opening;
   }
   return await channel.rpc(method,params);
  }finally{last=clock();active--}
 }
 function idle(seen,sessions){
  if(!channel||active||opening||clock()-Math.max(last,seen)<35000)return false;
  if(sessions.some(s=>s.busy||s.pending||s.waitTurn||s.polling||s.worker||s.question))return false;
  channel.close();channel=null;return true;
 }
 return {rpc,idle};
}
