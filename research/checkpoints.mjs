import {watch,statSync,openSync,closeSync,readSync} from 'node:fs';
import {globSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep,join} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';

export function checkpoint({type,payload:p,timestamp}) {
  if (!p) return;
  if(type==='response_item' && p.type==='message' && p.role==='user'){
    const match=p.content?.[0]?.text?.trim().match(/^<send_user_message_question_reply>([\s\S]+)<\/send_user_message_question_reply>$/);
    if(!match)return;
    try{
      const replies=JSON.parse(match[1]).map(q=>{
        const [method,id,index]=JSON.parse(q.questionItemId);
        if(method!=='request_user_input_async'||!id||!Number.isInteger(index))throw Error();
        return {id,index,title:q.question,answer:q.answer};
      });
      if(replies.length)return {kind:'question.reply',id:p.id??timestamp,timestamp,replies};
    }catch{return}
  }
  if(type==='event_msg' && p.type==='task_complete' && p.turn_id)
    return {kind:'turn.completed',timestamp,id:p.turn_id,text:p.last_agent_message};
  if(type==='response_item' && p.type==='function_call' &&
    ['request_user_input_async','request_user_input'].includes(p.name) && p.call_id){
    let questions;
    try {questions=JSON.parse(p.arguments).questions} catch {return}
    if(Array.isArray(questions)&&questions.length&&questions.every(q=>typeof (q?.title??q?.question)==='string'))
      return {kind:'question.observed',timestamp,id:p.call_id,questions,answerable:false};
  }
}

// Keep partial UTF-8 lines until the writer finishes the record.
export function reader(file,emit){
  let offset=0,tail=Buffer.alloc(0),ino;
  return ()=>{
    const s=statSync(file);
    if(s.ino!==ino||s.size<offset){offset=0;tail=Buffer.alloc(0);ino=s.ino}
    if(s.size===offset)return;
    const fd=openSync(file,'r');
    try{
      while(offset<s.size){
        const b=Buffer.alloc(Math.min(s.size-offset,262144));
        const n=readSync(fd,b,0,b.length,offset);
        if(!n)break;
        offset+=n;
        const data=Buffer.concat([tail,b.subarray(0,n)]);
        let start=0,end;
        while((end=data.indexOf(10,start))!==-1){
          let row;
          try{row=JSON.parse(data.toString('utf8',start,end))}catch{throw Error('Invalid JSONL record')}
          start=end+1;
          const event=checkpoint(row);
          if(event)emit(event);
        }
        tail=Buffer.from(data.subarray(start));
      }
    }finally{closeSync(fd)}
  };
}

export function watchCreates(root,emit){
  root=resolve(root);
  const pending=new Map();
  const w=watch(root,{recursive:true},(type,name)=>{
    if(type!=='rename'||!name)return;
    const path=relative(root,resolve(root,name));
    if(!path||isAbsolute(path)||path.split(sep).some(x=>x.startsWith('.')||['node_modules','dist','build'].includes(x)))return;
    clearTimeout(pending.get(path));
    pending.set(path,setTimeout(()=>{
      pending.delete(path);
      if(statSync(join(root,path),{throwIfNoEntry:false})?.isFile())
        emit({kind:'file.createdOrRenamed',path});
    },150));
  });
  return ()=>{w.close();for(const t of pending.values())clearTimeout(t)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const id=process.env.CODEX_THREAD_ID;
  if(!/^[a-f0-9-]{36}$/i.test(id??''))throw Error('Missing thread ID');
  const root=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions');
  const files=globSync('**/*'+id+'.jsonl',{cwd:root});
  if(files.length!==1)throw Error('Need exactly one session file');
  const seen=new Set(),counts={},pending=new Map();
  let live=false;
  const poll=reader(join(root,files[0]),e=>{
    const key=e.kind+e.id;
    if(seen.has(key))return;
    seen.add(key);
    if(e.kind==='question.observed')pending.set(e.id,e.questions.map(q=>q.title??q.question));
    if(e.kind==='question.reply')for(const r of e.replies){
      const titles=pending.get(r.id);
      if(typeof r.title==='string'&&titles?.[r.index]===r.title&&typeof r.answer==='string'){
        titles[r.index]=null;
        counts.matchedAnswers=(counts.matchedAnswers??0)+1;
        if(titles.every(t=>t===null))pending.delete(r.id);
      }
    }
    counts[e.kind]=(counts[e.kind]??0)+1;
    if(live)console.log(e.timestamp,e.kind);
  });
  poll();
  console.log('History (counts only)',counts);
  if(process.argv.includes('--watch')){
    live=true;
    const stop=watchCreates(process.cwd(),e=>console.log(e.kind,e.path));
    const interval=setInterval(poll,750);
    process.once('SIGINT',()=>{clearInterval(interval);stop()});
  }
}
