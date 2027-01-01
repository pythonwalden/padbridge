function meter(){
 const w=db.windows?.find(x=>x.windowDurationMins===10080)||db.windows?.[0];
 $('ring').style.setProperty('--left',(w?Math.max(0,100-w.usedPercent):0)+'%');
 $('remaining').textContent=w?countdown(w.resetsAt):'额度暂不可用';
 if($('modal').open&&$('modal').classList.contains('quotaPanel'))quotaPanel();
 $('account').title=w?(w.windowDurationMins===10080?'每周限额':'额度')+' · 剩余 '+(100-w.usedPercent)+'%':'电脑连接';
}
function markdown(b,text,linked=[]){
 text=cleanReply(text,'markdown');
 const renderer=new marked.Renderer(),refs=[];
 renderer.image=token=>{
  const im=linked.find(img=>img.href===token.href);
  if(!im)return '<span>图片暂不可用</span>';
  refs.push(im);
  return '<span class="padImage'+refs.length+'"></span>'
 };
 const normalLink=renderer.link;
 renderer.link=function(token){
  const im=linked.find(img=>img.href===token.href);
  if(!im)return normalLink.call(this,token);
  refs.push({...im,caption:token.text||im.name});
  return '<span class="padImage'+refs.length+'"></span>'
 };
 const safe=DOMPurify.sanitize(marked.parse(text,{breaks:true,renderer}),{
  ALLOWED_TAGS:['span','h1','h2','h3','h4','h5','h6','p','strong','em','del','blockquote','ul','ol','li','br','hr','pre','code','table','thead','tbody','tr','th','td','a'],
  ALLOWED_ATTR:['class','href','start'],ALLOW_DATA_ATTR:false,RETURN_DOM_FRAGMENT:true
 });
 for(const node of safe.querySelectorAll('[class]')){
  if(/^padImage[0-9]+$/.test(node.className)&&node.tagName==='SPAN')continue;
  if(node.tagName!=='CODE'||!/^language-[\w+#.-]+$/.test(node.className))node.removeAttribute('class');
 }
 for(const link of safe.querySelectorAll('a')){
  const url=link.getAttribute('href')||'';
  link.removeAttribute('href');
  if(/^https?:\/\//i.test(url)){
   try{
    const target=new URL(url);
    if(!target.username&&!target.password&&['github.com','www.github.com','gist.github.com'].includes(target.hostname)){
     // Primer Octicons mark-github-16, MIT (vendor/octicons-license.md).
     const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');
     mark.setAttribute('viewBox','0 0 16 16');
     mark.setAttribute('aria-hidden','true');
     const shape=document.createElementNS(mark.namespaceURI,'path');
     shape.setAttribute('d','M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656');
     mark.append(shape);link.prepend(mark);link.classList.add('githubLink');
    }
   }catch{} // Malformed URLs retain the normal copy action.
  }
  if(url){link.title='复制链接';link.onclick=()=>copy(url)}
 }
 for(const pre of safe.querySelectorAll('pre')){
  const bar=el('div','codebar',pre.firstElementChild?.className.slice(9)||'代码');
  bar.append(btn('复制代码',()=>copy(pre.textContent),'copy'));pre.before(bar);
 }
 for(const t of safe.querySelectorAll('table')){
  const wrap=el('div','tablewrap');t.before(wrap);wrap.append(t)
 }
 for(const [i,im] of refs.entries()){
  const marker=safe.querySelector('.padImage'+(i+1));
  if(!marker)continue;
  if(!im.caption){marker.replaceWith(photoButton(im));continue}
  const link=el('button','pictureLink',im.caption);
  link.type='button';link.title=im.name;
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 16 16');icon.setAttribute('aria-hidden','true');
  const path=document.createElementNS(icon.namespaceURI,'path');
  path.setAttribute('d','M4 1.75h8A2.25 2.25 0 0 1 14.25 4v8A2.25 2.25 0 0 1 12 14.25H4A2.25 2.25 0 0 1 1.75 12V4A2.25 2.25 0 0 1 4 1.75ZM2 11l3.75-4 4.5 4.7 1.7-1.8 2.15 2.3M11.8 5a1.05 1.05 0 1 1-2.1 0 1.05 1.05 0 1 1 2.1 0Z');
  icon.append(path);link.prepend(icon);
  link.onclick=()=>openPhoto(im);
  marker.replaceWith(link);
 }
 b.classList.add('md');b.append(safe);
}
function attachments(key=draftKey()){
 return JSON.parse(localStorage.getItem('files:'+key)||'[]');
}
function picked(key,file){
 if(!file)return say('无法读取文件，请选择非空、20 MB 以内的文件');
 const list=attachments(key);
 if(list.length>=5){Pad.discard(file.id);return say('每条消息最多 5 个附件')}
 list.push(file);
 try{localStorage.setItem('files:'+key,JSON.stringify(list))}catch{Pad.discard(file.id);return say('草稿空间不足')}
 chips();ready();
}
function chips(){
 const box=$('chips'),key=draftKey(),list=attachments(key);
 box.replaceChildren();box.hidden=!list.length;
 for(const f of list){
  const chip=btn('',()=>{
   if(writing)return;
   localStorage.setItem('files:'+key,JSON.stringify(list.filter(x=>x.id!==f.id)));
   Pad.discard(f.id);chips();ready();
  });
  if(f.thumb){const img=el('img');img.src='data:image/jpeg;base64,'+f.thumb;chip.append(img)}
  chip.append(el('span','',f.name),el('small','',Math.ceil(f.size/1024)+' KB'),'×');chip.title='移除 '+f.name;box.append(chip)
 }
}
let uploading='';
async function sendFiles(list){
 for(const f of list){
  let offset=0;
  while(offset<f.size){
   uploading='上传 '+f.name+' · '+Math.floor(offset*100/f.size)+'%';ready();
   const until=Date.now()+90000;
   let next;
   for(let n=0;;n++){
    const fast=!n&&['USB','局域网'].includes(window.linkRoute)&&f.size-offset>30720;
    const data=fast&&Pad.largeChunk?Pad.largeChunk(f.id,offset):Pad.chunk(f.id,offset);
    if(!data)throw Error('找不到附件，请移除后重选');
    try{({next}=await rpc('upload',{id:f.id,name:f.name,size:f.size,offset,data}));break}
    catch(e){
     if(!e.network||Date.now()>=until)throw e;
     uploading='等待续传 · '+Math.floor(offset*100/f.size)+'%';ready();
     await delayDelivery(Math.min(4000,400*2**Math.min(n,4)));
    }
   }
   if(!Number.isInteger(next)||next<=offset||next>f.size)throw Error('附件进度不一致');
   offset=next;
  }
 }
 uploading='';ready();
 return list.map(({id,name,size})=>({id,name,size}));
}

function quotaPanel(){
 const m=modal('使用额度');
 $('modal').classList.add('quotaPanel');
 const w=db.windows?.find(x=>x.windowDurationMins===10080)||db.windows?.[0];
 const left=w?Math.min(100,Math.max(0,100-w.usedPercent)):null;
 const cap=el('div','cap');
 cap.append(el('span','',w?.windowDurationMins===10080?'本周剩余':'当前剩余'),el('strong','',left===null?'—':left+'%'));
 const bar=el('div','gauge'),fill=el('div');
 fill.style.width=(left||0)+'%';bar.append(fill);
 const reset=el('div','reset');
 const clock=el('span','',w?.resetsAt?countdown(w.resetsAt):'暂无刷新时间');clock.id='resetClock';
 reset.append(clock);
 if(w?.resetsAt)reset.append(el('span','',new Date(w.resetsAt*1000).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})));
 m.append(cap,bar,reset);
 const prefs=el('div','prefs');
 function row(label,key,fn,value){
  const b=btn(label,fn,key);
  b.append(el('span','grow'));
  if(typeof value==='boolean'){
   b.setAttribute('role','switch');b.setAttribute('aria-checked',String(value));b.append(el('i','toggle'))
  }else b.append(el('small','',value),icon(el('span','arrow'),'down'));
  prefs.append(b);return b
 }
 row('任务完成通知','bell',()=>Pad.notifications(),Pad.enabled()?'已开启':'未开启');
 const follow=localStorage.follow==='yes';
 row('首轮完成后电脑自动跳转','monitor',()=>{localStorage.follow=follow?'no':'yes';quotaPanel()},follow);
 if(db.service&&!follow)row('自动归入电脑项目','folder',()=>{localStorage.autoGroup=automatic()?'off':'on';quotaPanel()},automatic());
 if(db.service&&!follow)prefs.append(el('div','costNote','不切换电脑页面，每批额外用一次 Codex 请求'));
 m.append(prefs);
 const routes={auto:'自动选择',direct:'仅直连',lan:'仅局域网',bt:'仅蓝牙'};
 const foot=btn('',()=>menu('电脑连接',[
  ['连接方式 · '+routes[Pad.routeMode()],()=>menu('连接方式',Object.entries(routes).map(([key,label])=>[label+(key===Pad.routeMode()?' ✓':''),()=>{Pad.chooseRoute(key);catalog().then(()=>say('已连接 · '+window.linkRoute)).catch(()=>say('连接失败，请检查设备或切换连接方式'))},'monitor']),'自动选择依次尝试 USB、局域网、蓝牙和中转。其余模式不走中转。局域网需要无线调试。'),'monitor'],
  ['刷新连接',()=>catalog().then(()=>say('已刷新')).catch(error),'reload'],
  ['复制项目路径',()=>copy(path),'copy'],
  ['返回使用额度',quotaPanel,'left']
 ],[db.device,path,db.quota,db.service?'自动归入电脑项目每批使用一次 Codex 请求。开启电脑自动跳转时暂停归组。':''].filter(Boolean).join('\n\n')));
 foot.className='connection';
 foot.append(el('i',online?'connected':''),el('span','',online?(window.linkRoute||(window.viaCloud?'中转':'USB'))+' 已连接':'电脑离线'),el('span','grow'),el('small','',db.device||'电脑连接'),icon(el('span','arrow'),'down'));
 m.append(foot);
}
function thinkingMotion(){
 const node=$('thinking');
 new MutationObserver(spinRings).observe(node,{attributes:true,attributeFilter:['hidden']});
 return spinRings;
}
const modes={pc:['电脑','monitor','处理电脑文件和项目'],pad:['小米平板 6','tablet','通过无线调试操作这台平板'],both:['双端协作','both','在电脑处理项目，在平板验证']};
let mode='pc';
const modeKey=()=> 'mode:'+(tid||'new:'+pid+':'+path);
function drawMode(){
 const stored=localStorage.getItem(modeKey());
 mode=Object.hasOwn(modes,stored)?stored:'pc';
 const [label,k]=modes[mode];icon($('modeIcon'),k);
 $('modeName').textContent=label;
 $('mode').classList.toggle('device',mode!=='pc');
 $('where').hidden=mode==='pad';
 $('target').hidden=!!tid||mode==='pad';
}
function modeMenu(){
 const box=modal('控制目标');
 for(const [id,[title,key,hint]] of Object.entries(modes)){
  const b=btn('',()=>{
   if(writing||current?.busy)return;
   if(mode!==id)clearHold();localStorage.setItem(modeKey(),id);drawMode();close();
   if(id!=='pc'&&!Pad.overlay())menu('开启悬浮控制条',[['打开系统设置',()=>Pad.permission()]],'请允许 Codex 显示在其他应用上层，方便随时暂停、停止和返回。')
  },key,'targetChoice');
  const group=el('span','modeText');group.append(el('strong','',title),el('small','',hint));b.append(group);
  b.disabled=writing||!!current?.busy||!!current?.question; if(mode===id)b.append(el('span','modeCheck','✓'));
  box.append(b)
 }
 const state=el('div','modeHint');state.id='wireState';box.append(state);
 box.append(btn('一键修复无线调试',()=>{Pad.repairWifi();setTimeout(()=>probeWifi(true),1500)},'reload'));
 const toggle=btn('',()=>{Pad.autoWifi(!Pad.automaticWifi());setTimeout(()=>{if($('wireState'))modeMenu()},400)});toggle.id='autoWifi';box.append(toggle);wifiLabel();probeWifi(true);
}

