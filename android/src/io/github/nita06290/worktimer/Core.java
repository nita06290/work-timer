package io.github.nita06290.worktimer;
import java.io.IOException;import java.util.*;import org.json.*;
/** 計算と同期の中身。Androidに依存しないので test/ から単体で確かめられる。
    snap=通知に要る最新の状態, inbox=通知のボタンで行った操作（画面側が取り込むまで置く）。sw.js と同じ考え方 */
final class Core {
  interface Http { /** 200なら本文、404ならnull、それ以外は IOException */ String call(String url,String body) throws IOException; }
  static final long DAY=86400000L,HOUR=3600000L;
  static long day0(long t){Calendar c=Calendar.getInstance();c.setTimeInMillis(t);c.set(Calendar.HOUR_OF_DAY,0);c.set(Calendar.MINUTE,0);c.set(Calendar.SECOND,0);c.set(Calendar.MILLISECOND,0);return c.getTimeInMillis();}
  static long next0(long t){return day0(day0(t)+30*HOUR);}
  static String key(long t){Calendar c=Calendar.getInstance();c.setTimeInMillis(t);return String.format(Locale.US,"%04d-%02d-%02d",c.get(Calendar.YEAR),c.get(Calendar.MONTH)+1,c.get(Calendar.DAY_OF_MONTH));}
  static String month(long t){return key(t).substring(0,7);}

  /** 1つの作業のいまの数字 */
  static final class Plan{
    final long goal,total,done,start,end,now;final boolean on;
    Plan(JSONObject p,boolean on,long start,long now){this.now=now;this.on=on;this.start=start;goal=p.optLong("goal");total=p.optLong("total");done=key(now).equals(p.optString("k"))?p.optLong("done"):0;end=p.optLong("end");}
    long today(){return done+(on?Math.max(0,now-Math.max(start,day0(now))):0);}
    long sum(){return total+(on?Math.max(0,now-start):0);}
    long left(){return goal-sum();}
    long need(){long days=Math.round((end-day0(now))/(double)DAY);long d=days<=0?0:Math.max(0,goal-(sum()-today()))/days;return d>DAY?0:d;}
    long rem(){return need()-today();}
  }
  static Plan plan(JSONObject snap,long now){JSONObject t=snap.optJSONObject("timer");boolean on=t!=null&&t.optBoolean("on");return new Plan(snap,on,on?t.optLong("s"):0,now);}

  static void close(JSONObject p,long e) throws JSONException{
    long s=p.getJSONObject("timer").getLong("s");p.put("total",p.optLong("total")+e-s);
    if(!key(e).equals(p.optString("k")))p.put("k",key(e)).put("done",0);
    p.put("done",p.optLong("done")+e-Math.max(s,day0(e))).put("timer",new JSONObject().put("on",false));
  }
  static JSONObject entry(JSONObject p,JSONObject op) throws JSONException{return new JSONObject().put("op",op).put("uid",p.getString("uid"));}
  /** 通知のボタン。何度押しても結果は同じ */
  static void press(JSONObject d,boolean go,long now) throws JSONException{
    JSONObject p=d.optJSONObject("snap");if(p==null)return;JSONObject t=p.getJSONObject("timer");JSONArray in=d.getJSONArray("inbox");
    if(t.optBoolean("on")==go)return;
    if(go){
      String id=Long.toString(now,36)+Long.toString(1679616+(long)(Math.random()*58786560),36);
      in.put(entry(p,new JSONObject().put("k","start").put("id",id).put("a",p.getString("a")).put("s",now)));
      p.put("timer",new JSONObject().put("on",true).put("id",id).put("a",p.getString("a")).put("s",now));return;
    }
    String id=t.getString("id");long s=t.getLong("s");
    if(now-s>=1000)in.put(entry(p,new JSONObject().put("k","ses").put("n",1).put("m",month(s)).put("id",id).put("v",new JSONObject().put("a",t.getString("a")).put("s",s).put("e",now))));
    in.put(entry(p,new JSONObject().put("k","stop").put("id",id).put("e",now)));
    if(now>s)close(p,now);else p.put("timer",new JSONObject().put("on",false));
  }

