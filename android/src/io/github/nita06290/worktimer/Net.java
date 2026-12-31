package io.github.nita06290.worktimer;
import android.content.*;import java.io.*;import java.net.*;import java.util.*;import org.json.*;
/** ログイン情報と通信。更新用の鍵はこのアプリの中だけに置く */
final class Net {
  static final String KEY="AIzaSyAnIR5H9JRBLvFP1dKNvqocyw9k9x8GPxI",PROJECT="work-timer-d987e",HOST="https://firestore.googleapis.com";
  /** 鍵が「自分のサイトからだけ」に制限されていても使えるよう、どのサイトのアプリかを名乗る */
  static final String FROM=MainActivity.SITE;
  static final Object ONE=new Object();
  static final class Denied extends IOException{Denied(String m){super(m);}}
  static String http(String url,String body,String type,String token) throws IOException{
    HttpURLConnection h=(HttpURLConnection)new URL(url).openConnection();h.setConnectTimeout(6000);h.setReadTimeout(10000);h.setUseCaches(false);h.setRequestProperty("Referer",FROM);
    try{
      if(token!=null)h.setRequestProperty("Authorization","Bearer "+token);
      if(body!=null){h.setDoOutput(true);h.setRequestProperty("Content-Type",type);OutputStream o=h.getOutputStream();o.write(body.getBytes("UTF-8"));o.close();}
      int s=h.getResponseCode();InputStream i=s<400?h.getInputStream():h.getErrorStream();ByteArrayOutputStream b=new ByteArrayOutputStream();byte[] q=new byte[8192];int n;if(i!=null)while((n=i.read(q))>0)b.write(q,0,n);
      if(s==404)return null;if(s>=400){String m=b.toString("UTF-8"),w="HTTP "+s+" "+reason(m);if(s==401||s==403||m.contains("TOKEN_EXPIRED")||m.contains("USER_")||m.contains("INVALID_REFRESH_TOKEN"))throw new Denied(w);throw new IOException(w);}
      return b.toString("UTF-8");
    }finally{h.disconnect();}
  }
  static String reason(String m){try{String x=new JSONObject(m).getJSONObject("error").optString("message");return x.length()>160?x.substring(0,160):x;}catch(JSONException e){return "";}}
  static JSONObject exchange(String refresh) throws IOException,JSONException{String r=http("https://securetoken.googleapis.com/v1/token?key="+KEY,"grant_type=refresh_token&refresh_token="+URLEncoder.encode(refresh,"UTF-8"),"application/x-www-form-urlencoded",null);if(r==null)throw new IOException("404");return new JSONObject(r);}
  /** GoogleのログインをFirebaseのログインに換える。サイトと同じ利用者になる */
  static JSONObject google(String idToken) throws IOException,JSONException{
    String r=http("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key="+KEY,new JSONObject().put("postBody","id_token="+URLEncoder.encode(idToken,"UTF-8")+"&providerId=google.com").put("requestUri","http://localhost").put("returnSecureToken",true).toString(),"application/json",null);if(r==null)throw new IOException("404");
    JSONObject x=new JSONObject(r);return new JSONObject().put("refresh_token",x.getString("refreshToken")).put("user_id",x.getString("localId")).put("id_token",x.getString("idToken")).put("expires_in",x.optLong("expiresIn",3600));
  }
  static String email(String jwt){try{return new JSONObject(new String(android.util.Base64.decode(jwt.split("\\.")[1],android.util.Base64.URL_SAFE),"UTF-8")).optString("email");}catch(Exception e){return "";}}
  static void keep(Context c,JSONObject r) throws JSONException{
    Store.pref(c,"login").edit().putString("refresh",r.getString("refresh_token")).putString("uid",r.getString("user_id")).putString("email",email(r.getString("id_token"))).putString("id",r.getString("id_token")).putLong("exp",System.currentTimeMillis()+r.optLong("expires_in",3600)*1000).commit();
  }
  static String token(Context c) throws IOException,JSONException{
    synchronized(ONE){
      SharedPreferences s=Store.pref(c,"login");String f=s.getString("refresh",null);if(f==null)throw new Denied("no login");
      if(s.getLong("exp",0)>System.currentTimeMillis()+60000)return s.getString("id",null);
      JSONObject r=exchange(f);if(!f.equals(Store.pref(c,"login").getString("refresh",null)))throw new Denied("logged out");keep(c,r);return r.getString("id_token");
    }
  }
  static final Object SYNC=new Object();
  /** 通知での操作を送り、ほかの端末の変化を取り込む。画面が開いている間は画面側が行う */
  static void sync(final Context c) throws IOException,JSONException{
    synchronized(SYNC){
      Core.Http h=new Core.Http(){public String call(String u,String b) throws IOException{try{return http(u,b,"application/json",token(c));}catch(JSONException e){throw new IOException(e);}}};
      for(;;){
        if(MainActivity.live)return;
        JSONObject d=Store.read(c),p=d.optJSONObject("snap");if(p==null||p.optBoolean("pending"))return;
        String uid=p.getString("uid");if(!uid.equals(Store.pref(c,"login").getString("uid","")))return;
        List<JSONObject> q=Core.unsent(d);
        if(!q.isEmpty()){
          Core.Sent r=Core.send(h,HOST,PROJECT,uid,q);if(r.n==0)return;
          synchronized(Store.class){JSONObject x=Store.read(c);Core.mark(x,q.subList(0,r.n),r.end);Store.write(c,x);}continue;
        }
        String sig=Core.sig(h,HOST,PROJECT,uid);if(sig.equals(Store.pref(c,"card").getString("sig","")))return;
        String was=p.toString();JSONObject n=Core.snap(Core.pull(h,HOST,PROJECT,uid),p,System.currentTimeMillis());
        synchronized(Store.class){JSONObject x=Store.read(c),y=x.optJSONObject("snap");if(y==null||!y.toString().equals(was)||!Core.unsent(x).isEmpty()||n==null)return;x.put("snap",n);Store.write(c,x);Store.pref(c,"card").edit().putString("sig",sig).commit();}
        Panel.show(c,false);return;
      }
    }
  }
}
