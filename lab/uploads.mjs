import {join} from 'node:path';
import {mkdirSync,statSync,appendFileSync,renameSync,existsSync} from 'node:fs';
function file(base,{id,name,size}){
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||typeof name!=='string'||!name.length||name.length>128||/[\\/:*?"<>|\x00-\x1f]/.test(name)||/[. ]$/.test(name)||!Number.isSafeInteger(size)||size<1||size>20*1024*1024)throw Error('附件名称或大小不支持');
 const dir=join(base,'uploads',id),path=join(dir,'pad-'+name);
 return {dir,path,part:join(dir,'partial')};
}
export function upload(base,args){
 const {dir,path,part}=file(base,args);
 const {offset,data,size}=args;
 if(typeof data!=='string'||!data.length||data.length>131072||!Number.isSafeInteger(offset)||offset<0)throw Error('附件分块无效');
 const bytes=Buffer.from(data,'base64');
 if(!bytes.length||bytes.toString('base64')!==data||offset+bytes.length>size)throw Error('附件数据异常');
 mkdirSync(dir,{recursive:true});
 if(existsSync(path)){
  if(statSync(path).size!==size)throw Error('附件大小不一致');
  return {next:size};
 }
 const n=statSync(part,{throwIfNoEntry:false})?.size||0;
 if(n!==offset)return {next:n};
 appendFileSync(part,bytes);
 const next=n+bytes.length;
 if(next===size)renameSync(part,path);
 return {next};
}
export function parts(base,items=[]){
 if(!Array.isArray(items)||items.length>5)throw Error('一次最多 5 个附件');
 return items.map(item=>{
  const {path}=file(base,item);
  if(statSync(path,{throwIfNoEntry:false})?.size!==item.size)throw Error('附件未传完，请重试');
  return {path,image:/\.(png|jpeg|jpg|webp)$/i.test(item.name)};
 });
}
