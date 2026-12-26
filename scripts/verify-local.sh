#!/usr/bin/env bash
# Local verification gate of the native app (1amndjnrvr4), as hosted CI does not run on push or pull request: run this
# before every commit, push or merge that changes app/ or the Gradle files beside it. It runs what Android CI and
# Security Guard ran. Everything else, the tests of scripts/ too, is checked by `npm run verify:local` in ionic/, and
# this file goes with the native app (1amndjntq9k).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

step() { printf '\n==> %s\n' "$1"; }

step "Secrets guard"
./scripts/check-no-secrets.sh

step "Unit tests + unsigned release build (kapt, R8, lint vital)"
./gradlew --no-daemon --max-workers=1 :app:testDebugUnitTest :app:assembleRelease --warning-mode all

printf '\nverify-local: all checks passed\n'
