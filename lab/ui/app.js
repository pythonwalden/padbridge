'use strict';
const $=id=>document.getElementById(id);
const icons={quote:'M5 6h5v6H5zM10 12l-4 6M14 6h5v6h-5zM19 12l-4 6',monitor:'M4 4h16v12H4zM2 20h20M9 16v4M15 16v4',panel:'M3 4h18v16H3zM9 4v16',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M6 9l6 6 6-6',more:'M5 12h.5m6 0h.5m6 0h.5',pen:'M12 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-7M10 15l1-4 8-8 3 3-8 8z',folder:'M2 6a2 2 0 012-2h5l3 3h8a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2z',time:'M3 12a9 9 0 101-4M3 4v5h5M12 7v5l4 2',user:'M3 12a9 9 0 1018 0 9 9 0 10-18 0M9 10a3 3 0 106 0 3 3 0 10-6 0M6 18q6-7 12 0',copy:'M8 8h12v13H8zM5 16H3V3h12v2',plus:'M12 4v16M4 12h16',search:'M3 10a7 7 0 1014 0 7 7 0 10-14 0M15 15l6 6',filter:'M3 6h18M6 12h12M9 18h6',reload:'M20 11A8 8 0 104 15a8 8 0 0014 2M20 5v6h-6',bolt:'M14 2L5 14h6l-1 8 9-12h-6z',send:'M12 20V4M5 11l7-7 7 7',close:'M5 5l14 14M5 19L19 5'};
icons.palette='M12 3a9 9 0 1 0 0 18c3 0 1-4 3-5s6 1 6-5q-1-8-9-8M7 11h1M10 7h1M15 8h1M17 12h1';
icons.quote='M5 7H10V12H5V7M5 12Q5 16 9 17M14 7H19V12H14V7M14 12Q14 16 18 17';
icons.tablet='M6 3H18Q20 3 20 5V19Q20 21 18 21H6Q4 21 4 19V5Q4 3 6 3M10 18H14';
icons.both='M10 17H4Q2 17 2 15V5Q2 3 4 3H18V6M6 20H10M13 9H22V21H13ZM17 18H18';
icons.bell='M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3ZM10 20q2 2 4 0';
icons.addfolder=icons.folder+'M12 10v7M8.5 13.5h7';
const el=(tag,cls='',txt='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e};
function icon(e,k){e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(k==='more'?3:1.7)+'"><path d="'+icons[k]+'"/></svg>';if(e.title)e.setAttribute('aria-label',e.title);return e}
document.querySelectorAll('[data-i]').forEach(e=>icon(e,e.dataset.i));
// Keep the original send control and the independent stop control intact.
icons.snow='M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3.34 7l17.32 10M3.57 10.6l4.1-1.1-1.1-4.1M17.43 18.6l-1.1-4.1 4.1-1.1M3.34 17L20.66 7M3.57 13.4l4.1 1.1-1.1 4.1M17.43 5.4l-1.1 4.1 4.1 1.1';
icons.satellite='M8 12l5-5 4 4-5 5zM10.5 9.5l-2-2M3 7l5-5 3 3-5 5zM14.5 13.5l2 2M13 19l5-5 3 3-5 5zM5 14a5 5 0 0 0 5 5M2 14a8 8 0 0 0 8 8M16 4a4 4 0 0 0 4 4M18 6l3-3';
for(const name of ['snow','satellite']){
 const mark=icon(el('span',name),name);
 mark.setAttribute('aria-hidden','true');
 $('send').append(mark);
}
const crest=document.querySelector('#launch img[alt="哈尔滨工业大学"]');
if(crest){
 const seal=el('span','schoolSeal');
 seal.style.webkitMaskImage='url("'+crest.src+'")';
 seal.setAttribute('aria-hidden','true');
 $('brand').after(seal);
}
const btn=(text,f,k,cls='')=>{let b=el('button',cls);if(k)b.append(icon(el('span'),k));if(text)b.append(el('span','',text));b.onclick=f;return b};
let stale=false,seq=0,pending=new Map(),online=false,toastTimer,db={projects:[],threads:[],sources:[],waiting:[]},pid='',tid='',path='',current=null,loading=false,writing=false,version=0,selectedRoot='',nav=[],pos=-1,modalVersion=0,collapsed=new Set(JSON.parse(localStorage.folded||'[]')),starred=new Set(JSON.parse(localStorage.starred||'[]'));
const narrow=()=>innerWidth<=820;
const side=show=>document.body.classList.toggle('hide',!show);
side(!narrow());
matchMedia('(max-width:820px)').addEventListener('change',()=>side(!narrow()));
function say(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3300)}
function error(e){if($('modal').open)$('error').textContent=e.message;else say(e.message)}
let connectionLabel;
function connect(ok){const label=[ok,window.linkRoute,window.viaCloud,db.device].join();if(label===connectionLabel)return;connectionLabel=label;online=ok;$('link').classList.toggle('ok',ok);$('pc').textContent=ok?(window.linkRoute||(window.viaCloud?'中转':'USB'))+' · '+(db.device||'已连接'):'电脑离线';ready()}
window.reply=(id,raw)=>{const p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);
 if(!raw){if(p.action==='state'||p.action==='catalog'||p.action==='pulse'||p.action==='send'||p.action==='new')connect(false);p.reject(Object.assign(Error('连接中断，正在核对发送结果'),{network:true}));return}
 try{const r=JSON.parse(raw);connect(true);if(r.error)throw Object.assign(Error(r.error),{lockedTurn:r.lockedTurn});p.resolve(r)}catch(e){p.reject(e)}};
function rpc(action,args={}){
 const id=++seq;
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>window.reply(id,null),action==='state'?12000:['upload','receipt'].includes(action)?14000:42000);pending.set(id,{resolve,reject,timer,action});Pad.request(id,JSON.stringify({action,nonce:crypto.randomUUID(),...args}))});
}
function close(){modalVersion++;$('modal').close();if($('inside').querySelector('.screenPreview'))$('inside').replaceChildren()}
function modal(title){$('modal').classList.remove('quotaPanel');modalVersion++;$('mt').textContent=title;$('error').textContent='';$('inside').replaceChildren();$('actions').replaceChildren();if(!$('modal').open)$('modal').showModal();return $('inside')}
function action(txt,fn,primary=false){const b=btn(txt,fn,'',primary?'primary':'');$('actions').append(b);return b}
function menu(title,rows,info=''){const m=modal(title);if(info)m.append(el('div','path',info));for(let [label,fn,k] of rows)m.append(btn(label,()=>{close();fn()},k))}
function copy(t){Pad.copy(t);say('已复制')}
const proj=()=>db.projects.find(p=>p.id===pid);
const thread=()=>db.threads.find(t=>t.id===tid);
const draftKey=()=>current?.question?'answer:'+tid+':'+current.question.id:'draft:'+(tid||pid+':'+path);

