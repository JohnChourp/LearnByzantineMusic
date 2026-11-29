#!/usr/bin/env bash
# Local verification gate (1amndjnrvr4). Hosted CI no longer runs on push or pull request:
# run this before every commit, push or merge. It runs what Android CI and Security Guard ran,
# plus the script test suites.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

step() { printf '\n==> %s\n' "$1"; }

step "Secrets guard"
./scripts/check-no-secrets.sh

step "Script tests (Python)"
python3 -m unittest discover -s scripts/tests -p 'test_*.py'

step "Script tests (Node)"
node --test --test-concurrency=1 scripts/tests/*.mjs

step "Script tests (shell)"
for t in scripts/tests/test_*.sh; do
    bash "$t"
done

step "Unit tests + unsigned release build (kapt, R8, lint vital)"
./gradlew --no-daemon --max-workers=1 :app:testDebugUnitTest :app:assembleRelease --warning-mode all

printf '\nverify-local: all checks passed\n'
