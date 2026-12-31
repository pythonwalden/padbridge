import {win32} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';

// Use the recorded change only. The client cannot supply a filesystem path.
export function changeViews(){
 const records=new Map();
 let bytes=0;
 function register(cwd,change){
  const file=change.path,name=win32.basename(file);
  const rel=cwd?win32.relative(cwd,win32.resolve(cwd,file)):'';
  const path=rel&&!win32.isAbsolute(rel)&&!rel.startsWith('..\\')?rel.replaceAll('\\','/'):name;
  const kind=change.kind?.type;
  const label=({add:'新建',update:'修改',delete:'删除'})[kind]||'变更';
  const text=typeof change.diff==='string'?change.diff:'';
  if(!text||/^(?:\.env(?:\.|$)|id_rsa|id_ed25519)|\.(pem|key|pfx)$/i.test(name))return {name,path,label};
  const body=text.length>100000?text.slice(0,100000)+'\n… 仅显示前 10 万字符':text;
  const key=createHash('sha256').update(JSON.stringify([cwd,path,label,body])).digest('hex');
  const record=records.get(key)||{id:randomUUID(),body};
  if(!records.delete(key))bytes+=body.length;
  records.set(key,record);
  while(records.size>512||bytes>4000000){
   const first=records.keys().next().value;
   bytes-=records.get(first).body.length;records.delete(first);
  }
  return {name,path,label,id:record.id};
 }
 function read(id){
  for(const item of records.values())if(item.id===id)return {body:item.body};
  throw Error('记录已过期，请重新打开会话');
 }
 return {register,read};
}
