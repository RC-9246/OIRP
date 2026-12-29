#!/bin/bash
set -euo pipefail
if [[ $# -lt 2 || $# -gt 3 || $1 != *.app || ! -d $2 || ( -n ${3:-} && $3 != test ) ]]; then
  echo "Usage: bash mac/build.sh TARGET.app AUDIO_DIRECTORY [test]" >&2
  exit 2
fi
project=$(cd "$(dirname "$0")/.." && pwd)
app=$1
audio=$2
# Remember the original destination before compiling. A new app that
# appears at this path while the compiler runs belongs to somebody else.
original=$(/usr/bin/python3 -I - "$app" <<'PYTHON'
import os, plistlib, sys
from pathlib import Path
path=Path(sys.argv[1])
try:
    token=path.lstat()
except FileNotFoundError:
    token=None
identity=f'{token.st_dev} {token.st_ino} {token.st_ctime_ns}' if token else ''
# Standalone builds snapshot here. The installer also pins the pre-render state.
if os.environ.get('OIRP_INITIAL_APP',identity)!=identity:
    sys.exit('The destination changed. Use a fresh folder. 安装目标已变更，请使用新文件夹。')
if token:
    if path.is_symlink() or not path.is_dir():
        sys.exit('Use an empty output path or an existing OIRP build.')
    try:
        info=plistlib.loads((path/'Contents/Info.plist').read_bytes())
    except (OSError, ValueError, plistlib.InvalidFileException):
        sys.exit('Use an empty output path or an existing OIRP build.')
    if info.get('CFBundleIdentifier') not in ('org.oirp.desktop','org.oirp.desktop.tests'):
        sys.exit('Use an empty output path or an existing OIRP build.')
    print(identity)
PYTHON
)
# Synced folders may add Finder metadata to .app directories during compilation.
# Sign and strictly verify a clean staging bundle before copying it to the destination.
target=$app
stage=$(mktemp -d "${TMPDIR:-/tmp}/oirp-build.XXXXXX")
cleanup_build() {
  if [[ "$stage" == */oirp-build.?????? ]]; then
    rm -rf -- "$stage"
  fi
}
trap cleanup_build EXIT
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
# Match the kit's static asset list. Only the explicit audio directory may
# supply recordings, including when local voice generation was declined.
cp "$project"/web/index.html "$project"/web/*.{css,js,svg} "$resources/web/"
complete=1
for n in 1 2 3 4; do
  if [[ -e "$audio/part$n.m4a" ]]; then
    cp "$audio/part$n.m4a" "$resources/web/audio/"
  elif [[ -e "$audio/part$n.wav" ]]; then
    cp "$audio/part$n.wav" "$resources/web/audio/"
    if [[ -f "$resources/web/listening.js" ]]; then
      sed -i '' "s|audio/part$n\.m4a|audio/part$n.wav|g" "$resources/web/listening.js"
    fi
  else
    complete=0
  fi
done
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
mkdir -p "$(dirname "$target")"
# Prepare on the destination volume. A failed copy or signature check
# must leave both the old application and an empty install path untouched.
/usr/bin/python3 -I - "$app" "$target" "$original" "$complete" <<'PYTHON'
import os, shutil, subprocess, sys, tempfile
from pathlib import Path
source,dest,original,complete=sys.argv[1:]
target=Path(dest).absolute()
scratch=Path(tempfile.mkdtemp(prefix='.oirp-ready.',dir=target.parent))
new=scratch/'new.app'
old=scratch/'previous.app'
def changed():
    sys.exit('The destination changed. Use a fresh folder. 安装目标已变更，请使用新文件夹。')
try:
    subprocess.run(['ditto','--norsrc','--noextattr',source,str(new)],check=True)
    subprocess.run(['codesign','--verify','--strict',str(new)],check=True)
    if original:
        if complete!='1' or not target.is_dir() or target.is_symlink():
            changed()
        info=target.stat()
        if (info.st_dev,info.st_ino,info.st_ctime_ns)!=tuple(map(int,original.split())):
            changed()
        target.rename(old)
    try:
        # Reserve an absent name. rename replaces only our empty directory.
        try:
            target.mkdir()
        except FileExistsError:
            changed()
        try:
            new.rename(target)
        except BaseException:
            target.rmdir()
            raise
    except BaseException:
        if old.exists() and not os.path.lexists(target):
            old.rename(target)
        raise
except BaseException:
    if os.path.lexists(old):
        print('Previous app retained at / 原应用已保留在',old,file=sys.stderr)
    else:
        shutil.rmtree(scratch)
    raise
else:
    shutil.rmtree(scratch)
PYTHON
if [[ $complete != 1 ]]; then
  echo "Built-in Listening and full tests unavailable. 内置听力和整卷模拟暂不可用。" >&2
fi
echo "Built $target"
