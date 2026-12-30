package io.github.nita06290.worktimer.trial;
import java.util.*;
public class T{static int n;static void ok(String s,boolean b,Object x){System.out.println((b?"OK ":"NG ")+s+" "+x);if(!b)n++;}
 static long at(int d,int h,int m){Calendar c=Calendar.getInstance();c.clear();c.set(2026,11,d,h,m);return c.getTimeInMillis();}
 public static void main(String[] a){long M=60000,H=60*M;Plan p=new Plan();Calendar e=Calendar.getInstance();e.clear();e.set(2028,0,1);p.goal=100*H;p.end=e.getTimeInMillis();p.total=55*M;p.done=10*M;p.doneDay=Plan.day0(at(30,1,0));
 long t=at(30,17,30);ok("今日の必要分",Plan.dur(p.need(t)+59999).equals("17分"),Plan.dur(p.need(t)+59999));ok("残り",Plan.clock(p.rem(t)).startsWith("06:"),Plan.clock(p.rem(t)));ok("全体",Plan.clock(p.left(t)).equals("99:05:00"),Plan.clock(p.left(t)));
 long r=p.rem(t);p.press(true,t);p.press(true,t+M);ok("二重開始を無視",p.start==t,"");ok("計測中に減る",r-p.rem(t+3*M)==3*M,Plan.clock(p.rem(t+3*M)));ok("達成",p.rem(t+7*M)<=0,"");p.press(false,t+3*M);ok("停止後の合計",p.total==58*M&&p.today(t+4*M)==13*M,p.total/M);p.press(false,t+9*M);ok("二重停止を無視",p.total==58*M,"");
 p.press(true,at(30,23,50));ok("日またぎ",p.today(at(31,0,20))==20*M&&p.sum(at(31,0,20))==88*M,"");p.press(false,at(31,0,20));ok("翌日分だけ今日に",p.today(at(31,1,0))==20*M,"");ok("翌々日は0",p.today(at(31,1,0)+48*H)==0,"");
 System.exit(n);}}