  /* ---- Firestore ---- */
  static JSONObject enc(Object v) throws JSONException{
    JSONObject o=new JSONObject();
    if(v==null||v==JSONObject.NULL)return o.put("nullValue",JSONObject.NULL);
    if(v instanceof Boolean)return o.put("booleanValue",v);
    if(v instanceof Double||v instanceof Float)return o.put("doubleValue",v);
    if(v instanceof Number)return o.put("integerValue",String.valueOf(((Number)v).longValue()));
    if(v instanceof JSONObject)return o.put("mapValue",new JSONObject().put("fields",encs((JSONObject)v)));
    return o.put("stringValue",v.toString());
  }
  static JSONObject encs(JSONObject v) throws JSONException{JSONObject o=new JSONObject();for(Iterator<?> i=v.keys();i.hasNext();){String k=(String)i.next();o.put(k,enc(v.get(k)));}return o;}
  static Object dec(JSONObject v) throws JSONException{
    if(v.has("mapValue"))return decs(v.getJSONObject("mapValue").optJSONObject("fields"));
    if(v.has("integerValue"))return Long.parseLong(v.get("integerValue").toString());
    if(v.has("doubleValue"))return v.getDouble("doubleValue");if(v.has("booleanValue"))return v.getBoolean("booleanValue");if(v.has("stringValue"))return v.getString("stringValue");return JSONObject.NULL;
  }
  static JSONObject decs(JSONObject f) throws JSONException{JSONObject o=new JSONObject();if(f!=null)for(Iterator<?> i=f.keys();i.hasNext();){String k=(String)i.next();o.put(k,dec(f.getJSONObject(k)));}return o;}

  static final String API="/v1/";
  static String root(String project){return "projects/"+project+"/databases/(default)/documents";}
  static JSONObject write(String name,JSONObject v,JSONObject guard) throws JSONException{JSONObject w=new JSONObject().put("update",new JSONObject().put("name",name).put("fields",encs(v)));if(guard!=null)w.put("currentDocument",guard);return w;}

