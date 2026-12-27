#!/bin/bash
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/oirp-tests.XXXXXX")
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-$tmp/cache}"
xcrun swiftc -swift-version 5 -parse-as-library -D UITEST Policy.swift Provider.swift Tests/Checks.swift -o "$tmp/checks"
"$tmp/checks" "$tmp/profile"
