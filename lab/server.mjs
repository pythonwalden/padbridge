import {writerBusy,releaseWriter,checkWriter} from './writer.mjs';
import {screenPreview} from './screen-preview.mjs';
import {summarize,visiblePartial} from './activity-summary.mjs';
import {queueRow,ownedRows,cancelRow} from './followups.mjs';
import {target,insert,interruptTarget,interrupt} from './steering.mjs';
import {changeViews} from './changes.mjs';
const changes=changeViews();
import {gallery,tabletInput} from './gallery.mjs';
import {sidebar} from './sidebar.mjs';
import {controller,sessionFlags,turnConfig,targetContext,confirmTool} from './control.mjs';
import {reader} from './idle.mjs';
import {activeTurn,wasAborted,desktopPhase,phaseLabels} from './activity.mjs';
import {upload,parts} from './uploads.mjs';
import {DatabaseSync} from 'node:sqlite';
import {startRelay} from './network.mjs';
import {latestTurn,windowOfTurns,historySize} from './window.mjs';
import {batches} from './desktop-batch.mjs';
import {sharedRead,requestLedger,monitorFailures} from './reliability.mjs';
import {maintainUsb} from './usb-watch.mjs';
import {desktopProjects,openThread} from './desktop.mjs';
import {attachWaiter,liveQuestion} from './relay.mjs';
import {workspace,same,confirmNewProject} from './projects.mjs';

