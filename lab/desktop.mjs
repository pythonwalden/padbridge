import {DatabaseSync} from 'node:sqlite';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

export function orderedProjects(rows,order){
 if(!Array.isArray(order)||!order.length||!order.every(id=>rows.some(x=>x.id===id)))return rows;
 return rows.map(p=>({...p,sidebarIndex:order.indexOf(p.id)}));
}
export function desktopProjects(){
 let db;
 try{
  db=new DatabaseSync(join(process.env.CODEX_HOME||join(homedir(),'.codex'),'.codex-global-state.sqlite'),{readOnly:true});
  const records=db.prepare("SELECT value FROM settings WHERE key='local-projects'").all();
  if(records.length!==1)return null;
  const rows=Object.values(JSON.parse(records[0].value)).filter(p=>Array.isArray(p.rootPaths));
  const order=db.prepare("SELECT value FROM settings WHERE key='project-order'").all();
  return orderedProjects(rows,order.length===1?JSON.parse(order[0].value):null);
 }catch{return null}finally{db?.close()}
}
export async function openDesktop(path){
 return launch('codex://threads/new?path='+encodeURIComponent(path));
}
export async function openThread(threadId){
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(threadId))throw Error('会话编号无效');
 return launch('codex://threads/'+threadId);
}
async function launch(url){
 await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:PAD_CODEX_URI'],{env:{...process.env,PAD_CODEX_URI:url},windowsHide:true,timeout:9000});
}
