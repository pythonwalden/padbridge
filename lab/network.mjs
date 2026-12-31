import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';

const zip=promisify(gzip);
export async function relayPayload(text,enabled){
 if(!enabled||text.length<2048||text.length>8*1024*1024)return text;
 const raw=Buffer.from(text);
 if(raw.length>8*1024*1024)return text;
 const packed=await zip(raw,{level:1});
 return packed.length<raw.length*0.9?packed:text;
}
export function seal(key,plain,aad){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(aad));
 return Buffer.concat([iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]).toString('base64');
}
export function unseal(key,wire,aad){
 const data=Buffer.from(wire,'base64');
 if(data.length<29)throw Error('short');
 const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
 cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(data.subarray(-16));
 return Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString('utf8');
}
export function accept(key,wire,used,now=Date.now()){
 const {time,body,compression}=JSON.parse(unseal(key,wire,'pad-request-v1'));
 if(!Number.isSafeInteger(time)||Math.abs(now-time)>300000||typeof body!=='string'||body.length>145000||body.length>8000&&JSON.parse(body).action!=='upload')throw Error('expired');
 const id=Buffer.from(wire,'base64').subarray(0,12).toString('base64');
 for(const [iv,expiry] of used){if(expiry>=now)break;used.delete(iv)}
 if(used.has(id)||used.size>=10000)throw Error('duplicate');
 used.set(id,now+600000);
 return {body,id,compressed:compression==='gzip'};
}
export function startRelay(base,localKey){
 if(!existsSync(base+'relay.json')||!existsSync(base+'relay.key'))return;
 const key=readFileSync(base+'relay.key');
 const {host,endpoint}=JSON.parse(readFileSync(base+'relay.json','utf8'));
 if(key.length!==32||!/^[a-z0-9_-]+@[\w.-]+$/i.test(host)||!endpoint.startsWith('https://'))throw Error('relay configuration');
 const route=new URL(endpoint).pathname,used=new Map();
 let child,attempt=0,count=0;
 function tunnel(){
  const p=child=spawn('ssh.exe',['-NT','-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=10','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=2','-i',base+'pad-tunnel','-R','127.0.0.1:29763:127.0.0.1:19765',host],{stdio:'ignore',windowsHide:true});
  const at=Date.now();
  p.once('error',()=>console.warn('relay ssh unavailable'));
  p.once('close',()=>{attempt=Date.now()-at>60000?0:Math.min(5,attempt+1);setTimeout(tunnel,1000*2**attempt).unref()});
 }
 process.once('exit',()=>child?.kill());
 const server=createServer({requestTimeout:12000,headersTimeout:9000},async(req,res)=>{
  const deny=()=>{res.writeHead(403);res.end()};
  if(req.method!=='POST'||req.url!==route)return deny();
  let wire='';req.setEncoding('ascii');
  try{
   for await(const part of req){wire+=part;if(wire.length>410000)return deny()}
   const {body,id,compressed}=accept(key,wire,used);
   const r=await fetch('http://127.0.0.1:19763/api',{method:'POST',headers:{'X-Lab':localKey},body,redirect:'error',signal:AbortSignal.timeout(34000)});
   if(!r.ok)return deny();
   const result=seal(key,await relayPayload(await r.text(),compressed),'pad-response-v1:'+id);
   if(count++%100===0)console.log('relay authenticated',count);
   res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'});res.end(result);
  }catch{deny()}
 });
 server.on('error',e=>console.warn('relay listener',e.code));
 server.listen(19765,'127.0.0.1',tunnel);
}
