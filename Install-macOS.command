#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! xcrun --find swiftc >/dev/null 2>&1 || ! /usr/bin/python3 -c 'import wave' >/dev/null 2>&1; then
  echo "Install Apple Command Line Tools (xcode-select --install), then run this file again."
  echo "请先运行 xcode-select --install 安装 Apple 命令行工具，再重新打开安装程序。"
  exit 1
fi
echo "OIRP — Open IELTS Replica Project · independent, unofficial practice"
# A second installer may finish while local voices are being rendered.
# An empty snapshot means this install must create, never replace, the app.
initial=$(/usr/bin/python3 -I - <<'PYTHON'
import os
try:
    token=os.lstat('OIRP.app')
except FileNotFoundError:
    pass
else:
    print(token.st_dev,token.st_ino,token.st_ctime_ns)
PYTHON
)
echo "Preparing four tracks with local English voices. This can take several minutes."
echo "正在用本机英语语音生成四段听力音轨，可能需要几分钟。"
staging=$(mktemp -d "${TMPDIR:-/tmp}/oirp-voices.XXXXXX")
cleanup() {
  if [[ "$staging" == */oirp-voices.?????? ]]; then
    rm -rf -- "$staging"
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

audio="$staging"
if /usr/bin/python3 tools/listening.py "$staging" --wav; then
  for i in 1 2 3 4; do
    track="$staging/part$i.wav"
    if [[ ! -f "$track" || ! -s "$track" || -L "$track" ]]; then
      audio=''
      break
    fi
  done
else
  status=$?
  if (( status >= 128 )); then exit "$status"; fi
  audio=''
fi

if [[ -z "$audio" ]]; then
  echo "Listening tracks are incomplete. Check free space and the Daniel, Karen, Moira and Samantha voices, then run this installer again." >&2
  echo "听力音轨不完整。请检查可用空间和 Daniel、Karen、Moira、Samantha 四种英语语音，再重新运行安装程序。" >&2
  if [[ -e OIRP.app || -L OIRP.app ]]; then
    echo "Keeping the existing OIRP.app. Extract the kit to a new folder to install a separate copy." >&2
    echo "已保留现有 OIRP.app。如需另行安装，请将安装包解压到新文件夹。" >&2
    exit 1
  fi
  if [[ ${OIRP_BUILD_ONLY:-0} == 1 ]]; then exit 1; fi
  echo "You can still practise Reading and Writing or import an authorised paper with audio."
  echo "仍可练习阅读和写作，或导入自备且有权使用的带录音试卷。"
  printf 'Install without built-in Listening and full tests? / 是否安装不含内置听力和整卷模拟的版本？ [y/N] '
  if ! IFS= read -r answer || [[ "$answer" != [yY] ]]; then exit 1; fi
  # Never give a partially rendered set of tracks to the builder.
  audio="$staging/empty"
  mkdir "$audio"
fi
OIRP_INITIAL_APP="$initial" bash mac/build.sh "$PWD/OIRP.app" "$audio"
if [[ ${OIRP_BUILD_ONLY:-0} != 1 ]]; then
  open "$PWD/OIRP.app"
fi
