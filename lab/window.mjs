export const historySize=24;
export async function windowOfTurns(rpc,threadId,cursor=null){
 const page=await rpc('thread/turns/list',{threadId,cursor,limit:historySize,itemsView:'full',sortDirection:'desc',deferImages:true});
 if(!Array.isArray(page.data)||page.nextCursor&&page.nextCursor===cursor)throw Error('会话分页协议异常');
 return {turns:page.data.slice().reverse(),older:page.nextCursor||null};
}