function syncLabel(){
 const p=proj();
 if(!p||tid){$('sync').hidden=true;return}
 $('sync').hidden=p.desktopPaths?.some(x=>x.toLowerCase()===path.toLowerCase())===true;
 $('sync').textContent=p.desktopPaths?'首次使用请在电脑确认信任 · 点此重新打开':'桌面状态未知 · 重试';
}
async function requestDesktop(p){
 if(!p)return;
 const expected=p.id===pid&&p.paths.includes(path)?path:p.paths[0];
 try{await rpc('desktop',{projectId:p.id,expected});say('已请求电脑打开 · 请核对电脑提示');await catalog()}catch(e){error(e)}
}
$('sync').onclick=()=>requestDesktop(proj());
let waitingState=false;
function renderModel(){
 const model=current?.model||thread()?.model||db.defaultModel||'Codex';
 $('modelname').textContent=model.replace(/^gpt-/,'GPT-').replace('-astra',' Astra');
}
icons.trash='M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7';
icons.queue='M4 4v10q0 3 3 3h11M14 13l4 4-4 4M9 5h11M9 9h8';
let renderedQueue='',cancelling=new Set();
function drawQueue(){
 const area=$('queued'),rows=current?.queueItems||[];
 const signature=JSON.stringify([tid,rows,online,writing,stale,...cancelling]);
 if(signature===renderedQueue)return;
 const timeline=$('chat'),atBottom=timeline.scrollHeight-timeline.clientHeight-timeline.scrollTop<95;
 renderedQueue=signature;area.hidden=!rows.length;
 const tab=tid,cwd=path;
 area.replaceChildren(...rows.map(({id,text})=>{
  const row=el('div','queueRow');
  const remove=icon(el('button','cancelQueued'),'trash');
  remove.type='button';remove.title='取消排队';remove.setAttribute('aria-label','取消排队 '+text);
  remove.disabled=writing||stale||!online||cancelling.has(id);
  remove.onclick=async()=>{
   if(tid!==tab||path!==cwd||cancelling.has(id))return;
   cancelling.add(id);drawQueue();
   try{
    const result=await rpc('cancelQueued',{tab,path:cwd,queueId:id});
    if(tid===tab&&current){
     latestPoll++;
     current.queueItems=(current.queueItems||[]).filter(x=>x.id!==id);
     if(!result.deleted)say('已离开队列，未停止正在执行的任务');
    }
   }catch(e){if(tid===tab)say(e.message)}
   finally{cancelling.delete(id);drawQueue();if(tid===tab)poll(true)}
  };
  row.append(icon(el('span'),'queue'),el('span','queueText',text),remove);
  return row;
 }));
 if(atBottom)timeline.scrollTop=timeline.scrollHeight;
}
const stopTurn=btn('',async()=>{
 const tab=tid,turnId=current?.interruptId;
 if(!turnId||stopTurn.disabled||writing||stale||!online)return;
 stopTurn.disabled=true;
 try{
  await rpc('interrupt',{tab,path,turnId});
  if(tid===tab)say('已请求停止当前任务');
 }catch(e){if(tid===tab)say(e.message)}
 finally{stopTurn.disabled=false;if(tid===tab)poll(true)}
},'','stopTurn');
stopTurn.title='停止当前任务';stopTurn.setAttribute('aria-label',stopTurn.title);stopTurn.hidden=true;
$('send').before(stopTurn);
let glowingRow=null;
function highlightActivity(feed,active){
 let last=null;
 if(active){
  for(let row=feed.lastElementChild;row;row=row.previousElementSibling){
   if(row.classList.contains('user'))break;
   if(row.classList.contains('activityLine')){last=row;break}
  }
 }
 if(last===glowingRow)return;
 glowingRow?.classList.remove('liveActivity');
 glowingRow=last;
 if(last){
  // Keep the sweep in phase when the command count replaces a row.
  last.style.setProperty('--sweep-delay',-(performance.now()%1600)+'ms');
  last.classList.add('liveActivity');
 }
}
function ready(){
 const service=!!tid&&tid===db.service;
 $('compose').hidden=service;
 stopTurn.hidden=service||!current?.interruptId;
 $('send').hidden=!stopTurn.hidden&&!$('draft').value.trim()&&!$('chips').childElementCount;
 stopTurn.classList.toggle('offline',stale||!online||writing);
 if(!writing)$('draft').readOnly=!!restartChoice(current?.question);
 const warning=!online?'电脑连接中断 · 正在重连':stale||waitingState?'等待同步…':current?.busy&&current.warning||'';
 document.documentElement.classList.toggle('uncertain',!!warning);
 $('link').classList.toggle('warn',!!warning);
 $('status').classList.toggle('warn',!!warning);


 drawQueue();
 $('mode').disabled=writing||!!current?.steerId;
 $('send').title=current?.steerId?'插话':'发送';
 const active=thinking(current,online,!!warning||writing);
 highlightActivity($('feed'),active);
 if($('thinking').hidden===active){$('thinking').hidden=!active;$('status').hidden=active;}
 $('attach').disabled=writing||!path||!!current?.question;
 for(const b of $('question').querySelectorAll('button'))b.disabled=stale||writing||!online;$('send').disabled=restartChoice(current?.question)||stale||!online||writing||!path||(!tid&&!$('sync').hidden)||(!$('draft').value.trim()&&!$('chips').childElementCount)||!!(tid&&!(current?.ready||current?.question||current?.steerId));$('status').textContent=writing?uploading||'发送中…':warning||(service?'自动归组服务 · 只读':current?.status)||''}
