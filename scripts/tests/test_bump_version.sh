#!/usr/bin/env bash
# Tests για το scripts/bump-version.sh, σε αντίγραφο ό,τι διαβάζει: η νέα έκδοση γράφεται και στο
# ionic/src/app/theme/native-app.json, και όταν αυτό δεν γίνεται, τα δύο αρχεία μένουν όπως ήταν.
#
# Τρέχει με: bash scripts/tests/test_bump_version.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PALETTE="app/src/main/java/com/johnchourp/learnbyzantinemusic/ui/theme/LbmPalette.kt"
NATIVE_APP="ionic/src/app/theme/native-app.json"

tmp="$(mktemp -d)" || exit 1
trap 'rm -rf "$tmp"' EXIT
# Η πραγματική διαδρομή: στο macOS το mktemp δίνει /var/…, symlink, και από εκεί το native-theme.mjs δεν τρέχει.
tmp="$(cd "$tmp" && pwd -P)" || exit 1

# Ένα αντίγραφο του repo με ό,τι διαβάζουν το bump-version.sh και το native-theme.mjs, στο $tmp/<όνομα>, και τα
# δύο αρχεία της έκδοσης όπως ήταν, στο $tmp/<όνομα>.gradle-before και $tmp/<όνομα>.app-before.
fresh_root() {
    local root="$tmp/$1"
    mkdir -p "$root/scripts" "$root/app/src/main/assets/fonts" "$root/ionic/scripts" "$root/$(dirname "$PALETTE")" \
        "$root/$(dirname "$NATIVE_APP")"
    cp "$REPO/scripts/bump-version.sh" "$root/scripts/"
    cp "$REPO/app/build.gradle.kts" "$root/app/"
    cp -R "$REPO/app/src/main/res" "$root/app/src/main/"
    cp "$REPO/app/src/main/assets/fonts/OFL.txt" "$root/app/src/main/assets/fonts/"
    cp "$REPO/$PALETTE" "$root/$PALETTE"
    cp "$REPO/ionic/scripts/native-theme.mjs" "$root/ionic/scripts/"
    cp "$REPO/$NATIVE_APP" "$root/$NATIVE_APP"
    cp "$root/app/build.gradle.kts" "$tmp/$1.gradle-before"
    cp "$root/$NATIVE_APP" "$tmp/$1.app-before"
    echo "$root"
}

failures=0
fail() {
    echo "FAIL $1"
    failures=$((failures + 1))
}

# Τα δύο αρχεία της έκδοσης στο αντίγραφο <όνομα> είναι όπως πριν το bump.
unchanged() {
    cmp -s "$tmp/$1/app/build.gradle.kts" "$tmp/$1.gradle-before" || fail "$1: build.gradle.kts changed"
    cmp -s "$tmp/$1/$NATIVE_APP" "$tmp/$1.app-before" || fail "$1: native-app.json changed"
}

# 1. Η νέα έκδοση φτάνει και στο native-app.json, όπως τη θέλει το theme:check, και το stdout, που διαβάζει το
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
grep -q 'versionName = "9.8.7"' "$root/app/build.gradle.kts" || fail "bump: build.gradle.kts lacks 9.8.7"
grep -q 'versionCode = 999' "$root/app/build.gradle.kts" || fail "bump: build.gradle.kts lacks 999"
[[ "$(cat "$root/$NATIVE_APP")" == $'{\n  "versionName": "9.8.7"\n}' ]] || fail "bump: native-app.json is not 9.8.7"
node "$root/ionic/scripts/native-theme.mjs" --check >/dev/null 2>&1 || fail "bump: theme:check fails afterwards"
[[ "$failures" == 0 ]] && echo "ok   bump writes the version to native-app.json too"

# 2. Χωρίς node: σταματά με το δικό του μήνυμα, πριν αλλάξει οτιδήποτε και πριν δοκιμάσει το native-theme.mjs.
before=$failures
root="$(fresh_root missing-runtime)"
mkdir -p "$tmp/bin"
for tool in dirname sed head perl mktemp cp rm cat; do
    ln -sf "$(command -v "$tool")" "$tmp/bin/$tool"
