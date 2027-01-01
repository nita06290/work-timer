package io.github.nita06290.worktimer;
import android.app.PendingIntent;import android.appwidget.*;import android.content.*;import android.os.Bundle;import android.util.TypedValue;import android.view.View;import android.widget.RemoteViews;
import java.util.*;import org.json.*;
/** ホーム画面のウィジェット。数字はアプリの画面と同じで、大きいのは全体の残り。秒はAndroidが動かす */
public class Widget extends AppWidgetProvider {
  @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){show(c);}
  @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle o){show(c);}
  static int[] ids(Context c){AppWidgetManager m=AppWidgetManager.getInstance(c);return m==null?new int[0]:m.getAppWidgetIds(new ComponentName(c,Widget.class));}
  static void show(Context c){
    int[] ids=ids(c);if(ids.length==0)return;AppWidgetManager m=AppWidgetManager.getInstance(c);JSONObject s;synchronized(Store.class){s=Store.read(c).optJSONObject("snap");}
    for(int id:ids){Bundle o=m.getAppWidgetOptions(id);m.updateAppWidget(id,view(c,s,o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)));}
  }
  static RemoteViews view(Context c,JSONObject s,int w,int h){
    RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget);v.setOnClickPendingIntent(android.R.id.background,Panel.open(c));
    if(s==null){
      v.setTextViewText(R.id.cap,"WorkOn");v.setTextViewText(R.id.line,"押して開き、作業を選んでください");
      for(int i:new int[]{R.id.t_run,R.id.t_off,R.id.start,R.id.stop})v.setViewVisibility(i,View.GONE);return v;
    }
    long now=System.currentTimeMillis();Core.Plan p=Core.plan(s,now);long left=p.left();
    v.setTextViewText(R.id.cap,s.optString("name"));Panel.clock(v,R.id.t_run,R.id.t_off,left<=0?p.sum():left,p.on,left>0);
    float z=w>0&&w<270?24:30;v.setTextViewTextSize(R.id.t_run,TypedValue.COMPLEX_UNIT_DIP,z);v.setTextViewTextSize(R.id.t_off,TypedValue.COMPLEX_UNIT_DIP,z);
    v.setTextViewText(R.id.line,pct(p)+"・"+line(p));v.setViewVisibility(R.id.line,h>0&&h<66?View.GONE:View.VISIBLE);
    v.setViewVisibility(R.id.start,p.on?View.GONE:View.VISIBLE);v.setViewVisibility(R.id.stop,p.on?View.VISIBLE:View.GONE);
    v.setOnClickPendingIntent(R.id.start,Panel.cast(c,"start"));v.setOnClickPendingIntent(R.id.stop,Panel.cast(c,"stop"));
    return v;
  }
  static String pct(Core.Plan p){long k=p.sum()*1000/Math.max(1,p.goal);return k/10+"."+k%10+"%";}
  /** 計測中は「何時まで」で出す。減っていく数字と違い、書き直さなくても正しいまま */
  static String line(Core.Plan p){
    long need=p.need(),rem=p.rem();
    if(p.left()<=0)return "目標を達成";if(need==0)return p.on?"計測中":"今日 "+Core.dur(p.today());if(rem<=0)return "今日の分は達成";
    if(!p.on)return "今日はあと "+Core.up(rem);if(p.now+rem>=Core.next0(p.now))return "計測中";
    Calendar k=Calendar.getInstance();k.setTimeInMillis(p.now+rem+59999);return String.format(Locale.US,"今日の分は%d:%02dまで",k.get(Calendar.HOUR_OF_DAY),k.get(Calendar.MINUTE));
  }
}
