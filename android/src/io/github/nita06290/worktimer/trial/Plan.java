package io.github.nita06290.worktimer.trial;
import java.util.Calendar;
/** 時間の計算だけ。Androidに依存しない */
final class Plan {
  long goal, total, done, doneDay, end, start; boolean on;
  static long day0(long t){Calendar c=Calendar.getInstance();c.setTimeInMillis(t);c.set(Calendar.HOUR_OF_DAY,0);c.set(Calendar.MINUTE,0);c.set(Calendar.SECOND,0);c.set(Calendar.MILLISECOND,0);return c.getTimeInMillis();}
  long today(long now){long d=day0(now);return(doneDay==d?done:0)+(on?Math.max(0,now-Math.max(start,d)):0);}
  long sum(long now){return total+(on?Math.max(0,now-start):0);}
  long left(long now){return goal-sum(now);}
  /** 今日やる分。朝の時点の残りを期限までの日数で割る */
  long need(long now){long days=Math.round((end-day0(now))/864e5);return days<=0?0:Math.max(0,goal-(sum(now)-today(now)))/days;}
  long rem(long now){return need(now)-today(now);}
  void press(boolean go,long now){
    if(go==on)return;
    if(go){on=true;start=now;return;}
    long t=today(now);total=sum(now);done=t;doneDay=day0(now);on=false;
  }
  static String clock(long ms){long s=Math.max(0,(ms+999)/1000);return s>=3600?String.format("%d:%02d:%02d",s/3600,s/60%60,s%60):String.format("%02d:%02d",s/60,s%60);}
  static String dur(long ms){long m=ms/60000,h=m/60;return h>0?h+"時間"+(m%60>0?m%60+"分":""):m+"分";}
}
