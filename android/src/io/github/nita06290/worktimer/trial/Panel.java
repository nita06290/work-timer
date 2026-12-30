package io.github.nita06290.worktimer.trial;
import android.app.*;import android.content.*;import android.os.SystemClock;import android.view.View;import android.widget.RemoteViews;
import java.util.Calendar;
/** 状態の保存と、通知の組み立て。秒の表示はAndroidが動かすので、アプリは動き続けなくてよい */
final class Panel {
  static final String CH="panel",NAME="絵";static final int ID=1;
  static Plan load(Context c){
    SharedPreferences s=c.getSharedPreferences("trial",0);Plan p=new Plan();long now=System.currentTimeMillis();
    Calendar e=Calendar.getInstance();e.clear();e.set(2028,Calendar.JANUARY,1);
    p.goal=100*3600000L;p.end=e.getTimeInMillis();p.total=s.getLong("total",55*60000L);p.done=s.getLong("done",10*60000L);p.doneDay=s.getLong("doneDay",Plan.day0(now));p.start=s.getLong("start",0);p.on=s.getBoolean("on",false);return p;
  }
  static void save(Context c,Plan p){c.getSharedPreferences("trial",0).edit().putLong("total",p.total).putLong("done",p.done).putLong("doneDay",p.doneDay).putLong("start",p.start).putBoolean("on",p.on).commit();}
  static synchronized void press(Context c,boolean go){Plan p=load(c);p.press(go,System.currentTimeMillis());save(c,p);show(c);}
  static PendingIntent cast(Context c,String a){return PendingIntent.getBroadcast(c,0,new Intent(c,Press.class).setAction(a),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
  /** down=減っていく表示。そうでなければ増えていく表示 */
  static void clock(RemoteViews v,int run,int off,long ms,boolean on,boolean down){
    v.setViewVisibility(run,on?View.VISIBLE:View.GONE);v.setViewVisibility(off,on?View.GONE:View.VISIBLE);
    if(!on){v.setTextViewText(off,Plan.clock(ms));return;}
    long e=SystemClock.elapsedRealtime();v.setBoolean(run,"setCountDown",down);v.setChronometer(run,down?e+ms:e-ms,null,true);
  }
  static RemoteViews view(Context c,Plan p,int layout,boolean big){
    long now=System.currentTimeMillis(),need=p.need(now),rem=p.rem(now),left=p.left(now);boolean ok=rem<=0;
    RemoteViews v=new RemoteViews(c.getPackageName(),layout);
    String cap=left<=0?"目標を達成・累計":ok?"今日の分は達成・今日":"今日の分 あと";
    v.setTextViewText(R.id.cap,big?cap:NAME+"  "+cap);
    clock(v,R.id.t_run,R.id.t_off,left<=0?p.sum(now):ok?p.today(now):rem,p.on,left>0&&!ok);
    v.setViewVisibility(R.id.start,p.on?View.GONE:View.VISIBLE);v.setViewVisibility(R.id.stop,p.on?View.VISIBLE:View.GONE);
    v.setOnClickPendingIntent(R.id.start,cast(c,"start"));v.setOnClickPendingIntent(R.id.stop,cast(c,"stop"));
    if(big){
      Calendar s=Calendar.getInstance();s.setTimeInMillis(p.on?p.start:now);
      v.setTextViewText(R.id.note,p.on?String.format("%d:%02d 開始",s.get(Calendar.HOUR_OF_DAY),s.get(Calendar.MINUTE)):"今日 "+Plan.dur(p.today(now))+" / "+Plan.dur(need+59999));
      v.setProgressBar(R.id.bar,1000,need>0?(int)Math.min(1000,p.today(now)*1000/need):1000,false);
      clock(v,R.id.all_run,R.id.all_off,Math.max(0,left),p.on&&left>0,true);
    }
    return v;
  }
  static void show(Context c){
    Plan p=load(c);NotificationManager nm=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
    try{
      /* API 26以降の呼び出し。手元の部品が古い版なので名前で呼ぶ */
      Class<?> k=Class.forName("android.app.NotificationChannel");
      Object ch=k.getConstructor(String.class,CharSequence.class,int.class).newInstance(CH,"計測の操作パネル",3);
      k.getMethod("setSound",android.net.Uri.class,android.media.AudioAttributes.class).invoke(ch,null,null);
      k.getMethod("enableVibration",boolean.class).invoke(ch,false);k.getMethod("setShowBadge",boolean.class).invoke(ch,false);
      k.getMethod("setLockscreenVisibility",int.class).invoke(ch,Notification.VISIBILITY_PUBLIC);
      NotificationManager.class.getMethod("createNotificationChannel",k).invoke(nm,ch);
      Notification.Builder b=Notification.Builder.class.getConstructor(Context.class,String.class).newInstance(c,CH);
      b.setSmallIcon(R.drawable.badge).setColor(0xff8d6cf0).setContentTitle(NAME+(p.on?"を計測中":"は停止中")).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC)
       .setContentIntent(PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
      Class<?> B=Notification.Builder.class;
      B.getMethod("setCustomContentView",RemoteViews.class).invoke(b,view(c,p,R.layout.small,false));
      B.getMethod("setCustomBigContentView",RemoteViews.class).invoke(b,view(c,p,R.layout.big,true));
      b.setStyle((Notification.Style)Class.forName("android.app.Notification$DecoratedCustomViewStyle").getConstructor().newInstance());
      nm.notify(ID,b.build());
    }catch(ReflectiveOperationException e){throw new RuntimeException(e);}
    /* 達成した瞬間・日付の変わり目・バーの更新のために描き直す */
    long now=System.currentTimeMillis(),rem=p.rem(now),at=Plan.day0(Plan.day0(now)+30*3600000L)+1000;
    if(p.on){if(rem>0)at=Math.min(at,now+rem+300);if(p.left(now)>0)at=Math.min(at,now+p.left(now)+300);at=Math.min(at,now+5*60000L);}
    AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);am.set(AlarmManager.RTC,at,cast(c,"tick"));
  }
}