function resize(){const d=$('draft');d.style.height='auto';d.style.height=Math.min(d.scrollHeight+3,123)+'px';ready()}
function save(){
 const store=current?.question?sessionStorage:localStorage;
 if($('draft').value)store.setItem(draftKey(),$('draft').value);else store.removeItem(draftKey());
}
function select(p,t='',cwd='',track=true){
 if(writing)return;
 document.getElementById('clearPending')?.remove();
 clearHold();if(narrow())side(false);
 if(path)save();latest.hidden=true;unread.textContent='';
 waitingState=false;stale=false;followId=null;pid=p;tid=t;path=cwd||thread()?.path||proj()?.paths[0]||'';syncLabel();current=null;version++;
 localStorage.last=JSON.stringify([pid,tid,path]);if(track){nav=nav.slice(0,pos+1);nav.push([pid,tid,path]);pos=nav.length-1}
 $('draft').value=localStorage.getItem(draftKey())||'';chips();showQuote();resize();
 $('current').textContent=thread()?.name||'新聊天';$('cwd').textContent=proj()?.name||path||'选择项目';renderModel();
 $('question').hidden=true;$('feed').replaceChildren();tree();
 drawMode();$('target').hidden=!!tid||mode==='pad';$('targetName').textContent=proj()?.name||'选择项目';
 $('draft').placeholder=tid?'和 Codex 一起工作':'随心输入';

 if(!tid){
  const empty=el('div','empty'),mark=el('div','mark');
  mark.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M13 8Q25-2 33 8Q44 8 43 21Q52 31 39 37Q33 49 22 43Q9 46 7 34Q-3 26 6 17Q5 9 13 8Z"/><path d="M14 19l5 6-5 6m10 0h9"/></svg>';
  const h=el('h2','','我们应该在');const b=btn(proj()?.name||'电脑项目',picker);h.append(b,document.createTextNode('中做些什么？'));
  empty.append(mark,h);$('feed').append(empty);
 }
 else {
  const loader=el('div','chatLoading'),dots=el('span','loadingDots');
  loader.setAttribute('role','status');dots.setAttribute('aria-hidden','true');
  dots.append(el('i'),el('i'),el('i'));
  loader.append(dots,el('span','','正在读取对话'));
  $('feed').append(loader);poll(true)
 }
}
function go(n){if(!writing&&nav[pos+n]){pos+=n;select(...nav[pos],false)}}
const expanded=new Set();
function tree(){
 if(db.badges)rememberBadges(db.badges);
 inbox();
 const box=$('tree');box.replaceChildren();
 const groups=new Map();
 for(const t of db.threads){
  if(!groups.has(t.project))groups.set(t.project,[]);
  groups.get(t.project).push(t);
 }
 const ps=db.projects.filter(p=>p.sidebarIndex!==-1||p.id===pid||localStorage.sort==='all');
 if(!localStorage.sort||localStorage.sort==='desktop')ps.sort((a,b)=>(a.sidebarIndex??-1)-(b.sidebarIndex??-1));
 if(localStorage.sort==='name')ps.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
 ps.sort((a,b)=>Number(starred.has(b.id))-Number(starred.has(a.id)));
 if(db.threads.some(t=>!t.project))ps.push({id:'',name:'其他会话',paths:[]});
 for(const p of ps){
  const group=el('div','proj'),head=el('div','row');
  const toggle=()=>{if(collapsed.has(p.id))collapsed.delete(p.id);else collapsed.add(p.id);localStorage.folded=JSON.stringify([...collapsed]);tree()};
  const name=btn((starred.has(p.id)?'★ ':'')+p.name,toggle,'folder');name.title=p.paths.join('\n');head.append(name);
  if(p.id){const more=btn('',()=>projectMenu(p),'more');more.setAttribute('aria-label',p.name+' 项目管理');head.append(more)}
  group.append(head);
  if(!collapsed.has(p.id)){
   const all=groups.get(p.id)||[];
   const ts=expanded.has(p.id)?all:all.filter((t,i)=>i<12||t.id===tid||badgeFor(t.id));
   if(!ts.length)group.append(btn('新聊天',()=>start(p),'pen','thread muted'));
   for(const t of ts){const b=btn(t.name,()=>select(p.id,t.id,t.path),'','thread'+(t.id===tid?' selected':''));b.dataset.thread=t.id;decorateThread(b);group.append(b)}
   if(all.length>12)group.append(btn(expanded.has(p.id)?'收起':'更多对话 · '+all.length,()=>{if(expanded.has(p.id))expanded.delete(p.id);else expanded.add(p.id);tree()},'','thread muted'));
  }
  box.append(group);
 }
}
function inbox(){
 const ids=(db.waiting||[]).filter(id=>id!==tid);
 const target=db.threads.find(t=>ids.includes(t.id));
 const b=$('inbox');b.hidden=!ids.length;
 if(!ids.length)return;
 b.textContent='待回答 '+ids.length+'　'+(target?.name||'来自电脑的新问题')+'　›';
 b.onclick=async()=>{
  if(writing)return;
  try{
   if(!target)await catalog();
   const t=db.threads.find(x=>x.id!==tid&&db.waiting.includes(x.id));
   if(t)select(t.project,t.id,t.path);else say('问题已结束或正在同步')
  }catch(e){error(e)}
 };
}
async function pulse(){
 if(document.hidden||!online||tid)return;
 try{updateBadges(await rpc('pulse'))}catch{}
}

function start(p){if(!p)return picker();if(p.paths.length>1)return menu('选择工作目录',p.paths.map(r=>[r,()=>select(p.id,'',r),'folder']));select(p.id)}
function picker(){const m=modal('选择电脑项目');m.append(btn('创建项目',()=>folders(true),'addfolder'),btn('打开文件夹',()=>folders(false),'folder'));for(const p of db.projects)m.append(row(p.name,p.paths.join(' · '),()=>{close();start(p)}))}
function row(title,sub,fn){let b=btn('',fn),v=el('span','item',title);v.append(el('small','',sub));b.append(v);return b}

async function openSelected(){
 if(!tid)return requestDesktop(proj());
 const id=tid;try{await rpc('showThread',{tab:id,path});say('已请求在电脑打开此对话')}catch(e){error(e)}
}

