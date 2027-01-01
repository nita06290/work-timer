package io.github.nita06290.worktimer;
import android.app.*;import android.content.*;import android.os.SystemClock;import android.view.View;import android.widget.RemoteViews;
import java.util.*;import org.json.*;
/** 通知の組み立て。秒の表示はAndroidが動かすので、アプリは動き続けなくてよい。API 24以降の呼び出しは、組み立てに使う部品が古い版なので名前で呼ぶ */
final class Panel {
  static final int ID=1;
  static NotificationManager nm(Context c){return(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);}
  static PendingIntent cast(Context c,String a){return PendingIntent.getBroadcast(c,0,new Intent(c,Press.class).setAction(a),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
  static PendingIntent open(Context c){return PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
  static void clock(RemoteViews v,int run,int off,long ms,boolean on,boolean down){
    v.setViewVisibility(run,on?View.VISIBLE:View.GONE);v.setViewVisibility(off,on?View.GONE:View.VISIBLE);
    if(!on){v.setTextViewText(off,Core.clock(ms));return;}
    long e=SystemClock.elapsedRealtime();v.setBoolean(run,"setCountDown",down);v.setChronometer(run,down?e+ms:e-ms,null,true);
  }
  static RemoteViews view(Context c,JSONObject s,Core.Plan p,boolean big){
    long need=p.need(),rem=p.rem(),left=p.left(),t=p.today();boolean late=need==0&&left>0,ok=rem<=0&&!late;
    RemoteViews v=new RemoteViews(c.getPackageName(),big?R.layout.big:R.layout.small);String name=s.optString("name");
    String cap=left<=0?"目標を達成・累計":late?"残り":ok?"今日の分は達成":"今日の分 あと";
    v.setTextViewText(R.id.cap,name+"  "+cap);
    clock(v,R.id.t_run,R.id.t_off,left<=0?p.sum():late?left:ok?t:rem,p.on,left>0&&!ok);
    v.setViewVisibility(R.id.start,p.on?View.GONE:View.VISIBLE);v.setViewVisibility(R.id.stop,p.on?View.VISIBLE:View.GONE);
    v.setOnClickPendingIntent(R.id.start,cast(c,"start"));v.setOnClickPendingIntent(R.id.stop,cast(c,"stop"));
    if(big){
      Calendar k=Calendar.getInstance();k.setTimeInMillis(p.start);
      v.setTextViewText(R.id.note,p.on?String.format(Locale.US,"%d:%02d 開始",k.get(Calendar.HOUR_OF_DAY),k.get(Calendar.MINUTE)):(ok&&need>0?"":"今日 ")+Core.dur(t)+(need>0?" / "+Core.up(need):""));
      v.setProgressBar(R.id.bar,1000,(int)(need>0?Math.min(1000,t*1000/need):Math.min(1000,p.sum()*1000/Math.max(1,p.goal))),false);
      clock(v,R.id.all_run,R.id.all_off,Math.max(0,left),p.on&&left>0,true);
    }
    return v;
  }
  static Notification.Builder builder(Context c,String ch,String name,int level) throws ReflectiveOperationException{
    Class<?> k=Class.forName("android.app.NotificationChannel");Object o=k.getConstructor(String.class,CharSequence.class,int.class).newInstance(ch,name,level);
    if(ch.equals("panel")){k.getMethod("setSound",android.net.Uri.class,android.media.AudioAttributes.class).invoke(o,null,null);k.getMethod("enableVibration",boolean.class).invoke(o,false);k.getMethod("setShowBadge",boolean.class).invoke(o,false);}
    k.getMethod("setLockscreenVisibility",int.class).invoke(o,Notification.VISIBILITY_PUBLIC);
    NotificationManager.class.getMethod("createNotificationChannel",k).invoke(nm(c),o);
    return Notification.Builder.class.getConstructor(Context.class,String.class).newInstance(c,ch).setSmallIcon(R.drawable.badge).setColor(0xff8d6cf0).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(open(c));
  }
  /** fresh=消されていても出し直す（操作したとき、画面を開いたとき） */
  static synchronized void show(Context c,boolean fresh){
    JSONObject s;boolean gone;
    synchronized(Store.class){s=Store.read(c).optJSONObject("snap");if(fresh)Store.pref(c,"card").edit().putBoolean("gone",false).commit();gone=Store.pref(c,"card").getBoolean("gone",false);}
    Widget.show(c);
    if(s==null){nm(c).cancel(ID);((AlarmManager)c.getSystemService(Context.ALARM_SERVICE)).cancel(cast(c,"tick"));return;}
    long now=System.currentTimeMillis();Core.Plan p=Core.plan(s,now);boolean off=s.optBoolean("off");if(off){gone=true;nm(c).cancel(ID);} /* 通知を切っていても、ウィジェットと背面タップは使える */
    try{
      if(!gone){
        Notification.Builder b=builder(c,"panel","開始・停止のパネル",3).setContentTitle(s.optString("name")+(p.on?"を計測中":"は停止中")).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setDeleteIntent(cast(c,"gone"));
        Class<?> B=Notification.Builder.class;B.getMethod("setCustomContentView",RemoteViews.class).invoke(b,view(c,s,p,false));B.getMethod("setCustomBigContentView",RemoteViews.class).invoke(b,view(c,s,p,true));
        b.setStyle((Notification.Style)Class.forName("android.app.Notification$DecoratedCustomViewStyle").getConstructor().newInstance());nm(c).notify(ID,b.build());
      }
      long at=Core.next0(now)+1000,w=off?0:warn(c,s,now);boolean exact=false;
      if(w>0&&w<at){at=w;exact=true;}
      if(p.on){if(p.rem()>0)at=Math.min(at,now+p.rem()+300);if(p.left()>0)at=Math.min(at,now+p.left()+300);if(!gone||Widget.ids(c).length>0)at=Math.min(at,now+5*60000L);}
      AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);PendingIntent t=cast(c,"tick");
      if(exact&&at==w)am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,t);else am.set(AlarmManager.RTC,at,t);
    }catch(ReflectiveOperationException e){throw new RuntimeException(e);}
  }
  /** 間に合わなくなる前の知らせ。1つの作業につき1日1回。次に知らせる時刻を返す */
  static long warn(Context c,JSONObject s,long now) throws ReflectiveOperationException{
    JSONArray a=s.optJSONArray("warns");long next=0;if(a==null)return 0;SharedPreferences pref=Store.pref(c,"warn");String k=Core.key(now);
    for(int i=0;i<a.length();i++){
      JSONObject w=a.optJSONObject(i);long at=Core.warnAt(w,s,now);String id=w.optString("a");if(at==0||k.equals(pref.getString(id,"")))continue;
      if(at>now){next=next==0?at:Math.min(next,at);continue;}
      pref.edit().putString(id,k).commit();
      Core.Plan p=new Core.Plan(id.equals(s.optString("a"))?s:w,false,0,now);long by=Core.next0(now)-p.rem();Calendar b=Calendar.getInstance();b.setTimeInMillis(by);
      nm(c).notify("warn-"+id,2,builder(c,"warn","今日の分が間に合わなくなる前の知らせ",3).setAutoCancel(true).setContentTitle(w.optString("name")+"：今日の分はあと"+Core.up(p.rem())).setContentText(by<now?"今日中には終わらない時間です":String.format(Locale.US,"%d:%02dまでに始めると間に合います",b.get(Calendar.HOUR_OF_DAY),b.get(Calendar.MINUTE))).build());
    }
    return next;
  }
}
