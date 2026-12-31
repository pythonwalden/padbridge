export function groupResult(target,record){
 if(!record||record.id!==target.threadId||record.hostId!=='local'||record.kind!=='codex')return 'unknown';
 if(!record.projectId)return 'pending';
 return record.projectId===target.desktopId?'confirmed':'moved';
}

// Adapter for a host with Codex desktop tools. No shell fallback or navigation.
export async function syncThroughDesktop(target,api){
 const get=async()=>{
  const row=await api.lookup(target.threadId);
  return {state:groupResult(target,row),row};
 };
 const first=await get();
 if(first.state!=='pending')return first.state;
 if(!first.row.title?.trim())return 'unknown';
 await api.setTitle(target.threadId,first.row.title);
 for(const ms of [500,1200,2400]){
  await api.delay(ms);
  const now=await get();
  if(now.state!=='pending')return now.state;
 }
 return 'pending';
}

