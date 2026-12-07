#!/bin/bash
# Spielkern-Tests ohne vitest ausführen (für Umgebungen, in denen node_modules für ein anderes System installiert ist,
# z. B. Claudes Linux-Umgebung bei Windows-node_modules). Übersetzt src/core mit tsc und nutzt einen kleinen vitest-Ersatz.
#   bash tools/linux-tests/run.sh
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${TMPDIR:-/tmp}/wikinger-core-tests"
rm -rf "$OUT" && mkdir -p "$OUT"
FILES=$(find "$ROOT/src/core" -name "*.ts")
"$ROOT/node_modules/.bin/tsc" $FILES --outDir "$OUT" --rootDir "$ROOT/src/core" --module commonjs --moduleResolution node \
  --target ES2022 --skipLibCheck --lib ES2022,DOM --strict false --noEmitOnError false > "$OUT/tsc.log" 2>&1 || true
mkdir -p "$OUT/node_modules/vitest" && cp "$ROOT/tools/linux-tests/vitest/index.js" "$OUT/node_modules/vitest/"
cd "$OUT"
fail=0
for t in $(find . -name "*.test.js" -not -path "./node_modules/*" | sort); do
  echo "== $t"
  node -e "require('$t'); require('vitest').run()" || fail=1
done
exit $fail
