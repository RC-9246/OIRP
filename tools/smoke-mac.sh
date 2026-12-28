#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ${1:-} != --handoff && ${1:-} != --realtime-silent && ${1:-} != --speaking-wall ]]; then
  : "${OIRP_AUDIO_DIR:?Set OIRP_AUDIO_DIR to a folder with four partN.m4a or partN.wav files}"
fi
out="${OIRP_TEST_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/oirp-webkit.XXXXXX")}"
mkdir -p "$out"
export OIRP_TEST_DIR="$(cd "$out" && pwd)"
export OIRP_TEST_SCRIPT="$OIRP_TEST_DIR/check.js"
limit=160
if [[ ( ${1:-} == --handoff || ${1:-} == --realtime-silent || ${1:-} == --speaking-wall ) && $# -eq 1 ]]; then
  if [[ -e "$OIRP_TEST_DIR/profile" ]]; then echo "Use a fresh test directory." >&2; exit 2; fi
  # Muting an HTML player changes WebKit's hidden-window policy. Generate
  # silent PCM in a fresh directory. Never change system audio settings.
  export OIRP_TEST_PASSIVE=1 OIRP_AUDIO_DIR="$OIRP_TEST_DIR/fixture"
  mkdir "$OIRP_AUDIO_DIR"
  python3 - "$OIRP_AUDIO_DIR" "$1" <<'PY'
from pathlib import Path
import sys, wave
short = sys.argv[2] == '--handoff'
rate = 8000 if short else 22050
lengths = [43600, 44000, 46000, 14266400] if short else [450 * rate] * 4
for i, frames in enumerate(lengths, 1):
    path = Path(sys.argv[1]) / f'part{i}.wav'
    with wave.open(str(path), 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        wav.writeframes(bytes(frames * 2))
PY
  if [[ $1 == --speaking-wall ]]; then
    limit=910
    cp tests/speaking-wall.js "$OIRP_TEST_SCRIPT"
    cat >> "$OIRP_TEST_SCRIPT" <<'JS'
const host=window.nativeCall;
const data=await speakingWall(data=>host('clockCheckpoint',{data}),name=>host('snapshot',{name}));
await host('finishTest',{data:(data.failures.length?'FAIL':'PASS')+' unaccelerated scripted interview with simulated devices\n'+JSON.stringify(data)});
JS
  elif [[ $1 == --handoff ]]; then
    cp tests/handoff-mac.js "$OIRP_TEST_SCRIPT"
  else
    limit=9300
    echo 'const oirpSilentFixture=true;' > "$OIRP_TEST_SCRIPT"
    cat tests/realtime-evidence.cjs tests/realtime-mac.js >> "$OIRP_TEST_SCRIPT"
  fi
elif [[ ${1:-} == --realtime && $# -eq 1 ]]; then
  if [[ -e "$OIRP_TEST_DIR/profile" ]]; then echo "Use a fresh test directory." >&2; exit 2; fi
  limit=9300
  cat tests/realtime-evidence.cjs tests/realtime-mac.js > "$OIRP_TEST_SCRIPT"
elif [[ $# -eq 0 ]]; then
  passive=false
  if [[ ${OIRP_TEST_PASSIVE:-0} == 1 ]]; then passive=true; fi
  echo "const oirpTestPassive=$passive;" > "$OIRP_TEST_SCRIPT"
  cat tests/speaking-capture.js tests/motion-flow.js tests/mac-flow.js >> "$OIRP_TEST_SCRIPT"
else
  echo "Usage: bash tools/smoke-mac.sh [--realtime|--realtime-silent|--handoff|--speaking-wall]" >&2
  exit 2
fi
bash mac/build.sh "$OIRP_TEST_DIR/OIRP Testing.app" "$OIRP_AUDIO_DIR" test
python3 - "$OIRP_TEST_DIR" "$limit" <<'PY'
import subprocess,sys
from pathlib import Path
base=Path(sys.argv[1])
results=base/'results.txt'
if results.exists():
    results.rename(base/'last-run.txt')
process=subprocess.run([str(base/'OIRP Testing.app/Contents/MacOS/OIRP')], timeout=int(sys.argv[2]))
if results.exists():
    log=results.read_text()
    print(log)
    if log.startswith("PASS") and not process.returncode:
        sys.exit(0)
sys.exit("WebKit smoke check failed.")
PY
