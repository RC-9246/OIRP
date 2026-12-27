#!/bin/bash
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/oirp-tests.XXXXXX")
# The optional UI fixture alone uses 150 MiB. Remove only this run's synthetic files.
trap 'if [[ "$tmp" == */oirp-tests.?????? ]]; then rm -rf -- "$tmp"; fi' EXIT
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-$tmp/cache}"
xcrun swiftc -swift-version 5 -parse-as-library -D UITEST Policy.swift Library.swift Provider.swift Tests/Checks.swift Tests/LibraryChecks.swift -o "$tmp/checks"
"$tmp/checks" "$tmp/profile"

# Optional test on an interactive Mac. A test-only app receives a temporary profile.
if [[ ${1:-} == --library-webkit ]]; then
  python3 ../.github/scripts/fixture.py "$tmp/audio"
  bash build.sh "$tmp/Library Test.app" "$tmp/audio" test
  export OIRP_TEST_DIR="$tmp/webkit" OIRP_TEST_SCRIPT="$PWD/Tests/LibraryBridge.js"
  python3 - "$tmp/Library Test.app/Contents/MacOS/OIRP" <<'PY'
import os
import subprocess
import sys
from pathlib import Path

report = Path(os.environ["OIRP_TEST_DIR"]) / "results.txt"
for expected in ("PASS library bridge", "PASS library restart"):
    report.unlink(missing_ok=True)
    subprocess.run([sys.argv[1]], check=True, timeout=90)
    actual = report.read_text(encoding="utf-8")
    print(actual)
    if not actual.startswith(expected):
        sys.exit(1)
PY
fi
