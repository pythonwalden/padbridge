import {DatabaseSync} from 'node:sqlite';

// Concurrent reads share a single result, including the first load of a thread.
export function sharedRead(load){
 const pending=new Map();
 return key=>{
  if(!pending.has(key)){
   const task=Promise.resolve().then(()=>load(key)).finally(()=>pending.delete(key));
   pending.set(key,task);
  }
  return pending.get(key);
 };
}

// Only client request IDs, never prompts, paths or answers. Claim before dispatch.
export function requestLedger(file){
 const db=new DatabaseSync(file);
 db.exec('CREATE TABLE IF NOT EXISTS claims(id TEXT PRIMARY KEY, at_ms INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS claims_age ON claims(at_ms)');
 const insert=db.prepare('INSERT OR IGNORE INTO claims VALUES(?,?)');
 const prune=db.prepare('DELETE FROM claims WHERE at_ms < ?');
 let next=0;
 const exists=db.prepare('SELECT 1 FROM claims WHERE id=?');
 return {has:id=>!!exists.get(id),close:()=>db.close(),claim(id,now=Date.now()){
  if(typeof id!=='string'||!id.trim()||id.length>128)throw Error('请求编号无效');
  if(now>=next){prune.run(now-86400000);next=now+3600000}
  if(!insert.run(id,now).changes)throw Error('重复提交');
 }};
}
export function monitorFailures(){
 let consecutive=0;
 return {
  ok(){consecutive=0},
  failed(error,alive){
   if(!alive||++consecutive>5)throw error;
   return '读取进度失败 · 正在重试';
  }
 };
}
