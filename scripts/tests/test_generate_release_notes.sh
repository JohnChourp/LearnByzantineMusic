#!/usr/bin/env bash
# Tests για το scripts/generate-release-notes.sh, σε μικρό repo: το ελάχιστο Android των σημειώσεων είναι της
# εφαρμογής που βγάζει το tag, της native ή της Ionic (1amndjntq9j).
#
# Τρέχει με: bash scripts/tests/test_generate_release_notes.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"

tmp="$(mktemp -d)" || exit 1
trap 'rm -rf "$tmp"' EXIT
root="$tmp/repo"

failures=0
fail() {
    echo "FAIL $1"
    failures=$((failures + 1))
}

g() { git -C "$root" -c user.name=test -c user.email=test@example.invalid -c commit.gpgsign=false -c tag.gpgsign=false "$@"; }

# release <tag>: ένα commit με ό,τι άλλαξε, και το tag του.
release() {
    g add -A && g commit -q --allow-empty -m "fix: change for $1" && g tag "$1"
}

notes() { (cd "$root" && GITHUB_REPOSITORY=owner/repo bash scripts/generate-release-notes.sh --tag "$1" 2>&1); }

mkdir -p "$root/scripts" "$root/app" "$root/ionic/android/app"
git init -q "$root"
cp "$REPO/scripts/generate-release-notes.sh" "$root/scripts/"
printf '    versionCode = 1\n    versionName = "1.0.0"\n    minSdk = 24\n    targetSdk = 36\n    applicationId = "a.b"\n' \
    > "$root/app/build.gradle.kts"
printf 'ext {\n    // Android 8\n    minSdkVersion = 26\n    targetSdkVersion = 37\n}\n' > "$root/ionic/android/variables.gradle"
echo '(cd "$ROOT_DIR" && ./gradlew assembleRelease)' > "$root/scripts/release-and-tag.sh"
release v1.0.0
release v1.0.1
# Από εδώ το release script χτίζει την Ionic, με τη γραμμή του πραγματικού script.
grep -F '(cd "$ROOT_DIR/ionic/android" && ./gradlew' "$REPO/scripts/release-and-tag.sh" > "$root/scripts/release-and-tag.sh" \
    || fail "release-and-tag.sh no longer builds ionic/android the way the notes look for"
# Ως το v2.0.2 η έκδοση ήταν στο app/build.gradle.kts, και το build.gradle της Ionic την έπαιρνε από εκεί.
printf '        applicationId "a.b"\n        versionCode((nativeVersion(1) as int) + 1)\n' > "$root/ionic/android/app/build.gradle"
release v2.0.0
release v2.0.1
# Από εδώ είναι στο build.gradle της Ionic, και το app/build.gradle.kts μένει όπως ήταν.
printf '        applicationId = "a.b"\n        versionCode = 7\n        versionName = "2.0.2"\n' > "$root/ionic/android/app/build.gradle"
release v2.0.2
# Από εδώ η παλιά εφαρμογή δεν υπάρχει (1amndjntq9k).
rm -r "$root/app"
printf '        applicationId = "a.b"\n        versionCode = 8\n        versionName = "2.0.3"\n' > "$root/ionic/android/app/build.gradle"
release v2.0.3

native="$(notes v1.0.1)"
[[ "$native" == *'Απαιτεί **Android 7.0** ή νεότερο.'* ]] || fail "native: minimum is not Android 7.0"
[[ "$native" == *'minSdk 24 · targetSdk 36'* ]] || fail "native: not the native minSdk and targetSdk"
[[ "$native" != *'Η προηγούμενη έκδοση ήθελε'* ]] || fail "native: warns though the minimum did not change"

first="$(notes v2.0.0)"
[[ "$first" == *'Απαιτεί **Android 8.0** ή νεότερο.'* ]] || fail "first Ionic: minimum is not Android 8.0"
[[ "$first" == *'minSdk 26 · targetSdk 37'* ]] || fail "first Ionic: not the Ionic minSdk and targetSdk"
[[ "$first" == *'Η προηγούμενη έκδοση ήθελε Android 7.0. Αν το κινητό σου έχει Android παλιότερο από 8.0, κράτα την v1.0.1'* ]] \
    || fail "first Ionic: does not say that the minimum went up"

second="$(notes v2.0.1)"
[[ "$second" == *'Απαιτεί **Android 8.0** ή νεότερο.'* ]] || fail "second Ionic: minimum is not Android 8.0"
[[ "$second" != *'Η προηγούμενη έκδοση ήθελε'* ]] || fail "second Ionic: warns again"
[[ "$second" == *'versionCode 1'* ]] || fail "second Ionic: not the versionCode of app/build.gradle.kts"

own="$(notes v2.0.2)"
[[ "$own" == *'versionCode 7'* ]] || fail "own version: not the versionCode of the Ionic build.gradle"

alone="$(notes v2.0.3)"
[[ "$alone" == *'versionCode 8 · minSdk 26 · targetSdk 37'* ]] || fail "without the native app: not the Ionic version and SDKs"
[[ "$alone" == *'εγκαθίσταται ως ενημέρωση πάνω από την προηγούμενη έκδοση.'* ]] || fail "without the native app: not an update"

if ((failures > 0)); then
    echo "test_generate_release_notes: $failures failure(s)"
    exit 1
fi
echo "test_generate_release_notes: all checks passed"
