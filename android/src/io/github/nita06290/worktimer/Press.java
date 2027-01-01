package io.github.nita06290.worktimer;
import android.content.*;
public class Press extends BroadcastReceiver {
  @Override public void onReceive(Context x,Intent i){
    final Context c=x.getApplicationContext();String a=i.getAction();
    if("gone".equals(a)){Store.pref(c,"card").edit().putBoolean("gone",true).commit();return;}
    if(!"send".equals(a)){
      if(!"start".equals(a)&&!"stop".equals(a)){Panel.show(c,false);return;}
      if(!Store.press(c,"start".equals(a)))return;
      Panel.show(c,true);
    }
    if(MainActivity.live){MainActivity.poke();return;}
    final PendingResult r=goAsync();
    new Thread(new Runnable(){public void run(){try{Net.sync(c);}catch(Net.Denied e){}catch(Exception e){SyncJob.soon(c);}finally{r.finish();}}}).start();
  }
}
