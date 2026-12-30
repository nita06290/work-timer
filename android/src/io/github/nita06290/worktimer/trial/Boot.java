package io.github.nita06290.worktimer.trial;
import android.content.*;
public class Boot extends BroadcastReceiver {
  @Override public void onReceive(Context c,Intent i){Panel.show(c);}
}
