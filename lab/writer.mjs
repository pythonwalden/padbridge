export const writerBusy=e=>e?.message?.includes('already has an active writer');
export async function releaseWriter(worker,id){
 if(!worker)return;
 try{
  if(id&&worker.alive()){
   let timer;
   try{await Promise.race([worker.rpc('thread/unsubscribe',{threadId:id}),new Promise(resolve=>timer=setTimeout(resolve,1200))])}
   finally{clearTimeout(timer)}
  }
 }catch{}finally{worker.close()}
}
// Use a dedicated reader so probing never unsubscribes another task.
export async function checkWriter(open,id){
 const probe=await open();
 let held=false;
 try{
  const result=await probe.rpc('thread/resume',{threadId:id,excludeTurns:true});
  held=true;
  return result.thread?.id===id&&result.thread.status?.type==='idle';
 }catch(e){if(writerBusy(e))return false;throw e}
 finally{await releaseWriter(probe,held?id:null)}
}
