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
 private volatile boolean remote=false;
 Transport(Context ctx){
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
 private static String post(HttpURLConnection c,byte[] body)throws IOException{
  c.setReadTimeout(34000);c.setInstanceFollowRedirects(false);c.setRequestMethod("POST");
  c.setUseCaches(false);c.setDoOutput(true);c.setFixedLengthStreamingMode(body.length);
  c.setRequestProperty("Content-Type","application/octet-stream");
  try(OutputStream out=c.getOutputStream()){out.write(body);}
  try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),UTF))){return r.readLine();}
 }
 String call(String body)throws Exception{
  if(android.os.SystemClock.elapsedRealtime()>=nextUsb){
   HttpURLConnection c=(HttpURLConnection)new URL("http://127.0.0.1:19763/api").openConnection(Proxy.NO_PROXY);
   try{
    c.setConnectTimeout(1100);c.setRequestProperty("X-Lab",Key.VALUE);
    String result=post(c,body.getBytes(UTF));remote=false;return result;
   }catch(IOException unavailable){
    nextUsb=android.os.SystemClock.elapsedRealtime()+12000;
    // Never retry an uncertain write. A refused connection sent no HTTP request.
    if(!(unavailable instanceof ConnectException)&&!readOnly(body))throw unavailable;
   }finally{c.disconnect();}
  }
  if(secret==null||secret.length!=32||!Key.RELAY.startsWith("https://"))throw new IOException();
  byte[] iv=new byte[12];random.nextBytes(iv);
  String id=Base64.encodeToString(iv,Base64.NO_WRAP);
  JSONObject req=new JSONObject().put("time",System.currentTimeMillis()).put("body",body).put("compression","gzip");
  Cipher g=Cipher.getInstance("AES/GCM/NoPadding");
  SecretKeySpec key=new SecretKeySpec(secret,"AES");
  g.init(Cipher.ENCRYPT_MODE,key,new GCMParameterSpec(128,iv));g.updateAAD("pad-request-v1".getBytes(UTF));
  ByteArrayOutputStream out=new ByteArrayOutputStream();out.write(iv);out.write(g.doFinal(req.toString().getBytes(UTF)));
  HttpURLConnection h=(HttpURLConnection)new URL(Key.RELAY).openConnection();
  try{
   h.setConnectTimeout(4200);
   String response=post(h,Base64.encode(out.toByteArray(),Base64.NO_WRAP));
   byte[] data=Base64.decode(response,Base64.NO_WRAP);
   if(data.length<29)throw new IOException();
   g.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,data,0,12));
   g.updateAAD(("pad-response-v1:"+id).getBytes(UTF));
   String result=decodeReply(g.doFinal(data,12,data.length-12));remote=true;return result;
  }finally{h.disconnect();}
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
 boolean isRemote(){return remote;}
 private static boolean readOnly(String body)throws Exception{
  String a=new JSONObject(body).getString("action");
  return a.equals("state")||a.equals("catalog")||a.equals("pulse")||a.equals("files")||a.equals("older");
 }
}
