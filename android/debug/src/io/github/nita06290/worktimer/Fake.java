package io.github.nita06290.worktimer;
import android.content.*;import org.json.*;
/** 試験用の組み立てにだけ入る。偽のログイン情報で、ログイン後の画面の切り替えを確かめる */
public class Fake extends BroadcastReceiver {
  static final String LOOK="console.log('DBG '+JSON.stringify({user:Native.user(),ready:cloud.ready,login:!document.getElementById('login').hidden,err:document.querySelector('#login .err').textContent,note:document.getElementById('note').textContent,cfg:Native.get('wt-cfg'),hidden:document.hidden,ua:navigator.userAgent}))";
  /** 通知の見た目を確かめる。done=今日やった分(分), mode: goal=目標達成 late=期限切れ hours=1日が何時間も */
  static void card(Context c,String name,int done,boolean on,String mode){try{
    long now=System.currentTimeMillis(),M=60000;JSONObject t=new JSONObject().put("on",on);if(on)t.put("id","x").put("a","a").put("s",now-3*M);
    long goal=360000000L,end=Core.day0(now)+366*Core.DAY,total=45*M+done*M;
    if("goal".equals(mode))total=goal+done*M;if("late".equals(mode))end=Core.day0(now)-Core.DAY;if("hours".equals(mode)){goal=36000000000L;end=Core.day0(now)+800*Core.DAY;}
    synchronized(Store.class){Store.write(c,new JSONObject().put("inbox",new JSONArray()).put("snap",new JSONObject().put("uid","u").put("a","a").put("name",name).put("goal",goal).put("total",total).put("k",Core.key(now)).put("done",done*M).put("end",end).put("timer",t).put("pending",true)));}
    Panel.show(c,true);
  }catch(JSONException e){throw new RuntimeException(e);}}
  static void dump(Context c,String tag){JSONObject d=Store.read(c);JSONObject s=d.optJSONObject("snap");boolean up=false;for(android.service.notification.StatusBarNotification n:Panel.nm(c).getActiveNotifications())if(n.getId()==1)up=true;
    android.util.Log.i("CHK",tag+" on="+(s==null?null:s.optJSONObject("timer").optBoolean("on"))+" inbox="+d.optJSONArray("inbox").length()+" total="+(s==null?0:s.optLong("total"))+" shown="+up);}
  @Override public void onReceive(final Context c,Intent i){
    if("card".equals(i.getStringExtra("do"))){card(c,i.getIntExtra("long",0)==1?"とても長い名前の作業のテスト":"絵",i.getIntExtra("done",0),i.getIntExtra("on",0)==1,i.getStringExtra("mode"));return;}
    if("dump".equals(i.getStringExtra("do"))){dump(c,i.getStringExtra("tag"));return;}
    if("pin".equals(i.getStringExtra("do"))){android.appwidget.AppWidgetManager.getInstance(c).requestPinAppWidget(new ComponentName(c,Widget.class),null,null);return;}
    if("tick".equals(i.getStringExtra("do"))){Panel.show(c,false);return;}
    if("warn".equals(i.getStringExtra("do"))){try{synchronized(Store.class){JSONObject d=Store.read(c),p=d.getJSONObject("snap");p.put("warns",new JSONArray().put(new JSONObject(p.toString()).put("warn",24*Core.HOUR)));Store.write(c,d);}Panel.show(c,false);}catch(JSONException e){}return;}
    final MainActivity m=MainActivity.me;if("look".equals(i.getStringExtra("do"))){m.js(LOOK);return;}
    new Thread(new Runnable(){public void run(){try{
      Net.keep(c.getApplicationContext(),new JSONObject().put("refresh_token","R").put("user_id","fakeuser").put("id_token","a.e30.c").put("expires_in",3600));
      m.js("try{cloud.signed();console.log('DBG signed')}catch(e){console.log('DBG throw '+e.stack)}");m.js(LOOK);
    }catch(Exception e){android.util.Log.e("DBG","fake",e);}}}).start();
  }
}
