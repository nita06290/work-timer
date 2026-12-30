package io.github.nita06290.worktimer.trial;
import android.app.*;import android.content.*;import android.os.*;import android.view.*;import android.widget.*;
public class MainActivity extends Activity implements SharedPreferences.OnSharedPreferenceChangeListener {
  FrameLayout box;TextView msg,allow;
  int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
  @Override protected void onCreate(Bundle b){
    super.onCreate(b);LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(16),dp(56),dp(16),dp(16));l.setFitsSystemWindows(false);
    TextView h=new TextView(this);h.setText("通知の試作版");h.setTextSize(24);h.setTextColor(0xfff1f0f4);l.addView(h);
    msg=new TextView(this);msg.setTextSize(15);msg.setTextColor(0xffc9c6d2);msg.setPadding(0,dp(12),0,dp(20));l.addView(msg);
    box=new FrameLayout(this);l.addView(box,new LinearLayout.LayoutParams(-1,-2));
    allow=new TextView(this);allow.setText("通知を許可する");allow.setGravity(Gravity.CENTER);allow.setTextSize(17);allow.setTextColor(0xffa98bff);allow.setMinHeight(dp(56));
    allow.setOnClickListener(new View.OnClickListener(){public void onClick(View v){startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE",getPackageName()));}});l.addView(allow);
    setContentView(l);
    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);
  }
  void draw(){
    boolean ok=true;try{ok=(Boolean)NotificationManager.class.getMethod("areNotificationsEnabled").invoke(getSystemService(NOTIFICATION_SERVICE));}catch(ReflectiveOperationException e){}
    msg.setText(ok?"通知欄を開いて、ボタンの押しやすさと見やすさを試してください。\n\n数字は見本です。ここでの計測は、いつもの記録には入りません。":"通知が許可されていません。下のボタンから許可してください。");
    allow.setVisibility(ok?View.GONE:View.VISIBLE);
    box.removeAllViews();box.addView(Panel.view(this,Panel.load(this),R.layout.big,true).apply(this,box));Panel.show(this);
  }
  @Override protected void onResume(){super.onResume();getSharedPreferences("trial",0).registerOnSharedPreferenceChangeListener(this);draw();}
  @Override protected void onPause(){super.onPause();getSharedPreferences("trial",0).unregisterOnSharedPreferenceChangeListener(this);}
  @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){draw();}
  @Override public void onSharedPreferenceChanged(SharedPreferences s,String k){box.removeCallbacks(re);box.post(re);}
  final Runnable re=new Runnable(){public void run(){draw();}};
}
