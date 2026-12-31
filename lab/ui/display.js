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
function cleanReply(text){
 return text.split(/(\x60\x60\x60[\s\S]*?\x60\x60\x60)/).map((s,i)=>i%2?s:s.replace(/:codex-annotation\{index="\d+"(?:\s+id="[^"]*")?\}/g,'')).join('');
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
 return part;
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
