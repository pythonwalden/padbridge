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
 private final Runnable fold=()->expand(false);
 private void expand(boolean open){
  if(bar==null)return;
  bar.removeCallbacks(fold);
  for(int i=1;i<bar.getChildCount();i++)bar.getChildAt(i).setVisibility(open?View.VISIBLE:View.GONE);
  status.setMinHeight(dp(open?42:32));
  status.setContentDescription(status.getText()+(open?"，点按收起":"，点按展开控制"));
  if(open)bar.postDelayed(fold,5000);
 }
 private void label(String text,int color){
  GradientDrawable dot=new GradientDrawable();
  dot.setShape(GradientDrawable.OVAL);dot.setColor(color);dot.setBounds(0,0,dp(6),dp(6));
  status.setCompoundDrawables(dot,null,null,null);status.setCompoundDrawablePadding(dp(6));
  status.setText(text);expand(false);
 }
 private String id,prompt;
 private boolean paused,stopping;
 private int sequence;
 private JSONObject decision;
 private WindowManager.LayoutParams layout;
 private AlertDialog dialog;
 ControlBar(Activity a,Transport t){owner=a;link=t;wm=a.getSystemService(WindowManager.class);}
 private int dp(int n){return Math.round(n*owner.getResources().getDisplayMetrics().density);}
 private TextView item(String text,int color){
  TextView v=new TextView(owner);v.setTextSize(13);v.setTextColor(color);v.setText(text);v.setGravity(Gravity.CENTER);
  v.setPadding(dp(11),0,dp(11),0);v.setMinHeight(dp(42));bar.addView(v);return v;
 }
 void show(String job){
  if(id!=null||!Settings.canDrawOverlays(owner))return;
  bar=new LinearLayout(owner);bar.setGravity(Gravity.CENTER);bar.setPadding(dp(2),0,dp(2),0);
  GradientDrawable bg=new GradientDrawable();bg.setColor(0xf5222539);bg.setCornerRadius(dp(26));bg.setStroke(dp(1),0xff525976);
  bar.setBackground(bg);bar.setElevation(dp(3));
  layout=new WindowManager.LayoutParams(-2,-2,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT);
  layout.gravity=Gravity.BOTTOM|Gravity.LEFT;layout.x=dp(12);layout.y=dp(12);
  status=item("",0xffeef1ff);status.setTextSize(12);status.setSingleLine(true);
  status.setPadding(dp(9),0,dp(9),0);
  status.setOnClickListener(v->expand(pause.getVisibility()!=View.VISIBLE));
  status.setOnTouchListener(new View.OnTouchListener(){
   float downX,downY;int x,y;boolean drag;
   public boolean onTouch(View v,MotionEvent e){
    if(e.getAction()==0){x=layout.x;y=layout.y;downX=e.getRawX();downY=e.getRawY();drag=false;}
    if(e.getAction()==2){
     int dx=(int)(e.getRawX()-downX),dy=(int)(e.getRawY()-downY);
     if(Math.abs(dx)+Math.abs(dy)>dp(6))drag=true;
     if(drag){layout.x=Math.max(0,x+dx);layout.y=Math.max(0,y-dy);wm.updateViewLayout(bar,layout);}
    }
    if(e.getAction()==1&&!drag)v.performClick();return true;
   }
  });
  pause=item("暂停",0xffbdd4ff);
  pause.setOnClickListener(v->{if(!stopping){paused=!paused;pause.setText(paused?"继续":"暂停");label(paused?"Codex 已暂停":"Codex 正在执行任务",paused?0xffffce89:0xff75debf);pulse();}});
  item("停止",0xffffa8ab).setOnClickListener(v->stop());
  item("返回",0xffd6ddf3).setOnClickListener(v->{expand(false);back();});
  label("Codex 正在执行任务",0xff75debf);
  try{wm.addView(bar,layout);}catch(Exception e){bar=null;return;}
  id=job;paused=stopping=false;sequence=0;decision=null;prompt=null;pulse();
 }
 void back(){owner.startActivity(new Intent(owner,Lab.class).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT|Intent.FLAG_ACTIVITY_SINGLE_TOP));}
 void stop(){if(id!=null){stopping=true;label("正在停止",0xffffa8ab);pulse();}}
 void close(){
  ui.removeCallbacksAndMessages(null);if(dialog!=null)dialog.dismiss();dialog=null;
  if(bar!=null)bar.removeCallbacks(fold);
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
     if(paused&&!stopping&&!"Codex 已暂停".contentEquals(status.getText()))label("Codex 已暂停",0xffffce89);
     JSONObject c=r.optJSONObject("confirm");
     if(c!=null&&!c.optString("id").equals(prompt)){
      prompt=c.optString("id");final String k=prompt;
      back();dialog=new AlertDialog.Builder(owner).setTitle("确认平板操作").setMessage(c.optString("text")).setCancelable(false)
       .setPositiveButton("允许本次",(d,w)->decide(k,true)).setNegativeButton("拒绝",(d,w)->decide(k,false)).show();
     }
     ui.postDelayed(this::pulse,1300);
    });
   }catch(Exception e){ui.post(()->{if(job.equals(id)&&seq==sequence){paused=true;if(!"连接中断".contentEquals(status.getText()))label("连接中断",0xffffa8ab);pause.setText("继续");ui.postDelayed(this::pulse,1500);}});}
  });
 }
}
