// Turn items stay on the PC. Only the labels and counts are sent for activity rows.
export function summarize(items,live=false){
 const out=[],seen=new Set();
 let counts=new Map(),row=null;
 const add=(label,n=1)=>{
  if(!n)return;
  if(!row){row={type:'activitySummary',text:''};out.push(row)}
  counts.set(label,(counts.get(label)||0)+n);
 };
 function flush(){
  if(!row)return;
  row.text=[...counts].map(([label,n])=>label.replace('#',String(n))).join(' · ');
  counts.clear();row=null;
 }
 for(const i of items){
  if(i.type==='agentMessage'&&i.text){
   const title=browserProgress(i.text);
   if(title){flush();out.push({type:'activitySummary',text:title});continue}
  }
  if(i.type==='userMessage'||(i.type==='agentMessage'&&i.text)){flush();out.push(i);continue}
  if(i.type==='fileChange'){out.push(i);continue}
  if(i.id&&seen.has(i.id))continue;
  if(i.id)seen.add(i.id);
  const running=i.status==='inProgress';
  if(i.status==='declined'||i.status==='cancelled')continue;
  if(i.type==='commandExecution'){
   if(i.source==='unifiedExecStdin')continue;
   if(!running||live)add(running?'正在执行 # 条命令':'已运行 # 条命令');
  }else if(i.type==='imageView'&&i.status!=='failed')add('已查看 # 张图片');
  else if(i.type==='webSearch')add('搜索 # 次');
  else if(['mcpToolCall','dynamicToolCall'].includes(i.type)&&(!running||live))
   add(running?'正在调用 # 次工具':'已调用 # 次工具');
 }
 flush();return out;
}

// Browser completion is a standalone progress event. Preserve user text and code samples.
export function browserProgress(text){
 const match=/^::browser-complete\{\s*title\s*=\s*("(?:[^"\\\n]|\\.)*")\s*\}$/.exec(text.trim());
 if(!match)return null;
 try{return JSON.parse(match[1]).replace(/\s+/g,' ').trim()||'已完成浏览器操作'}
 catch{return '已完成浏览器操作'}
}
export function visiblePartial(part){
 const text=part?.text?.trimStart();
 if(text&&('::browser-complete{'.startsWith(text)||text.startsWith('::browser-complete{')))return null;
 return part;
}