const reads=JSON.parse(localStorage.padRead||'{}');
function rememberBadges(b){
 if(!localStorage.padRead){
  Object.assign(reads,b.done);
  localStorage.padRead=JSON.stringify(reads);
 }
}
function badgeFor(id){
 if(db.waiting?.includes(id))return 'ask';
 if(db.badges?.live?.includes(id))return 'running';
 if((db.badges?.done?.[id]||0)>(reads[id]||0))return 'unseen';
 return '';
}
function decorateThread(b){
 const kind=badgeFor(b.dataset.thread);
 if((b.dataset.state||'')===kind)return;
 b.dataset.state=kind;
 b.querySelector('.badge')?.remove();
 if(!kind)return;
 const badge=el('span','badge '+kind,kind==='ask'?'?':'');
 badge.title={ask:'等待回答',running:'正在思考',unseen:'已完成 · 未读'}[kind];
 badge.setAttribute('aria-label',badge.title);b.append(badge);
 if(kind==='running')queueMicrotask(spinRings);
}
function updateBadges(r,opened=false){
 if(r.projectStamp&&r.projectStamp!==db.projectStamp&&!loading)catalog().catch(()=>{});
 if(!r.badges)return;
 const previous=db.badges;db.badges=r.badges;
 const done=r.badges.done[tid];
 let changed=JSON.stringify(previous)!==JSON.stringify(r.badges);
 if(opened&&!document.hidden&&!r.busy&&done&&done>(reads[tid]||0)){
  reads[tid]=done;localStorage.padRead=JSON.stringify(reads);changed=true;
 }
 if(JSON.stringify(db.waiting)!==JSON.stringify(r.waiting)){
  db.waiting=r.waiting;db.revision=null;tree();return
 }
 if(changed){
  if(r.badges.live.some(id=>!previous?.live?.includes(id)))tree();
  else document.querySelectorAll('.thread[data-thread]').forEach(decorateThread);
 }
}
function spinRings(){
 document.documentElement.classList.toggle('rest',document.hidden||document.getElementById('modal').open||!!document.getElementById('launch'));
}
new MutationObserver(spinRings).observe(document.getElementById('modal'),{attributes:true,attributeFilter:['open']});
new MutationObserver(spinRings).observe(document.body,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',spinRings);

let wifiPending=false,wifiDue=0,wifiOk=null,delayWifi=3000;
function wifiLabel(){
 if($('autoWifi'))$('autoWifi').textContent='启动后自动恢复无线调试　'+(Pad.automaticWifi()?'已开启':'已关闭');
 const state=$('wireState');
 if(state){state.textContent=wifiOk===null?'正在检查无线调试…':wifiOk?'●  无线调试已连接':'无线调试未连接 · 请检查同一 Wi-Fi 和配对';state.classList.toggle('linked',wifiOk===true)}
 $('mode').dataset.wifi=wifiOk===null?'checking':wifiOk?'online':'offline';
}
async function probeWifi(force=false){
 if(document.hidden||wifiPending||!force&&Date.now()<wifiDue)return;
 wifiPending=true;
 try{const r=await rpc('control',{op:'probe'});wifiOk=!!r.online}
 catch{wifiOk=false}
 finally{wifiPending=false;delayWifi=wifiOk?3000:Math.min(delayWifi*1.6,30000);wifiDue=Date.now()+(wifiOk?30000:delayWifi);wifiLabel()}
}
function readable(text){
 const pairs=answerPairs(text);
 if(pairs)return pairs.map(x=>x.question+'\n'+x.answer).join('\n');
 const parsed=quotedMessage(splitAttachment(text)?.body??text);
 return [...parsed.quotes.map(x=>'> '+cleanReply(x.text)+(x.comment?'\n'+x.comment:'')),parsed.body].join('\n');
}
function quoteImages(text){
 return (current?.messages||[]).flatMap(m=>m.linked||[]).filter(im=>text.includes(im.href));
}
function renderReference(text,linked=[]){
 const wrap=el('div','reference'),excerpt=el('div','excerpt');
 try{markdown(excerpt,text,linked)}catch{excerpt.textContent=cleanReply(text)}
 const photos=Array.from(excerpt.querySelectorAll('button.photo'));
 const head=el('div','refHead','引用 · Codex');
 wrap.append(head);
 if(photos.length){
  const row=el('div','refPhotos');row.append(...photos);wrap.append(row);
  excerpt.querySelectorAll('p:empty').forEach(e=>e.remove())
 }
 if(excerpt.textContent.trim())wrap.append(excerpt);
 if(excerpt.textContent.trim()&&(text.length>65||excerpt.children.length>1||text.split('\n').length>2)){
  const summary=el('div','refSummary',excerpt.firstElementChild?.textContent.trim()||excerpt.textContent.trim());
  wrap.insertBefore(summary,excerpt);
  wrap.classList.add('foldable');
  const more=btn('展开',()=>{const open=wrap.classList.toggle('expanded');more.firstChild.textContent=open?'收起':'展开'});
  head.append(more)
 }
 return wrap;
}
function showQuote(){
 const q=$('quoted'),text=localStorage.getItem('quote:'+draftKey());
 q.hidden=!text;q.textContent='';
 if(text){
  const preview=el('div');try{markdown(preview,text)}catch{preview.textContent=cleanReply(text)}
  const image=quoteImages(text)[0];
  if(image){
   const thumb=el('img');thumb.alt='图片';
   const loaded=Array.from(document.querySelectorAll('.photo')).find(b=>b.dataset.image===image.id&&b.firstElementChild);
   if(loaded)thumb.src=loaded.firstElementChild.src;
   else rpc('photo',{id:image.id}).then(r=>thumb.src=r.src).catch(()=>thumb.remove());
   q.append(thumb)
  }
  q.append(el('span','',preview.textContent.replaceAll('图片暂不可用','').trim()||image?.alt||'图片'),'×');q.title='取消引用';
  q.onclick=()=>{if(!writing){localStorage.removeItem('quote:'+draftKey());showQuote()}}
 }
}
function addQuote(b,body){
 if(writing||current?.question)return say('请在普通消息中引用');
 const sel=getSelection(),picked=sel?.rangeCount&&b.contains(sel.anchorNode)&&b.contains(sel.focusNode)?sel.toString().trim():'';
 const text=picked||body;
 if(text.length>4800)return say('回复较长，请长按较短的段落再引用');
 localStorage.setItem('quote:'+draftKey(),text);
 sel?.removeAllRanges();showQuote();$('draft').focus();
}
const photosWaiting=[];
let fetchingPhoto=false;
function requestPhoto(button,priority=false){
 if(button.photoQueued||button.photoSettled)return;
 button.photoQueued=true;
 observePhotos.unobserve(button);
 if(priority)photosWaiting.unshift(button);else photosWaiting.push(button);
 loadPhotos();
}
async function loadPhotos(){
 if(fetchingPhoto)return;
 fetchingPhoto=true;
 try{
  while(photosWaiting.length){
   const b=photosWaiting.shift();
   if(!b.isConnected)continue;
   try{
    const {src}=await rpc('photo',{id:b.dataset.image});
    const im=el('img');im.alt=b.title;im.src=src;await im.decode();
    const chat=$('chat'),follow=chat.scrollHeight-chat.scrollTop-chat.clientHeight<96;
    b.replaceChildren(im);
    if(follow)chat.scrollTop=chat.scrollHeight;
   }catch{b.textContent='图片暂不可用 · 点按重试'}
   finally{b.photoSettled=true;b.photoWake?.();delete b.photoWake}
  }
 }finally{fetchingPhoto=false}
}
const observePhotos=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){
  requestPhoto(e.target)
 }
 loadPhotos();
},{rootMargin:'200px'});
new MutationObserver(changes=>{
 for(const change of changes)for(const child of change.removedNodes){
  if(child.nodeType!==1||child.isConnected)continue;
  if(child.matches('.photo'))observePhotos.unobserve(child);
  child.querySelectorAll('.photo').forEach(photo=>observePhotos.unobserve(photo));
 }
}).observe(document.body,{childList:true,subtree:true});
function photoButton(im){
 const b=el('button','photo','加载图片…');
 b.title=im.alt||im.name;b.dataset.image=im.id;b.quoteSource=im.raw;
 b.onclick=()=>openPhoto(im,b.querySelector('img'));
 observePhotos.observe(b);return b
}
async function openPhoto(im,thumb){
  const m=modal(im.name),ver=modalVersion;
  const large=el('img','fullPhoto');large.alt=im.name;
  if(thumb)large.src=thumb.src;
  m.append(large);
  large.onclick=()=>large.classList.toggle('zoom');
  try{const r=await rpc('photo',{id:im.id,large:true});if(ver===modalVersion)large.src=r.src}
  catch(e){if(ver===modalVersion)error(e)}
}
const palettes=[
 ['night','星夜',false],
 ['ink','石墨',false],
 ['forest','松林',false],
 ['blue','深海',false],
 ['paper','云白',true],
 ['sand','暖砂',true],
 ['hit','哈工大 · 雪霁',true],
 ['orbit','哈工大 · 星轨',false],
 ['iris','雾紫',true],
 ['clay','陶土',true],
 ['jade','青瓷',true],
 ['plum','绛夜',false]
];
function applyTheme(value){
 const [key,,light]=palettes.find(p=>p[0]===value)||palettes[0];
 document.documentElement.dataset.tone=light?'light':'dark';
 document.documentElement.dataset.theme=key;
 localStorage.appearance=key;
 const style=getComputedStyle(document.documentElement);
 window.Pad?.themeBars?.(style.getPropertyValue('--bg').trim(),light);
}
function themeMenu(){
 const box=modal('外观与配色'),grid=el('div','swatches');box.append(grid);
 for(const [key,label] of palettes){
  const b=btn('',()=>{applyTheme(key);for(const item of grid.children)item.setAttribute('aria-pressed',String(item===b))});
  b.setAttribute('aria-pressed',String(localStorage.appearance===key));
  const preview=el('div','sample');
  preview.dataset.theme=key;preview.setAttribute('aria-hidden','true');
  preview.append(el('i'),el('b'),el('em'));
  b.append(preview,el('span','',label));grid.append(b)
 }
}
applyTheme(localStorage.appearance);

