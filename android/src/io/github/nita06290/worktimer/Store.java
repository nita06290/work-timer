package io.github.nita06290.worktimer;
import android.content.*;import org.json.*;
/** 端末内の保存。読んで書くまでは Store.class で1つずつ行う */
final class Store {
  static SharedPreferences pref(Context c,String n){return c.getSharedPreferences(n,0);}
  /** 送れていない操作が残っているか */
  static boolean unsent(Context c){synchronized(Store.class){try{return !Core.unsent(read(c)).isEmpty();}catch(JSONException e){return false;}}}
  static JSONObject read(Context c){try{return new JSONObject(pref(c,"card").getString("d","{\"inbox\":[]}"));}catch(JSONException e){try{return new JSONObject("{\"inbox\":[]}");}catch(JSONException x){throw new RuntimeException(x);}}}
  static void write(Context c,JSONObject d){pref(c,"card").edit().putString("d",d.toString()).commit();}
  static boolean press(Context c,boolean go){
    synchronized(Store.class){try{JSONObject d=read(c);if(d.optJSONObject("snap")==null)return false;Core.press(d,go,System.currentTimeMillis());write(c,d);return true;}catch(JSONException e){return false;}}
  }
}
