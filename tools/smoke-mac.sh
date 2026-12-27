#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${OIRP_AUDIO_DIR:?Set OIRP_AUDIO_DIR to a folder with four partN.m4a or partN.wav files}"
out="${OIRP_TEST_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/oirp-webkit.XXXXXX")}"
mkdir -p "$out"
export OIRP_TEST_DIR="$(cd "$out" && pwd)"
export OIRP_TEST_SCRIPT="$OIRP_TEST_DIR/check.js"
cat tests/speaking-capture.js tests/mac-flow.js > "$OIRP_TEST_SCRIPT"
bash mac/build.sh "$OIRP_TEST_DIR/OIRP Testing.app" "$OIRP_AUDIO_DIR" test
python3 - "$OIRP_TEST_DIR" <<'PY'
import subprocess,sys
from pathlib import Path
base=Path(sys.argv[1])
results=base/'results.txt'
if results.exists():
    results.rename(base/'last-run.txt')
process=subprocess.run([str(base/'OIRP Testing.app/Contents/MacOS/OIRP')], timeout=140)
if results.exists():
    log=results.read_text()
    print(log)
    if log.startswith("PASS") and not process.returncode:
        sys.exit(0)
sys.exit("WebKit smoke check failed.")
PY
