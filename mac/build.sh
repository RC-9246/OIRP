#!/bin/bash
set -euo pipefail
if [[ $# -lt 2 || $# -gt 3 || $1 != *.app || ! -d $2 || ( -n ${3:-} && $3 != test ) ]]; then
  echo "Usage: bash mac/build.sh TARGET.app AUDIO_DIRECTORY [test]" >&2
  exit 2
fi
project=$(cd "$(dirname "$0")/.." && pwd)
app=$1
audio=$2
if [[ -e "$app" ]]; then
  id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist" 2>/dev/null || true)
  if [[ "$id" != org.oirp.desktop && "$id" != org.oirp.desktop.tests ]]; then
    echo "Use an empty output path or an existing OIRP build." >&2
    exit 2
  fi
fi
# Synced folders may add Finder metadata to .app directories during compilation.
# Sign and strictly verify a clean staging bundle before copying it to the destination.
target=$app
stage=$(mktemp -d "${TMPDIR:-/tmp}/oirp-build.XXXXXX")
app="$stage/OIRP.app"
resources="$app/Contents/Resources"
export COPYFILE_DISABLE=1
mkdir -p "$app/Contents/MacOS" "$resources/web/audio"
export MACOSX_DEPLOYMENT_TARGET=13.0
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-${TMPDIR:-/tmp}/oirp-swift-cache}"
flags=(-swift-version 5 -parse-as-library)
if [[ ${3:-} == test ]]; then flags+=(-D UITEST); else flags+=(-O); fi
compile_oirp_slice() {
  xcrun swiftc -target "$1-apple-macosx$MACOSX_DEPLOYMENT_TARGET" "${flags[@]}" "$project"/mac/*.swift -o "$2"
}
if [[ ${OIRP_UNIVERSAL:-0} == 1 ]]; then
  compile_oirp_slice arm64 "$stage/arm64"
  compile_oirp_slice x86_64 "$stage/x86_64"
  xcrun lipo -create "$stage/arm64" "$stage/x86_64" -output "$app/Contents/MacOS/OIRP"
else
  compile_oirp_slice "$(uname -m)" "$app/Contents/MacOS/OIRP"
fi
cp "$project/mac/Info.plist" "$app/Contents/Info.plist"
if [[ ${3:-} == test ]]; then
  /usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier org.oirp.desktop.tests' "$app/Contents/Info.plist"
fi
if [[ -f "$project/macAssets/AppIcon.icns" ]]; then cp "$project/macAssets/AppIcon.icns" "$resources/"; fi
mkdir -p "$resources/licenses"
for asset in LICENSE NOTICE.md licenses/{OIRP-legacy-MIT,WebView2-exception,ielts-on-computer-MIT,ielts-studio-MIT,pdfjs-dist}.txt; do
  cp "$project/$asset" "$resources/$asset"
done
cp -R "$project/web/." "$resources/web/"
for n in 1 2 3 4; do
  if [[ -e "$audio/part$n.m4a" ]]; then
    cp "$audio/part$n.m4a" "$resources/web/audio/"
  elif [[ -e "$audio/part$n.wav" ]]; then
    cp "$audio/part$n.wav" "$resources/web/audio/"
    if [[ -f "$resources/web/listening.js" ]]; then
      sed -i '' "s|audio/part$n\.m4a|audio/part$n.wav|g" "$resources/web/listening.js"
    fi
  else
    echo "Warning: no local listening audio for Part $n. Generate it before taking a test." >&2
  fi
done
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
mkdir -p "$(dirname "$target")"
if [[ -e "$target" ]]; then
  mv "$target" "$stage/previous.app"
fi
if ! ditto --norsrc --noextattr "$app" "$target"; then
  echo "Could not install build. Previous build, if any, remains in $stage" >&2
  exit 1
fi
codesign --verify "$target"
# Only generated temporary build products, never a caller-supplied directory.
if [[ "$stage" == */oirp-build.?????? && -d "$stage/OIRP.app" ]]; then
  rm -rf -- "$stage"
fi
echo "Built $target"