function bindReply(node,body){
 let timer,x,y,part;
 const cancel=()=>{clearTimeout(timer);timer=null};
 function openActions(){
  cancel();
  if(!node.isConnected)return;
  const bar=el('dialog','messageActions');
  bar.setAttribute('aria-label','回复操作');
  document.body.append(bar);
  const text=part?.quoteSource||(body.length>4800?(part?.innerText?.trim()||body):body);
  const act=(label,icon,fn)=>btn(label,()=>{bar.close();fn()},icon);
  bar.append(act('复制','copy',()=>copy(text)),act('引用','quote',()=>addQuote(node,text)));
  
  bar.onclose=()=>bar.remove();
  bar.onclick=e=>{if(e.target===bar)bar.close()};
  bar.showModal();
  const r=bar.getBoundingClientRect();
  bar.style.left=Math.max(8,Math.min(x-r.width/2,innerWidth-r.width-8))+'px';
  bar.style.top=(y>r.height+28?y-r.height-18:y+18)+'px';
 }
 node.onpointerdown=e=>{
  cancel();
  if(!e.isPrimary||e.button!==0||e.target.closest('button:not(.photo),a,pre'))return;
  x=e.clientX;y=e.clientY;part=e.target.closest('button.photo,p,li,h1,h2,h3,h4,blockquote,table');
  timer=setTimeout(openActions,470);
 };
 node.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)cancel()};
 node.onpointerup=node.onpointercancel=cancel;
 node.oncontextmenu=e=>{if(!e.target.closest('pre,a'))e.preventDefault()};
}
