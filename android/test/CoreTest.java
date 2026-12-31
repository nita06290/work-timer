package io.github.nita06290.worktimer;
import java.io.*;import java.net.*;import java.util.*;import org.json.*;
/** fire.py（模擬のFirestore, 8120番）を相手に Core を確かめる */
public class CoreTest{
 static int bad;static void ok(String n,boolean b,Object x){System.out.println((b?"OK ":"NG ")+n+" "+(b?"":x));if(!b)bad++;}
 static final String HOST="http://127.0.0.1:8120",PR="work-timer-d987e";
 static String http(String u,String b) throws IOException{HttpURLConnection h=(HttpURLConnection)new URL(u.replace("(default)","%28default%29")).openConnection();h.setRequestProperty("Authorization","Bearer T");if(b!=null){h.setDoOutput(true);h.getOutputStream().write(b.getBytes("UTF-8"));}int s=h.getResponseCode();if(s==404)return null;if(s>=400)throw new IOException("HTTP "+s);return new String(h.getInputStream().readAllBytes(),"UTF-8");}
 static final Core.Http H=new Core.Http(){public String call(String u,String b) throws IOException{return http(u,b);}};
 static JSONObject ctl(String py) throws Exception{return new JSONObject(http(HOST+"/v1/ctl/",new JSONObject().put("py",py).toString()));}
 static void seed(JSONObject all) throws Exception{ctl("S.docs.clear();S.log.clear();S.down=False");for(Iterator<?> i=all.keys();i.hasNext();){Object k=i.next();ctl("put(R+'/users/u/data/"+k+"',json.loads("+JSONObject.quote(Core.encs(all.getJSONObject((String)k)).toString())+"))");}}
 static JSONObject timer() throws Exception{return Core.pull(H,HOST,PR,"u").getJSONObject("timer");}
 static void sendAll(JSONObject d) throws Exception{for(List<JSONObject> q;!(q=Core.unsent(d)).isEmpty();){Core.Sent r=Core.send(H,HOST,PR,"u",q);if(r.n==0)return;Core.mark(d,q.subList(0,r.n),r.end);}}
 static long at(int d,int h,int m){Calendar c=Calendar.getInstance();c.clear();c.set(2026,11,d,h,m);return c.getTimeInMillis();}
 public static void main(String[] z) throws Exception{
  long M=60000,Hh=60*M,T=at(30,17,30);
  JSONObject all=new JSONObject("{\"acts\":{\"a1\":{\"name\":\"絵\",\"goal\":360000000,\"at\":1,\"due\":\"2027-12-31\",\"warn\":1},\"a2\":{\"name\":\"勉強\",\"goal\":36000000,\"at\":2},\"a3\":{\"name\":\"x\",\"goal\":1,\"at\":0,\"del\":true}},\"timer\":{\"on\":false,\"id\":\"old\",\"at\":5},\"2026-12\":{\"s\":{\"q1\":{\"a\":\"a1\",\"s\":"+at(29,10,0)+",\"e\":"+at(29,10,45)+"},\"q2\":{\"a\":\"a1\",\"s\":"+at(30,10,0)+",\"e\":"+at(30,10,10)+"},\"q3\":null}}}");
  seed(all);JSONObject s=Core.snap(Core.pull(H,HOST,PR,"u"),new JSONObject().put("uid","u"),T);
  ok("snap",s.getString("a").equals("a1")&&s.getLong("total")==55*M&&s.getLong("done")==10*M,s);
  Core.Plan p=Core.plan(s,T);ok("今日17分",Core.up(p.need()).equals("17分"),Core.up(p.need()));ok("全体",Core.clock(p.left()).equals("99:05:00"),Core.clock(p.left()));
  long w=Core.warnAt(s.getJSONArray("warns").getJSONObject(0),s,T);ok("知らせは達成分の1時間前",w==at(30,23,0)-p.rem(),new Date(w));
  JSONObject d=new JSONObject().put("snap",s).put("inbox",new JSONArray());
  Core.press(d,true,T);Core.press(d,true,T+M);ok("二重開始は1件",d.getJSONArray("inbox").length()==1,d);ok("計測中は知らせない",Core.warnAt(s.getJSONArray("warns").getJSONObject(0),s,T)==0,"");
  sendAll(d);ok("開始が届く",timer().optBoolean("on")&&timer().getLong("s")==T,timer());
  Core.press(d,false,T+5*M);sendAll(d);JSONObject a=Core.pull(H,HOST,PR,"u");ok("停止と記録が届く",!timer().optBoolean("on")&&a.getJSONObject("2026-12").getJSONObject("s").length()==4,a);
  ok("手元とサーバーが一致",Core.snap(a,s,T+6*M).getLong("total")==s.getLong("total")&&s.getLong("total")==60*M&&Core.snap(a,s,T+6*M).getLong("done")==15*M,s);
  /* 圏外 */
  ctl("S.down=True");Core.press(d,true,T+7*M);Core.press(d,false,T+8*M);boolean f=false;try{sendAll(d);}catch(IOException e){f=true;}ok("圏外は残す",f&&Core.unsent(d).size()==3,d);ctl("S.down=False");sendAll(d);ok("復帰で届く",Core.unsent(d).isEmpty()&&Core.snap(Core.pull(H,HOST,PR,"u"),s,T+9*M).getLong("total")==61*M,"");
  /* PCで先に停止 */
  Core.press(d,true,T+10*M);sendAll(d);String id=timer().getString("id");ctl("put(R+'/users/u/data/timer',{'on':{'booleanValue':False},'id':{'stringValue':'"+id+"'},'at':{'integerValue':'"+(T+12*M)+"'}})");
  Core.press(d,false,T+20*M);sendAll(d);JSONArray in=d.getJSONArray("inbox");ok("PCの停止時刻を採用",in.getJSONObject(in.length()-2).getJSONObject("op").getJSONObject("v").getLong("e")==T+12*M,in);
  /* PCで計測中 */
  ctl("put(R+'/users/u/data/timer',{'on':{'booleanValue':True},'id':{'stringValue':'pc'},'a':{'stringValue':'a2'},'s':{'integerValue':'"+(T+21*M)+"'},'at':{'integerValue':'"+(T+21*M)+"'}})");
  JSONObject n=Core.snap(Core.pull(H,HOST,PR,"u"),s,T+22*M);ok("PCの計測が通知に出る",n.getString("a").equals("a2")&&n.getJSONObject("timer").getBoolean("on"),n);
  Core.press(d,true,T+23*M);sendAll(d);ok("競合時は送らない",Core.unsent(d).size()==1&&timer().getString("id").equals("pc"),"");
  /* 日またぎ */
  JSONObject e=new JSONObject().put("snap",new JSONObject().put("uid","u").put("a","a1").put("goal",360000000L).put("total",0).put("k","x").put("done",0).put("end",at(31,0,0)+366*24*Hh).put("timer",new JSONObject().put("on",false))).put("inbox",new JSONArray());
  Core.press(e,true,at(30,23,50));Core.press(e,false,at(31,0,20));ok("日またぎ",Core.plan(e.getJSONObject("snap"),at(31,0,30)).today()==20*M&&e.getJSONObject("snap").getLong("total")==30*M,e);
  ok("期限切れ",Core.plan(e.getJSONObject("snap").put("end",at(1,0,0)),T).need()==0,"");
  /* 1日に収まらない量は「今日の分」にしない */
  ok("1日を超える",Core.plan(new JSONObject().put("goal",100*Hh).put("total",0).put("k","x").put("end",at(31,0,0)),T).need()==0,"");
  /* 変化がないときは読まない */
  String g1=Core.sig(H,HOST,PR,"u"),g2=Core.sig(H,HOST,PR,"u");ctl("put(R+'/users/u/data/2026-11',{})");ok("版だけの確認",g1.equals(g2)&&g1.length()>0&&!g1.equals(Core.sig(H,HOST,PR,"u")),g1);
  System.out.println("NG数 "+bad);System.exit(bad);
 }}
