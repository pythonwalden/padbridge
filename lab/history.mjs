import {win32} from 'node:path';



const canon=p=>win32.normalize(p.replace(/^\\\\\?\\/,'')).toLowerCase();
export async function pages(rpc,method,params){
 const all=[],seen=new Set();
 let cursor=null;
 do{
  const page=await rpc(method,{...params,cursor});
  all.push(...page.data);
  cursor=page.nextCursor;
  if(cursor&&seen.has(cursor))throw Error('分页游标重复');
  seen.add(cursor);
 }while(cursor);
 return all;
}
export async function projectFor(rpc,cwd){
 const roots=await pages(rpc,'project/list',{limit:100});
 const matches=roots.filter(p=>p.roots.some(r=>canon(r.path)===canon(cwd)));
 if(matches.length!==1)throw Error('无法唯一匹配电脑项目');
 return matches[0];
}
export async function bindLab(rpc,threadId,cwd){
 const project=await projectFor(rpc,cwd);
 const {thread}=await rpc('thread/read',{threadId,includeTurns:true});
 if(canon(thread.cwd)!==canon(cwd)||thread.id!==threadId||!['桌面基线已建立','冷启动基线就绪'].includes(thread.turns[0]?.items.filter(i=>i.type==='agentMessage').at(-1)?.text))throw Error('非本项目测试会话');
 if(thread.projectId&&thread.projectId!==project.id)throw Error('会话已有其他归属');
 const list=()=>pages(rpc,'thread/list',{projectId:project.id,currentAccountOnly:true,limit:50});
 const before=(await list()).some(t=>t.id===threadId);
 if(!thread.projectId)await rpc('thread/metadata/update',{threadId,projectId:project.id});
 const entry=(await list()).find(t=>t.id===threadId);
 if(!entry||entry.projectId!==project.id)throw Error('项目列表没有同步');
 return {before,after:true,title:entry.name,turns:thread.turns.length};
}

export function conversationText(turns){
 return turns.flatMap(turn=>{
  const lines=[];
  for(const item of turn.items){
   if(item.type==='userMessage'){
    const text=item.content.map(c=>c.type==='text'?c.text:'[附件]').join('');
    lines.push('你    '+text);
   }else if(item.type==='agentMessage'&&item.text){
    lines.push('Codex    '+item.text);
   }
  }
  if(!lines.length||turn.status==='inProgress')lines.push('处理中…');
  return lines;
 }).join('\n\n');
}
