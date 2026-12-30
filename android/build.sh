#!/bin/bash
# 必要なもの(Ubuntu): aapt apksigner zipalign dalvik-exchange libandroid-23-java と JDK。鍵は KEY と PASS で渡す（リポジトリには入れない）
set -e
cd "$(dirname "$0")";J=/usr/lib/android-sdk/platforms/android-23/android.jar;export LC_ALL=C.UTF-8;rm -rf out;mkdir -p out/gen out/cls out/assets/web/icons
python3 - <<'P'
s=open('../index.html',encoding='utf-8').read();import re
s=re.sub(r'<link rel="(manifest|preconnect|icon|apple-touch-icon)"[^>]*>\n','',s);s=re.sub(r'<link href="https://fonts[^>]*>\n','',s);assert 'fonts.googleapis.com/css' not in s
s=s.replace('<script src="card.js"></script>\n','');open('out/assets/web/index.html','w',encoding='utf-8').write(s)
P
cp ../app.js ../config.js web/cloud.js out/assets/web/;cp ../icons/icon-192.png out/assets/web/icons/
aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -A out/assets -I $J -F out/a.apk
javac -encoding UTF-8 -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath $J -d out/cls $(find src out/gen -name '*.java') 2>&1 | grep -v '^Note\|JAVA_' || true
test -f out/cls/io/github/nita06290/worktimer/MainActivity.class
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/cls 2>&1 | grep -v JAVA_ || true
(cd out && aapt add -f a.apk classes.dex >/dev/null);zipalign -f 4 out/a.apk out/b.apk
apksigner sign --ks "$KEY" --ks-pass env:PASS --min-sdk-version 26 --out out/work-timer.apk out/b.apk 2>/dev/null
apksigner verify --verbose --print-certs --min-sdk-version 26 out/work-timer.apk 2>/dev/null | grep -E "^Verif|v2|v3|SHA-256"