  /** 未送信の先頭の操作を1組送る。結果: sent=何件送ったか(0なら画面側に任せる), end=ほかの端末で先に止めてあった時刻 */
  static final class Sent{int n;long end;}
  static Sent send(Http h,String host,String project,String uid,List<JSONObject> q) throws IOException,JSONException{
    Sent r=new Sent();String root=root(project),dir=root+"/users/"+uid+"/data/",body=h.call(host+API+dir+"timer",null);
    JSONObject doc=body==null?null:new JSONObject(body),t=doc==null?new JSONObject():decs(doc.optJSONObject("fields"));
    JSONObject guard=doc==null?new JSONObject().put("exists",false):new JSONObject().put("updateTime",doc.getString("updateTime"));
    JSONObject o=q.get(0);JSONArray w=new JSONArray();String k=o.getString("k");int n=1;
    if(k.equals("start")){
      if(t.optBoolean("on")||t.optLong("at")>o.getLong("s"))return r;
      w.put(write(dir+"timer",new JSONObject().put("on",true).put("id",o.getString("id")).put("a",o.getString("a")).put("s",o.getLong("s")).put("at",o.getLong("s")),guard));
    }else{
      JSONObject stop=k.equals("stop")?o:q.size()>1?q.get(1):null;if(k.equals("ses"))n=2;
      if(stop==null||!"stop".equals(stop.getString("k"))||!stop.getString("id").equals(t.optString("id")))return r;
      if(!t.optBoolean("on"))r.end=t.getLong("at");
      else{
        w.put(write(dir+"timer",new JSONObject().put("on",false).put("id",stop.getString("id")).put("at",stop.getLong("e")),guard));
        if(n==2)w.put(write(dir+o.getString("m"),new JSONObject().put("s",new JSONObject().put(o.getString("id"),o.getJSONObject("v"))),null).put("updateMask",new JSONObject().put("fieldPaths",new JSONArray().put("s.`"+o.getString("id")+"`"))));
      }
    }
    if(w.length()>0)h.call(host+API+root+":commit",new JSONObject().put("writes",w).toString());
    r.n=n;return r;
  }
  /** 送り終えた操作に印を付ける。ほかの端末で先に止めてあれば、その時刻に直す */
  static void mark(JSONObject d,List<JSONObject> ops,long end) throws JSONException{
    JSONArray in=d.getJSONArray("inbox");Set<String> ids=new HashSet<String>();for(JSONObject o:ops)ids.add(o.getString("k")+o.getString("id"));
    for(int i=0;i<in.length();i++){
      JSONObject x=in.getJSONObject(i),o=x.getJSONObject("op");if(x.optBoolean("sent")||!ids.contains(o.getString("k")+o.getString("id")))continue;
      x.put("sent",true);if(end<=0)continue;
      if(o.getString("k").equals("ses"))o.getJSONObject("v").put("e",end);else o.put("e",end);
    }
  }
  static List<JSONObject> unsent(JSONObject d) throws JSONException{List<JSONObject> q=new ArrayList<JSONObject>();JSONArray in=d.getJSONArray("inbox");for(int i=0;i<in.length();i++)if(!in.getJSONObject(i).optBoolean("sent"))q.add(in.getJSONObject(i).getJSONObject("op"));return q;}

