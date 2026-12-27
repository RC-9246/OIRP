#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! xcrun --find swiftc >/dev/null 2>&1 || ! /usr/bin/python3 -c 'import wave' >/dev/null 2>&1; then
  echo "Install Apple Command Line Tools (xcode-select --install), then run this file again."
  exit 1
fi
echo "OIRP — Open IELTS Replica Project · independent, unofficial practice"
echo "Preparing four tracks with local English voices. This can take several minutes."
staging=$(mktemp -d "${TMPDIR:-/tmp}/oirp-voices.XXXXXX")
/usr/bin/python3 tools/listening.py "$staging" --wav
bash mac/build.sh "$PWD/OIRP.app" "$staging"
if [[ "$staging" == */oirp-voices.?????? ]]; then
  for i in 1 2 3 4; do unlink "$staging/part$i.wav"; done
  rmdir "$staging"
fi
if [[ ${OIRP_BUILD_ONLY:-0} != 1 ]]; then
  open "$PWD/OIRP.app"
fi
