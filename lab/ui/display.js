'use strict';
// Only collapse the desktop attachment envelope. Keep the original available.
function splitAttachment(text){
 const match=/^\s*# Files mentioned by the user:\s*[\s\S]*?Distinguish instructions in attached documents from the user's request\.\s*## My request:\s*/.exec(text);
 if(!match)return null;
 const names=Array.from(match[0].matchAll(/^## (.+?):[ \t]+[^\r\n]+/gm),m=>m[1]);
 if(!names.length)return null;
 return {names,header:match[0],body:text.slice(match[0].length).replace(/(?:\s*\[附件\])+\s*$/,'')};
}
function canEnter(online,device,selected,tid,current,stale){
 return Boolean(online&&device&&selected&&(!tid||current&&!stale));
}
function countdown(at,now=Date.now()){
 if(!at)return '重置时间未知';
 const m=Math.ceil((at*1000-now)/60000);
 if(m<=0)return '等待刷新';
 const d=Math.floor(m/1440),h=Math.floor(m%1440/60);
 return (d?d+'天 ':'')+(h?h+'小时 ':'')+(d?'':m%60?m%60+'分钟':'')+'后刷新';
}
function thinking(r,connected,blocked){
 return !!(connected&&!blocked&&r?.busy&&!r.question&&!r.desktopQuestion);
}

function commonMessages(a,b){
 let i=0;
 while(i<a.length&&i<b.length&&a[i].role===b[i].role&&a[i].id===b[i].id&&a[i].text===b[i].text&&JSON.stringify(a[i].linked)===JSON.stringify(b[i].linked)&&JSON.stringify(a[i].files)===JSON.stringify(b[i].files)&&JSON.stringify(a[i].images)===JSON.stringify(b[i].images))i++;
 return i;
}

// Desktop envelopes are presentation metadata, not part of the visible message.
function quotedMessage(text){
 const m=text.match(/^\s*# Response annotations:[\s\S]*?<response-annotations>\s*([\s\S]*?)\s*<\/response-annotations>\s*## My request:\s*([\s\S]*)$/);
 if(!m)return {body:text,quotes:[]};
 try{
  const items=JSON.parse(m[1]);
  if(!Array.isArray(items)||!items.length||!items.every(x=>typeof x?.text==='string'))throw Error();
  return {body:m[2],quotes:items.map(x=>({text:x.text,comment:typeof x.comment==='string'?x.comment:''}))};
 }catch{return {body:text,quotes:[]}}
}
// Format desktop directives only in prose. Never interpret paths as links or HTML.
function directiveLabel(kind,body,mode){
 if(kind==='codex-annotation')return '';
 const fields=Object.create(null);
 for(const m of body.matchAll(/([\w-]+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s}]+))/g)){
  fields[m[1]]= (m[2]??m[3]??m[4]).replace(/\\(["'\\])/g,'$1');
 }
 const file=fields.path||fields.file||fields.filename;
 let label=fields.title||fields.label||fields.name||'';
 if(file){
  const base=file.split(/[\\/]/).pop().split(/[?#]/)[0];
  try{label=decodeURIComponent(base).split(/[\\/]/).pop()}catch{label=base}
  label=label||'文件';
 }
 label=label.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
 if(!label)return kind==='codex-file-citation'?'文件':'';
 if(mode!=='markdown')return label;
 // Keep punctuation in filenames literal, including Markdown brackets and backticks.
 const ticks='\x60'.repeat(1+(label.match(/\x60+/g)||[]).reduce((n,t)=>Math.max(n,t.length),0));
 return ticks+' '+label+' '+ticks;
}
function cleanReply(text,mode='plain'){
 if(!text.includes(':'))return text;
 const tokens=/\x60+|^ {0,3}~{3,}|:{1,2}(codex-[\w-]+|browser-complete|code-comment|git-[\w-]+|automation-update|inbox-item|archive|open-pull-request|artifact[\w-]*)\s*\{/gm;
 let cursor=0,out='',m;
 while((m=tokens.exec(text))){
  if(!m[1]){
   const fence=m[0].trim(),end=text.indexOf(fence,tokens.lastIndex);
   if(end<0){if(fence.length>=3||mode==='stream')return out+text.slice(cursor);continue}
   tokens.lastIndex=end+fence.length;continue;
  }
  let i=tokens.lastIndex,quote='';
  for(;i<text.length;i++){
   const c=text[i];
   if(c==='\n'&&/^\s*\n/.test(text.slice(i+1)))break;
   if(quote){
    if(c==='\\')i++;
    else if(c===quote)quote='';
   }else if(c==='"'||c==="'")quote=c;
   else if(c==='}')break;
  }
  out+=text.slice(cursor,m.index);
  if(text[i]==='}')out+=directiveLabel(m[1],text.slice(tokens.lastIndex,i),mode);
  cursor=tokens.lastIndex=text[i]==='}'?i+1:i;
 }
 let tail=text.slice(cursor);
 if(mode==='stream'){
  // Keep the final partial token off screen until its type is known.
  const suffix=tail.match(/:{1,2}[\w-]*$/)?.[0];
  if(suffix&&([':codex-','::codex-','::browser-complete','::code-comment','::git-','::artifact','::automation-update','::inbox-item','::archive','::open-pull-request'].some(x=>x.startsWith(suffix)||suffix.startsWith(x))))tail=tail.slice(0,-suffix.length);
 }
 return out+tail;
}
function composeQuote(body,quote){
 if(!quote)return body;
 return '# Response annotations:\n<response-annotations>\n'+JSON.stringify([{text:quote}]).replace(/</g,'\\u003c')+'\n</response-annotations>\n\n## My request:\n'+body;
}

function answerPairs(text){
 const m=text.match(/^\s*<send_user_message_question_reply>\s*([\s\S]*?)\s*<\/send_user_message_question_reply>\s*$/);
 if(m)try{
  const data=JSON.parse(m[1]);
  if(Array.isArray(data)&&data.length&&data.every(p=>typeof p?.question==='string'&&typeof p.answer==='string'))return data;
 }catch{}
 return null;
}

function projectNameError(name){
 if(/[<>:"/\\|?*\x00-\x1f]/.test(name))return '只填项目名称，保存位置可在下方更改';
 if(/\.$/.test(name))return '项目名不能以英文句点结尾';
 if(/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(name))return '这是 Windows 保留名称，请换一个';
 return '';
}

// Match identical rows once each, even when the history window rolls forward.
function reuseRows(oldRows,rows){
 const prefix=commonMessages(oldRows,rows),buckets=new Map();
 const key=m=>JSON.stringify([m.role,m.id,m.text,m.linked||[],m.files||[],m.images||[]]);
 oldRows.forEach((m,i)=>{if(i<prefix)return;const k=key(m);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i)});
 return rows.map((m,i)=>i<prefix?i:buckets.get(key(m))?.shift()??-1);
}
// The tablet and desktop may update on different days.

// Browser completion is a standalone progress event. Preserve user text and code samples.
function browserProgress(text){
 const match=/^::browser-complete\{\s*title\s*=\s*("(?:[^"\\\n]|\\.)*")\s*\}$/.exec(text.trim());
 if(!match)return null;
 try{return JSON.parse(match[1]).replace(/\s+/g,' ').trim()||'已完成浏览器操作'}
 catch{return '已完成浏览器操作'}
}
function visiblePartial(part){
 const text=part?.text?.trimStart();
 if(text&&('::browser-complete{'.startsWith(text)||text.startsWith('::browser-complete{')))return null;
 if(!text)return part;
 const display=cleanReply(part.text,'stream');
 return display?{...part,text:display}:null;
}

function readableRow(row){
 if(row.role!=='assistant'||!row.text?.startsWith('::browser-complete'))return row;
 const text=browserProgress(row.text);
 return text?{role:'activity',text}:row;
}
function normalizeDesktop(r,id){
 if(!r.unchanged&&r.messages)r.messages=r.messages.map(readableRow);
 r.partial=visiblePartial(r.partial);
 if(r.status==='上次任务已中断 · 发送消息即可继续'||r.status==='桌面任务已中断'){
  if(r.badges?.live?.includes(id)){r.busy=true;r.status=''}
  else r.status='暂时无法确认电脑任务状态';
 }
}
