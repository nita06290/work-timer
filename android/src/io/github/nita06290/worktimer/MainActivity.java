package io.github.nita06290.worktimer;
import android.app.*;import android.content.*;import android.content.res.Configuration;import android.net.Uri;import android.os.*;import android.view.*;import android.webkit.*;
import androidx.credentials.*;import androidx.credentials.exceptions.*;import com.google.android.libraries.identity.googleid.*;import java.io.*;import org.json.*;
/** 画面はサイトと同じもの（assets/web）を WebView で出す。外のページは中では開かない */
public class MainActivity extends Activity {
  static final String BASE="https://appassets.androidplatform.net/",SITE="https://nita06290.github.io/work-timer/";
  static volatile boolean live,seen;static MainActivity me;
  WebView web;
  static void poke(){final MainActivity m=me;if(m!=null)m.js("window.onNative&&onNative()");}
  void js(final String s){runOnUiThread(new Runnable(){public void run(){if(web!=null)web.evaluateJavascript(s,null);}});}
  boolean canNotify(){try{return(Boolean)NotificationManager.class.getMethod("areNotificationsEnabled").invoke(Panel.nm(this));}catch(ReflectiveOperationException e){return true;}}

  @Override protected void onCreate(Bundle b){
    super.onCreate(b);me=this;boolean night=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
    if(!night)getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|0x10);
    web=new WebView(this);web.setBackgroundColor(night?0xff151419:0xfffaf9fb);web.setOverScrollMode(View.OVER_SCROLL_NEVER);setContentView(web);
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(),"Native");
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
        Uri u=r.getUrl();if(!"appassets.androidplatform.net".equals(u.getHost()))return null;
        String p=u.getPath();if(p==null||p.equals("/"))p="/index.html";String t=p.endsWith(".html")?"text/html":p.endsWith(".js")?"text/javascript":p.endsWith(".png")?"image/png":p.endsWith(".woff")?"font/woff":"application/octet-stream";
        try{if(p.contains(".."))throw new IOException();return new WebResourceResponse(t,t.startsWith("text")?"utf-8":null,getAssets().open("web"+p));}
        catch(IOException e){return new WebResourceResponse("text/plain","utf-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));}
      }
      @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView v,String u){return !u.startsWith(BASE);}
    });
    web.setWebChromeClient(new WebChromeClient());
    web.loadUrl(BASE);SyncJob.often(this);
  }
  @Override protected void onResume(){super.onResume();live=true;js("window.onNative&&onNative()");}
  @Override protected void onPause(){super.onPause();live=false;if(Store.unsent(this))SyncJob.soon(this);}
  /** 見えていない間は、画面側の描画と動きを止める。保存の途中なら、それは最後まで続く */
  @Override protected void onStop(){super.onStop();seen=false;if(web!=null)web.onPause();}
  @Override protected void onStart(){super.onStart();seen=true;if(web!=null)web.onResume();}
  @Override protected void onDestroy(){if(me==this)me=null;if(web!=null){web.destroy();web=null;}super.onDestroy();}
  /** 画面の中で戻れるときは戻り、戻る先がなければアプリを裏に回す */
  @Override public void onBackPressed(){if(web==null){moveTaskToBack(true);return;}web.evaluateJavascript("!!(window.onBack&&onBack())",new ValueCallback<String>(){public void onReceiveValue(String v){if(!"true".equals(v))moveTaskToBack(true);}});}
  @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){js("window.onNative&&onNative()");}

  /** Android標準のGoogleログイン。先に「選ぶだけ」の画面を出し、使えなければ通常のGoogleログインを出す */
  void login(final boolean sheet){
    final String id=getString(R.string.google_client_id);if(sheet)why("");
    CredentialOption o=sheet?new GetGoogleIdOption.Builder().setServerClientId(id).setFilterByAuthorizedAccounts(false).setAutoSelectEnabled(false).build():new GetSignInWithGoogleOption.Builder(id).build();
    CredentialManager.create(this).getCredentialAsync(this,new GetCredentialRequest.Builder().addCredentialOption(o).build(),null,getMainExecutor(),new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
      public void onResult(GetCredentialResponse r){
        final String t=r.getCredential().getData().getString("com.google.android.libraries.identity.googleid.BUNDLE_KEY_ID_TOKEN");
        if(t==null){why("ログインできませんでした（Googleからログイン情報が届きません）");return;}
        new Thread(new Runnable(){public void run(){
          try{JSONObject x=Net.google(t);synchronized(Net.ONE){Net.keep(getApplicationContext(),x);}js("cloud.signed()");}
          catch(Exception e){why("ログインできませんでした（"+(e.getMessage()==null?e.getClass().getSimpleName():e.getMessage())+"）");}
        }}).start();
      }
      public void onError(GetCredentialException e){
        /* 設定の不一致でも「キャンセル」で返ることがあるので、必ず理由を出す */
        String m=e.getType().replaceAll(".*\\.","")+" "+e.getMessage();
        if(sheet&&(!(e instanceof GetCredentialCancellationException)||m.contains("16")||m.toLowerCase().contains("reauth"))){login(false);return;}
        why(e instanceof GetCredentialCancellationException?"ログインを中断しました":"ログインできませんでした（"+m+"）");
      }
    });
  }
  /** ログイン画面に、失敗したときの理由を出す。画面の読み込み前でも、あとから why() で読める */
  volatile String why="";
  void why(String m){why=m;js("window.cloudWhy&&cloudWhy()");}

  final class Bridge {
    @JavascriptInterface public String why(){return why;}
    final Context c=getApplicationContext();
    @JavascriptInterface public String get(String k){return Store.pref(c,"web").getString(k,null);}
    @JavascriptInterface public void set(String k,String v){Store.pref(c,"web").edit().putString(k,v).commit();}
    @JavascriptInterface public String read(){synchronized(Store.class){return Store.read(c).toString();}}
    /** 取り込んだ n 件を消して snap を置き換える。その間に新しい操作が入っていたら false */
    @JavascriptInterface public boolean save(String snap,int n){
      synchronized(Store.class){try{
        JSONObject d=Store.read(c);JSONArray in=d.getJSONArray("inbox"),rest=new JSONArray();for(int i=n;i<in.length();i++)rest.put(in.get(i));
        d.put("inbox",rest);if(rest.length()==0){if("null".equals(snap))d.remove("snap");else d.put("snap",new JSONObject(snap));}
        Store.write(c,d);Store.pref(c,"card").edit().remove("sig").commit();if(rest.length()>0)return false;
      }catch(JSONException e){return true;}}
      Panel.show(c,true);return true;
    }
    @JavascriptInterface public String user(){SharedPreferences s=Store.pref(c,"login");if(s.getString("refresh",null)==null)return null;try{return new JSONObject().put("uid",s.getString("uid","")).put("email",s.getString("email","")).toString();}catch(JSONException e){return null;}}
    @JavascriptInterface public void login(){runOnUiThread(new Runnable(){public void run(){MainActivity.this.login(true);}});}
    @JavascriptInterface public void logout(){synchronized(Net.ONE){Store.pref(c,"login").edit().clear().commit();}}
    @JavascriptInterface public void token(final int id){new Thread(new Runnable(){public void run(){String t=null,e="offline";try{t=Net.token(c);}catch(Net.Denied x){e="unauth";}catch(Exception x){}js("cloud.got("+id+","+(t==null?"null":JSONObject.quote(t))+",'"+e+"')");}}).start();}
    /** ホーム画面に置く確認を出す。対応していないホーム画面なら false */
    @JavascriptInterface public boolean pin(){android.appwidget.AppWidgetManager m=android.appwidget.AppWidgetManager.getInstance(c);return m!=null&&m.isRequestPinAppWidgetSupported()&&m.requestPinAppWidget(new ComponentName(c,Widget.class),null,null);}
    @JavascriptInterface public String version(){try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(android.content.pm.PackageManager.NameNotFoundException e){return "";}}
    @JavascriptInterface public boolean canNotify(){return MainActivity.this.canNotify();}
    @JavascriptInterface public void askNotify(){runOnUiThread(new Runnable(){public void run(){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);}});}
    @JavascriptInterface public void openNotify(){startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE",getPackageName()));}
  }
}
