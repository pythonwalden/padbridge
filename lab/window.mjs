export const historySize=24;
export async function windowOfTurns(rpc,threadId,cursor=null){
 const page=await rpc('thread/turns/list',{threadId,cursor,limit:historySize,itemsView:'full',sortDirection:'desc',deferImages:true});
 if(!Array.isArray(page.data)||page.nextCursor&&page.nextCursor===cursor)throw Error('会话分页协议异常');
 return {turns:page.data.slice().reverse(),older:page.nextCursor||null};
}

// A one-turn result is safe only while the last turn still matches the rendered window.
export async function latestTurn(rpc,threadId,expected){
 if(!expected)return null;
 const {data}=await rpc('thread/turns/list',{threadId,cursor:null,limit:1,itemsView:'full',sortDirection:'desc',deferImages:true});
 const turn=data?.[0];
 return data?.length===1&&turn?.id===expected&&Array.isArray(turn.items)?turn:null;
}