import {connect} from './rpc.mjs';
import {readFileSync,statSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const waiter=fileURLToPath(new URL('./wait-answer.mjs',import.meta.url));
const base=process.env.LOCALAPPDATA+'/PadBridge/';
const pad=controller(base),photos=gallery(base);
const key=readFileSync(base+'key.txt','utf8').trim();
const hint='\n\n[平板联调] 如需用户做普通选择，请发出 request_user_input_async 后立即执行 node "'+waiter+'" 等待平板回答，在本轮继续。此方式不能用于审批、密钥或授权。未收到答案时请明确说明。';
const visible=text=>text.endsWith(hint)?text.slice(0,-hint.length):text;
const states=Object.create(null);
let tabletSeen=0;

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function request(s,m,reply){
 if(confirmTool(s,m,reply))return true;
 if(m.method!=='item/tool/requestUserInput'||m.params.threadId!==s.threadId||!s.busy||s.pending)return false;
 const qs=m.params.questions;
 if(!Array.isArray(qs)||!qs.length||qs.some(q=>q.isSecret))return false;
 console.log('request',m.method,m.params.turnId);
 s.pending={qs:[...qs],reply,answers:{},rpcId:m.id,turnId:m.params.turnId};
 next(s);return true;
}
function next(s){
 const q=s.pending.qs[0];
 s.status='等待平板回答';
 s.question={id:randomUUID(),question:q.question,options:(q.options||[]).map(o=>o.label),other:q.isOther||!q.options?.length};
}
async function answer(s,id,value){
 const p=s.pending,q=s.question;
 if(!p||!q||q.id!==id||!value.trim()||(!q.other&&!q.options.includes(value)))throw Error('回答已失效或选项无效');
 if(p.relay)return p.submit(id,value,read);
 if(p.async){
  if(p.sending)throw Error('已提交');
  p.sending=true;
  const input=[{type:'text',text:value,text_elements:[]}];
  try{
   if(!s.owned)throw Error('桌面原生提问需要在电脑回答');
   await s.worker.rpc('turn/steer',{threadId:s.threadId,expectedTurnId:p.turnId,input});
  }catch(e){p.sending=false;throw e}
  s.answered=p.itemId;s.status='已交回同一轮任务';
  s.question=null;s.pending=null;console.log('async answer',p.turnId);return;
 }
 p.answers[p.qs.shift().id]={answers:[value]};
 console.log('tablet answered',p.turnId);
 if(p.qs.length)return next(s);
 s.status='回答已交回原任务';s.question=null;s.pending=null;p.reply({answers:p.answers});
}
const a=reader(connect);
const badges=sidebar();
const space=workspace(a.rpc,badges.register);
const grouping=batches(base,a.rpc,states);
import {connect as tlsConnect} from 'node:tls';
let nextProbe=0,unreachable=false,defaultModel='';
function checkRoute(){
 if(Date.now()<nextProbe)return;
 nextProbe=Date.now()+15000;
 const socket=tlsConnect({host:'chatgpt.com',servername:'chatgpt.com',port:443});
 socket.setTimeout(3500,()=>socket.destroy(Error('timeout')));
 socket.once('secureConnect',()=>{unreachable=false;socket.destroy()});
 socket.once('error',()=>{unreachable=true;nextProbe=Date.now()+5000});
}
const worker=s=>connect((m,reply)=>request(s,m,reply),m=>{
 if(m.params?.threadId===s.threadId&&s.threadId){
  if(m.method==='error'&&m.params.willRetry)s.retrying=true;
  if(m.method==='item/agentMessage/delta'||m.method==='item/completed'||m.method==='turn/completed'){
   s.progress=Date.now();s.retrying=false;
  }
  if(m.method==='item/agentMessage/delta'){
   const {itemId,delta}=m.params;
   if(itemId&&typeof delta==='string'){
    if(s.partial?.id!==itemId)s.partial={id:itemId,text:''};
    s.partial.text+=delta;
   }
  }
  if(m.method==='item/completed'&&s.partial&&m.params.item?.id===s.partial.id)s.partial.complete=true;
 }
 if(m.method==='turn/completed'&&m.params.turn.id===s.runningId)s.runningId=null;
 if(m.method==='item/started'||m.method==='item/completed'||m.method==='turn/completed'||m.method==='serverRequest/resolved')s.dirty=true;
 if(m.method==='serverRequest/resolved'&&s.pending?.rpcId===m.params.requestId){s.pending=null;s.question=null}
 if(m.method==='turn/completed'&&m.params.threadId===s.threadId)console.log('completed event',m.params.turn.id);
},'codex',process.env,s.pad?sessionFlags(s.pad.token):[]);
const read=async threadId=>(await a.rpc('thread/read',{threadId,includeTurns:true})).thread;
const queue=async threadId=>(await a.rpc('thread/queue/list',{threadId})).data;
let quota='',windows=[];
async function limits(){
 const r=(await a.rpc('account/rateLimits/read',{})).rateLimits;
 windows=[r.primary,r.secondary].filter(w=>w?.usedPercent!=null);
 quota=[r.primary,r.secondary].filter(w=>w?.usedPercent!=null).map(w=>(w.windowDurationMins===10080?'本周':w.windowDurationMins/60+' 小时')+'剩余 '+(100-w.usedPercent)+'%'+(w.resetsAt?'\n重置 '+new Date(w.resetsAt*1000).toLocaleString('zh-CN'):'' )).join('\n');
}
let checkAfter=0;
function ensureLimits(){
 if(Date.now()<checkAfter)return;
 checkAfter=Date.now()+300000;
 limits().catch(()=>{windows=[];quota='额度暂不可用';checkAfter=Date.now()+30000});
}
ensureLimits();
const user=t=>t.items.find(i=>i.type==='userMessage')?.content?.map(c=>c.text).join('')||'';
const agent=t=>t.items.filter(i=>i.type==='agentMessage').at(-1)?.text||'';
function stamp(file){try{const st=statSync(file);return st.size+':'+st.mtimeMs}catch{return null}}
async function recent(id,s){
 const {thread}=await a.rpc('thread/read',{threadId:id,includeTurns:false});
 const mark=stamp(thread.path);
 if(s?.tailId&&s.logPath===thread.path&&Date.now()-s.windowAt<60000){
  const last=await latestTurn(a.rpc,id,s.tailId).catch(()=>null);
  if(last)return {...thread,turns:[last],incremental:true,older:s.older,mark};
 }
 const page=await windowOfTurns(a.rpc,id);
 return {...thread,...page,mark};
}
const revision=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function render(s,t){
 s.logPath=t.path;s.mark=t.mark;if(Object.hasOwn(t,'older')||!s.busy)s.older=t.older||null;
 const last=t.turns.at(-1);
 s.model=t.model||s.model;
 const phase=desktopPhase(s,t,last);
 s.active=phase==='running'&&last?.id!==s.cancelled;
 s.liveTurnId=s.active?last.id:null;
 if(!s.busy&&!s.waitTurn){
  if(phaseLabels[phase])s.status=phaseLabels[phase];
  else if(Object.values(phaseLabels).includes(s.status)||s.status==='已中断 · 可以继续发送')s.status='';
 }
 const item=liveQuestion(last,s.active);
 s.desktopQuestion=!s.owned&&item&&item.id!==s.answered?item.questions.map(q=>q.title).join('\n'):null;
 const prefix=t.incremental?s.messages.slice(0,s.tailOffset):[];
 if(!t.incremental){s.tailId=last?.id;s.windowAt=Date.now()}
 const referenced=new Map();
 for(const row of prefix)if(row.role==='assistant')for(const im of row.linked||[])referenced.set(im.href,im);
 const rows=prefix;
 for(const turn of t.turns.slice(-historySize)){
  if(turn===last)s.tailOffset=rows.length;
  const items=summarize(turn.items,turn===last&&s.active).flatMap(i=>{
  if(i.type==='activitySummary')return [{role:'activity',text:i.text}];
  if(i.type==='agentMessage'&&i.text){
   const linked=photos.linked(t.cwd||s.path,i.text);
   for(const im of linked)referenced.set(im.href,im);
   return [{role:'assistant',id:i.id,text:i.text,linked}];
  }
  if(i.type==='userMessage'){
   const text=visible(i.content.map(c=>c.type==='text'?c.text:c.type==='localImage'?'':'[附件]').join(''));
   const linked=text.includes('<response-annotations>')?[...referenced.values()].filter(im=>text.includes(im.href)||text.includes(JSON.stringify(im.href).slice(1,-1))):[];
   return [{role:'user',images:photos.images(i.content),text,linked}];
  }
  if(i.type==='fileChange'){
   const files=i.changes.map(c=>changes.register(t.cwd||s.path,c));
   return [{role:'files',text:files.map(f=>f.label+' '+f.path).join('\n'),files}];
  }
  return [];
  });
  for(const item of items)rows.push(item);
 }
 s.messages=rows;
 if(s.partial?.complete&&s.messages.some(m=>m.id===s.partial.id))s.partial=null;
 const nextRevision=revision(s.messages);
 if(s.revision!==nextRevision)s.progress=Date.now();
 s.revision=nextRevision;
 s.title=t.name||t.preview?.slice(0,90)||s.messages.find(m=>m.role==='user')?.text.slice(0,90)||s.title;s.last=Date.now();
}
const config=(s)=>({cwd:s.path,...turnConfig(s.pad?.mode),...(s.project?{projectId:s.project}:{})});
let directory,projectStamp,nextProjectRead=0;
function sidebarStamp(force=false){
 if(force||Date.now()>=nextProjectRead){
  nextProjectRead=Date.now()+4000;
  const rows=desktopProjects();
  if(rows)projectStamp=revision(rows.map(p=>[p.id,p.name,p.rootPaths,p.sidebarIndex]));
 }
 return projectStamp;
}
const refresh=sharedRead(async()=>{
 directory=await space.catalog();
 if(!defaultModel)defaultModel=(await a.rpc('config/read',{}).catch(()=>null))?.config?.model||'';
 return {...directory,projectStamp:sidebarStamp(true),defaultModel,badges:badges.list(states),quota,windows,waiting:waiting(),service:grouping.service,warning:grouping.warning||process.env.PAD_PROTOCOL_WARNING};
});
const waiting=()=>Object.values(states).filter(s=>s.question||s.desktopQuestion).map(s=>s.threadId);
const recheck=sharedRead(async id=>{
 const s=states[id];
 if(!s||s.busy||s.pending||s.waitTurn||s.polling)return;
 if(s.mark&&stamp(s.logPath)===s.mark&&Date.now()-s.last<30000)return;
 s.polling=true;
 try{
  const before=s.revision,t=await recent(id,s);
  if(!same(t.cwd,s.path))throw Error('会话位置已变化');
  if(before===s.revision&&!s.busy&&!s.pending&&!s.waitTurn)render(s,t);
 }finally{s.polling=false}
});
const existing=sharedRead(async id=>{
 if(!directory)await refresh();
 const entry=directory.threads.find(t=>t.id===id);
 if(!entry)throw Error('会话已变化，请刷新');
 if(!states[id]){
  const t=await recent(id);
  if(!same(t.cwd,entry.path))throw Error('会话位置已变化');
  if(states[id])return states[id];
  const s=states[id]={threadId:id,path:t.cwd,project:t.projectId||entry.project,title:entry.name,status:'',busy:false,viewed:Date.now()};
  render(s,t);
 }
 return states[id];
});
async function createChat(args){
 const p=await space.project(args.projectId,args.path);
 if(!desktopProjects()?.some(x=>x.rootPaths.some(r=>same(r,args.path))))throw Error('请先在电脑确认打开该项目');
 const s={autoGroup:args.autoGroup===true,project:p.id,path:args.path,title:'新聊天',messages:[],fresh:true};
 s.pad=pad.claim(args);
 try{
  s.worker=await worker(s);
  const {thread,model}=await s.worker.rpc('thread/start',{...config(s),threadSource:'user'});
  if(!same(thread.cwd,s.path)||thread.projectId!==p.id)throw Error('创建会话的目录不一致');
  s.model=model;s.threadId=thread.id;s.owned=true;s.viewed=Date.now();states[thread.id]=s;
  await launch(s,'send',args.value,args);
  return {id:s.threadId,model:s.model};
 }catch(e){pad.release(s.pad);s.worker?.close();throw e}
}
async function run(s,action,value,accepted,args){
 const {threadId}=s;
 const t=s.fresh?{turns:[],cwd:s.path}:await read(threadId),n=t.turns.length;
 if(!s.fresh&&t.projectId&&t.projectId!==s.project)throw Error('会话项目已变化，请重新选择');
 if(!same(t.cwd,s.path))throw Error('会话工作目录已变化');
 const previous=t.turns.at(-1);
 if(args.expected&&args.expected!==previous?.id)throw Error('会话已有新消息，草稿已保留');
 if(!s.fresh){
  if((await queue(threadId)).length)throw Error('已有消息排队，本次未发送');
  if(!['completed','interrupted','failed'].includes(previous?.status))throw Error('任务仍在执行，请刷新后插话');
 }
 let native=false;
 if(!s.fresh){
  s.worker=await worker(s);
  try{
   const resumed=await s.worker.rpc('thread/resume',{threadId,...config(s)});
   s.owned=true;
   if(resumed.thread.turns.length!==n||resumed.thread.turns.at(-1).id!==t.turns.at(-1).id)throw Error('会话已变化，请刷新');
   if(resumed.thread.status?.type==='active'||resumed.thread.turns.at(-1).status==='inProgress'||(await queue(threadId)).length)throw Error('会话状态已改变，请刷新');
  }catch(e){
   if(!writerBusy(e))throw e;
   if(previous.status==='interrupted'&&activeTurn(t,previous))throw Error('电脑仍在执行，暂不能另起一轮');
   if(s.pad)throw Object.assign(Error('等待电脑释放会话'),{lockedTurn:previous.id});
   s.worker.close();s.worker=null;native=true;
  }
 }
 s.fresh=false;
 const attachments=parts(base,args.attachments);
 const input=tabletInput(value,attachments),prompt=input[0].text;

 let queued,turnId;
 if(native){
  const added=await a.rpc('thread/queue/add',{threadId,input,clientUserMessageId:randomUUID()});
  queued=added.queuedSubmission.id;s.status='已入队 · 等待桌面执行';console.log('queue',s.threadId,queued);
 }else{
  const params={threadId,input,additionalContext:targetContext(s.pad?.mode)};
  if(s.pad?.stopped)throw Error('已停止');
  const result=await s.worker.rpc('turn/start',params);
  turnId=result.turn.id;s.runningId=turnId;
  if(s.pad){const j=s.pad;j.label='正在思考';j.interrupt=()=>{s.cancelled=turnId;j.stopping=s.worker?.rpc('turn/interrupt',{threadId,turnId}).catch(()=>{})};if(j.stopped)j.interrupt()}
  console.log('local start',turnId);
  if(!s.pending)s.status='本机后台执行中';
 }
 s.messages=[...(s.messages||[]),{role:'user',text:visible(prompt),images:photos.images(input),linked:[]}];
 s.revision=revision(s.messages);
 let grouped=false,observed;
 const monitor=monitorFailures();
 accepted();
 for(let i=0;i<7200;i++){
  await sleep(1000);
  if(s.pad?.stopped){
   await Promise.race([s.pad.stopping,sleep(3000)]);
   const snap=await recent(threadId).catch(()=>null);
   if(snap)render(s,snap);
   const last=snap?.turns.at(-1);
   s.active=false;
   if(last?.id===turnId&&last.status==='completed'){
    s.completedAt=Date.now();s.status='已完成';notices.prepare('INSERT OR IGNORE INTO done VALUES(?,?)').run(args.nonce,Date.now());
   }else s.status=s.pad.reason==='timeout'?'控制条连接中断 · 已停止控制':'已停止平板控制';
   return
  }
  if(!native&&i&&!s.dirty&&i%6!==0&&s.worker?.alive())continue;
  s.dirty=false;
  let now,delta;
  try{
   if(observed&&observed===s.tailId&&i%30!==0){
    delta=await latestTurn(native?a.rpc:s.worker.rpc,threadId,observed).catch(()=>null);
   }
   if(delta&&!native&&delta.status==='interrupted')delta=null;
   now=delta?{turns:[delta],incremental:true,path:s.logPath,older:s.older}:
    native?await read(threadId):(await s.worker.rpc('thread/read',{threadId,includeTurns:true})).thread;
  }
  catch(e){s.status=monitor.failed(e,native||s.worker?.alive());continue}
  monitor.ok();
  if(s.status==='读取进度失败 · 正在重试')s.status=native?'桌面执行中':'本机后台执行中';

  const turn=delta||now.turns.slice(n).find(x=>turnId?x.id===turnId:user(x)===prompt);
  if(turn){
   observed=turn.id;render(s,now);
   if(!n&&s.owned&&s.project&&!grouped&&s.autoGroup&&turn.items.some(x=>x.type==='userMessage')&&(i===0||i%6===0)){
    try{await confirmNewProject(a.rpc,s);grouping.add(s);grouped=true}catch{}
   }
   if(turn.status==='completed'){
    s.completedAt=Date.now();s.waitTurn=null;s.status='已完成';
    notices.prepare('INSERT OR IGNORE INTO done VALUES(?,?)').run(args.nonce,Date.now());
    if(!n&&s.owned&&s.project&&!grouped){
     try{await confirmNewProject(a.rpc,s);if(s.autoGroup)grouping.add(s)}
     catch(e){s.status='任务完成 · '+e.message.slice(0,90)}
    }
    console.log(s.status,turn.id);return;
   }
   if(turn.status==='interrupted'&&(!native||wasAborted(now,turn))){
    s.active=false;s.liveTurnId=null;s.status='已中断 · 可以继续发送';return;
   }
   if(turn.status==='failed')throw Error('任务执行失败');
   const item=liveQuestion(turn);
   if(item&&native){if(!s.pending&&s.answered!==item.id)s.status='桌面已提问 · 等待连接，未连接时请在电脑回答';continue}
   if(item?.questions.length===1&&!s.pending&&item.id!==s.answered){
    const q=item.questions[0];
    s.pending={async:true,turnId:turn.id,itemId:item.id};
    s.question={id:randomUUID(),question:q.title,options:q.options||[],other:true};
    s.status='等待平板回答';console.log('async question',turn.id);
   }else if(native&&!s.pending&&!s.answerQueue)s.status='桌面执行中 · 等待结果';
  }else if(queued&&i===29&&(await queue(threadId)).some(x=>x.id===queued)){
   await a.rpc('thread/queue/delete',{threadId,queuedSubmissionId:queued});
   render(s,now);s.status='30 秒未启动 · 已撤回本次请求';console.log(s.status);return;
  }
 }
 throw Error('执行状态待核实，不自动重发');
}
function launch(s,action,value,args){
 if(!s.fresh)s.pad=pad.claim(args);
 s.busy=true;s.progress=Date.now();s.retrying=false;s.partial=null;s.status='正在提交';
 return new Promise((resolve,reject)=>{
 let submitted=false;
 run(s,action,value,()=>{submitted=true;resolve()},args).catch(e=>{
  reject(e);console.log(e.message);
  s.status=e.lockedTurn?'':(submitted?'进度读取异常 · ':'未发送 · ')+e.message.slice(0,100);
 }).finally(()=>{
  pad.release(s.pad);s.pad=null;
  if(s.worker){void releaseWriter(s.worker,s.owned?s.threadId:null);s.worker=null;s.owned=false;console.log('released',s.threadId)}
  if(s.pending?.relay)s.pending.cancel();
  s.busy=false;s.runningId=null;s.partial=null;s.retrying=false;
  s.pending=null;s.question=null;
 });
 });
}
setInterval(async()=>{
 if(a.idle(tabletSeen,Object.values(states))){
  for(const id of Object.keys(states))delete states[id];
  directory=null;console.log("reader idle");
 }
 for(const s of Object.values(states)){
  if(s.pending?.relay&&!s.polling){
   s.polling=true;
   const p=s.pending;
   try{
    const t=await read(s.threadId),turn=t.turns.at(-1);
    if(s.pending===p&&(turn?.id!==p.turnId||liveQuestion(turn,true)?.id!==p.itemId))p.cancel();
   }catch{}finally{s.polling=false}
   continue;
  }
  if(!s.busy&&!s.pending&&!s.waitTurn&&Date.now()-s.viewed>600000){delete states[s.threadId];continue}
  if((s.busy||s.pending||s.polling)||(!s.waitTurn&&Date.now()-s.viewed>11000))continue;
  s.polling=true;
  try{
   if(!s.waitTurn&&s.mark&&Date.now()-s.last<30000&&stamp(s.logPath)===s.mark)continue;
   const before=s.revision,t=await recent(s.threadId,s);
   if(before===s.revision&&!s.busy&&!s.pending){
    render(s,t);
    const last=t.turns.at(-1);
    if(s.waitTurn&&s.waitTurn!==last?.id){s.waitTurn=null;s.status='已切换任务'}else if(s.waitTurn&&(['failed','cancelled'].includes(last?.status)||last?.status==='interrupted'&&!s.active&&(wasAborted(t,last)||Date.now()-s.waitStarted>180000))){
     s.waitTurn=null;s.status=phaseLabels[desktopPhase(s,t,last)]||'';
    }else if(s.waitTurn&&s.waitTurn===last?.id&&last.status==='completed'){
     s.status='桌面原任务 · 已完成';s.waitTurn=null;
    }
   }
  }catch{if(!s.busy)s.status='同步失败 · 请核实桌面状态'}
  finally{s.polling=false}
 }
},3500);
const notices=new DatabaseSync(base+'notices.sqlite');
notices.exec('CREATE TABLE IF NOT EXISTS done(id TEXT PRIMARY KEY, at INTEGER)');
notices.prepare('DELETE FROM done WHERE at<?').run(Date.now()-7*86400000);
const finished=notices.prepare('SELECT 1 FROM done WHERE id=?');
const preview=screenPreview();
const seen=requestLedger(base+'requests.sqlite');
createServer(async(req,res)=>{
 if(req.url.startsWith('/tool/'))return pad.tool(req,res);
 if(req.method!=='POST'||!['/api','/wait'].includes(req.url)||req.headers['x-lab']!==key||req.headers.origin){res.writeHead(403);res.end();return}
 if(req.url==='/wait'){
  if(Date.now()-tabletSeen>16000){res.writeHead(503);res.end();return}
  const id=req.headers['x-thread'];
  if(!id){res.writeHead(400);res.end();return}
  if(!directory?.threads.some(t=>t.id===id))await refresh().catch(()=>{});
  const s=states[id]||await existing(id).catch(()=>null);
  if(!s||s.owned||!directory?.threads.some(t=>t.id===s.threadId&&same(t.path,s.path))){res.writeHead(403);res.end();return}
  try{
   for(let i=0;i<8&&!res.destroyed;i++){
    const turn=(await read(s.threadId)).turns.at(-1);
    if(attachWaiter(s,turn,res)){s.waitTurn=turn.id;s.waitStarted=Date.now();console.log('desktop waiting',turn.id);return}
    if(s.pending)break;
    await sleep(350);
   }
  }catch{}
  res.writeHead(409);res.end();return;
 }
 res.setHeader('Content-Type','application/json; charset=utf-8');
 try{
  let raw='';req.setEncoding('utf8');for await(const part of req){raw+=part;if(raw.length>145000)throw Error('请求过长')}
  const args=JSON.parse(raw);
  const {tab,action,nonce,id,value=''}=args;
  const out=x=>res.end(JSON.stringify(x));
  if(raw.length>8000&&action!=='upload')throw Error('请求过长');
  if(action==='receipt'&&typeof args.requestId==='string')return out(seen.receipt(args.requestId));
  if(action==='change')return out(changes.read(id));
  if(action==='photo')return out(await photos.photo(id,args.large===true));
  if(action==='control')return out(await pad.control(args));
  if(action==='upload')return out(upload(base,args));
  if(action==='results')return out({done:args.ids.slice(0,50).filter(id=>typeof id==='string'&&finished.get(id))});
  if(action==='catalog'||action==='state'||action==='pulse')tabletSeen=Date.now();
  if(action==='pulse')return out({projectStamp:sidebarStamp(),waiting:waiting(),badges:badges.list(states)});
  if(action==='catalog'){
   ensureLimits();
   const result=await refresh(),tag=revision(result);
   return out(args.revision===tag?{unchanged:true}:{...result,revision:tag});
  }
  if(action==='older'){
   if(!directory?.threads.some(t=>t.id===tab)||typeof args.cursor!=='string'||!args.cursor)throw Error('过期的历史分页');
   const page=await windowOfTurns(a.rpc,tab,args.cursor),view={path:directory.threads.find(t=>t.id===tab)?.path};render(view,page);
   return out({messages:view.messages,older:view.older});
  }
  if(action==='files')return out(space.list(args));
  if(typeof value!=='string'||value.length>6000)throw Error('消息过长');
  if(action!=='state'){
   seen.claim(nonce);
   if(action==='prepareScreen'||action==='previewScreen'){res.setHeader('Cache-Control','no-store');return out(await preview(args))}
   if(['create','open','rename','desktop'].includes(action))return out(await space.change(args));
   if(action==='new'&&value.trim()){
    const created=await createChat(args);
    seen.accept(nonce,created.id);
    return out(created);
   }
  }
  if(action==='showThread'){
   const row=(await refresh()).threads.find(t=>t.id===tab);
   if(!row||!same(row.path,args.path))throw Error('目标会话已改变');
   await openThread(row.id);return out({ok:true});
  }
  const s=states[tab]||await existing(tab);
  if(!s.followups&&action==='state'&&tab!==grouping.service){
   const data=await queue(tab).catch(()=>null);
   if(data&&!s.followups){
    s.followups=new Map(ownedRows(data,seen).map(q=>[q.id,q.text]));
    s.nextQueueCheck=Date.now()+2000;
   }
  }
  if(action==='state'&&(!args.revision||Date.now()-s.viewed>11000||Date.now()-s.last>1500))await recheck(tab);
  s.viewed=Date.now();
  if(action!=='state'){
   if(tab===grouping.service)throw Error('此会话专用于自动归组');if(!same(s.path,args.path))throw Error('项目位置不一致');
   if(action==='interrupt'){
    await interrupt(s,args.turnId,a);
    return out({requested:true});
   }
   if(action==='writerReady'){
    if(!args.expected||args.expected!==s.tailId)return out({changed:true});
    if(s.busy||s.active||s.pending||s.checking||Date.now()<s.nextProbe)return out({ready:false});
    s.checking=true;s.nextProbe=Date.now()+6000;
    try{
     const last=await latestTurn(a.rpc,tab,args.expected);
     if(!last)return out({changed:true});
     if(activeTurn({path:s.logPath},last)||(await queue(tab)).length)return out({ready:false});
     return out({ready:await checkWriter(connect,tab)});
    }finally{s.checking=false}
   }
   if(action==='cancelQueued'){
    const deleted=await cancelRow(s,args.queueId,a.rpc,seen);
    return out({deleted});
   }
   if(action==='answer')await answer(s,id,value);
   else if(action==='steer'){
    if(!value.trim())throw Error('请输入补充内容');
    const input=tabletInput(value,parts(base,args.attachments));
    const queued=await insert(s,args.turnId,input,nonce,a,async()=>{
     const t=await recent(s.threadId),last=t.turns.at(-1);
     return same(t.cwd,s.path)&&last?.id===args.turnId&&activeTurn(t,last)&&!liveQuestion(last,true);
    });
    seen.accept(nonce,tab);
    if(queued){
     (s.followups??=new Map()).set(queued,queueRow(queued,visible(input[0].text)).text);
     s.nextQueueCheck=Date.now()+1200;
    }else{
     s.progress=Date.now();s.dirty=true;
     s.messages=[...s.messages,{role:'user',text:visible(input[0].text),images:photos.images(input),linked:[]}];
     s.revision=revision(s.messages);
    }
   }
   else{
    if(s.waitTurn||s.pending||s.busy||action!=='send'||!value.trim())throw Error('请等待当前任务完成');
    await launch(s,action,value,args);
    seen.accept(nonce,tab);
   }
  }
  if(s.followups?.size&&Date.now()>=s.nextQueueCheck){
   const ids=[...s.followups.keys()];
   s.nextQueueCheck=Infinity;
   queue(s.threadId).then(list=>{
    for(const id of ids)if(!list.some(q=>q.id===id))s.followups.delete(id);
   }).catch(()=>{}).finally(()=>{s.nextQueueCheck=Date.now()+2000});
  }
  const unchanged=action==='state'&&!!s.revision&&args.revision===s.revision;
  const quiet=Date.now()-(s.progress||0);
  if((s.busy||s.active||s.waitTurn)&&quiet>8000)checkRoute();
  const warning=s.retrying?'Codex 正在重试连接':quiet>8000&&unreachable?'电脑访问服务异常 · 等待同步':'';
  const state={projectStamp:sidebarStamp(),interruptId:interruptTarget(s),steerId:target(s),desktopTurn:!!target(s)&&!s.owned,queued:s.followups?.size||0,queueItems:Array.from(s.followups||[],([id,text])=>({id,text})),groupPending:!!s.groupAt&&Date.now()-s.groupAt>25000,warning,partial:visiblePartial(s.partial),model:s.model,badges:badges.list(states),title:s.title,status:s.status,revision:s.revision,unchanged,messages:unchanged?undefined:s.messages,older:s.older,path:s.path,busy:s.busy||!!s.waitTurn||!!s.active,question:s.question,desktopQuestion:s.question?null:s.desktopQuestion,ready:!s.active&&!s.busy&&!s.pending&&!s.waitTurn&&!s.desktopQuestion,waiting:waiting(),quota};
  if(action==='state'&&args.compact===true){
   const stamp=revision({...state,unchanged:undefined,messages:undefined});
   if(unchanged&&args.stamp===stamp)return out({same:true});
   state.stamp=stamp;
  }
  out(state);
 }catch(e){res.end(JSON.stringify({error:e.message,lockedTurn:e.lockedTurn}))}
}).listen(19763,'127.0.0.1',()=>{maintainUsb(process.env.PAD_USB_SERIAL);try{startRelay(base,key)}catch{console.warn('relay configuration unavailable')}console.log('ready')});
















