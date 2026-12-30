#!/bin/bash
P=io.github.nita06290.worktimer;O=/tmp/o
adb install -r -g android/build/outputs/apk/debug/*debug.apk;adb logcat -c
adb shell am start -W -n $P/.MainActivity;sleep 8
adb shell am broadcast -n $P/.Fake --es do look;sleep 2;adb exec-out screencap -p > $O/1.png
adb shell am broadcast -n $P/.Fake;sleep 4;adb shell am broadcast -n $P/.Fake --es do look;adb exec-out screencap -p > $O/2.png
sleep 9;adb shell am broadcast -n $P/.Fake --es do look;sleep 1;adb exec-out screencap -p > $O/3.png
adb shell wm size 1080x2424;adb shell wm density 420;adb shell cmd uimode night yes;adb shell input keyevent HOME;sleep 4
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
# 通知のボタンを実際に押す
card 10 0 0 x;shade;$F dump --es tag before
adb shell input tap $(where 'text=.[^>]*開始');sleep 3;$F dump --es tag after-start;shot p1
adb shell input tap $(where 'text=.[^>]*停止');sleep 3;$F dump --es tag after-stop;shot p2
# 閉じた形
adb shell input tap $(where 'content-desc=.Collapse');sleep 2;shot c1
adb shell input tap $(where 'text=.[^>]*開始');sleep 3;$F dump --es tag small-start;shot c2
adb shell cmd statusbar collapse;card 10 1 0 hours;shade;shot c3;adb shell cmd statusbar collapse
# 消した通知は時刻の更新では戻らない。操作すると戻る
card 10 0 0 x;adb shell am broadcast -n $P/.Press -a gone;sleep 1;adb shell su 0 true
adb root;sleep 4;adb shell am broadcast -n $P/.Press -a gone;adb shell service call notification 1 >/dev/null 2>&1;sleep 1
$F warn;sleep 2;shade;shot w1;adb shell cmd statusbar collapse
card 10 0 1 x;adb shell input keyevent SLEEP;sleep 2;adb shell input keyevent WAKEUP;sleep 3;shot k1;adb shell wm dismiss-keyguard;sleep 2
adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -p $P;sleep 2;$F dump --es tag boot
adb logcat -d | grep -E "chromium|DBG|CHK|FATAL|AndroidRuntime|worktimer|cr_|System.err" | tail -400 > $O/device.txt
