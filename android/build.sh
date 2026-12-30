set -e
cd "$(dirname "$0")";J=/usr/lib/android-sdk/platforms/android-23/android.jar;rm -rf out;mkdir -p out/gen out/cls
aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -I $J -F out/a.apk
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath $J -d out/cls $(find src out/gen -name '*.java') 2>&1 | grep -v '^Note\|JAVA_TOOL' || true
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/cls 2>&1 | grep -v JAVA_TOOL || true
(cd out && aapt add -f a.apk classes.dex >/dev/null);zipalign -f 4 out/a.apk out/b.apk
K=${KEY:-/home/claude/wt/trial.jks};[ -f $K ]||keytool -genkeypair -keystore $K -storepass trialtrial -keypass trialtrial -alias k -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=work-timer-trial" 2>/dev/null
apksigner sign --ks $K --ks-pass pass:trialtrial --min-sdk-version 26 --out out/worktimer-trial.apk out/b.apk
apksigner verify --verbose --min-sdk-version 26 out/worktimer-trial.apk 2>&1| grep -E "Verif|v2|v3|ERR";ls -l out/worktimer-trial.apk
