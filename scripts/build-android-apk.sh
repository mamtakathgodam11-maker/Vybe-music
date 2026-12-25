#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_SRC="$ROOT_DIR/desktop/android"
BIN_DIR="$ROOT_DIR/desktop/bin"
KEYSTORE="$ANDROID_SRC/vybe-release.keystore"
ANDROID_JAR="/usr/lib/android-sdk/platforms/android-23/android.jar"
DX_BIN="/usr/bin/dalvik-exchange"
BUILD_DIR="/tmp/vybe-android-apk-build"

if [ ! -f "$ANDROID_JAR" ]; then
  echo "ERROR: Missing $ANDROID_JAR" >&2
  exit 1
fi

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/obj" "$BUILD_DIR/res" "$BUILD_DIR/assets/public" "$BIN_DIR"

echo "1/6 Generating Android mipmap launcher icons from public/vybe-logo.png..."
for spec in "mdpi:48" "hdpi:72" "xhdpi:96" "xxhdpi:144" "xxxhdpi:192"; do
  density="${spec%%:*}"
  size="${spec##*:}"
  mkdir -p "$BUILD_DIR/res/mipmap-$density"
  convert "$ROOT_DIR/public/vybe-logo.png" -resize "${size}x${size}" "PNG32:$BUILD_DIR/res/mipmap-$density/ic_launcher.png"
done

echo "2/6 Staging compiled Vybe Music frontend bundle into APK assets/public..."
node -e "
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve('$ROOT_DIR/dist');
const dst = path.resolve('$BUILD_DIR/assets/public');
function copyRec(curSrc, curDst, relPrefix = '') {
  fs.mkdirSync(curDst, { recursive: true });
  for (const entry of fs.readdirSync(curSrc, { withFileTypes: true })) {
    const rel = relPrefix ? relPrefix + '/' + entry.name : entry.name;
    if (rel === 'assets/aistudio' || rel.startsWith('assets/aistudio/')) continue;
    if (entry.name === 'sw.js' || entry.name === 'registerSW.js' || entry.name.startsWith('workbox-')) continue;
    const s = path.join(curSrc, entry.name);
    const d = path.join(curDst, entry.name);
    if (entry.isDirectory()) {
      copyRec(s, d, rel);
    } else if (entry.isFile()) {
      if (rel === 'index.html') {
        const html = fs.readFileSync(s, 'utf8').replace(/<script[^>]*registerSW\\.js[^>]*><\\/script>/gi, '');
        fs.writeFileSync(d, html, 'utf8');
      } else {
        fs.copyFileSync(s, d);
      }
    }
  }
}
copyRec(src, dst);
"

echo "3/6 Compiling binary AndroidManifest.xml and resources.arsc with aapt..."
aapt package -f -m \
  -J "$BUILD_DIR/gen" \
  -M "$ANDROID_SRC/AndroidManifest.xml" \
  -S "$BUILD_DIR/res" \
  -A "$BUILD_DIR/assets" \
  -I "$ANDROID_JAR" \
  -F "$BUILD_DIR/unaligned.apk"

echo "4/6 Compiling MainActivity.java (Java 8 bytecode) and building classes.dex..."
javac -source 1.8 -target 1.8 \
  -bootclasspath "$ANDROID_JAR" \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD_DIR/obj" \
  "$BUILD_DIR/gen/com/vybemusic/app/R.java" \
  "$ANDROID_SRC/src/com/vybemusic/app/MainActivity.java"

"$DX_BIN" --dex --output="$BUILD_DIR/classes.dex" "$BUILD_DIR/obj"

(cd "$BUILD_DIR" && aapt add -f unaligned.apk classes.dex >/dev/null)

echo "5/6 Zipaligning and signing APK with v1 + v2 + v3 APK Signature Schemes..."
zipalign -f -p 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias vybemusic \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass vybemusic2026 \
    -keypass vybemusic2026 \
    -dname "CN=Vybe Music, OU=Mobile, O=Vybe Music, L=Global, S=Global, C=US"
fi

OUT_APK="$BIN_DIR/VybeMusic-Android.apk"
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-key-alias vybemusic \
  --ks-pass pass:vybemusic2026 \
  --key-pass pass:vybemusic2026 \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "6/6 Verifying APK signature and Android PackageInstaller badging..."
apksigner verify --verbose "$OUT_APK"
aapt dump badging "$OUT_APK" | head -n 12
ls -lh "$OUT_APK"
rm -rf "$BUILD_DIR"
echo "Done! Built genuine signed Android APK at $OUT_APK"
