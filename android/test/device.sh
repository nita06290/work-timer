#!/bin/bash
P=io.github.nita06290.worktimer;O=/tmp/o
adb install -r -g android/build/outputs/apk/debug/*debug.apk;adb logcat -c
adb shell am start -W -n $P/.MainActivity;sleep 8
adb shell am broadcast -n $P/.Fake --es do look;sleep 2;adb exec-out screencap -p > $O/1.png
adb shell am broadcast -n $P/.Fake;sleep 4;adb shell am broadcast -n $P/.Fake --es do look;adb exec-out screencap -p > $O/2.png
sleep 9;adb shell am broadcast -n $P/.Fake --es do look;sleep 1;adb exec-out screencap -p > $O/3.png
# 通知の見た目: 達成 / 達成+長い名前 / 途中+長い名前 / 達成+計測中
adb shell wm size 1080x2424;adb shell wm density 420;adb shell cmd uimode night yes;adb shell input keyevent HOME;sleep 4
n=0;for x in "45 0 0" "45 1 0" "10 1 0" "45 0 1";do set -- $x;n=$((n+1))
adb shell am broadcast -n $P/.Fake --es do card --ei done $1 --ei long $2 --ei on $3;sleep 2;adb shell cmd statusbar expand-notifications;sleep 3;adb exec-out screencap -p > $O/n$n.png;adb shell cmd statusbar collapse;sleep 1;done
adb logcat -d | grep -E "chromium|DBG|AndroidRuntime|worktimer|cr_|System.err" | tail -150 > $O/device.txt