$('targetBtn').onclick=picker;
function projectMenu(p){
 if(!p)return picker();
 menu(p.name,[['在电脑 Codex 打开',()=>requestDesktop(p),'folder'],['新聊天',()=>start(p),'pen'],['在项目中搜索',()=>search(p.id),'search'],[starred.has(p.id)?'取消置顶':'置顶到平板',()=>{if(starred.has(p.id))starred.delete(p.id);else starred.add(p.id);localStorage.starred=JSON.stringify([...starred]);tree()}],['修改项目显示名',()=>rename(p),'pen'],['复制电脑路径',()=>copy(p.paths.join('\n')),'copy'],['切换项目',picker,'folder']],p.paths.join('\n'));
}
function rename(p){
 const m=modal('修改项目显示名');const input=el('input');input.value=p.name;m.append(el('div','muted','仅修改平板项目列表的显示名，电脑文件夹和桌面侧栏名称保持原样。'),input,el('div','path',p.paths[0]));
 action('取消',close);const b=action('保存',async()=>{b.disabled=true;try{await rpc('rename',{projectId:p.id,expected:p.paths[0],name:input.value});await catalog();close();$('cwd').textContent=proj()?.name||path;say('显示名已更新')}catch(e){error(e)}finally{b.disabled=false}},true);
}
function search(id){
 const m=modal('搜索会话');const q=el('input'),box=el('div');q.placeholder='搜索对话标题或电脑路径';m.append(q,box);
 q.oninput=()=>{
  const term=q.value.toLowerCase();
  const rows=db.threads.filter(t=>(id===undefined||t.project===id)&&(t.name+' '+t.path).toLowerCase().includes(term));
  function page(start){
   box.replaceChildren();
   if(start)box.append(btn('上一页',()=>page(start-60)));
   for(const t of rows.slice(start,start+60))box.append(row(t.name,t.path,()=>{close();select(t.project,t.id,t.path)}));
   if(start+60<rows.length)box.append(btn('下一页 · 共 '+rows.length+' 条',()=>page(start+60)));
   if(!rows.length)box.textContent='没有匹配的对话';m.scrollTop=0
  }
  page(0)
 };q.oninput();q.focus()
}
async function folders(create){
 const m=modal(create?'新建项目':'打开电脑文件夹'),ver=modalVersion;
 const chips=el('div','chips'),bar=el('div','row'),location=el('div','path'),list=el('div','folders'),input=el('input'),preview=el('div','path');
 let data,slot,rev=0,locked=false;
 const form=el('div','newProject'),browser=el('div'),dest=el('div','projectDest'),hint=el('div','nameHint');
 let choosing=false,saved;
 const up=btn('',()=>{if(data?.parent)load(slot,data.parent.id)},'left');up.title='上一级';bar.append(up,location);browser.append(el('div','muted',db.device+'  ·  Windows'),chips,bar,list);
 if(create){
  const label=el('label','','项目名称');label.htmlFor=input.id='projectName';
  input.placeholder='例如：我的第一个项目';input.maxLength=150;input.autocomplete='off';
  const place=btn('',()=>{if(locked)return;saved={data,slot};switchView(true);if(data)load(slot,data.id);else if(db.sources.length)load(db.sources[0].slot)},'folder','chooseLocation');
  place.append(dest,el('span','changeDir','更改'));
  hint.setAttribute('aria-live','polite');
  form.append(label,input,hint,el('div','saveLabel','保存到电脑'),place);
  m.append(form);browser.hidden=true
 }
 m.append(browser);
 const filter=el('input');filter.placeholder='筛选当前目录下的文件夹';let debounce,folderId;
 filter.oninput=()=>{clearTimeout(debounce);if(!folderId)return;rev++;data=null;update();debounce=setTimeout(()=>load(slot,folderId,filter.value),240)};browser.insertBefore(filter,list);
 const cancel=action('返回',()=>{clearTimeout(debounce);rev++;data=saved.data;slot=saved.slot;switchView(false)});cancel.hidden=true;
 const confirm=action(create?'创建并打开':'打开此文件夹',()=>{if(choosing)switchView(false);else submit()},true);
 function switchView(pick){
  choosing=pick;form.hidden=pick;browser.hidden=!pick;cancel.hidden=!pick;
  $('mt').textContent=pick?'选择保存位置':'新建项目';
  confirm.lastElementChild.textContent=pick?'保存到这里':'创建并打开';
  $('error').textContent='';filter.value='';m.scrollTop=0;update()
 }
 const update=()=>{
  const name=input.value.trim(),bad=create&&projectNameError(name);
  preview.textContent=data?data.path.replace(/\\$/,'')+'\\'+name:'';
  dest.textContent=data?data.path:'选择电脑文件夹';
  hint.textContent=bad||'';
  hint.hidden=!bad;
  if(name&&!bad&&data)dest.append(el('strong','', (data.path.endsWith('\\')?'':'\\')+name));
  confirm.disabled=locked||!data||!online||(create&&!choosing&&(!name||!!bad));
 };
 input.oninput=update;
 async function load(k,id,query='',offset=0){
  if(locked||ver!==modalVersion)return;clearTimeout(debounce);const n=++rev;data=null;update();$('error').textContent='';list.textContent='读取电脑目录…';
  if(k!==slot||id!==folderId){filter.value='';folderId=null;filter.disabled=true}
  try{
   const r=await rpc('files',{slot:k,id,query,offset});if(ver!==modalVersion||n!==rev)return;
   data=r;slot=k;folderId=r.id;filter.disabled=false;up.disabled=!r.parent;location.textContent=r.path+'  ·  '+r.total+' 个目录';list.replaceChildren();
   if(offset)list.append(btn('上一页',()=>load(k,r.id,query,Math.max(0,offset-80))));
   for(const f of r.folders){const b=btn(f.name,()=>load(k,f.id),'folder');b.disabled=!!f.disabled;list.append(b)}
   if(r.next!=null)list.append(btn('下一页',()=>load(k,r.id,query,r.next)));
   if(!list.childElementCount)list.append(el('div','muted','当前目录没有可浏览的子文件夹'));list.scrollTop=0;update()
  }catch(e){if(ver===modalVersion&&n===rev){list.textContent='';error(e)}}
 }
 async function submit(){
  if(locked||!data)return;
  locked=true;update();input.disabled=true;$('error').textContent='正在核对电脑目录…';$('close').disabled=true;
  try{
   const r=await rpc(create?'create':'open',{id:data.id,slot,name:input.value.trim(),expected:create?preview.textContent:data.path});
   await catalog();const p=db.projects.find(p=>p.id===r.project.id||p.aliases?.includes(r.project.id));if(!p)throw Error('项目已登记，请刷新列表核实');
   close();select(p.id,'',create?preview.textContent:data.path);say(r.registered?'已选择 · '+p.name:!r.requested?'文件夹已保留，请重新请求打开':p.desktop?'已请求打开 · '+p.name:'请在电脑上确认 · '+p.name);
  }catch(e){error(e)}finally{locked=false;input.disabled=false;$('close').disabled=false;update()}
 }
 for(const v of db.sources)chips.append(btn(v.root.split('\\').filter(Boolean).at(-1),()=>load(v.slot)));
 update();
 if(db.sources.length)await load(db.sources[0].slot);
 else error(Error('电脑暂无可用的文件夹，请刷新连接'))
}
icons.activity='M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM6 9l3 3-3 3M12 15h5';
function authorMark(){
 const logo=$('brandMark').content.firstElementChild.cloneNode(true);
 logo.classList.add('author');logo.setAttribute('aria-label','Codex');
 return logo;
}
function groupAuthors(rows){
 let seen=false;
 for(const row of rows){
  if(row.classList.contains('user'))seen=false;
  if(row.classList.contains('assistant')){
   row.classList.toggle('continuation',seen);
   seen=true;
  }
 }
}
function message(item){
 if(item.role==='activity'){
  const line=el('div','msg activityLine');
  const mark=icon(el('span'),'activity');mark.setAttribute('aria-hidden','true');
  line.append(mark,el('span','',item.text));return line;
 }
 if(item.role==='files'&&item.files){
  const group=el('div','msg files');
  for(const f of item.files){
   const button=btn('',async()=>{
    const box=modal(f.name),ver=modalVersion;
    box.append(el('small','',f.path+' · '+(f.label==='新建'?'创建时的内容':'本次变更')));
    const pre=el('pre','','读取中…');box.append(pre);
    try{
     const {body}=await rpc('change',{id:f.id});
     if(ver===modalVersion){pre.textContent=body;action('复制',()=>copy(body))}
    }catch(e){if(ver===modalVersion)pre.textContent=e.message}
   },'folder','changedFile');
   const info=el('span','fileInfo');info.append(el('strong','',f.name));
   if(f.path!==f.name)info.append(el('small','',f.path));
   button.append(el('span','changeKind',f.label),info);
   if(f.id)button.append(el('span','','›'));else button.disabled=true;
   group.append(button);
  }
  return group;
 }
 const images=item.images||[];

 if(item.role==='user'&&item.text.includes('\n\n[平板附件 · 电脑路径]\n')){
  const [body,paths]=item.text.split('\n\n[平板附件 · 电脑路径]\n');
  item={...item,text:body+'\n\n'+paths.split('\n').filter(p=>!images.some(im=>p.includes(im.name))).map(p=>'📎 '+p.split('\\').pop().replace(/^pad-/,'').replace(/\[附件\]/g,'')).join('\n')};
 }
 const b=el('div','msg '+item.role),files=item.role==='user'&&splitAttachment(item.text);
 if(images.length)for(const im of images)b.append(photoButton(im));
 if(files)for(const name of files.names)if(!images.some(im=>im.name===name))b.append(el('div','fileName','📎 '+name));
 const parsed=item.role==='user'?quotedMessage(files?files.body:item.text):{body:item.text,quotes:[]};
 for(const q of parsed.quotes){b.append(renderReference(q.text,item.linked));if(q.comment)b.append(el('div','',q.comment))}
 const answers=item.role==='user'&&answerPairs(parsed.body);
 if(answers){
  for(const pair of answers)b.append(el('div','promptLabel',pair.question),el('div','answerText',pair.answer));
  return b
 }
 const parts=parsed.body.split('```');
 if(item.role==='assistant'){try{markdown(b,item.text,item.linked)}catch{b.textContent=cleanReply(item.text)}}
 else parts.forEach((part,n)=>{
  if(n%2){
   const tag=part.match(/^([\w.+#-]*)\r?\n/),code=part.slice(tag?.[0].length||0);
   const bar=el('div','codebar',tag?.[1]||'代码');
   bar.append(btn('复制代码',()=>copy(code),'copy'));b.append(bar,el('pre','',code))
  }
  else part.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).forEach(t=>{
   if(t.startsWith('**'))b.append(el('strong','',t.slice(2,-2)));else if(t.startsWith('`'))b.append(el('code','',t.slice(1,-1)));else b.append(document.createTextNode(t))
  })
 });
 if(item.role==='assistant'){
  for(const child of Array.from(b.childNodes))if(child.nodeType===3&&child.textContent.trim())child.replaceWith(el('span','',child.textContent));
  b.prepend(authorMark());
  bindReply(b,cleanReply(item.text));
 }
 return b;
}
function earlier(){
 const m=modal('更早的对话'),ver=modalVersion,t=tid,stack=[current.older];
 async function page(){
  const cursor=stack.at(-1);m.textContent='正在读取…';$('actions').replaceChildren();
  try{
   const p=await rpc('older',{tab:t,cursor});
   if(ver!==modalVersion||tid!==t)return;
   m.replaceChildren(...p.messages.map(readableRow).map(message));groupAuthors(m.children);m.scrollTop=m.scrollHeight;
   if(p.older)action('更早',()=>{stack.push(p.older);page()});
   action(stack.length>1?'较新':'回到当前',()=>{stack.pop();if(stack.length)page();else close()},true)
  }catch(e){if(ver===modalVersion)error(e)}
 }
 page()
}
function restartChoice(q){
 return q?.question?.startsWith('【应用重启确认】')&&q.options?.length===2&&q.options[0]==='现在重启'&&q.options[1]==='暂不重启';
}
function drawQuestion(node,q){
 const restart=restartChoice(q);
 node.append(el('small','',restart?'应用重启确认 · 请选择':'请在平板上选择'),el('b','',restart?q.question.slice('【应用重启确认】'.length):q.question));
 const thread=tid;
 q.options.forEach((opt,i)=>node.append(btn(opt,()=>{
  if(!online||stale||writing||thread!==tid||current?.question?.id!==q.id)return;
  if(!restart)return submit(opt);
  const view=modal('确认你的选择');
  view.append(el('p','',q.question.slice('【应用重启确认】'.length)),el('b','restartDecision',opt));
  const v=modalVersion;
  action('返回修改',close);
  action('确认提交',()=>{
   if(v!==modalVersion||!$('modal').open)return;
   close();
   if(thread!==tid||current?.question?.id!==q.id||!online||stale||writing||document.hidden)return say('问题或连接已变化，请重新核对');
   submit(opt,undefined,q.id);
  },true);
 },'', 'choiceRow')));
}
// One playback cursor for the live feed. DOM order remains authoritative after polling.
let revealFrame=0;
function scheduleReveal(){
 if(!revealFrame)revealFrame=requestAnimationFrame(advanceReveal);
}
function advanceReveal(time){
 revealFrame=0;
 const row=$('feed').querySelector('[data-revealing]');
 if(!row)return;
 const chat=$('chat'),follow=chat.scrollHeight-chat.scrollTop-chat.clientHeight<95;
 const more=row.revealStep(time);
 if(follow)chat.scrollTop=chat.scrollHeight;
 if(!more){
  delete row.dataset.revealing;delete row.revealStep;
  scheduleReveal();
 }else if(more!=='photo')scheduleReveal();
}
function revealText(root,initial=0){
 const row=root.closest('.msg')||root;
 const animate=!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const steps=[];
 let length=0;
 function walk(parent){
  for(const child of parent.childNodes){
   if(child.nodeType===3){
    if(!child.data.trim())continue;
    const text=child.data;
    steps.push({node:child,text});length+=text.length;child.data='';
   }else if(child.nodeType===1&&!child.hidden&&!child.classList.contains('author')){
    child.hidden=true;steps.push({node:child});
    if(!child.matches('button,svg,.codebar,.photo,hr,br'))walk(child);
   }
  }
 }
 if(root.classList.contains('streamBody')||row.classList.contains('assistant'))walk(root);
 let index=0,offset=0,credit=initial,last=0,waiting=null;
 const rate=Math.max(.034,(length-initial)/4200);
 row.hidden=!initial;
 row.dataset.revealing='';
 row.revealStep=time=>{
  if(waiting&&!waiting.photoSettled)return 'photo';
  waiting=null;
  row.hidden=false;
  if(!last)last=time;
  credit+=Math.min(90,time-last)*rate;last=time;
  if(!animate||document.hidden)credit=Infinity;
  while(index<steps.length){
   const {node,text}=steps[index];
   if(!text){
    node.hidden=false;index++;
    if(node.classList.contains('photo')){
     // A decoded thumbnail still gets its own frame before the next paragraph.
     credit=0;last=0;
     if(node.querySelector('img')||node.photoSettled)return true;
     waiting=node;node.photoWake=scheduleReveal;
     requestPhoto(node,true);
     return 'photo';
    }
    continue;
   }
   let end=Math.min(text.length,offset+Math.floor(credit));
   if(end===offset)return true;
   if(/[\uD800-\uDBFF]/.test(text[end-1]))end=Math.min(text.length,end+1);
   node.data=text.slice(0,end);
   credit=Math.max(0,credit-(end-offset));offset=end;
   if(end<text.length)return true;
   offset=0;index++;
   if(credit<1)return true;
  }
  return false;
 };
 scheduleReveal();
}
function streamPrefix(text){
 // Wait for the final sanitized Markdown tree instead of spelling image URLs.
 const marker=text.search(/!\[|\[[^\]\n]*\]\(|!$/);
 return marker<0?text:text.slice(0,marker);
}
function show(r,receipt){
 normalizeDesktop(r,tid);
 if(r.path.toLowerCase()!==path.toLowerCase()){if(!current&&$('launch'))return select(pid);stale=true;ready();return say('电脑工作目录已变化，请重新选择')}
 const previousPartial=current?.partial,changed=current?.revision!==r.revision;
 const feed=$('feed'),chat=$('chat'),bottom=!current||chat.scrollHeight-chat.scrollTop-chat.clientHeight<95;
 const live=feed.querySelector('.streaming');
 const part=r.partial&&!r.messages.some(x=>x.id===r.partial.id)?r.partial:null;
 if(live&&(!part||part.id!==previousPartial?.id))live.remove();
 if(!current||!!current.older!==!!r.older||!r.revision||current.revision!==r.revision){
  const old=current?.messages||[],nodes=Array.from(feed.children).slice(current?.older?1:0,old.length+(current?.older?1:0));
  const reuse=reuseRows(old,r.messages),rows=[];
  if(r.older)rows.push(current?.older?feed.firstElementChild:btn('查看更早的对话',earlier,'time'));
  r.messages.forEach((item,i)=>{
   let node=nodes[reuse[i]];
   if(!node&&receipt&&i===r.messages.length-1&&item.role==='user'&&item.text===receipt.textContent&&!item.images?.length)node=receipt;
   if(!node){
    node=message(item);
    if(live&&item.role==='assistant'&&item.id===previousPartial?.id){
     const mark=live.querySelector('.author');if(mark)node.querySelector('.author').replaceWith(mark);
    }
    if((current||receipt)&&i>=old.length&&item.role!=='user'&&(bottom||feed.querySelector('[data-revealing]'))){
     if(item.role==='assistant')node.classList.add('incoming');
     const continuing=previousPartial&&live&&item.id===previousPartial.id;
     const shown=continuing?live.querySelector('.streamBody')?.textContent||'':'';
     revealText(node,shown.length);
    }
   }
   rows.push(node);
  });
  if(part&&live?.isConnected)rows.push(live);
  groupAuthors(rows);const retained=new Set(rows);
  const anchor=!bottom&&nodes.find(n=>retained.has(n)&&n.getBoundingClientRect().bottom>chat.getBoundingClientRect().top);
  const y=anchor&&anchor.getBoundingClientRect().top;
  for(const child of Array.from(feed.children))if(!retained.has(child))child.remove();
  rows.forEach((node,i)=>{if(feed.children[i]!==node)feed.insertBefore(node,feed.children[i]||null)});
  if(feed.querySelector('[data-revealing]'))scheduleReveal();
  if(anchor)chat.scrollTop+=anchor.getBoundingClientRect().top-y;
  if(!bottom)$('unread').textContent='有新消息';
 }
 if(part){
  let node=feed.querySelector('.streaming');
  if(!node){
   node=el('div','msg assistant streaming');
   node.append(authorMark(),el('span','streamBody'));feed.append(node);groupAuthors(feed.children);
  }
  const body=node.querySelector('.streamBody');
  const prefix=streamPrefix(part.text);
  if(body.target!==prefix){
   const from=prefix.startsWith(body.textContent)?body.textContent.length:0;
   body.target=prefix;body.textContent=prefix;
   if(current&&(bottom||feed.querySelector('[data-revealing]')))revealText(body,from);
  }
 }
 if(!current||r.question?.id!==current.question?.id||r.desktopQuestion!==current.desktopQuestion){
  if(r.question?.id!==current?.question?.id){
   $('quoted').hidden=!!r.question;if(!r.question)showQuote();
   if(current?.question)sessionStorage.removeItem(draftKey());else save();
   $('draft').value=(r.question?sessionStorage.getItem('answer:'+tid+':'+r.question.id):localStorage.getItem('draft:'+tid))||'';
   resize();
  }
  const q=$('question');q.replaceChildren();q.hidden=!r.question&&!r.desktopQuestion;if(r.desktopQuestion)q.append(el('small','','等待电脑连接 · 未接通时请在电脑回答'),el('b','',r.desktopQuestion),btn('在电脑打开此问题',openSelected,'monitor'));
  if(r.question)drawQuestion(q,r.question);
 }
 $('draft').placeholder=restartChoice(r.question)?'请点选上方选项，再确认提交':r.question?'也可以自行撰写回复':r.desktopTurn?'补充要求，发送后排队':r.steerId?'补充要求，发送后加入当前任务':'和 Codex 一起工作';
 $('current').textContent=r.title||thread()?.name||'新聊天';
 updateBadges(r,true)
 if(followId===tid&&tid&&!r.busy&&!document.hidden&&r.status==='已完成'&&thread()){
  followId=null;if(localStorage.follow==='yes')openSelected();
 }
 stale=false;const done=current?.busy&&!r.busy;const switched=current?.question?.id!==r.question?.id;current=r;renderModel();if(switched){chips();showQuote()}ready();if(bottom&&(changed||previousPartial?.text!==part?.text||switched||done))chat.scrollTop=chat.scrollHeight;updateJump();if(done)catalog().catch(()=>{});
}
let latestPoll=0,polling=0,followId=null;
const automatic=()=>!!db.service&&localStorage.follow!=='yes'&&localStorage.autoGroup!=='off';
async function poll(force=false){
 if(!tid||writing||(!force&&polling))return;
 const ver=version,t=tid,order=++latestPoll;polling++;
 const slow=setTimeout(()=>{if(order===latestPoll&&ver===version){waitingState=true;ready()}},5500);
 try{const cached=current;const r=await rpc('state',{tab:t,revision:cached?.revision,compact:true,stamp:force?undefined:cached?.stamp});if(order===latestPoll&&ver===version&&t===tid&&!writing){const restore=waitingState||stale;waitingState=false;
 if(r.same&&cached){if(restore){stale=false;ready()}return}
 if(r.unchanged)r.messages=cached.messages;show(r,!cached?$('feed').querySelector('.user'):null)}}
 catch(e){if(order===latestPoll&&ver===version){if(!current&&$('launch')&&/会话已变化|会话位置已变化/.test(e.message)){select(pid);return}$('feed').querySelector('.chatLoading')?.remove();stale=true;ready();$('status').textContent=e.message}}
 finally{clearTimeout(slow);polling=Math.max(0,polling-1)}
}
let heldDraft;
function clearHold(){
 if(!heldDraft)return;
 clearTimeout(heldDraft.timer);heldDraft=null;$('holdDraft').hidden=true;
}
function waitForWriter(turn,payload,since=Date.now()){
 clearHold();
 const h=heldDraft={turn,payload,since,tab:tid,mode,key:draftKey(),value:$('draft').value,quote:localStorage.getItem('quote:'+draftKey()),files:attachments().map(f=>f.id).join()};
 $('holdDraft').hidden=false;
 const valid=()=>heldDraft===h&&!writing&&h.tab===tid&&mode===h.mode&&h.key===draftKey()&&h.value===$('draft').value&&h.quote===localStorage.getItem('quote:'+h.key)&&h.files===attachments().map(f=>f.id).join();
 const later=()=>{h.timer=setTimeout(check,Date.now()-since<30000?8000:30000)};
 async function check(){
  if(heldDraft!==h)return;
  if(!valid()||Date.now()-since>300000){clearHold();say('等待已结束，草稿已保留');return}
  if(document.hidden||!online||stale||!current?.ready||$('modal').open)return later();
  try{
   const result=await rpc('writerReady',{tab:h.tab,path,expected:turn});
   if(heldDraft!==h)return;
   if(!valid()||result.changed){clearHold();say('会话或草稿已变化，请核对后发送');return}
   if(result.ready&&Date.now()-since<=300000&&!document.hidden&&online&&!stale&&current?.ready&&!$('modal').open){clearHold();submit(undefined,h);return}
  }catch{}
  if(heldDraft===h)later();
 }
 later();
}
const hold=el('div','holdDraft');hold.hidden=true;hold.id='holdDraft';
hold.append(el('span','','等待电脑释放会话 · 将在原对话发送'),btn('取消等待',()=>{clearHold();say('草稿已保留')}));
$('compose').before(hold);
const delayDelivery=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const deliveryKey=key=>'outbox:'+key;
function pendingDelivery(key){
 try{return JSON.parse(localStorage.getItem(deliveryKey(key))||'null')}catch{return null}
}
function rememberDelivery(key,entry){
 document.getElementById('clearPending')?.remove();
 if(entry)localStorage.setItem(deliveryKey(key),JSON.stringify(entry));
 else localStorage.removeItem(deliveryKey(key));
}
async function deliver(action,args,verify=false){
 const until=Date.now()+90000;
 for(let n=0;;n++){
  try{
   if(verify){
    const ack=await rpc('receipt',{requestId:args.nonce});
    if(ack.delivery==='accepted')return action==='new'?{id:ack.id}:await rpc('state',{tab:args.tab});
    if(ack.delivery!=='missing')throw Object.assign(Error('电脑正在确认'),{network:true});
   }
   return await rpc(action,args);
  }catch(e){
   if(!e.network&&e.message!=='重复提交')throw e;
   if(Date.now()>=until)throw Object.assign(Error('回执待确认，已保留草稿'),{network:true});
   verify=true;uploading='正在恢复连接 · 核对消息';ready();
   await delayDelivery(Math.min(4000,450*2**Math.min(n,4)));
  }
 }
}
let checkingOutbox=false;
async function resumeDelivery(){
 if(checkingOutbox||writing||!path||!online||document.hidden||current?.question||tid&&!current)return;
 const key=draftKey(),job=pendingDelivery(key);
 if(!job)return;
 checkingOutbox=true;
 try{
  const ack=await rpc('receipt',{requestId:job.nonce});
  if(writing||key!==draftKey()||job.nonce!==pendingDelivery(key)?.nonce)return;
  const same=job.original===$('draft').value&&job.ids===attachments().map(x=>x.id).join()&&job.quote===localStorage.getItem('quote:'+key);
  if(ack.delivery==='accepted'){
   rememberDelivery(key,null);
   if(same){
    $('draft').value='';localStorage.removeItem(key);localStorage.removeItem('quote:'+key);
    for(const f of attachments())Pad.discard(f.id);
    localStorage.removeItem('files:'+key);chips();showQuote();resize();
   }
   if(!tid&&same){select(pid,ack.id,path);catalog().catch(()=>{})}else poll(true);
   say('已确认送达');return;
  }
  if(ack.delivery==='pending'&&Date.now()-job.at>120000){
   say('电脑已登记，尚未确认执行。请先核对原对话。');
   if(!document.getElementById('clearPending')){
    const clear=btn('保留草稿，停止核对',()=>{if(job.nonce===pendingDelivery(key)?.nonce)rememberDelivery(key,null);clear.remove()},'');
    clear.id='clearPending';$('compose').before(clear);
   }
   return;
  }
  if(ack.delivery!=='missing')return;
  if(!same||job.mode!==mode||job.path!==path||job.turn!==(current?.steerId||'')||Date.now()-job.at>120000){
   rememberDelivery(key,null);say('已保留草稿，请核对后发送');return;
  }
  if(mode==='pc'&&!stale&&(!tid||current.ready||current.steerId)&&!$('modal').open)await submit(undefined,undefined,undefined,job);
 }catch{}finally{checkingOutbox=false}
}
async function submit(choice,retry,confirmed,resume){
 if(!resume&&pendingDelivery(draftKey())){say('正在核对上次发送');resumeDelivery();return}
 const restart=restartChoice(current?.question);
 if(restart&&(confirmed!==current.question.id||!current.question.options.includes(choice)))return say('请点选上方选项，再确认提交');
 if(tid&&tid===db.service)return;
 const files=attachments(),text=choice||$('draft').value.trim()||(files.length?'请查看附件':'');if(stale||!text||!online||writing||!path||(!tid&&!$('sync').hidden)||tid&&!(current?.ready||current?.question||current?.steerId))return;
 clearHold();const old=draftKey(),isNew=!tid,nonce=resume?.nonce||crypto.randomUUID(),selected=mode,steer=current?.steerId,deviceTask=selected!=='pc'&&!current?.question&&!steer;
 if(deviceTask&&!Pad.overlay()){menu('允许悬浮控制条',[['打开系统设置',()=>Pad.permission()]],'开启 Codex 的悬浮窗权限，返回后再发送。');return}
 let began=false;
const draft=$('draft'),original=draft.value,feed=$('feed'),empty=feed.querySelector('.empty');
 const bubble=el('div','msg user outgoing',text);
 for(const f of files){
  if(f.thumb){const img=el('img');img.src='data:image/jpeg;base64,'+f.thumb;bubble.prepend(img)}
  else bubble.append(el('small','fileName',' 📎 '+f.name))
 }
 const quote=localStorage.getItem('quote:'+old);
 if(quote&&!current?.question)bubble.prepend(renderReference(quote,quoteImages(quote)));
 writing=true;version++;latestPoll++;waitingState=false;draft.readOnly=true;draft.value='';
 $('chips').hidden=true;$('quoted').hidden=true;empty?.remove();feed.append(bubble);resize();chat.scrollTop=chat.scrollHeight;
 let accepted=false,persisted=false;
 try{
  const answer=!!current?.question,body=restart?'【平板二次确认】'+choice:composeQuote(text,answer?'':localStorage.getItem('quote:'+old));
  if(body.length>6000)throw Error('引用和正文合计超过 6000 字，请缩短引用');
  if(!answer&&selected==='pc'&&!choice&&!retry){
   const entry=resume||{nonce,at:Date.now(),original,mode:selected,path,turn:steer||'',ids:files.map(f=>f.id).join(),quote:quote||null};
   localStorage.setItem(old,original);rememberDelivery(old,entry);persisted=true;
  }
  const payload=retry?.payload||await sendFiles(files);
  if(deviceTask){await rpc('control',{op:'begin',id:nonce,mode:selected});began=true;Pad.begin(nonce)}
  const dispatch=answer?rpc:deliver;
  const r=await dispatch(isNew?'new':current.question?'answer':steer?'steer':'send',{turnId:steer,expected:retry?.turn,nonce,mode:selected,attachments:payload,autoGroup:isNew&&automatic(),projectId:pid,path,tab:tid,id:current?.question?.id,value:body});
  accepted=true;
  if(persisted)rememberDelivery(old,null);
  if(!answer&&!steer)Pad.watch(nonce);
  localStorage.removeItem('quote:'+old);showQuote();localStorage.removeItem('files:'+old);for(const f of files)Pad.discard(f.id);chips();
  if(!choice||answer){$('draft').value='';(current?.question?sessionStorage:localStorage).removeItem(old)}
  if(isNew){
   writing=false;localStorage.setItem('mode:'+r.id,selected);
   if(!db.threads.some(t=>t.id===r.id))db.threads.unshift({id:r.id,project:pid,path,name:text.slice(0,80),model:r.model});
   select(pid,r.id,path);feed.replaceChildren(bubble);bubble.classList.remove('outgoing');chat.scrollTop=chat.scrollHeight;setTimeout(()=>catalog().catch(()=>{}),2000);
   if(localStorage.follow==='yes')followId=r.id;
  }else {show(r,!answer&&!steer&&!quote&&!files.length?bubble:null);if(answer||steer)bubble.remove()}
 }catch(e){
  if(persisted&&!e.network)rememberDelivery(old,null);
  if(!accepted){bubble.remove();if(empty)feed.append(empty);draft.value=original;chips();showQuote();if(began)Pad.abort(nonce)}
  if(e.lockedTurn&&!accepted&&deviceTask&&!isNew&&!steer)waitForWriter(e.lockedTurn,files.map(({id,name,size})=>({id,name,size})),retry?.since);else say(e.message)
 }finally{uploading='';writing=false;draft.readOnly=restartChoice(current?.question)||false;resize();if(!isNew||!accepted)poll(true)}
}
async function catalog(){
 if(loading)return loading;
 loading=rpc('catalog',{revision:db.revision}).then(r=>{
  if(r.unchanged){connect(true);return}
  if(r.warning&&db.warning!==r.warning)say(r.warning);
  db=r;renderModel();const matched=db.projects.find(p=>p.aliases?.includes(pid));if(matched&&!writing){pid=matched.id;if(!tid&&$('draft').value)save();localStorage.last=JSON.stringify([pid,tid,path])}if(proj())$('cwd').textContent=proj().name;syncLabel();connect(true);meter();tree();
  if(pos<0){
   let last;try{last=JSON.parse(localStorage.last)}catch{}
   const t=db.threads.find(t=>t.id===last?.[1]);const p=db.projects.find(p=>p.id===last?.[0]||p.aliases?.includes(last?.[0]));
   if(t)select(t.project,t.id,t.path);else if(p)select(p.id,'',p.paths.includes(last[2])?last[2]:'');else select(db.projects[0]?.id||'')
  }
 }).finally(()=>loading=false);return loading
}
function info(){quotaPanel()}
$('open').onclick=()=>folders(false);$('create').onclick=()=>folders(true);
$('link').onclick=$('account').onclick=info;
$('sort').onclick=()=>menu('项目排序',[['跟随电脑',()=>{localStorage.sort='desktop';tree()}],['全部项目',()=>{localStorage.sort='all';tree()}],['最近使用',()=>{localStorage.sort='time';tree()}],['项目名称',()=>{localStorage.sort='name';tree()}]]);
$('panel').onclick=()=>side(document.body.classList.contains('hide'));$('veil').onclick=()=>side(false);

$('title').onclick=$('where').onclick=()=>projectMenu(proj());$('more').onclick=()=>menu('对话操作',[
 ...(tid?[['在电脑打开此对话',openSelected,'monitor'],[current?.older?'复制最近对话':'复制对话',()=>copy(current?.messages.filter(m=>m.role!=='activity').map(m=>m.role==="assistant"?cleanReply(m.text):readable(m.text)).join('\n\n')||''),'copy'],['回到最新消息',()=>$('chat').scrollTop=$('chat').scrollHeight,'down']]:[]),
 ['外观与配色',themeMenu,'palette'],['切换项目',picker,'folder'],['清空输入',()=>{$('draft').value='';save();resize()},'close']
]);


$('reload').onclick=()=>catalog().then(()=>say('项目列表已更新')).catch(error);
$('search').onclick=$('recent').onclick=()=>search();
$('new').onclick=()=>start(proj());$('close').onclick=close;
$('draft').oninput=()=>{clearHold();save();resize()};$('draft').onkeydown=e=>{if(e.key==='Enter'&&e.ctrlKey&&!e.isComposing)submit()};
$('send').onclick=()=>submit();
$('modal').oncancel=e=>{e.preventDefault();if(!$('close').disabled)close()};
window.goBack=()=>{if($('modal').open){if(!$('close').disabled)close();return true}if(narrow()&&!document.body.classList.contains('hide')){side(false);return true}if(pos>0){go(-1);return true}return false};
window.addEventListener('offline',()=>{if(window.viaCloud){connect(false);stale=!!tid;ready()}});
window.addEventListener('online',()=>window.refreshPad());
window.refreshPad=()=>{wifiLabel();if(mode!=='pc')probeWifi(true);if($('modal').open&&$('modal').classList.contains('quotaPanel'))quotaPanel();if(!writing){meter();if(tid){stale=true;ready()}catalog().catch(()=>{});poll(true)}};
const chat=$('chat');
function updateJump(){
 const near=chat.scrollHeight-chat.clientHeight-chat.scrollTop<95;
 $('latest').hidden=near;
 if(near)$('unread').textContent='';
}
chat.addEventListener('scroll',updateJump,{passive:true});
new ResizeObserver(updateJump).observe(chat);
$('latest').onclick=()=>{chat.scrollTop=chat.scrollHeight;updateJump()};

setInterval(meter,30000);
async function computerPreview(){
 const body=modal('截取电脑主屏'),ver=modalVersion,selected=mode;
 body.append(el('div','path','将截取「'+(db.device||'电脑')+'」当前主屏一次，可能包含私人内容。仅在本机预览，不自动发给 Codex。'));
 action('取消',close);
 let token;
 const ok=action('确认截图',async()=>{
  if(!token||ok.disabled||ver!==modalVersion||selected!==mode)return;
  const grant=token;token=null;ok.disabled=true;$('actions').replaceChildren();body.textContent='正在获取主屏画面…';
  try{
   const r=await rpc('previewScreen',{token:grant,mode:selected,confirm:true});
   if(ver!==modalVersion||!$('modal').open||document.hidden)return;
   const img=el('img','fullPhoto screenPreview');img.alt='电脑主屏';img.src=r.src;
   img.onclick=()=>img.classList.toggle('zoom');
   $('mt').textContent='电脑主屏 · 点按缩放';body.replaceChildren(img);
  }catch(e){if(ver===modalVersion){body.replaceChildren();error(e)}}
 },true);
 ok.disabled=true;
 const cleanup=()=>{
  if(ver===modalVersion&&$('modal').open&&!document.hidden)return;
  $('modal').removeEventListener('close',cleanup);
  document.removeEventListener('visibilitychange',cleanup);
  if(!$('modal').open)body.replaceChildren();
  else if(ver===modalVersion){body.replaceChildren();close()}
 };
 $('modal').addEventListener('close',cleanup);
 document.addEventListener('visibilitychange',cleanup);
 try{
  let r;
  try{r=await rpc('prepareScreen',{mode:selected})}
  catch(e){
   if(ver!==modalVersion||document.hidden||!$('modal').open||!e.message.includes('连接中断'))throw e;
   r=await rpc('prepareScreen',{mode:selected});
  }
  if(ver===modalVersion&&r.token){token=r.token;ok.disabled=false}
 }catch(e){if(ver===modalVersion)error(e)}
}
$('attach').onclick=()=>{
 const key=draftKey(),rows=[['选择图片',()=>Pad.pick(key,true)],['选择文件',()=>Pad.pick(key,false)]];
 if(mode!=='pad')rows.push(['截取电脑主屏',computerPreview,'monitor']);
 menu('添加附件',rows,'每个文件最多 20 MB，最多 5 个。发送时保存到电脑。')
};
function startIntro(){
 const cover=$('launch'),layout=$('layout');
 layout.inert=true;
 const start=performance.now(),min=matchMedia('(prefers-reduced-motion:reduce)').matches?0:1550;
 function finish(){
  clearInterval(check);
  requestAnimationFrame(()=>{
   cover.classList.add('exit');
   setTimeout(()=>{layout.inert=false;cover.remove();motion()},min?620:0);
  });
 }
 const check=setInterval(()=>{
  const elapsed=performance.now()-start;
  if(canEnter(online,db.device,pos>=0,tid,current,stale)&&elapsed>=min)return finish();
 },80);
}
const motion=thinkingMotion();
startIntro();
connect(false);
let nextCatalog=0,wakeTimer,backoff=1800;
function syncLoop(){
 clearTimeout(wakeTimer);
 if(document.hidden)return;
 if(!writing){
  if(online)resumeDelivery();
  if(online&&mode!=='pc')probeWifi();
  if(!online||!db.device||Date.now()>=nextCatalog||!$('sync').hidden){
   nextCatalog=Date.now()+30000;catalog().catch(()=>{});
  }
  if(online&&tid)poll();
  else if(online&&db.device)pulse();
 }
 backoff=online?1800:Math.min(9000,backoff*1.45);
 wakeTimer=setTimeout(syncLoop,!online?backoff:current?.partial&&!current.partial.complete?380:current?.busy?950:writing||current?.question||$('launch')?1800:5000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(wakeTimer);else syncLoop()});
syncLoop();
$('mode').onclick=modeMenu;
