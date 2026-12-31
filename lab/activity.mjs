import {openSync,closeSync,fstatSync,readSync} from 'node:fs';
const starts=new Map();
// An independent reader labels a live desktop turn interrupted. Check lifecycle
// markers only, and expire the signal if the desktop stops writing.
export function activeTurn(t,last){
 if(last?.status==='inProgress')return true;
 if(last?.status!=='interrupted'||!t.path||!last.id)return false;
 let fd;
 try{
  fd=openSync(t.path,'r');
  const {size,mtimeMs,ino}=fstatSync(fd);
  if(Date.now()-mtimeMs>300000)return false;
  const prev=starts.get(t.path);
  // Rollouts are append-only. Recheck the overlap in case the last write split a marker.
  const reuse=prev?.id===last.id&&prev.ino===ino&&size>=prev.size&&(size>prev.size||mtimeMs===prev.mtimeMs);
  const floor=reuse?Math.max(0,prev.size-1024):0;
  const remember=()=>{
   if(starts.size>=128)starts.delete(starts.keys().next().value);
   starts.set(t.path,{id:last.id,size,mtimeMs,ino});return true;
  };
  const buf=Buffer.alloc(Math.min(size-floor,512*1024));
  let end=size,tail='';
  while(end>floor){
   const n=Math.min(end-floor,buf.length);end-=n;
   readSync(fd,buf,0,n,end);
   const data=buf.toString('utf8',0,n)+tail;
   const markers=data.matchAll(/"type":"event_msg","payload":\{"type":"(task_started|task_complete|turn_aborted)"[^\n]{0,400}/g);
   const marker=Array.from(markers).at(-1);
   if(marker){
    if(marker[1]!=='task_started'){starts.delete(t.path);return false}
    if(marker[0].includes(last.id))return remember();
    return false;
   }
   tail=data.slice(0,512);
  }
  if(reuse)return remember();
 }catch{}finally{if(fd!==undefined)closeSync(fd)}
 return false;
}

// Only accept an interrupted turn as closed when the log confirms this exact ID.
export function wasAborted(t,last){
 if(!t.path||!last?.id||last.status!=='interrupted')return false;
 let fd;
 try{
  fd=openSync(t.path,'r');const size=fstatSync(fd).size;
  const buf=Buffer.alloc(Math.min(size,65536));readSync(fd,buf,0,buf.length,size-buf.length);
  const m=Array.from(buf.toString('utf8').matchAll(/"type":"event_msg","payload":\{"type":"(turn_aborted|task_started|task_complete)"[^\n]{0,500}/g)).at(-1);
  return m?.[1]==='turn_aborted'&&m[0].includes('"turn_id":"'+last.id+'"');
 }catch{return false}finally{if(fd!==undefined)closeSync(fd)}
}

// A second app-server may report interrupted for a running desktop turn.
// Only the matching abort marker confirms a stop. Never infer one from silence.
export function desktopPhase(s,t,last,now=Date.now()){
 const id=last?.id;
 if(!id)return 'idle';
 const previous=s.observation;
 const count=last.items?.length||0;
 const same=previous?.id===id;
 const advanced=same&&count>previous.count;
 const active=activeTurn(t,last);
 const interrupted=last.status==='interrupted';
 const aborted=interrupted&&!active&&wasAborted(t,last);
 const confirmed=active||(interrupted&&!aborted&&advanced);
 const at=confirmed?now:same?previous.at:null;
 s.observation={id,count,at:!aborted&&(active||interrupted)?at:null};
 if(aborted||last.status==='cancelled')return 'stopped';
 if(!active&&!interrupted)return last.status==='failed'?'failed':'idle';
 if(confirmed||at!=null&&now-at<45000)return 'running';
 return 'unknown';
}
export const phaseLabels={
 stopped:'任务已中断 · 可继续发送',
 failed:'任务执行失败',
 unknown:'暂时无法确认电脑任务状态'
};
