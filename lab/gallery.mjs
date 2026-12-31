import {createRequire} from 'node:module';
import {basename,extname,join,resolve,relative,isAbsolute} from 'node:path';
import {realpathSync,statSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.url);
const marked=require('./ui/vendor/marked.js');
export function tabletInput(value,files){
 const docs=files.filter(f=>!f.image);
 const text=value+(docs.length?'\n\n[平板附件 · 电脑路径]\n'+docs.map(f=>f.path).join('\n'):'');
 return [{type:'text',text,text_elements:[]},...files.filter(f=>f.image).map(f=>({type:'localImage',path:f.path}))];
}
export function gallery(base){
 const entries=new Map(),files=new Map();
 let sharp;
 function register(path){
  if(!path||!/\.(jpe?g|png|webp|gif)$/i.test(path)||!isAbsolute(path)||path.startsWith('\\\\')||path.startsWith('//'))return;
  const name=basename(path);
  const full=resolve(path);
  if(!entries.has(full)){
   const id=randomUUID();entries.set(full,id);files.set(id,full);
   if(entries.size>1600){const old=entries.keys().next().value;files.delete(entries.get(old));entries.delete(old)}
  }
  return {id:entries.get(full),name};
 }
 function images(content){
  const list=[];
  for(const c of content){
   if(c.type==='localImage')list.push(register(c.path));
   if(c.type==='text'&&c.text.includes('[平板附件 · 电脑路径]')){
    for(const p of c.text.split('[平板附件 · 电脑路径]').at(-1).trim().split(/\r?\n/)){
     const rel=relative(join(base,'uploads'),p);
     if(/^[a-f0-9-]{36}[\\/]pad-[^\\/:]+$/.test(rel))list.push(register(p));
    }
   }
  }
  return Array.from(new Map(list.filter(Boolean).map(x=>[x.id,x])).values());
 }
 function linked(cwd,text){
  if(!cwd||!text.includes('['))return [];
  const list=[];
  try{
   marked.walkTokens(marked.lexer(text),token=>{
    if((token.type!=='image'&&token.type!=='link')||list.length>=24)return;
    try{
     const href=token.href,p=decodeURIComponent(href).replace(/^\/(?=[a-z]:[\\/])/i,'');
     if(!p||/^[\\/]{2}|[\x00-\x1f]/.test(p)||p.replace(/^[a-z]:[\\/]/i,'').includes(':'))return;
     const file=resolve(cwd,p),rel=relative(cwd,file);
     const shot=relative(join(base,'flowcheck'),file);
     const trustedShot=!!shot&&shot===basename(file)&&isAbsolute(p);
     if(!trustedShot&&(!rel||isAbsolute(rel)||/^\.\.([\\/]|$)/.test(rel)))return;
     const image=register(file);
     if(image)list.push({...image,href,alt:token.text,raw:token.raw});
    }catch{}
   });
  }catch{}
  return list;
 }
 async function photo(id,large){
  const path=files.get(id);if(!path)throw Error('图片已过期，请重新打开会话');
  try{
   if(realpathSync(path).toLowerCase()!==path.toLowerCase()||statSync(path).size>30*1024*1024)throw Error();
   sharp??=require('sharp');
   sharp.cache(false);sharp.concurrency(1);
   const side=large?2880:720;
   const data=await sharp(path,{limitInputPixels:60000000}).rotate().resize(side,side,{fit:'inside',withoutEnlargement:true}).webp({quality:large?91:80}).toBuffer();
   return {src:'data:image/webp;base64,'+data.toString('base64')};
  }catch{throw Error('原图已移动、过大或无法读取')}
 }
 return {images,photo,linked};
}
