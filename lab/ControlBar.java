package dev.padbridge.client;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.util.concurrent.*;

final class ControlBar {
 private final Activity owner;
 private final Transport link;
 private final WindowManager wm;
 private final Handler ui=new Handler(Looper.getMainLooper());
 private final ExecutorService pool=Executors.newFixedThreadPool(2);
 private LinearLayout bar;
 private TextView status,pause;
 private String id,prompt;
 private boolean paused,stopping;
 private int sequence;
 private JSONObject decision;
 private WindowManager.LayoutParams layout;
 private AlertDialog dialog;
 ControlBar(Activity a,Transport t){owner=a;link=t;wm=a.getSystemService(WindowManager.class);}
 private int dp(int n){return Math.round(n*owner.getResources().getDisplayMetrics().density);}
 private TextView item(String text,int color){
  TextView v=new TextView(owner);v.setTextSize(14);v.setTextColor(color);v.setText(text);v.setGravity(Gravity.CENTER);
  v.setPadding(dp(11),0,dp(11),0);v.setMinHeight(dp(46));bar.addView(v);return v;
 }
 void show(String job){
  if(id!=null||!Settings.canDrawOverlays(owner))return;
  bar=new LinearLayout(owner);bar.setGravity(Gravity.CENTER);bar.setPadding(dp(4),0,dp(4),0);
  GradientDrawable bg=new GradientDrawable();bg.setColor(0xf5222539);bg.setCornerRadius(dp(26));bg.setStroke(dp(1),0xff525976);
  bar.setBackground(bg);bar.setElevation(dp(6));
  layout=new WindowManager.LayoutParams(-2,-2,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT);
  layout.gravity=Gravity.TOP|Gravity.LEFT;layout.x=dp(32);layout.y=dp(36);
  status=item("◇  正在准备",0xffcedaff);
  status.setMinWidth(dp(108));status.setOnClickListener(v->back());
  status.setOnTouchListener(new View.OnTouchListener(){
   float downX,downY;int x,y;boolean drag;
   public boolean onTouch(View v,MotionEvent e){
    if(e.getAction()==0){x=layout.x;y=layout.y;downX=e.getRawX();downY=e.getRawY();drag=false;}
    if(e.getAction()==2){
     int dx=(int)(e.getRawX()-downX),dy=(int)(e.getRawY()-downY);
     if(Math.abs(dx)+Math.abs(dy)>dp(6))drag=true;
     if(drag){layout.x=Math.max(0,x+dx);layout.y=Math.max(0,y+dy);wm.updateViewLayout(bar,layout);}
    }
    if(e.getAction()==1&&!drag)v.performClick();return true;
   }
  });
  pause=item("暂停",0xffbdd4ff);
  pause.setOnClickListener(v->{if(!stopping){paused=!paused;pause.setText(paused?"继续":"暂停");status.setText(paused?"◇  暂停中":"◇  恢复中");pulse();}});
  item("停止",0xffffa8ab).setOnClickListener(v->stop());
  item("返回",0xffd6ddf3).setOnClickListener(v->back());
  try{wm.addView(bar,layout);}catch(Exception e){bar=null;return;}
  id=job;paused=stopping=false;sequence=0;decision=null;prompt=null;pulse();
 }
 void back(){owner.startActivity(new Intent(owner,Lab.class).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT|Intent.FLAG_ACTIVITY_SINGLE_TOP));}
 void stop(){if(id!=null){stopping=true;status.setText("正在停止");pulse();}}
 void close(){
  ui.removeCallbacksAndMessages(null);if(dialog!=null)dialog.dismiss();dialog=null;
  if(bar!=null&&bar.isAttachedToWindow())wm.removeView(bar);
  id=null;bar=null;
 }
 void destroy(){close();pool.shutdownNow();}
 void cancel(String job){if(job.equals(id))stop();}
 private void decide(String key,boolean approve){
  try{decision=new JSONObject().put("id",key).put("ok",approve);pulse();}catch(Exception ignored){}
 }
 private void pulse(){
  if(id==null)return;
  ui.removeCallbacksAndMessages(null);
  final int seq=++sequence;final String job=id,op=stopping?"stop":paused?"pause":"beat";
  final JSONObject answer=decision;
  pool.execute(()->{
   try{
    JSONObject q=new JSONObject().put("action","control").put("id",job).put("sequence",seq).put("op",op).put("decision",answer);
    JSONObject r=new JSONObject(link.call(q.toString()));
    ui.post(()->{
     if(!job.equals(id)||seq!=sequence)return;
     if(!Settings.canDrawOverlays(owner)){close();return;}
     if(r.optBoolean("ended")||r.has("error")){close();return;}
     status.setText(paused?"Ⅱ  已暂停":"◇  "+r.optString("label","正在操作"));
     JSONObject c=r.optJSONObject("confirm");
     if(c!=null&&!c.optString("id").equals(prompt)){
      prompt=c.optString("id");final String k=prompt;
      back();dialog=new AlertDialog.Builder(owner).setTitle("确认平板操作").setMessage(c.optString("text")).setCancelable(false)
       .setPositiveButton("允许本次",(d,w)->decide(k,true)).setNegativeButton("拒绝",(d,w)->decide(k,false)).show();
     }
     ui.postDelayed(this::pulse,1300);
    });
   }catch(Exception e){ui.post(()->{if(job.equals(id)&&seq==sequence){paused=true;status.setText("连接中断");pause.setText("继续");ui.postDelayed(this::pulse,1500);}});}
  });
 }
}
