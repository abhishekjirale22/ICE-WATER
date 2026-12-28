#!/bin/bash
# Builds public/ice-water.apk.  Usage: android/build.sh [https://your-site.com]
# With an address the app plays online there. Without one, players connect directly to each other, like the GitHub Pages site.
# Needs (Ubuntu/Debian): apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java openjdk-17-jdk-headless
set -euo pipefail; cd "$(dirname "$0")"; SITE="${1:-}"; [[ -z "$SITE" || "$SITE" =~ ^https?://[A-Za-z0-9.:-]+$ ]] || { echo "Give an address like https://example.com"; exit 1; }
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar; rm -rf out; mkdir -p out/classes out/assets/game/fonts
for f in ../public/{index.html,*.js,font.css,map-*.jpg}; do cp "$f" out/assets/game/; done; cp ../public/fonts/* out/assets/game/fonts/
SITE="$SITE" python3 - <<'P'
import os,re
p='out/assets/game/index.html'; s=open(p).read(); site=os.environ['SITE']
s=re.sub(r'https://fonts\.googleapis\.com[^"]+','font.css',s)
js="<script>window.ICE_APP=true;window.ICE_HOME='%s';(()=>{const g=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};const u=g('icewater.server')||ICE_HOME;if(u&&!g('icewater.offline'))window.ICE_SERVER=u})()</script>"%site
assert '<!--SERVER-->' in s; open(p,'w').write(s.replace('<!--SERVER-->',js))
P
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d out/classes $(find src -name '*.java') 2>&1 | grep -v "warning\|Note\|JAVA_TOOL" || true
dalvik-exchange --dex --min-sdk-version=24 --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I $JAR -0 arsc -0 woff2 -F out/raw.apk; (cd out && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 out/raw.apk out/aligned.apk
# keep release.jks and its password file safe: updates install only when signed with the same key
if [ ! -f release.jks ]; then (umask 077; head -c 18 /dev/urandom | base64 | tr -d '/+=\n' > release.pass); keytool -genkeypair -keystore release.jks -storepass:file release.pass -keypass:file release.pass -alias ice -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=ICE WATER" 2>/dev/null; fi
apksigner sign --ks release.jks --ks-pass file:release.pass --ks-key-alias ice --out ../public/ice-water.apk out/aligned.apk; rm -f ../public/ice-water.apk.idsig; apksigner verify --verbose ../public/ice-water.apk | head -5; rm -rf out; ls -la ../public/ice-water.apk
