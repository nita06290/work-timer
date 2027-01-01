#!/bin/bash
P=io.github.nita06290.worktimer;O=/tmp/o
adb install -r -g android/build/outputs/apk/debug/*debug.apk;adb logcat -c
adb shell am start -W -n $P/.MainActivity;sleep 8
adb shell am broadcast -n $P/.Fake --es do look;sleep 2;adb exec-out screencap -p > $O/1.png
adb shell am broadcast -n $P/.Fake;sleep 4;adb shell am broadcast -n $P/.Fake --es do look;adb exec-out screencap -p > $O/2.png
sleep 9;adb shell am broadcast -n $P/.Fake --es do look;sleep 1;adb exec-out screencap -p > $O/3.png
adb shell wm size 1080x2424;adb shell wm density 420;adb shell cmd uimode night yes;sleep 3
# 「戻る」: 記録タブ → タイマー → アプリを裏へ
adb shell am start -W -n $P/.MainActivity;sleep 3;adb shell input tap 810 2290;sleep 2;adb exec-out screencap -p > $O/b1.png;adb shell input keyevent BACK;sleep 2;adb exec-out screencap -p > $O/b2.png
echo "back1 $(adb shell dumpsys window | grep mCurrentFocus)" >> $O/back.txt;adb shell input keyevent BACK;sleep 2;echo "back2 $(adb shell dumpsys window | grep mCurrentFocus)" >> $O/back.txt
# 使った処理時間（1/100秒）。表示中と、裏に回したあとの30秒ずつを比べる
cpu(){ for i in $(adb shell "ps -A -o PID,NAME" | grep -E "worktimer|webview.*sandboxed" | awk '{print $1}');do adb shell cat /proc/$i/stat;done | awk '{s+=$14+$15} END{print s+0}'; }
adb root;sleep 4
adb shell am start -W -n $P/.MainActivity;sleep 15;A=$(cpu);sleep 30;B=$(cpu);echo "front30 $((B-A))" >> $O/back.txt
adb shell input keyevent HOME;sleep 10;A=$(cpu);sleep 30;B=$(cpu);echo "back30 $((B-A))" >> $O/back.txt
adb shell am start -W -n $P/.MainActivity;sleep 4;adb exec-out screencap -p > $O/b3.png
adb shell input keyevent HOME;sleep 4
F="adb shell am broadcast -n $P/.Fake --es do"
shade(){ adb shell cmd statusbar expand-notifications;sleep 3; }
shot(){ adb exec-out screencap -p > $O/$1.png; }
card(){ $F card --ei done $1 --ei long $2 --ei on $3 --es mode $4;sleep 2; }
# ボタンの位置を画面の部品名から探す
where(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null;adb shell cat /sdcard/u.xml | python3 -c "
import re,sys
x=sys.stdin.read()
for n in re.findall(r'<node [^>]*>',x):
  if re.search(r'$1',n):
    a=list(map(int,re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]',n).groups()));print((a[0]+a[2])//2,(a[1]+a[3])//2);break"; }
card 105 0 0 goal;shade;shot g1;adb shell cmd statusbar collapse
card 10 0 0 late;shade;shot g2;adb shell cmd statusbar collapse
card 10 1 1 hours;shade;shot g3;adb shell cmd statusbar collapse
adb shell settings put system font_scale 1.3;sleep 3;card 45 1 0 x;shade;shot g4;adb shell cmd statusbar collapse;adb shell settings put system font_scale 1.0;sleep 3
# 通知のボタンを実際に押す。秒が動いている間は位置を調べられないので、同じ場所にある開始ボタンの位置を使う
card 10 0 0 x;shade;B=$(where 'text=.[^>]*開始');C=$(where 'content-desc=.Collapse');$F dump --es tag "1before"
adb shell input tap $B;sleep 3;$F dump --es tag 2start;shot p1
adb shell input tap $B;sleep 3;$F dump --es tag 3stop;shot p2
adb shell input tap $C;sleep 2;S=$(where 'text=.[^>]*開始');shot c1
adb shell input tap $S;sleep 3;$F dump --es tag 4small-start;shot c2
adb shell input tap $S;sleep 3;$F dump --es tag 5small-stop
adb shell cmd statusbar collapse
# 背面タップ用の切り替えと、ホーム画面のウィジェット
card 10 0 0 x;adb shell input keyevent HOME;sleep 2;adb shell am start -n $P/.Toggle;sleep 1;shot t1;sleep 2;$F dump --es tag t-start
adb shell am start -n $P/.Toggle;sleep 1;shot t2;sleep 2;$F dump --es tag t-stop
adb shell dumpsys window | grep mCurrentFocus | sed 's/^/toggle /' >> $O/back.txt;adb shell dumpsys shortcut | grep -c "id=toggle" | sed 's/^/shortcut /' >> $O/back.txt
adb shell am start -W -n $P/.MainActivity;sleep 4;$F pin;sleep 4;shot w0;A=$(where 'text=.(Add to|Add auto)[^>]*');echo "add $A" >> $O/pos.txt;adb shell input tap $A;sleep 3
adb shell input keyevent HOME;sleep 1;adb shell input keyevent HOME;sleep 2;adb shell input swipe 950 1000 100 1000 200;sleep 2;card 10 1 0 x;sleep 1;shot w1;W=$(where 'content-desc=.開始');echo "widget $W" >> $O/pos.txt
adb shell input tap $W;sleep 3;$F dump --es tag w-start;shot w2;adb shell input tap $W;sleep 3;$F dump --es tag w-stop
adb shell cmd uimode night no;sleep 4;shot w3;adb shell cmd uimode night yes;sleep 2
adb shell input keyevent HOME;sleep 2;adb shell input swipe 540 1250 540 300 200;sleep 3;shot s0;I=$(where 'text=.WorkOn');echo "icon $I" >> $O/pos.txt;adb shell input swipe $I $I 1200;sleep 2;shot s1;T=$(where 'text=.開始・停止');echo "short $T" >> $O/pos.txt;[ -n "$T" ] && adb shell input tap $T;sleep 3;$F dump --es tag short-start
adb shell input keyevent HOME;sleep 1
adb logcat -d | grep -E 'CHK|FATAL|AndroidRuntime' > $O/mid.txt
# 暗証番号つきのロック画面で、解除せずに押す
adb shell locksettings set-pin 1111;card 10 0 0 x;adb shell input keyevent SLEEP;sleep 3;adb shell input keyevent WAKEUP;sleep 3;shot k1
K=$(where 'text=.[^>]*開始');echo "lock pos $K" >> $O/pos.txt;adb shell input tap $K;sleep 3;$F dump --es tag 6lock-start;shot k2
adb shell input tap $K;sleep 3;$F dump --es tag 7lock-stop;shot k3;adb shell dumpsys window | grep -E "mDreamingLockscreen|isKeyguardShowing|mShowingLockscreen" >> $O/pos.txt
adb shell locksettings clear --old 1111
# 通知を横に払って消す → 時刻の更新では戻らない → 起動で戻る
adb shell input keyevent HOME;card 10 0 0 x;shade;Y=$(echo $C | cut -d' ' -f2);adb shell input swipe 300 $Y 1070 $Y 120;sleep 2;$F dump --es tag 8swiped;$F tick;sleep 2;$F dump --es tag 9tick
adb root;sleep 4;adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -p $P;sleep 2;$F dump --es tag 10boot
adb shell cmd statusbar collapse;adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:$P;sleep 4;adb exec-out screencap -p > $O/i1.png
adb wait-for-device;sleep 3
adb logcat -d | grep -E "chromium|DBG|CHK|FATAL|AndroidRuntime|worktimer|cr_|System.err" | tail -400 > $O/device.txt
