package io.github.nita06290.worktimer.trial;
import android.content.*;
public class Press extends BroadcastReceiver {
  @Override public void onReceive(Context c,Intent i){String a=i.getAction();if("start".equals(a))Panel.press(c,true);else if("stop".equals(a))Panel.press(c,false);else Panel.show(c);}
}
