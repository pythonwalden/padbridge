import {desktopProjects,openDesktop} from './desktop.mjs';
import {pages} from './history.mjs';
import {browser,feedback} from '../research/folders.mjs';
import {win32 as path} from 'node:path';
import {hostname,homedir} from 'node:os';
import {existsSync,mkdirSync,realpathSync,statSync} from 'node:fs';
export const normal=p=>path.normalize(p.replace(/^\\\\\?\\/,'')).toLowerCase();
export const same=(a,b)=>!!a&&!!b&&normal(a)===normal(b);
// Verify only a conversation just created by this bridge. Never override a user's move.
export async function confirmNewProject(rpc,{threadId,project,path:cwd}){
 const {thread}=await rpc('thread/read',{threadId,includeTurns:false});
 if(thread.id!==threadId||!same(thread.cwd,cwd)||!project)throw Error('目录已变化');
 if(thread.projectId&&thread.projectId!==project)throw Error('已移至其他项目');
 if(!thread.projectId){
  const {project:p}=await rpc('project/read',{projectId:project});
  if(p.id!==project||!p.roots.some(r=>same(r.path,cwd)))throw Error('项目根目录已变化');
  await rpc('thread/metadata/update',{threadId,projectId:project});
 }
 const members=await pages(rpc,'thread/list',{projectId:project,currentAccountOnly:true,archived:false,limit:100});
 if(!members.some(t=>t.id===threadId&&same(t.cwd,cwd)&&t.projectId===project))throw Error('后台项目归属待核实');
}
export function reconcile(rows,desktop){
 const aliases=new Map();
 for(const d of desktop||[]){
  if(d.rootPaths.length!==1||!d.createdAt)continue;
  const matches=x=>x.length===1&&same(x[0],d.rootPaths[0]);
  if(desktop.filter(x=>matches(x.rootPaths)).length!==1)continue;
  const ps=rows.filter(x=>matches(x.paths));
  const preferred=ps.filter(p=>p.createdAt===Math.floor(d.createdAt/1000));
  if(preferred.length!==1)continue;
  const target=preferred[0];
  for(const p of ps)if(p!==target&&p.name===target.name)aliases.set(p.id,target.id);
 }
 return rows.filter(p=>!aliases.has(p.id)).map(p=>({...p,aliases:[...aliases].filter(([,id])=>id===p.id).map(([a])=>a)}));
}
// A live thread can occur more than once across list pages. Use its most recent
// record for both the sidebar and the lifecycle watcher, regardless of title.
export function uniqueThreads(rows){
 const unique=new Map();
 for(const row of rows){
  const prev=unique.get(row.id);
  if(!prev||(row.updatedAt??0)>(prev.updatedAt??0))unique.set(row.id,row);
 }
 return [...unique.values()];
}
export function group(rows,projects){
 const ids=new Map(),roots=new Map();
 for(const p of projects){
  ids.set(p.id,p);
  for(const alias of p.aliases||[])ids.set(alias,p);
  for(const key of new Set(p.paths.map(normal)))roots.set(key,roots.has(key)?null:p);
 }
 return rows.filter(t=>!t.archived&&!t.attachedToThreadId&&!t.parentThreadId).map(t=>{
  const p=t.projectId?ids.get(t.projectId):t.cwd&&roots.get(normal(t.cwd));
  return {id:t.id,name:(t.name||t.preview||'新聊天').slice(0,100),path:t.cwd,project:p?.id||'',model:t.model,effort:t.reasoningEffort,time:t.recencyAt||t.updatedAt};
 }).sort((a,b)=>b.time-a.time);
}
export function workspace(rpc,register=()=>{}){
 const drives='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x=>x+':\\').filter(p=>existsSync(p));
 const roots=[path.dirname(process.cwd()),...['Desktop','Downloads','Documents'].map(k=>path.join(homedir(),k)),...drives];
 const sources=[...new Set(roots.filter(existsSync))].map((root,i)=>({root,slot:String(i)}));
 const browsers=new Map();
 let lock=false;
 function dir(slot){
  const entry=sources.find(x=>x.slot===slot);
  if(!entry)throw Error('请重新选择电脑磁盘');
  if(!browsers.has(slot))browsers.set(slot,browser(entry.root));
  return browsers.get(slot);
 }
 async function projects(){
  const rows=await pages(rpc,'project/list',{limit:100});
  return reconcile(rows.map(p=>({id:p.id,name:p.name,createdAt:p.createdAt,paths:p.roots.map(r=>r.path),time:p.recencyAt||0})).filter(p=>p.paths.length),desktopProjects());
 }
 async function catalog(){
  const [ps,ts]=await Promise.all([projects(),pages(rpc,'thread/list',{limit:100,currentAccountOnly:true,archived:false})]);
  const desktop=desktopProjects();
  for(const p of ps){
   const local=desktop?.find(x=>x.rootPaths.some(r=>p.paths.some(t=>same(t,r))));
   p.desktopPaths=desktop?p.paths.filter(t=>desktop.some(x=>x.rootPaths.some(r=>same(t,r)))):null;
   p.desktop=desktop?!!local:null;
   p.desktopName=local?.name;
   if(local&&desktop.filter(x=>x.rootPaths.some(r=>p.paths.some(t=>same(t,r)))).length===1){
    p.sidebarIndex=local.sidebarIndex;
    if(local.name)p.name=local.name;
   }
  }
  const distinct=uniqueThreads(ts);
  register(distinct);
  const threads=group(distinct,ps);
  const times=new Map();
  for(const t of threads)if(!times.has(t.project))times.set(t.project,t.time);
  ps.sort((a,b)=>(times.get(b.id)||b.time)-(times.get(a.id)||a.time));
  return {projects:ps,threads,sources,device:hostname()};
 }
 async function project(id,cwd){
  const p=(await projects()).find(p=>p.id===id);
  if(!p||!p.paths.some(r=>same(r,cwd)))throw Error('项目路径已变化，请刷新');
  if(!statSync(cwd).isDirectory()||!same(realpathSync.native(cwd),cwd))throw Error('电脑目录已变化');
  return p;
 }
 function list({slot,id,offset,query}){
  try{
   return dir(slot).list(id||undefined,{offset,query});
  }catch(e){throw e.code?Error(feedback(e)):e}
 }
 async function change({action,id,slot,name,expected,nonce,projectId}){
  if(lock)throw Error('项目操作进行中，请稍候');
  lock=true;
  let created=false,target;
  try{
   if(action==='desktop'){
    const p=await project(projectId,expected);
    await openDesktop(expected);
    return {project:p,requested:true};
   }
   if(action==='rename'){
    const p=await project(projectId,expected);
    if(!name?.trim()||name.length>100||/[\r\n]/.test(name))throw Error('请输入有效的项目显示名');
    await rpc('project/update',{projectId:p.id,name:name.trim()});
    const updated=await project(p.id,expected);
    if(updated.name!==name.trim())throw Error('项目改名尚未确认，请刷新');
    return {project:updated};
   }
   if(!id||!['create','open'].includes(action))throw Error('请选择目录');
   const b=dir(slot);
   target=b.preview(id,action==='create'?name:undefined).path;
   if(target!==expected||target===path.parse(target).root)throw Error('请确认目标文件夹，不能将整个磁盘作为项目');
   if(action==='create'){mkdirSync(target,{recursive:false});created=true}
   const check=()=>{if(!same(realpathSync.native(target),target)||!statSync(target).isDirectory())throw Error('目标目录已改变')};
   check();
   const ps=(await projects()).filter(p=>p.paths.some(r=>same(r,target)));
   if(ps.length>1)throw Error('此目录关联多个项目，请从项目列表选择');
   check();
   let selected=ps[0];
   if(!selected){
    const r=await rpc('project/create',{name:path.basename(target),roots:[{path:target}],idempotencyKey:nonce});
    selected=await project(r.project.id,target);
   }
   check();
   const registered=!!desktopProjects()?.some(x=>x.rootPaths.some(r=>same(r,target)));
   let requested=false;
   if(!registered)try{await openDesktop(target);requested=true}catch{}
   return {project:selected,created,existing:!!ps.length,requested,registered};
  }catch(e){
   if(created)throw Error('电脑已创建 '+target+'，项目登记待确认，请用“打开文件夹”重试');
   throw e.code?Error(feedback(e)):e;
  }finally{lock=false}
 }
 return {list,change,catalog,project};
}
