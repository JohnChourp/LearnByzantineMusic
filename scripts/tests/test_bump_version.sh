#!/usr/bin/env bash
# Tests για το scripts/bump-version.sh, σε αντίγραφο ό,τι διαβάζει: η νέα έκδοση γράφεται στο
# ionic/android/app/build.gradle και στο ionic/src/app/theme/native-app.json, και όταν αυτό δεν γίνεται, τα δύο
# αρχεία μένουν όπως ήταν.
#
# Τρέχει με: bash scripts/tests/test_bump_version.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
BUILD="ionic/android/app/build.gradle"
NATIVE_APP="ionic/src/app/theme/native-app.json"

tmp="$(mktemp -d)" || exit 1
trap 'rm -rf "$tmp"' EXIT

# Ένα αντίγραφο του repo με ό,τι διαβάζει το bump-version.sh, στο $tmp/<όνομα>, και τα δύο αρχεία της έκδοσης όπως
# ήταν, στο $tmp/<όνομα>.gradle-before και $tmp/<όνομα>.app-before.
fresh_root() {
    local root="$tmp/$1"
    mkdir -p "$root/scripts" "$root/$(dirname "$BUILD")" "$root/$(dirname "$NATIVE_APP")"
    cp "$REPO/scripts/bump-version.sh" "$root/scripts/"
    cp "$REPO/$BUILD" "$root/$BUILD"
    cp "$REPO/$NATIVE_APP" "$root/$NATIVE_APP"
    cp "$root/$BUILD" "$tmp/$1.gradle-before"
    cp "$root/$NATIVE_APP" "$tmp/$1.app-before"
    echo "$root"
}

failures=0
fail() {
    echo "FAIL $1"
    failures=$((failures + 1))
}

# 1. Η νέα έκδοση φτάνει και στα δύο αρχεία, τίποτε άλλο δεν αλλάζει στο build.gradle, και το stdout, που διαβάζει το
#    release-and-tag.sh, έχει μόνο τις τέσσερις γραμμές της έκδοσης.
root="$(fresh_root bump)"
out="$(bash "$root/scripts/bump-version.sh" --version 9.8.7 --code 999 2>"$tmp/bump.err")"
status=$?
if [[ "$status" != 0 ]]; then
    fail "bump: exit $status"
    sed 's/^/    /' "$tmp/bump.err"
fi
[[ "$out" == *"NEW_VERSION_NAME=9.8.7"* && "$out" == *"NEW_VERSION_CODE=999"* ]] || fail "bump: stdout lacks the new version"
[[ "$(grep -c -v -E '^(OLD|NEW)_VERSION_(NAME|CODE)=' <<<"$out")" == 0 ]] || fail "bump: stdout has more than the version"
[[ "$(diff "$tmp/bump.gradle-before" "$root/$BUILD" | grep '^>')" == $'>         versionCode = 999\n>         versionName = "9.8.7"' ]] \
    || fail "bump: build.gradle has not exactly the two new lines"
[[ "$(cat "$root/$NATIVE_APP")" == $'{\n  "versionName": "9.8.7"\n}' ]] || fail "bump: native-app.json is not 9.8.7"
[[ "$failures" == 0 ]] && echo "ok   bump writes the version to both files"

# 2. Όταν το δεύτερο αρχείο δεν γράφεται, τα δύο αρχεία μένουν όπως ήταν, και ένα δεύτερο τρέξιμο ανεβάζει την έκδοση
#    μία φορά μόνο.
before=$failures
root="$(fresh_root write-fails)"
chmod a-w "$root/$NATIVE_APP"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>/dev/null)"
status=$?
[[ "$status" != 0 ]] || fail "write-fails: exit 0"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "write-fails: printed a new version"
cmp -s "$root/$BUILD" "$tmp/write-fails.gradle-before" || fail "write-fails: build.gradle changed"
cmp -s "$root/$NATIVE_APP" "$tmp/write-fails.app-before" || fail "write-fails: native-app.json changed"
chmod u+w "$root/$NATIVE_APP"
old="$(sed -nE 's/^[[:space:]]*versionName[[:space:]]*=[[:space:]]*"([^"]+)".*/\1/p' "$tmp/write-fails.gradle-before")"
IFS=. read -r major minor patch <<<"$old"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>/dev/null)"
[[ "$out" == *"OLD_VERSION_NAME=$old"* && "$out" == *"NEW_VERSION_NAME=$major.$minor.$((patch + 1))"* ]] \
    || fail "write-fails: the rerun did not bump $old once"
[[ "$failures" == "$before" ]] && echo "ok   a failed write leaves both files as they were, and a rerun bumps once"

if ((failures > 0)); then
    echo "$failures check(s) failed"
    exit 1
fi
echo "all cases passed"
