package io.github.nita06290.worktimer;
import android.content.*;import org.json.*;
/** 試験用の組み立てにだけ入る。偽のログイン情報で、ログイン後の画面の切り替えを確かめる */
public class Fake extends BroadcastReceiver {
  static final String LOOK="console.log('DBG '+JSON.stringify({user:Native.user(),ready:cloud.ready,login:!document.getElementById('login').hidden,err:document.querySelector('#login .err').textContent,note:document.getElementById('note').textContent,cfg:Native.get('wt-cfg'),hidden:document.hidden,ua:navigator.userAgent}))";
  @Override public void onReceive(final Context c,Intent i){
    final MainActivity m=MainActivity.me;if("look".equals(i.getStringExtra("do"))){m.js(LOOK);return;}
    new Thread(new Runnable(){public void run(){try{
      Net.keep(c.getApplicationContext(),new JSONObject().put("refresh_token","R").put("user_id","fakeuser").put("id_token","a.e30.c").put("expires_in",3600));
      m.step("Firebase：OK");m.js("try{cloud.signed();console.log('DBG signed')}catch(e){console.log('DBG throw '+e.stack)}");m.js(LOOK);
    }catch(Exception e){android.util.Log.e("DBG","fake",e);}}}).start();
  }
}
