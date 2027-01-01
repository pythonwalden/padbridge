package dev.padbridge.client;
import android.content.Context;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

final class Transport {
 private static final java.nio.charset.Charset UTF=StandardCharsets.UTF_8;
 private final byte[] secret;
 private final SecureRandom random=new SecureRandom();
 private volatile long nextUsb=0;

 Transport(Context ctx){
  app=ctx.getApplicationContext();prefs=app.getSharedPreferences("near",0);
  byte[] stored=null;
  try{
   File local=new File(ctx.getFilesDir(),"link.bin");
   File dir=ctx.getExternalFilesDir(null);
   if(dir!=null){
    File file=new File(dir,"enroll.bin");
    if(file.exists()&&file.length()==32){
     byte[] entry=Files.readAllBytes(file.toPath());
     Files.write(local.toPath(),entry);Files.delete(file.toPath());
    }
   }
   stored=Files.readAllBytes(local.toPath());
  }catch(IOException ignored){}
  secret=stored;
 }
 private static String post(HttpURLConnection c,byte[] body,Attempt... track)throws IOException{
  c.setReadTimeout(track.length>0&&track[0].fast?6500:34000);c.setInstanceFollowRedirects(false);c.setRequestMethod("POST");
  c.setUseCaches(false);c.setDoOutput(true);c.setFixedLengthStreamingMode(body.length);
  c.setRequestProperty("Content-Type","application/octet-stream");
  try(OutputStream out=c.getOutputStream()){if(track.length>0)track[0].sent=true;out.write(body);}
  try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),UTF))){return r.readLine();}
 }
 private final android.content.SharedPreferences prefs;
 private final Context app;
 private volatile String route="";
 private volatile long nextLan,nextBluetooth;
 private final java.util.concurrent.atomic.AtomicBoolean checkingRadio=new java.util.concurrent.atomic.AtomicBoolean();
 private static final java.util.concurrent.ExecutorService radio=java.util.concurrent.Executors.newSingleThreadExecutor();
 private void prepareBluetooth(){
  if(!checkingRadio.compareAndSet(false,true))return;
  radio.execute(()->{
   try{
    if(!"auto".equals(preference())||!"中转".equals(route)||now()<nextBluetooth)return;
    Attempt test=new Attempt();test.probe=true;
    encrypted("{\"action\":\"results\",\"ids\":[]}","蓝牙",test);
   }catch(Exception ignored){nextBluetooth=now()+30000;}
   finally{checkingRadio.set(false);}
  });
 }
 private final java.util.concurrent.atomic.AtomicBoolean probing=new java.util.concurrent.atomic.AtomicBoolean();
 // Only probe the local loopback while traffic is active. No background radio timer.
 private void checkLocal(){
  long remaining=nextLan-now();
  if(remaining<=0||remaining>1800||!probing.compareAndSet(false,true))return;
  timers.execute(()->{
   try{
    if(!preference().matches("auto|direct"))return;
    Attempt test=new Attempt();test.probe=true;
    encrypted("{\"action\":\"results\",\"ids\":[]}", "局域网",test);
    nextLan=0;
   }catch(Exception ignored){}finally{probing.set(false);}
  });
 }
 private volatile android.bluetooth.BluetoothSocket socket;
 private long lastPacket;
 private static final java.util.concurrent.ScheduledThreadPoolExecutor timers=new java.util.concurrent.ScheduledThreadPoolExecutor(2);
 static {timers.setRemoveOnCancelPolicy(true);}
 private static long now(){return android.os.SystemClock.elapsedRealtime();}
 String route(){return route;}
 String preference(){return prefs.getString("route","auto");}
 void prefer(String mode){
  if(!java.util.Arrays.asList("auto","direct","bt","lan").contains(mode))return;
  prefs.edit().putString("route",mode).apply();
  nextUsb=nextLan=nextBluetooth=0;
 }
 private static void close(android.bluetooth.BluetoothSocket s){try{if(s!=null)s.close();}catch(IOException ignored){}}
 synchronized void disconnect(){close(socket);socket=null;}
 private static final class Attempt{boolean sent,fast,probe;}
 private synchronized String bluetooth(byte[] wire,Attempt attempt)throws Exception{
  if(now()<nextBluetooth && !preference().equals("bt"))throw new IOException("Bluetooth reconnect pending");
  if(socket==null||!socket.isConnected()){
   disconnect();
   android.bluetooth.BluetoothAdapter adapter=app.getSystemService(android.bluetooth.BluetoothManager.class).getAdapter();
   if(adapter==null||!adapter.isEnabled())throw new IOException("Bluetooth unavailable");
   android.bluetooth.BluetoothDevice peer=adapter.getRemoteDevice(Key.PC);
   if(peer.getBondState()!=android.bluetooth.BluetoothDevice.BOND_BONDED)throw new IOException("Not paired");
   android.bluetooth.BluetoothSocket fresh=peer.createRfcommSocketToServiceRecord(java.util.UUID.fromString("ea213827-ae26-489b-91a4-df3c720874f9"));
   java.util.concurrent.Future<?> deadline=timers.schedule(()->close(fresh),6500,java.util.concurrent.TimeUnit.MILLISECONDS);
   try{fresh.connect();socket=fresh;}catch(Exception e){nextBluetooth=now()+12000;close(fresh);throw e;}finally{deadline.cancel(false);}
  }
  final android.bluetooth.BluetoothSocket s=socket;
  java.util.concurrent.Future<?> deadline=timers.schedule(()->close(s),35,java.util.concurrent.TimeUnit.SECONDS);
  try{
   DataOutputStream out=new DataOutputStream(s.getOutputStream());
   DataInputStream in=new DataInputStream(s.getInputStream());
   attempt.sent=true;out.writeInt(wire.length);out.write(wire);out.flush();
   int n=in.readInt();if(n<29||n>12582912)throw new IOException("Bluetooth frame");
   byte[] raw=new byte[n];in.readFully(raw);
   lastPacket=now();
   return new String(raw,UTF);
  }catch(Exception e){disconnect();throw e;}finally{deadline.cancel(false);}
 }
 private java.util.concurrent.Future<?> idle;
 private synchronized void expire(){
  if(idle!=null)idle.cancel(false);
  idle=timers.schedule(()->{if(now()-lastPacket>=60000){synchronized(Transport.this){if(now()-lastPacket>=60000)disconnect();}}},61,java.util.concurrent.TimeUnit.SECONDS);
 }
 String call(String body)throws Exception{
  String policy=preference();
  boolean auto=policy.equals("auto")||policy.equals("direct");
  if(auto&&now()>=nextUsb){
   HttpURLConnection c=(HttpURLConnection)new URL("http://127.0.0.1:19763/api").openConnection(Proxy.NO_PROXY);
   try{
    c.setConnectTimeout(1100);c.setRequestProperty("X-Lab",Key.VALUE);
    String result=post(c,body.getBytes(UTF));route="USB";return result;
   }catch(IOException unavailable){
    nextUsb=now()+12000;
    if(!(unavailable instanceof ConnectException)&&!readOnly(body))throw unavailable;
   }finally{c.disconnect();}
  }
  if(secret==null||secret.length!=32||!Key.RELAY.startsWith("https://"))throw new IOException();
  if(auto)checkLocal();
  if(auto||policy.equals("lan")){
   if(now()>=nextLan||!auto){
    Attempt a=new Attempt();
    try{return encrypted(body,"局域网",a);}
    catch(Exception e){nextLan=now()+3500;if(!auto||a.sent&&!readOnly(body))throw e;}
   }
  }
  // Re-read a smaller block before switching to a slower transport.
  if(body.length()>80000&&"upload".equals(new JSONObject(body).optString("action")))throw new IOException("resize upload");
  if(!Key.PC.isEmpty()&&(now()>=nextBluetooth||!auto)){
   Attempt a=new Attempt();
   if(policy.equals("auto")&&route.equals("中转")&&(socket==null||checkingRadio.get())){
    prepareBluetooth();
    try{return encrypted(body,"中转",a);}
    catch(Exception e){if(a.sent&&!readOnly(body))throw e;}
    a=new Attempt();
   }
   try{return encrypted(body,"蓝牙",a);}
   catch(Exception e){nextBluetooth=now()+12000;if(!auto||a.sent&&!readOnly(body))throw e;}
  }
  if(!policy.equals("auto"))throw new IOException("Direct connection unavailable");
  return encrypted(body,"中转",new Attempt());
 }
 private String encrypted(String body,String channel,Attempt attempt)throws Exception{
  byte[] iv=new byte[12];random.nextBytes(iv);
  String id=Base64.encodeToString(iv,Base64.NO_WRAP);
  JSONObject req=new JSONObject().put("time",System.currentTimeMillis()).put("body",body).put("compression","gzip");
  Cipher g=Cipher.getInstance("AES/GCM/NoPadding");
  SecretKeySpec key=new SecretKeySpec(secret,"AES");
  g.init(Cipher.ENCRYPT_MODE,key,new GCMParameterSpec(128,iv));g.updateAAD("pad-request-v1".getBytes(UTF));
  ByteArrayOutputStream out=new ByteArrayOutputStream();out.write(iv);out.write(g.doFinal(req.toString().getBytes(UTF)));
  byte[] wire=Base64.encode(out.toByteArray(),Base64.NO_WRAP);
  String response;
  if(channel.startsWith("蓝牙")){
   try{response=bluetooth(wire,attempt);}catch(IOException ex){
    if(channel.endsWith("重连")||!attempt.sent||!readOnly(body))throw ex;
    disconnect();return encrypted(body,"蓝牙重连",new Attempt());
   }expire();
  }else{
   URL endpoint=new URL(Key.RELAY);
   boolean local=channel.equals("局域网");
   HttpURLConnection h=(HttpURLConnection)(local?new URL("http://127.0.0.1:19766"+endpoint.getPath()).openConnection(Proxy.NO_PROXY):endpoint.openConnection());
   attempt.fast=attempt.probe||local&&readOnly(body);
   try{h.setConnectTimeout(local?1100:4200);response=post(h,wire,attempt);}
   finally{h.disconnect();}
  }
  if(response==null)throw new EOFException();
  byte[] data=Base64.decode(response,Base64.NO_WRAP);
  if(data.length<29)throw new IOException();
  g.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,data,0,12));
  g.updateAAD(("pad-response-v1:"+id).getBytes(UTF));
  String result=decodeReply(g.doFinal(data,12,data.length-12));if(!attempt.probe)route=channel.startsWith("蓝牙")?"蓝牙":channel;return result;
 }
 private static String decodeReply(byte[] data)throws IOException{
  if(data.length<2||data[0]!=(byte)0x1f||data[1]!=(byte)0x8b)return new String(data,UTF);
  try(java.util.zip.GZIPInputStream in=new java.util.zip.GZIPInputStream(new ByteArrayInputStream(data))){
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   byte[] buf=new byte[16384];int n;
   while((n=in.read(buf))!=-1){
    if(out.size()+n>8*1024*1024)throw new IOException("reply too large");
    out.write(buf,0,n);
   }
   return out.toString("UTF-8");
  }
 }
 boolean isRemote(){return route.equals("中转");}
 private static boolean readOnly(String body)throws Exception{
  String a=new JSONObject(body).getString("action");
  return a.equals("receipt")||a.equals("upload")||a.equals("state")||a.equals("catalog")||a.equals("pulse")||a.equals("files")||a.equals("older");
 }
}
