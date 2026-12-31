package dev.padbridge.client;
import android.app.Activity;
import android.content.*;
import android.provider.Settings;
import android.net.wifi.WifiManager;
import android.content.pm.PackageManager;
import android.widget.Toast;

final class Recovery {
 private final Activity a;
 private final SharedPreferences prefs;
 Recovery(Activity a){this.a=a;prefs=a.getSharedPreferences("wireless",0);}
 boolean enabled(){return prefs.getBoolean("auto",false);}
 boolean permission(){return a.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS")==PackageManager.PERMISSION_GRANTED&&a.checkSelfPermission("android.permission.ACCESS_FINE_LOCATION")==PackageManager.PERMISSION_GRANTED;}
 int boot(){return Settings.Global.getInt(a.getContentResolver(),Settings.Global.BOOT_COUNT,-1);}
 boolean wireless(){try{return Settings.Global.getInt(a.getContentResolver(),"adb_wifi_enabled",0)==1;}catch(Exception e){return false;}}
 boolean trusted(){
  try{
   String address=a.getApplicationContext().getSystemService(WifiManager.class).getConnectionInfo().getBSSID();
   if(address==null||"02:00:00:00:00:00".equals(address))return false;
   for(String saved:Trusted.AP)if(saved.equalsIgnoreCase(address))return true;
  }catch(Exception ignored){}
  return false;
 }
 void set(boolean value){
  prefs.edit().putBoolean("auto",value).putInt("boot",boot()).apply();
 }
 void authorize(){
  if(!permission())a.requestPermissions(new String[]{"android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION"},92);
  else {set(true);if(!wireless())repair(false);}
 }
 void resume(){
  if(!permission()||boot()<0||!a.hasWindowFocus())return;
  if(!prefs.contains("auto"))return;
  if(!enabled()||prefs.getInt("boot",-1)==boot())return;
  if(wireless()){set(true);return;}
  if(trusted())repair(false);
 }
 void repair(boolean manual){
  if(permission()&&trusted()&&!wireless()){
   if(enabled())set(true);
   try{
    if(Settings.Global.putInt(a.getContentResolver(),"adb_wifi_enabled",1)){
     Toast.makeText(a,"正在恢复无线调试",Toast.LENGTH_SHORT).show();return;
    }
   }catch(Exception ignored){}
  }
  if(manual){
   try{a.startActivity(new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).putExtra(":settings:fragment_args_key","toggle_adb_wireless"));}
   catch(Exception e){a.startActivity(new Intent(Settings.ACTION_SETTINGS));}
  }
 }
}
