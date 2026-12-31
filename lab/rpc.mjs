import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
export async function connect(onRequest,onEvent,exe='codex',env=process.env,flags=[]){
 const p=spawn(exe,['app-server','--stdio',...flags],{env,windowsHide:true,stdio:['pipe','pipe','ignore']});
 let seq=0,done;
 const pending=new Map();
 let stopped=false;
 const alive=()=>!stopped&&p.stdin.writable;
 const stop=()=>{
  stopped=true;
  for(const cb of pending.values())cb({error:{message:'Codex 服务已退出，请刷新核实'}});
  pending.clear();
 };
 p.once('exit',stop);p.once('error',stop);p.stdin.on('error',stop);
 const send=obj=>alive()&&p.stdin.write(JSON.stringify(obj)+'\n');
 function rpc(method,params){
  if(!alive())return Promise.reject(Error('Codex 服务未连接'));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout'))},30000);
   pending.set(id,m=>{clearTimeout(timer);m.error?reject(Error(m.error.message)):resolve(m.result)});
   send({method,id,params});
  });
 }
 createInterface({input:p.stdout}).on('line',line=>{
  let m;try{m=JSON.parse(line)}catch{return}
  if(m.method && m.id===undefined)onEvent?.(m); if(!m.method){pending.get(m.id)?.(m);pending.delete(m.id)}
  else if(m.method==='turn/completed')done?.(m.params);
  else if(m.id!==undefined&&onRequest?.(m,result=>send({id:m.id,result})))return; else if(m.id!==undefined)send({id:m.id,error:{code:-32601,message:'Unsupported in isolated lab'}});
 });
 const close=()=>{p.stdin.end();setTimeout(()=>p.kill(),1000).unref()};
 try{await rpc('initialize',{clientInfo:{name:'padbridge',version:'0.1'},capabilities:{experimentalApi:true}});send({method:'initialized'})}catch(e){close();throw e}
 async function turn(threadId,text){
  let timer;
  try{
   const end=new Promise((resolve,reject)=>{
    done=e=>{if(e.threadId===threadId)resolve(e.turn)};
    timer=setTimeout(()=>reject(Error('turn timeout')),90000);
   });
   await rpc('turn/start',{threadId,input:[{type:'text',text,text_elements:[]}],effort:'low'});
   const t=await end;
   if(t.status!=='completed')throw Error(t.error?.message??t.status);
  }finally{clearTimeout(timer);done=null}
 }
 return {rpc,turn,close,alive};
}
export const options={cwd:process.cwd(),sandbox:'read-only',approvalPolicy:'never'};


