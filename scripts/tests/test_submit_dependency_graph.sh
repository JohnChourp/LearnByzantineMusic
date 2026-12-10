#!/usr/bin/env bash
# Tests για το scripts/submit-dependency-graph.sh με ψεύτικα gradlew και gh, σε αντίγραφο του repo με δικό του
# origin: το dry run δεν καλεί ποτέ το GitHub, το --apply στέλνει ένα snapshot ανά έργο Gradle μόνο από καθαρό
# master ίσο με το origin/master, και κάθε αποτυχία πριν από την αποστολή δίνει exit 2 χωρίς καμία κλήση.
#
# Τρέχει με: bash scripts/tests/test_submit_dependency_graph.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"

tmp="$(mktemp -d)" || exit 1
trap 'rm -rf "$tmp"' EXIT
tmp="$(cd "$tmp" && pwd -P)" || exit 1
export FAKE_LOG="$tmp/log"

# Ψεύτικο gradlew: γράφει το snapshot εκεί που το ζητά το plugin, με τα sha/ref του env, και FAKE_COUNT πακέτα.
cat > "$tmp/gradlew" <<'EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$PWD" "$*" >> "$FAKE_LOG.gradle"
[[ " $* " == *" :ForceDependencyResolutionPlugin_resolveAllDependencies "* ]] || { echo "no task" >&2; exit 3; }
[[ " $* " == *" --no-configuration-cache "* ]] || { echo "configuration cache on" >&2; exit 3; }
init=""; prev=""
for a in "$@"; do [[ "$prev" == "-I" ]] && init="$a"; prev="$a"; done
[[ "$init" == /* && -f "$init" ]] || { echo "init script not absolute: $init" >&2; exit 3; }
printf '%s|%s|%s\n' "$GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR" "$GITHUB_DEPENDENCY_GRAPH_WORKSPACE" \
    "$DEPENDENCY_GRAPH_RUNTIME_INCLUDE_CONFIGURATIONS" >> "$FAKE_LOG.env"
[[ "${FAKE_GRADLE_EXIT:-0}" -eq 0 ]] || { echo "fake gradle failure"; exit "$FAKE_GRADLE_EXIT"; }
mkdir -p "$DEPENDENCY_GRAPH_REPORT_DIR"
jq -n --arg sha "$GITHUB_DEPENDENCY_GRAPH_SHA" --arg ref "$GITHUB_DEPENDENCY_GRAPH_REF" \
    --arg c "$GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR" --argjson n "${FAKE_COUNT:-2}" \
    '{version: 0, sha: $sha, ref: $ref, job: {correlator: $c, id: "x"},
      manifests: {($c): {name: $c, resolved: ([range($n)] | map({key: "pkg:maven/g/a\(.)@1", value: {}}) | from_entries)}}}' \
    > "$DEPENDENCY_GRAPH_REPORT_DIR/$GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR.json"
EOF
# Ψεύτικο gh: γράφει τα ορίσματα και το αρχείο που στάλθηκε, απαντά με FAKE_GH_BODY.
cat > "$tmp/gh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_LOG.gh"
prev=""
for a in "$@"; do [[ "$prev" == "--input" ]] && jq -r '.job.correlator' "$a" >> "$FAKE_LOG.sent"; prev="$a"; done
printf '%s' "${FAKE_GH_BODY:-{\"id\": 7, \"result\": \"SUCCESS\"\}}"
exit "${FAKE_GH_EXIT:-0}"
EOF
# Ψεύτικα npm/npx: γράφουν την κλήση· το npx cap sync android γράφει το αρχείο που περιμένει το script.
cat > "$tmp/npm" <<'EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$PWD" "$*" >> "$FAKE_LOG.npm"
exit "${FAKE_NPM_EXIT:-0}"
EOF
cat > "$tmp/npx" <<'EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$PWD" "$*" >> "$FAKE_LOG.npm"
[[ "$*" == "cap sync android" ]] || exit 3
mkdir -p android/capacitor-cordova-android-plugins && touch android/capacitor-cordova-android-plugins/cordova.variables.gradle
EOF
chmod +x "$tmp/gradlew" "$tmp/gh" "$tmp/npm" "$tmp/npx"
export GH="$tmp/gh" NPM="$tmp/npm" NPX="$tmp/npx"
CORDOVA="ionic/android/capacitor-cordova-android-plugins"

# Ένα αντίγραφο του repo με ό,τι χρειάζεται το script, με origin, στο master και ίσο με το origin/master.
fresh_root() {
    local root="$tmp/$1"
    git init -q --bare "$tmp/$1.git"
    git init -q -b master "$root"
    mkdir -p "$root/scripts" "$root/ionic/android" "$root/ionic/node_modules/@capacitor/android" "$root/$CORDOVA"
    touch "$root/$CORDOVA/cordova.variables.gradle"
    cp "$REPO/scripts/submit-dependency-graph.sh" "$REPO/scripts/dependency-graph.init.gradle" "$root/scripts/"
    cp "$tmp/gradlew" "$root/gradlew"
    cp "$tmp/gradlew" "$root/ionic/android/gradlew"
    printf '/build\nionic/node_modules/\n%s/\n' "$CORDOVA" > "$root/.gitignore"
    (cd "$root" && git add -A && git -c user.email=t@example.com -c user.name=t commit -q -m init \
        && git remote add origin "$tmp/$1.git" && git push -q origin master) || exit 1
    rm -f "$FAKE_LOG".*
    echo "$root"
}

failures=0
fail() {
    echo "FAIL $1"
    failures=$((failures + 1))
}
# run <root> [args...]: τρέχει το script, κρατά έξοδο και exit code.
run() {
    local root="$1"
    shift
    out="$("$root/scripts/submit-dependency-graph.sh" "$@" 2>&1)"
    code=$?
}
gh_calls() { [[ -f "$FAKE_LOG.gh" ]] && wc -l < "$FAKE_LOG.gh" | tr -d ' ' || echo 0; }

# 1. Άγνωστο όρισμα: exit 2, τίποτα δεν τρέχει.
root="$(fresh_root unknown)"
run "$root" --force
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" && "$(gh_calls)" -eq 0 ]] || fail "άγνωστο όρισμα: code=$code"

# 2. Dry run: δύο snapshots (native, ionic-android), σωστό workspace και runtime, καμία κλήση στο GitHub.
root="$(fresh_root dry)"
run "$root"
[[ "$code" -eq 0 ]] || fail "dry run: code=$code ($out)"
[[ "$(gh_calls)" -eq 0 ]] || fail "dry run: κάλεσε το gh"
[[ "$out" == *"Dry run"* ]] || fail "dry run: δεν το λέει"
expected="local-gradle-native|$root|^releaseRuntimeClasspath\$
local-gradle-ionic-android|$root|^releaseRuntimeClasspath\$"
[[ "$(cat "$FAKE_LOG.env")" == "$expected" ]] || fail "dry run: env $(cat "$FAKE_LOG.env")"
[[ "$(cut -d'|' -f1 "$FAKE_LOG.gradle")" == "$root
$root/ionic/android" ]] || fail "dry run: φάκελοι Gradle $(cut -d'|' -f1 "$FAKE_LOG.gradle")"
[[ "$out" == *"2 πακέτα"* ]] || fail "dry run: δεν τυπώνει τα πακέτα"
[[ ! -f "$FAKE_LOG.npm" ]] || fail "dry run: έτρεξε npm ενώ το Android της Ionic ήταν έτοιμο"
"$root/scripts/submit-dependency-graph.sh" --help | grep -q -- '--apply' || fail "--help: δεν δείχνει τη χρήση"

# 2β. Το Android της Ionic δεν έχει ετοιμαστεί: npm run build και npx cap sync android στο ionic/, μετά Gradle.
root="$(fresh_root prepare)"
rm -rf "${root:?}/$CORDOVA"
run "$root"
[[ "$code" -eq 0 ]] || fail "προετοιμασία: code=$code ($out)"
[[ "$(cat "$FAKE_LOG.npm" 2>/dev/null)" == "$root/ionic|run build
$root/ionic|cap sync android" ]] || fail "προετοιμασία: κλήσεις $(cat "$FAKE_LOG.npm" 2>/dev/null)"

# 2γ. Η προετοιμασία αποτυγχάνει: exit 2, καμία αποστολή, το Gradle της Ionic δεν τρέχει.
root="$(fresh_root preparefail)"
rm -rf "${root:?}/$CORDOVA"
FAKE_NPM_EXIT=1 run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 ]] || fail "αποτυχία προετοιμασίας: code=$code"
[[ "$(grep -c ionic/android "$FAKE_LOG.gradle")" -eq 0 ]] || fail "αποτυχία προετοιμασίας: έτρεξε το Gradle της Ionic"

# 3. Χωρίς ionic/node_modules: exit 2 πριν από το Gradle.
root="$(fresh_root nomodules)"
rm -rf "$root/ionic/node_modules"
run "$root"
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" ]] || fail "χωρίς node_modules: code=$code"

# 4. Snapshot χωρίς πακέτα: exit 2 (ένας έλεγχος που δεν ελέγχει δεν περνά).
root="$(fresh_root empty)"
FAKE_COUNT=0 run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 ]] || fail "κενό snapshot: code=$code"

# 5. Το Gradle αποτυγχάνει: exit 2, καμία αποστολή.
root="$(fresh_root gradlefail)"
FAKE_GRADLE_EXIT=1 run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 ]] || fail "αποτυχία Gradle: code=$code"
[[ "$out" == *"fake gradle failure"* ]] || fail "αποτυχία Gradle: δεν δείχνει το log"

# 6. --apply με αλλαγές στο checkout: exit 2 πριν από το Gradle.
root="$(fresh_root dirty)"
echo x > "$root/new-file"
run "$root" --apply
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" && "$(gh_calls)" -eq 0 ]] || fail "αλλαγές: code=$code"

# 7. --apply με commit που δεν είναι στο origin/master: exit 2.
root="$(fresh_root ahead)"
(cd "$root" && git -c user.email=t@example.com -c user.name=t commit -q --allow-empty -m local)
run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 && "$out" == *"origin/master"* ]] || fail "τοπικό commit: code=$code"

# 8. --apply σε άλλο branch: exit 2.
root="$(fresh_root branch)"
(cd "$root" && git checkout -q -b feature && git push -q origin feature)
run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 ]] || fail "άλλο branch: code=$code"

# 9. --apply σωστό: δύο POST στο σωστό endpoint, ένα για κάθε έργο, με το commit του origin/master.
root="$(fresh_root apply)"
run "$root" --apply
[[ "$code" -eq 0 ]] || fail "apply: code=$code ($out)"
[[ "$(gh_calls)" -eq 2 ]] || fail "apply: $(gh_calls) κλήσεις"
grep -qx 'api --method POST repos/JohnChourp/LearnByzantineMusic/dependency-graph/snapshots --input .*local-gradle-native.json' \
    "$FAKE_LOG.gh" || fail "apply: endpoint $(head -1 "$FAKE_LOG.gh")"
[[ "$(cat "$FAKE_LOG.sent")" == "local-gradle-native
local-gradle-ionic-android" ]] || fail "apply: στάλθηκαν $(cat "$FAKE_LOG.sent")"
sha="$(git -C "$root" rev-parse HEAD)"
jq -e --arg s "$sha" '.sha == $s and .ref == "refs/heads/master"' \
    "$root/build/dependency-graph/native/local-gradle-native.json" >/dev/null || fail "apply: λάθος sha/ref"

# 10. Το GitHub απαντά INVALID: exit 1, και δοκιμάζεται και το δεύτερο.
root="$(fresh_root invalid)"
FAKE_GH_BODY='{"result": "INVALID", "message": "bad"}' run "$root" --apply
[[ "$code" -eq 1 && "$(gh_calls)" -eq 2 && "$out" == *"INVALID bad"* ]] || fail "INVALID: code=$code ($out)"

# 11. Το gh αποτυγχάνει (π.χ. 403): exit 1.
root="$(fresh_root ghfail)"
FAKE_GH_EXIT=1 FAKE_GH_BODY='' run "$root" --apply
[[ "$code" -eq 1 ]] || fail "αποτυχία gh: code=$code"

if [[ "$failures" -gt 0 ]]; then
    echo "test_submit_dependency_graph: $failures αποτυχίες"
    exit 1
fi
echo "test_submit_dependency_graph: OK"
