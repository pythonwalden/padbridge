export function queueRow(id,text){
 const label=text.split('[平板附件')[0].replace(/^[\s\S]*<\/response-annotations>/,'').trim().replace(/\s+/g,' ').slice(0,100);
 return {id,text:label||'附件消息'};
}
export function ownedRows(list,ledger){
 return list.filter(q=>q.clientUserMessageId&&ledger.has(q.clientUserMessageId))
  .map(q=>queueRow(q.id,q.input.filter(i=>i.type==='text').map(i=>i.text).join(' ')));
}
export async function cancelRow(s,id,rpc,ledger){
 if(!id||!s.followups?.has(id))throw Error('该消息已离开队列');
 const threadId=s.threadId;
 const {data}=await rpc('thread/queue/list',{threadId});
 const present=ownedRows(data,ledger).some(q=>q.id===id);
 const deleted=present&&(await rpc('thread/queue/delete',{threadId,queuedSubmissionId:id})).deleted;
 s.followups.delete(id);
 return !!deleted;
}
