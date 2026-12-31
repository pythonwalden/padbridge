import {realpathSync,statSync,readdirSync,lstatSync} from 'node:fs';
import {relative,isAbsolute,join,dirname,basename,sep} from 'node:path';
import {hostname} from 'node:os';
import {randomUUID} from 'node:crypto';

export function feedback(error) {
  if(['EPERM','EACCES'].includes(error.code))return '电脑端没有访问权限，请选择其他目录';
  if(['ENOENT','ENOTDIR'].includes(error.code))return '电脑上的目录已移动或删除，请刷新上级目录';
  return '无法读取电脑目录，请检查连接和磁盘状态后刷新';
}
function check(ok,reason){if(!ok)throw new Error(reason)}
export function browser(root,device=hostname()){
  root=realpathSync.native(root);
  const ids=new Map(),seen=new Map();
  const folder=(path)=>{
    const s=statSync(path,{bigint:true});
    check(s.isDirectory(),'请选择文件夹');
    const prev=seen.get(path),record=ids.get(prev);
    if(record&&record.dev===s.dev&&record.ino===s.ino)return {id:prev,name:basename(path)||path,path};
    const id=randomUUID();
    seen.set(path,id);
    ids.set(id,{path,ino:s.ino,dev:s.dev});
    return {id,name:basename(path)||path,path};
  };
  const home=folder(root);
  function resolveId(id){
    const item=ids.get(id);
    check(item,'目录选择已失效，请重新选择');
    const path=realpathSync.native(item.path);
    const rel=relative(root,path);
    check(path===item.path && rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel),'位置已改变，请重新选择');
    const s=statSync(path,{bigint:true});
    check(s.isDirectory()&&item.dev===s.dev&&item.ino===s.ino,'文件夹已被替换，请刷新');
    return path;
  }
  function list(id=home.id,options){
    const path=resolveId(id);
    const folders=[];
    const query=String(options?.query||'').toLowerCase();
    const names=readdirSync(path,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&(!options||!d.name.startsWith('$')&&d.name.toLowerCase().includes(query)));
    const offset=options&&Number.isSafeInteger(options.offset)?Math.max(0,options.offset):0;
    if(options)names.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')||Number(a.name>b.name)-Number(a.name<b.name));
    const end=options?offset+80:names.length;
    for(const d of names.slice(offset,end)){
      const child=join(path,d.name);
      try{
        if(realpathSync.native(child)===child)folders.push(folder(child));
      }catch(e){folders.push({name:d.name,path:child,disabled:feedback(e)})}
    }
    return {device,path,id,parent:path===root?null:folder(dirname(path)),folders,total:names.length,next:end<names.length?end:null};
  }
  function preview(id,name){
    const parent=resolveId(id);
    if(name===undefined)return {device,action:'打开已有文件夹',path:parent};
    check(typeof name==='string'&&name.length<=255&&name.trim()&&!/[<>:"/\\|?*\x00-\x1f]/.test(name)&&!/[. ]$/.test(name)&&!/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(name),'请输入有效的 Windows 文件夹名');
    const path=join(parent,name);
    check(!lstatSync(path,{throwIfNoEntry:false}),'电脑上已有同名文件或目录，请更名或打开已有文件夹');
    return {device,action:'新建项目文件夹',path};
  }
  return {list,preview};
}
