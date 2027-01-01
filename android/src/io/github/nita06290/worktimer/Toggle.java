package io.github.nita06290.worktimer;
import android.app.Activity;import android.content.*;import android.media.AudioAttributes;import android.os.*;import android.widget.Toast;
import org.json.*;
/** 画面を出さずに開始と停止を切り替える。アイコンの長押しと、Pixelの背面タップ（クイックタップ）から呼ばれる */
public class Toggle extends Activity {
  static long last;
  @Override protected void onCreate(Bundle b){
    super.onCreate(b);Context c=getApplicationContext();long t=SystemClock.elapsedRealtime();
    if(last>0&&t-last<1200){finish();return;}last=t; /* 続けて届いた2回目は無視する */
    JSONObject s;synchronized(Store.class){s=Store.read(c).optJSONObject("snap");}
    if(s==null){startActivity(new Intent(this,MainActivity.class));finish();return;}
    boolean go=!Core.plan(s,System.currentTimeMillis()).on;
    if(Store.press(c,go)){
      Panel.show(c,true);synchronized(Store.class){s=Store.read(c).optJSONObject("snap");}
      Toast.makeText(c,(go?"▶ ":"■ ")+s.optString("name")+(go?" を開始":" を停止")+"\n"+Widget.line(Core.plan(s,System.currentTimeMillis())),Toast.LENGTH_SHORT).show();buzz(go);
      /* アプリの画面が下に見えているときは、そちらが取り込んで送る */
      if(!MainActivity.seen)sendBroadcast(new Intent(c,Press.class).setAction("send"));
    }
    finish();overridePendingTransition(0,0);
  }
  /** 開始は1回、停止は2回ふるえる。見なくても区別できる */
  void buzz(boolean go){
    Vibrator v=(Vibrator)getSystemService(VIBRATOR_SERVICE);if(v==null||!v.hasVibrator())return;
    VibrationEffect e=go?VibrationEffect.createOneShot(60,VibrationEffect.DEFAULT_AMPLITUDE):VibrationEffect.createWaveform(new long[]{0,45,90,45},-1);
    if(Build.VERSION.SDK_INT>=33)v.vibrate(e,VibrationAttributes.createForUsage(VibrationAttributes.USAGE_HARDWARE_FEEDBACK));
    else v.vibrate(e,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
  }
}
