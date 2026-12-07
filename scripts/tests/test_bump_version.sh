#!/usr/bin/env bash
# Tests για το scripts/bump-version.sh, σε αντίγραφο ό,τι διαβάζει: η νέα έκδοση γράφεται και στο
# ionic/src/app/theme/native-app.json, και όταν αυτό δεν γίνεται, το app/build.gradle.kts μένει όπως ήταν.
#
# Τρέχει με: bash scripts/tests/test_bump_version.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PALETTE="app/src/main/java/com/johnchourp/learnbyzantinemusic/ui/theme/LbmPalette.kt"

# Η πραγματική διαδρομή: στο macOS το mktemp δίνει /var/…, symlink, και από εκεί το native-theme.mjs δεν τρέχει.
tmp="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$tmp"' EXIT

# Ένα αντίγραφο του repo με ό,τι διαβάζουν το bump-version.sh και το native-theme.mjs, στο $tmp/<όνομα>.
fresh_root() {
    local root="$tmp/$1"
    mkdir -p "$root/scripts" "$root/app/src/main" "$root/ionic/scripts" "$root/$(dirname "$PALETTE")"
    cp "$REPO/scripts/bump-version.sh" "$root/scripts/"
    cp "$REPO/app/build.gradle.kts" "$root/app/"
    cp -R "$REPO/app/src/main/res" "$root/app/src/main/"
    cp "$REPO/$PALETTE" "$root/$PALETTE"
    cp "$REPO/ionic/scripts/native-theme.mjs" "$root/ionic/scripts/"
    cp "$root/app/build.gradle.kts" "$tmp/$1.gradle-before"
    echo "$root"
}

failures=0
fail() {
    echo "FAIL $1"
    failures=$((failures + 1))
}

# 1. Η νέα έκδοση φτάνει και στο native-app.json, όπως τη θέλει το theme:check, και το stdout μένει καθαρό.
root="$(fresh_root bump)"
out="$(bash "$root/scripts/bump-version.sh" --version 9.8.7 --code 999 2>"$tmp/bump.err")"
status=$?
if [[ "$status" != 0 ]]; then
    fail "bump: exit $status"
    sed 's/^/    /' "$tmp/bump.err"
fi
[[ "$out" == *"NEW_VERSION_NAME=9.8.7"* && "$out" == *"NEW_VERSION_CODE=999"* ]] || fail "bump: stdout lacks the new version"
[[ "$out" != *"Wrote"* ]] || fail "bump: the generator wrote to stdout, which release-and-tag.sh reads"
grep -q 'versionName = "9.8.7"' "$root/app/build.gradle.kts" || fail "bump: build.gradle.kts lacks 9.8.7"
grep -q 'versionCode = 999' "$root/app/build.gradle.kts" || fail "bump: build.gradle.kts lacks 999"
[[ "$(cat "$root/ionic/src/app/theme/native-app.json" 2>/dev/null)" == $'{\n  "versionName": "9.8.7"\n}' ]] \
    || fail "bump: native-app.json is not 9.8.7"
node "$root/ionic/scripts/native-theme.mjs" --check >/dev/null 2>&1 || fail "bump: theme:check fails afterwards"
[[ "$failures" == 0 ]] && echo "ok   bump writes the version to native-app.json too"

# 2. Χωρίς node: σταματά πριν αλλάξει οτιδήποτε.
before=$failures
root="$(fresh_root no-node)"
mkdir -p "$tmp/bin"
for tool in dirname sed head perl mktemp cp rm cat; do
    ln -sf "$(command -v "$tool")" "$tmp/bin/$tool"
done
out="$(PATH="$tmp/bin" "$BASH" "$root/scripts/bump-version.sh" --bump patch 2>&1)"
status=$?
[[ "$status" == 1 ]] || fail "no node: exit $status, expected 1"
[[ "$out" == *"node"* ]] || fail "no node: the error does not name node"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "no node: printed a new version"
cmp -s "$root/app/build.gradle.kts" "$tmp/no-node.gradle-before" || fail "no node: build.gradle.kts changed"
[[ ! -e "$root/ionic/src" ]] || fail "no node: the Ionic files were written"
[[ "$failures" == "$before" ]] && echo "ok   without node nothing changes"

# 3. Όταν το native-theme.mjs αποτυγχάνει, το build.gradle.kts γυρίζει όπως ήταν.
before=$failures
root="$(fresh_root generator-fails)"
: > "$root/$PALETTE"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>&1)"
status=$?
[[ "$status" == 1 ]] || fail "generator fails: exit $status, expected 1"
[[ "$out" == *"native-theme.mjs"* ]] || fail "generator fails: the error does not name native-theme.mjs"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "generator fails: printed a new version"
cmp -s "$root/app/build.gradle.kts" "$tmp/generator-fails.gradle-before" || fail "generator fails: build.gradle.kts stayed bumped"
[[ "$failures" == "$before" ]] && echo "ok   a failed generator leaves build.gradle.kts as it was"

# 4. Μέσα από symlink (όπως το /var του macOS) η έκδοση γράφεται κι αυτή.
before=$failures
root="$(fresh_root symlinked)"
ln -s "$root" "$tmp/link"
bash "$tmp/link/scripts/bump-version.sh" --version 9.8.8 --code 1000 >/dev/null 2>"$tmp/link.err" \
    || { fail "symlinked: bump failed"; sed 's/^/    /' "$tmp/link.err"; }
[[ "$(cat "$root/ionic/src/app/theme/native-app.json" 2>/dev/null)" == $'{\n  "versionName": "9.8.8"\n}' ]] \
    || fail "symlinked: native-app.json is not 9.8.8"
[[ "$failures" == "$before" ]] && echo "ok   through a symlinked path the version is written too"

if ((failures > 0)); then
    echo "$failures check(s) failed"
    exit 1
fi
echo "all cases passed"
