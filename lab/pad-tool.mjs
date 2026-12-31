import {createInterface} from 'node:readline';
import {request} from 'node:http';
const [url]=process.argv.slice(2);
for await(const line of createInterface({input:process.stdin})){
 const {id}=JSON.parse(line);
 try{
  const data=await new Promise((resolve,reject)=>{
   const req=request(url,{method:'POST',headers:{'Content-Type':'application/json'}},res=>{
    let s='';res.setEncoding('utf8');res.on('data',c=>s+=c);res.on('end',()=>resolve(s));
   });
   req.on('error',reject);req.setTimeout(90000,()=>req.destroy());req.end(line);
  });
  if(id!=null)console.log(JSON.stringify(JSON.parse(data)));
 }catch{if(id!=null)console.log(JSON.stringify({jsonrpc:'2.0',id,error:{code:-32000,message:'平板控制已结束'}}))}
}
