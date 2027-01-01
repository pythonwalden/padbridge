package dev.padbridge.client;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class Lab extends Activity {
 private final ExecutorService pool=Executors.newFixedThreadPool(3);
 private WebView view;
 private Transport transport;
 private ControlBar controls;
 private Recovery recovery;
 private volatile boolean closed=false;
 private String asset(String file)throws Exception{
  try(InputStream in=getAssets().open(file);ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buf=new byte[8192];int n;
   while((n=in.read(buf))!=-1)out.write(buf,0,n);
   return out.toString("UTF-8");
  }
 }
 private final ScheduledExecutorService monitor=Executors.newSingleThreadScheduledExecutor();
 private android.content.SharedPreferences jobs;
 private android.app.NotificationManager nm;

 private String pickKey;
 private File local(String id){
  if(!id.matches("[0-9a-f-]{36}"))throw new IllegalArgumentException();
  return new File(getFilesDir(),"pending-"+id);
 }
 private ScheduledFuture<?> pendingCheck;
 private synchronized void scheduleCheck(int seconds){
  if(closed||jobs.getAll().isEmpty())return;
  if(pendingCheck!=null)pendingCheck.cancel(false);
  pendingCheck=monitor.schedule(()->{checkJobs();scheduleCheck(10);},seconds,TimeUnit.SECONDS);
 }
 private void checkJobs(){
  try{
   org.json.JSONArray ids=new org.json.JSONArray();
   for(String id:jobs.getAll().keySet()){
    if(System.currentTimeMillis()-jobs.getLong(id,0)>86400000L)jobs.edit().remove(id).apply();
    else ids.put(id);
   }
   if(ids.length()==0||!nm.areNotificationsEnabled())return;
   String req=new JSONObject().put("action","results").put("ids",ids).toString();
   org.json.JSONArray finished=new JSONObject(transport.call(req)).getJSONArray("done");
   for(int i=0;i<finished.length();i++){
    String id=finished.getString(i);
    android.content.Intent open=new android.content.Intent(this,Lab.class).addFlags(android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP|android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP);
    android.app.PendingIntent pi=android.app.PendingIntent.getActivity(this,0,open,android.app.PendingIntent.FLAG_IMMUTABLE);
    nm.notify(id,1,new android.app.Notification.Builder(this,"tasks").setSmallIcon(getResources().getIdentifier("intro","drawable",getPackageName()))
     .setContentTitle("Codex · 任务完成").setContentText("点按返回平板客户端").setContentIntent(pi).setAutoCancel(true).build());
    jobs.edit().remove(id).apply();
   }
  }catch(Exception ignored){}
 }
 @Override protected void onActivityResult(int code,int result,android.content.Intent data){
  super.onActivityResult(code,result,data);
  if(code!=42||result!=RESULT_OK||data==null||data.getData()==null||pickKey==null)return;
  final String key=pickKey;
  final android.net.Uri uri=data.getData();
  if(!"content".equals(uri.getScheme()))return;
  pool.execute(()->{
   String id=java.util.UUID.randomUUID().toString();
   File f=local(id);
   String resultJson="null";
   try{
    String name="file";
    try(android.database.Cursor c=getContentResolver().query(uri,new String[]{"_display_name"},null,null,null)){
     if(c!=null&&c.moveToFirst())name=c.getString(0);
    }
    name=name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_").trim();
    if(name.length()>110)name=name.substring(name.length()-110);
    try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(f)){
     byte[] buf=new byte[32768];int n,total=0;
     while((n=in.read(buf))!=-1){if((total+=n)>20971520)throw new IOException();out.write(buf,0,n);}
    }
    if(f.length()==0)throw new IOException();
    JSONObject entry=new JSONObject().put("id",id).put("name",name).put("size",f.length());
    if(name.matches("(?i).*\\.(png|jpe?g|webp)$")){
     android.graphics.BitmapFactory.Options o=new android.graphics.BitmapFactory.Options();o.inJustDecodeBounds=true;
     android.graphics.BitmapFactory.decodeFile(f.toString(),o);
     o.inJustDecodeBounds=false;o.inSampleSize=1;
     while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>144)o.inSampleSize*=2;
     android.graphics.Bitmap bmp=android.graphics.BitmapFactory.decodeFile(f.toString(),o);
     if(bmp!=null){ByteArrayOutputStream out=new ByteArrayOutputStream();bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG,75,out);bmp.recycle();
      entry.put("thumb",android.util.Base64.encodeToString(out.toByteArray(),2));}
    }
    resultJson=entry.toString();
   }catch(Exception e){f.delete();}
   final String js="picked("+JSONObject.quote(key)+","+resultJson+")";
   runOnUiThread(()->{if(!closed)view.evaluateJavascript(js,null);});
  });
 }
 public final class Host {
  @JavascriptInterface public void themeBars(String hex,boolean light){
   if(hex==null||!hex.matches("#[0-9a-fA-F]{6}"))return;
   int color=android.graphics.Color.parseColor(hex);
   runOnUiThread(()->{
    if(closed)return;
    Window w=getWindow();w.setStatusBarColor(color);w.setNavigationBarColor(color);
    View decor=w.getDecorView();
    int mask=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
    decor.setSystemUiVisibility((decor.getSystemUiVisibility()&~mask)|(light?mask:0));
    view.setBackgroundColor(color);
   });
  }
  @JavascriptInterface public boolean automaticWifi(){return recovery.enabled()&&recovery.permission();}
  @JavascriptInterface public boolean wifiPermission(){return recovery.permission();}
  @JavascriptInterface public void autoWifi(boolean value){runOnUiThread(()->{if(value)recovery.authorize();else recovery.set(false);});}
  @JavascriptInterface public void repairWifi(){runOnUiThread(()->recovery.repair(true));}

  @JavascriptInterface public boolean overlay(){return android.provider.Settings.canDrawOverlays(Lab.this);}
  @JavascriptInterface public void permission(){runOnUiThread(()->startActivity(new android.content.Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,android.net.Uri.parse("package:"+getPackageName()))));}
  @JavascriptInterface public void begin(String id){runOnUiThread(()->controls.show(id));}
  @JavascriptInterface public void abort(String id){runOnUiThread(()->controls.cancel(id));}

  @JavascriptInterface public void pick(String key,boolean image){
   runOnUiThread(()->{
    pickKey=key;
    android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT).setType(image?"image/*":"*/*").addCategory(android.content.Intent.CATEGORY_OPENABLE);
    try{startActivityForResult(intent,42);}catch(Exception e){view.evaluateJavascript("say('无法打开文件选择器')",null);}
   });
  }
  @JavascriptInterface public String chunk(String id,int offset){return readBlock(id,offset,30720);}
  @JavascriptInterface public String largeChunk(String id,int offset){return readBlock(id,offset,92160);}
  private String readBlock(String id,int offset,int limit){
   try(RandomAccessFile f=new RandomAccessFile(local(id),"r")){
    f.seek(offset);byte[] data=new byte[limit];int n=f.read(data);
    return android.util.Base64.encodeToString(data,0,n,2);
   }catch(Exception e){return "";}
  }
  @JavascriptInterface public void discard(String id){local(id).delete();}
  @JavascriptInterface public void watch(String id){jobs.edit().putLong(id,System.currentTimeMillis()).apply();scheduleCheck(5);}
  @JavascriptInterface public boolean enabled(){return nm.areNotificationsEnabled();}
  @JavascriptInterface public void notifications(){
   runOnUiThread(()->{
    if(android.os.Build.VERSION.SDK_INT>=33&&!nm.areNotificationsEnabled()&&!getPreferences(0).getBoolean("asked",false)){
     getPreferences(0).edit().putBoolean("asked",true).apply();
     requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},43);
    }else startActivity(new android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
   });
  }

  @JavascriptInterface public void copy(String text){
   runOnUiThread(()->((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(android.content.ClipData.newPlainText("Codex",text)));
  }
  @JavascriptInterface public String routeMode(){return transport.preference();}
  @JavascriptInterface public void chooseRoute(String mode){
   transport.prefer(mode);
   if(!"lan".equals(mode)&&!Key.PC.isEmpty()&&android.os.Build.VERSION.SDK_INT>=31&&checkSelfPermission("android.permission.BLUETOOTH_CONNECT")!=0)
    runOnUiThread(()->requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"},304));
  }
  @JavascriptInterface public void request(int id,String body){
   if(closed)return;
   pool.execute(()->{
    String result=null;
    try{result=transport.call(body);}catch(Exception ignored){}
    final String data=result;
    runOnUiThread(()->{if(!closed)view.evaluateJavascript("window.linkRoute="+JSONObject.quote(transport.route())+";window.viaCloud="+transport.isRemote()+";reply("+id+","+(data==null?"null":JSONObject.quote(data))+")",null);});
   });
  }
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);transport=new Transport(this);controls=new ControlBar(this,transport);recovery=new Recovery(this);
  jobs=getSharedPreferences("jobs",0);nm=getSystemService(android.app.NotificationManager.class);
  nm.createNotificationChannel(new android.app.NotificationChannel("tasks","任务完成",android.app.NotificationManager.IMPORTANCE_DEFAULT));
  
  getWindow().setStatusBarColor(0xff1c1e2d);getWindow().setNavigationBarColor(0xff1c1e2d);
  view=new WebView(this);view.setBackgroundColor(0xff1c1e2d);
  WebSettings w=view.getSettings();w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setBlockNetworkLoads(true);w.setTextZoom(100);
  view.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}});
  view.addJavascriptInterface(new Host(),"Pad");
  setContentView(view);
  try{
   String page=asset("index.html").replace("/*STYLE*/",asset("style.css")).replace("/*APP*/",asset("marked.js")+"\n;"+asset("purify.js")+"\n;"+asset("display.js")+"\n;"+asset("extras.js")+"\n;"+"\n"+asset("app.js"));
   view.loadDataWithBaseURL("https://tablet.local/",page,"text/html","UTF-8",null);
  }catch(Exception e){throw new IllegalStateException(e);}
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){super.onRequestPermissionsResult(code,permissions,grants);if(code==92&&recovery.permission())recovery.authorize();}
 @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus&&view!=null&&recovery!=null){recovery.resume();for(int ms:new int[]{2500,7000,15000})view.postDelayed(()->{if(!closed)recovery.resume();},ms);}}
 @Override protected void onResume(){super.onResume();scheduleCheck(0);if(view!=null){view.onResume();view.evaluateJavascript("window.refreshPad?.()",null);}}
 @Override protected void onPause(){if(view!=null)view.onPause();super.onPause();}
 @Override public void onBackPressed(){view.evaluateJavascript("goBack()",x->{if("false".equals(x))moveTaskToBack(true);});}
 @Override public void onDestroy(){closed=true;controls.destroy();monitor.shutdownNow();pool.shutdownNow();view.removeJavascriptInterface("Pad");view.destroy();super.onDestroy();}
}

