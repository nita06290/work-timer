package io.github.nita06290.worktimer;
import android.content.*;import org.json.*;
/** 試験用の組み立てにだけ入る。偽のログイン情報で、ログイン後の画面の切り替えを確かめる */
public class Fake extends BroadcastReceiver {
  static final String LOOK="console.log('DBG '+JSON.stringify({user:Native.user(),ready:cloud.ready,login:!document.getElementById('login').hidden,err:document.querySelector('#login .err').textContent,note:document.getElementById('note').textContent,cfg:Native.get('wt-cfg'),hidden:document.hidden,ua:navigator.userAgent}))";
  /** 通知の見た目を確かめる。done=今日やった分(分) */
  static void card(Context c,String name,int done,boolean on){try{
    long now=System.currentTimeMillis(),M=60000;JSONObject t=new JSONObject().put("on",on);if(on)t.put("id","x").put("a","a").put("s",now-3*M);
    synchronized(Store.class){Store.write(c,new JSONObject().put("inbox",new JSONArray()).put("snap",new JSONObject().put("uid","u").put("a","a").put("name",name).put("goal",360000000L).put("total",45*M+done*M).put("k",Core.key(now)).put("done",done*M).put("end",Core.day0(now)+366*Core.DAY).put("timer",t).put("pending",true)));}
    Panel.show(c,true);
  }catch(JSONException e){throw new RuntimeException(e);}}
  @Override public void onReceive(final Context c,Intent i){
    if("card".equals(i.getStringExtra("do"))){card(c,i.getIntExtra("long",0)==1?"とても長い名前の作業のテスト":"絵",i.getIntExtra("done",0),i.getIntExtra("on",0)==1);return;}
    final MainActivity m=MainActivity.me;if("look".equals(i.getStringExtra("do"))){m.js(LOOK);return;}
    new Thread(new Runnable(){public void run(){try{
      Net.keep(c.getApplicationContext(),new JSONObject().put("refresh_token","R").put("user_id","fakeuser").put("id_token","a.e30.c").put("expires_in",3600));
      m.js("try{cloud.signed();console.log('DBG signed')}catch(e){console.log('DBG throw '+e.stack)}");m.js(LOOK);
    }catch(Exception e){android.util.Log.e("DBG","fake",e);}}}).start();
  }
}
