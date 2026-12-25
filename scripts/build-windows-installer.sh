#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WIN_SRC="$ROOT_DIR/desktop/windows"
WV2_DIR="$WIN_SRC/webview2"
BIN_DIR="$ROOT_DIR/desktop/bin"
STAGE_DIR="/tmp/vybe-win-installer-stage"

rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR/app" "$BIN_DIR"

echo "1/4 Compiling native 64-bit Win32 + WebView2 desktop app (Vybe Music.exe)..."
x86_64-w64-mingw32-windres \
  -I "$WIN_SRC" \
  "$WIN_SRC/resource.rc" \
  -O coff -o "$STAGE_DIR/resource.o"

x86_64-w64-mingw32-g++ \
  -O2 -s -Wall -Wextra -Wno-unknown-pragmas -mwindows -municode \
  -static-libgcc -static-libstdc++ \
  -I "$WV2_DIR" \
  "$WIN_SRC/vybe_app_webview2.cpp" \
  "$STAGE_DIR/resource.o" \
  -o "$STAGE_DIR/Vybe Music.exe" \
  -lole32 -luuid -lshlwapi -lwinhttp -lws2_32 -ldwmapi

echo "2/4 Staging local Vybe Music folder contents..."
cp "$WV2_DIR/WebView2Loader.dll" "$STAGE_DIR/WebView2Loader.dll"
cp "$WIN_SRC/vybe.ico" "$STAGE_DIR/vybe.ico"

# Copy compiled frontend dist/ into $STAGE_DIR/app, stripping PWA service worker registration
node -e "
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve('$ROOT_DIR/dist');
const dst = path.resolve('$STAGE_DIR/app');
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

echo "3/4 Building full-fledged NSIS Windows Setup Wizard (.exe)..."
OUT_EXE="$BIN_DIR/VybeMusic-Setup-Win64.exe"
makensis -V2 \
  -DOUT_FILE="$OUT_EXE" \
  -DSRC_DIR="$WIN_SRC" \
  -DSTAGE_DIR="$STAGE_DIR" \
  "$WIN_SRC/vybe_installer.nsi"

echo "4/4 Verifying compiled desktop binary & Setup Wizard..."
file "$STAGE_DIR/Vybe Music.exe"
ls -lh "$STAGE_DIR/Vybe Music.exe" "$STAGE_DIR/WebView2Loader.dll" "$OUT_EXE"
rm -rf "$STAGE_DIR"
echo "Done! Built $OUT_EXE"
