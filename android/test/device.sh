#!/bin/bash
P=io.github.nita06290.worktimer;O=/tmp/o
adb install -r -g android/build/outputs/apk/debug/*debug.apk;adb logcat -c
adb shell am start -W -n $P/.MainActivity;sleep 8
adb shell am broadcast -n $P/.Fake --es do look;sleep 2;adb exec-out screencap -p > $O/1.png
adb shell am broadcast -n $P/.Fake;sleep 4;adb shell am broadcast -n $P/.Fake --es do look;adb exec-out screencap -p > $O/2.png
sleep 9;adb shell am broadcast -n $P/.Fake --es do look;sleep 1;adb exec-out screencap -p > $O/3.png
adb logcat -d | grep -E "chromium|DBG|AndroidRuntime|worktimer|cr_|System.err" | tail -150 > $O/device.txt
