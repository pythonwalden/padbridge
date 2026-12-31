import {openSync,closeSync,statSync,readSync} from 'node:fs';
// Keep just the lifecycle marker, never the conversation contents.
export function tailMarker(file,size,limit=2097152){
 let fd;
 try{
  fd=openSync(file,'r');
  let end=size,suffix='';
  while(end>0&&size-end<limit){
   const n=Math.min(end,65536);end-=n;
   const buf=Buffer.alloc(n);readSync(fd,buf,0,n,end);
   const data=buf.toString('utf8')+suffix;
   const hits=data.matchAll(/"timestamp":"([^"]+)"[^\n]{0,90}"type":"event_msg","payload":\{"type":"(task_complete|task_started|turn_aborted)"/g);
   const hit=Array.from(hits).at(-1);
   if(hit)return {kind:hit[2],time:Date.parse(hit[1])};
   suffix=data.slice(0,220);
  }
 }finally{if(fd!==undefined)closeSync(fd)}
}
export function sidebar(clock=Date.now){
 const cache=new Map();
 let files=[],next=0;
 function register(rows){
  files=rows.filter(t=>t.path&&!t.archived&&!t.parentThreadId&&!t.attachedToThreadId).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,120).map(t=>[t.id,t.path]);
  const keys=new Set(files.map(([id])=>id));for(const id of cache.keys())if(!keys.has(id))cache.delete(id);
  next=0;
 }
 function list(states){
  const now=clock(),live=[],done={};
  if(now>=next){
   next=now+3000;
   for(const [id,file] of files){
    try{
     const {mtimeMs,size}=statSync(file);
     const prior=cache.get(id);
     if(prior?.mtimeMs===mtimeMs&&prior.size===size)continue;
     if(mtimeMs<now-7*86400000)continue;
     const append=prior?.mark&&size>prior.size;
     const limit=append?size-prior.size+300:now-mtimeMs<300000?33554432:2097152;
     const mark=tailMarker(file,size,limit)||(append?prior.mark:null);
     cache.set(id,{mtimeMs,size,mark});
    }catch{}
   }
  }
  for(const [id,{mark,mtimeMs}] of cache){
   if(mark?.kind==='task_started'&&now-mtimeMs<300000)live.push(id);
   if(mark?.kind==='task_complete')done[id]=mark.time;
  }
  for(const [id,s] of Object.entries(states)){
   if((s.busy||s.waitTurn||s.active)&&!live.includes(id))live.push(id);
   if(s.completedAt)done[id]=Math.max(done[id]||0,s.completedAt);
  }
  return {live,done};
 }
 return {register,list};
}
