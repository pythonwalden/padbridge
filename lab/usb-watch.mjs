import {existsSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
const command=promisify(execFile);
export function maintainUsb(serial){
 if(!serial||!/^[A-Za-z0-9._-]+$/.test(serial))return;
 const adb=process.env.PAD_ADB||'adb.exe';
 const call=(...args)=>command(adb,['-s',serial,...args],{windowsHide:true,timeout:4200});
 let running=false,next=0;
 setInterval(async()=>{
  if(Date.now()<next||running||existsSync(join(process.env.LOCALAPPDATA,'PadBridge','usb-paused')))return;
  running=true;
  try{
   const {stdout}=await call('reverse','--list');
   if(!/\btcp:19763\s/.test(stdout)){
    await call('reverse','--no-rebind','tcp:19763','tcp:19763');
    console.log('USB restored');
   }
   next=Date.now()+14000;
  }catch{next=Date.now()+29000}finally{running=false}
 },5000).unref();
}