done
out="$(PATH="$tmp/bin" "$BASH" "$root/scripts/bump-version.sh" --bump patch 2>&1)"
status=$?
[[ "$status" == 1 ]] || fail "missing-runtime: exit $status, expected 1"
[[ "$out" == *"Χρειάζονται το node"* ]] || fail "missing-runtime: not the missing-node error"
[[ "$out" != *"απέτυχε"* ]] || fail "missing-runtime: tried the generator"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "missing-runtime: printed a new version"
unchanged missing-runtime
[[ "$failures" == "$before" ]] && echo "ok   without node nothing changes"

# 3. Όταν το native-theme.mjs αποτυγχάνει πριν γράψει, τα δύο αρχεία μένουν όπως ήταν, και ένα δεύτερο τρέξιμο
#    ανεβάζει την έκδοση μία φορά μόνο.
before=$failures
root="$(fresh_root generator-fails)"
: > "$root/$PALETTE"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>&1)"
status=$?
[[ "$status" == 1 ]] || fail "generator-fails: exit $status, expected 1"
[[ "$out" == *"native-theme.mjs απέτυχε"* ]] || fail "generator-fails: the error does not name native-theme.mjs"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "generator-fails: printed a new version"
unchanged generator-fails
cp "$REPO/$PALETTE" "$root/$PALETTE"
old="$(sed -nE 's/^[[:space:]]*versionName[[:space:]]*=[[:space:]]*"([^"]+)".*/\1/p' "$tmp/generator-fails.gradle-before")"
IFS=. read -r major minor patch <<<"$old"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>/dev/null)"
[[ "$out" == *"OLD_VERSION_NAME=$old"* && "$out" == *"NEW_VERSION_NAME=$major.$minor.$((patch + 1))"* ]] \
    || fail "generator-fails: the rerun did not bump $old once"
[[ "$failures" == "$before" ]] && echo "ok   a failed generator leaves both files as they were, and a rerun bumps once"

# 4. Όταν το native-theme.mjs γράφει τα αρχεία του και μετά αποτυγχάνει (ένα αρχείο που δεν υπάρχει πια στο native),
#    τα δύο αρχεία γυρίζουν όπως ήταν.
before=$failures
root="$(fresh_root generator-fails-late)"
mkdir -p "$root/ionic/src/assets/drawables"
: > "$root/ionic/src/assets/drawables/not_in_native.png"
out="$(bash "$root/scripts/bump-version.sh" --bump patch 2>&1)"
status=$?
[[ "$status" == 1 ]] || fail "generator-fails-late: exit $status, expected 1"
[[ "$out" == *"not_in_native.png is not in the native resources"* ]] || fail "generator-fails-late: not the late failure"
[[ "$out" != *"NEW_VERSION_NAME="* ]] || fail "generator-fails-late: printed a new version"
unchanged generator-fails-late
[[ "$failures" == "$before" ]] && echo "ok   a generator that fails after writing leaves both files as they were"

# 5. Μέσα από symlink (όπως το /var του macOS) η έκδοση γράφεται κι αυτή.
before=$failures
root="$(fresh_root symlinked)"
ln -s "$root" "$tmp/link"
bash "$tmp/link/scripts/bump-version.sh" --version 9.8.8 --code 1000 >/dev/null 2>"$tmp/link.err" \
    || { fail "symlinked: bump failed"; sed 's/^/    /' "$tmp/link.err"; }
[[ "$(cat "$root/$NATIVE_APP")" == $'{\n  "versionName": "9.8.8"\n}' ]] || fail "symlinked: native-app.json is not 9.8.8"
[[ "$failures" == "$before" ]] && echo "ok   through a symlinked path the version is written too"

if ((failures > 0)); then
    echo "$failures check(s) failed"
    exit 1
fi
echo "all cases passed"