  /** 記録の版だけを読む。前回と同じなら、中身は読まなくてよい */
  static String sig(Http h,String host,String project,String uid) throws IOException,JSONException{
    StringBuilder s=new StringBuilder();String page="";
    do{
      String b=h.call(host+API+root(project)+"/users/"+uid+"/data?pageSize=300&mask.fieldPaths=on"+(page.isEmpty()?"":"&pageToken="+java.net.URLEncoder.encode(page,"UTF-8")),null);
      JSONObject r=b==null?new JSONObject():new JSONObject(b);JSONArray a=r.optJSONArray("documents");
      for(int i=0;a!=null&&i<a.length();i++)s.append(a.getJSONObject(i).getString("name")).append(' ').append(a.getJSONObject(i).optString("updateTime")).append('\n');
      page=r.optString("nextPageToken");
    }while(!page.isEmpty());
    return s.toString();
  }
  static JSONObject pull(Http h,String host,String project,String uid) throws IOException,JSONException{
    JSONObject all=new JSONObject();String page="";
    do{
      String b=h.call(host+API+root(project)+"/users/"+uid+"/data?pageSize=300"+(page.isEmpty()?"":"&pageToken="+java.net.URLEncoder.encode(page,"UTF-8")),null);
      JSONObject r=b==null?new JSONObject():new JSONObject(b);JSONArray a=r.optJSONArray("documents");
      for(int i=0;a!=null&&i<a.length();i++){String n=a.getJSONObject(i).getString("name");all.put(n.substring(n.lastIndexOf('/')+1),decs(a.getJSONObject(i).optJSONObject("fields")));}
      page=r.optString("nextPageToken");
    }while(!page.isEmpty());
    return all;
  }
  static long due(JSONObject a,long now){
    Calendar c=Calendar.getInstance();c.setTimeInMillis(now);int y=c.get(Calendar.YEAR),m=12,d=31;String s=a.optString("due");
    if(s.matches("\\d{4}-\\d\\d-\\d\\d")){y=Integer.parseInt(s.substring(0,4));m=Integer.parseInt(s.substring(5,7));d=Integer.parseInt(s.substring(8));}
    c.clear();c.set(y,m-1,d+1);return c.getTimeInMillis();
  }
  /** サーバーの記録から snap を作り直す。app.js の derive と snap にあたる */
  static JSONObject snap(JSONObject all,JSONObject old,long now) throws JSONException{
    JSONObject acts=all.optJSONObject("acts"),t=all.optJSONObject("timer");if(acts==null)return null;if(t==null)t=new JSONObject();
    boolean on=t.optBoolean("on")&&alive(acts,t.optString("a"));
    if(on){JSONObject m=all.optJSONObject(month(t.getLong("s"))),s=m==null?null:m.optJSONObject("s");if(s!=null&&s.has(t.getString("id")))on=false;}
    String a=on?t.getString("a"):old.optString("a");
    if(!alive(acts,a)){a=null;long best=Long.MAX_VALUE;for(Iterator<?> i=acts.keys();i.hasNext();){String k=(String)i.next();long at=acts.getJSONObject(k).optLong("at");if(alive(acts,k)&&at<best){best=at;a=k;}}}
    if(a==null)return null;
    JSONObject p=one(all,acts.getJSONObject(a),a,now).put("uid",old.getString("uid")).put("pending",false);
    p.put("timer",on?new JSONObject().put("on",true).put("id",t.getString("id")).put("a",a).put("s",t.getLong("s")):new JSONObject().put("on",false));
    JSONArray w=new JSONArray();for(Iterator<?> i=acts.keys();i.hasNext();){String k=(String)i.next();JSONObject x=acts.getJSONObject(k);double h=x.optDouble("warn",0);if(alive(acts,k)&&h>0)w.put(one(all,x,k,now).put("warn",(long)(h*HOUR)));}
    if(old.optBoolean("off"))p.put("off",true);
    return p.put("warns",w);
  }
  static boolean alive(JSONObject acts,String a){JSONObject x=acts.optJSONObject(a);return x!=null&&!x.optBoolean("del");}
  static JSONObject one(JSONObject all,JSONObject act,String a,long now) throws JSONException{
    long total=0,done=0,d0=day0(now),d1=next0(now);
    for(Iterator<?> i=all.keys();i.hasNext();){JSONObject m=all.optJSONObject((String)i.next()),s=m==null?null:m.optJSONObject("s");if(s==null)continue;
      for(Iterator<?> j=s.keys();j.hasNext();){JSONObject x=s.optJSONObject((String)j.next());if(x==null||!a.equals(x.optString("a")))continue;long b=x.optLong("s"),e=x.optLong("e");if(e<=b)continue;total+=e-b;done+=Math.max(0,Math.min(e,d1)-Math.max(b,d0));}}
    return new JSONObject().put("a",a).put("name",act.optString("name")).put("goal",act.optLong("goal")).put("total",total).put("k",key(now)).put("done",done).put("end",due(act,now));
  }

  /** 「今日の分が間に合わなくなる前」の知らせ。時刻が来ていれば now 以下を返す。不要なら0 */
  static long warnAt(JSONObject w,JSONObject snap,long now){
    JSONObject t=snap.optJSONObject("timer");if(t!=null&&t.optBoolean("on")&&w.optString("a").equals(t.optString("a")))return 0;
    /* 表示中の作業は、通知で押した分が入っている snap のほうが新しい */
    Plan p=new Plan(w.optString("a").equals(snap.optString("a"))?snap:w,false,0,now);long rem=p.rem();return p.left()<=0||rem<=0?0:next0(now)-rem-w.optLong("warn");
  }
  static String clock(long ms){long s=Math.max(0,(ms+999)/1000);return s>=3600?String.format(Locale.US,"%d:%02d:%02d",s/3600,s/60%60,s%60):String.format(Locale.US,"%02d:%02d",s/60,s%60);}
  static String dur(long ms){long m=ms/60000,h=m/60;return h>0?h+"時間"+(m%60>0?m%60+"分":""):m+"分";}
  static String up(long ms){return dur(ms+59999);}
}
