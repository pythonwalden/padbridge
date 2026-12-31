import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
const execute=promisify(execFile);

// Fixed local capture only. Never pass request data to the command.
async function primary(){
 const command=`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -Name Display -Namespace Bridge -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();'
[void][Bridge.Display]::SetProcessDPIAware()
if([Bridge.Display]::GetForegroundWindow() -eq [IntPtr]::Zero){throw 'desktop unavailable'}
$r=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds
if($r.Width*$r.Height -gt 36000000){throw 'size'}
$b=[Drawing.Bitmap]::new($r.Width,$r.Height)
$g=[Drawing.Graphics]::FromImage($b)
$stream=[IO.MemoryStream]::new()
try{
 $g.CopyFromScreen($r.Location,[Drawing.Point]::Empty,$r.Size)
 $b.Save($stream,[Drawing.Imaging.ImageFormat]::Jpeg)
 [Console]::Write([Convert]::ToBase64String($stream.ToArray()))
}finally{$stream.Dispose();$g.Dispose();$b.Dispose()}`;
 const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const {stdout}=await execute(exe,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:10500,maxBuffer:12*1024*1024});
 const jpg=Buffer.from(stdout.trim(),'base64');
 if(jpg[0]!==255||jpg[1]!==216||jpg.at(-1)!==217)throw Error('invalid JPEG');
 return 'data:image/jpeg;base64,'+jpg.toString('base64');
}

export function screenPreview(capture=primary,clock=Date.now){
 let ticket,until=0,running=false;
 return async ({action,mode,confirm,token})=>{
  if(!['pc','both'].includes(mode)||running)throw Error('请选择电脑或双端协作，并等待上次截图结束');
  if(action==='prepareScreen'){
   ticket={token:randomUUID(),mode};until=clock()+45000;
   return {token:ticket.token};
  }
  if(action!=='previewScreen'||confirm!==true||!ticket||ticket.mode!==mode||ticket.token!==token||clock()>=until)throw Error('请重新确认截取电脑主屏');
  ticket=null;running=true;
  try{return {src:await capture()}}
  catch{throw Error('无法读取电脑主屏，请检查电脑是否解锁、显示器是否可用')}
  finally{running=false}
 };
}
