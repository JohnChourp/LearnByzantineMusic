#!/usr/bin/env bash
# Tests για το scripts/submit-dependency-graph.sh με ψεύτικα gradlew, gh, npm και npx, σε αντίγραφο του repo: το dry
# run δεν καλεί ποτέ το GitHub, το --apply στέλνει ένα snapshot ανά έργο Gradle μόνο από καθαρό master ίσο με το
# master του GitHub, και κάθε αποτυχία πριν από την αποστολή δίνει exit 2 χωρίς καμία αποστολή.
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
    "${DEPENDENCY_GRAPH_RUNTIME_INCLUDE_CONFIGURATIONS-unset}" >> "$FAKE_LOG.env"
[[ "${FAKE_GRADLE_EXIT:-0}" -eq 0 ]] || { echo "fake gradle failure"; exit "$FAKE_GRADLE_EXIT"; }
[[ -z "${FAKE_GRADLE_NO_REPORT:-}" ]] || exit 0
mkdir -p "$DEPENDENCY_GRAPH_REPORT_DIR"
jq -n --arg sha "$GITHUB_DEPENDENCY_GRAPH_SHA" --arg ref "$GITHUB_DEPENDENCY_GRAPH_REF" \
    --arg c "$GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR" --argjson n "${FAKE_COUNT:-2}" \
    '{version: 0, sha: $sha, ref: $ref, job: {correlator: $c, id: "x"},
      manifests: {($c): {name: $c, resolved: ([range($n)] | map({key: "pkg:maven/g/a\(.)@1", value: {}}) | from_entries)}}}' \
    > "$DEPENDENCY_GRAPH_REPORT_DIR/$GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR.json"
EOF
# Ψεύτικο gh: το master του GitHub είναι το FAKE_REMOTE_SHA (αλλιώς το HEAD)· με FAKE_REMOTE_MOVES μετακινείται
# μετά την πρώτη ανάγνωση. Κάθε POST γράφει το αρχείο που στάλθηκε και απαντά με FAKE_GH_BODY (κενό όταν είναι κενό)
# και exit FAKE_GH_EXIT.
cat > "$tmp/gh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_LOG.gh"
if [[ "$*" == "api repos/JohnChourp/LearnByzantineMusic/commits/master --jq .sha" ]]; then
    [[ -z "${FAKE_GH_MASTER_FAIL:-}" ]] || { echo "HTTP 401" >&2; exit 1; }
    if [[ -n "${FAKE_REMOTE_MOVES:-}" && -f "$FAKE_LOG.master-read" ]]; then
        echo 0123456789abcdef0123456789abcdef01234567
        exit 0
    fi
    touch "$FAKE_LOG.master-read"
    echo "${FAKE_REMOTE_SHA:-$(git rev-parse HEAD)}"
    exit 0
fi
prev=""
for a in "$@"; do [[ "$prev" == "--input" ]] && jq -r '.job.correlator' "$a" >> "$FAKE_LOG.sent"; prev="$a"; done
printf '%s' "${FAKE_GH_BODY-{\"id\": 7, \"result\": \"SUCCESS\"\}}"
exit "${FAKE_GH_EXIT:-0}"
EOF
# Ψεύτικα npm/npx: γράφουν την κλήση· το npm run build φτιάχνει το www/, το npx cap sync android το αρχείο του
# Cordova· με FAKE_CAP_TOUCH αλλάζει ένα αρχείο του commit, με FAKE_CAP_COMMIT φτιάχνει νέο commit (κινεί το HEAD).
cat > "$tmp/npm" <<'EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$PWD" "$*" >> "$FAKE_LOG.npm"
[[ "${FAKE_NPM_EXIT:-0}" -eq 0 ]] || exit "$FAKE_NPM_EXIT"
[[ "$*" != "run build" ]] || { mkdir -p www && touch www/index.html; }
EOF
cat > "$tmp/npx" <<'EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$PWD" "$*" >> "$FAKE_LOG.npm"
[[ "$*" == "cap sync android" && -f www/index.html ]] || exit 3
mkdir -p android/capacitor-cordova-android-plugins && touch android/capacitor-cordova-android-plugins/cordova.variables.gradle
[[ -z "${FAKE_CAP_TOUCH:-}" ]] || echo "// changed" >> android/capacitor.settings.gradle
[[ -z "${FAKE_CAP_COMMIT:-}" ]] || git -c user.email=t@example.com -c user.name=t -c commit.gpgsign=false \
    commit -q --allow-empty -m moved
EOF
chmod +x "$tmp/gradlew" "$tmp/gh" "$tmp/npm" "$tmp/npx"
export GH="$tmp/gh" NPM="$tmp/npm" NPX="$tmp/npx"
CORDOVA="ionic/android/capacitor-cordova-android-plugins"
commit() { git -c user.email=t@example.com -c user.name=t -c commit.gpgsign=false commit -q "$@"; }

# Ένα αντίγραφο του repo με ό,τι χρειάζεται το script, στο master, με το Ionic έτοιμο (www/ και αρχείο Cordova).
fresh_root() {
    local root="$tmp/$1"
    git init -q -b master "$root"
    mkdir -p "$root/scripts" "$root/ionic/android" "$root/ionic/www" "$root/$CORDOVA"
    touch "$root/ionic/www/index.html" "$root/$CORDOVA/cordova.variables.gradle"
    echo "// capacitor" > "$root/ionic/android/capacitor.settings.gradle"
    cp "$REPO/scripts/submit-dependency-graph.sh" "$REPO/scripts/dependency-graph.init.gradle" "$root/scripts/"
    cp "$tmp/gradlew" "$root/gradlew"
    cp "$tmp/gradlew" "$root/ionic/android/gradlew"
    printf '/build\nionic/www/\n%s/\n' "$CORDOVA" > "$root/.gitignore"
    (cd "$root" && git add -A && commit -m init) || exit 1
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
posts() { local n; n="$(grep -c -- '--method POST' "$FAKE_LOG.gh" 2>/dev/null)"; echo "${n:-0}"; }

# 1. Άγνωστο όρισμα: exit 2, τίποτα δεν τρέχει.
root="$(fresh_root unknown)"
run "$root" --force
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" && "$(gh_calls)" -eq 0 ]] || fail "άγνωστο όρισμα: code=$code"

# 2. Dry run: δύο snapshots (native, ionic-android) με σωστό workspace και χωρίς runtime/development, npm install
#    και cap sync πάντα (το node_modules μπορεί να είναι παλιό), χωρίς build όταν υπάρχει www/, καμία κλήση στο GitHub.
root="$(fresh_root dry)"
run "$root"
[[ "$code" -eq 0 ]] || fail "dry run: code=$code ($out)"
[[ "$(gh_calls)" -eq 0 ]] || fail "dry run: κάλεσε το gh"
[[ "$out" == *"Dry run"* ]] || fail "dry run: δεν το λέει"
expected="local-gradle-native|$root|unset
local-gradle-ionic-android|$root|unset"
[[ "$(cat "$FAKE_LOG.env")" == "$expected" ]] || fail "dry run: env $(cat "$FAKE_LOG.env")"
[[ "$(cut -d'|' -f1 "$FAKE_LOG.gradle")" == "$root
$root/ionic/android" ]] || fail "dry run: φάκελοι Gradle $(cut -d'|' -f1 "$FAKE_LOG.gradle")"
[[ "$out" == *"2 πακέτα"* ]] || fail "dry run: δεν τυπώνει τα πακέτα"
[[ "$(cat "$FAKE_LOG.npm" 2>/dev/null)" == "$root/ionic|install --prefer-offline --ignore-scripts
$root/ionic|cap sync android" ]] || fail "dry run: κλήσεις npm $(cat "$FAKE_LOG.npm" 2>/dev/null)"
[[ "$out" == *"Με --apply πηγαίνουν"* && "$out" != *"Προσοχή"* ]] || fail "dry run: μήνυμα τέλους ($out)"
"$root/scripts/submit-dependency-graph.sh" --help | grep -q -- '--apply' || fail "--help: δεν δείχνει τη χρήση"

# 2β. Χωρίς www/: npm install με τα scripts του, npm run build, npx cap sync android στο ionic/, μετά Gradle.
root="$(fresh_root prepare)"
rm -rf "${root:?}/ionic/www" "${root:?}/$CORDOVA"
run "$root"
[[ "$code" -eq 0 ]] || fail "προετοιμασία: code=$code ($out)"
[[ "$(cat "$FAKE_LOG.npm" 2>/dev/null)" == "$root/ionic|install --prefer-offline
$root/ionic|run build
$root/ionic|cap sync android" ]] || fail "προετοιμασία: κλήσεις $(cat "$FAKE_LOG.npm" 2>/dev/null)"

# 2γ. Η προετοιμασία αποτυγχάνει: exit 2, καμία αποστολή, το Gradle της Ionic δεν τρέχει.
root="$(fresh_root preparefail)"
FAKE_NPM_EXIT=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 ]] || fail "αποτυχία προετοιμασίας: code=$code"
! grep -q ionic/android "$FAKE_LOG.gradle" 2>/dev/null || fail "αποτυχία προετοιμασίας: έτρεξε το Gradle της Ionic"

# 2δ. Dry run σε άλλο branch: λέει ότι εδώ το --apply θα αρνιόταν.
root="$(fresh_root drybranch)"
(cd "$root" && git checkout -q -b feature)
run "$root"
[[ "$code" -eq 0 && "$out" == *"το --apply θα αρνιόταν"* ]] || fail "dry run σε branch: code=$code ($out)"

# 3. Η προετοιμασία αλλάζει αρχείο του commit: το --apply σταματά πριν από την αποστολή (exit 2), και το dry run
#    το λέει με το όνομα του αρχείου.
root="$(fresh_root captouch)"
FAKE_CAP_TOUCH=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 && "$out" == *"μετά την προετοιμασία"* ]] \
    || fail "αλλαγή από την προετοιμασία: code=$code ($out)"
root="$(fresh_root captouchdry)"
FAKE_CAP_TOUCH=1 run "$root"
[[ "$code" -eq 0 && "$out" == *"Προσοχή"*"capacitor.settings.gradle"* && "$out" == *"το --apply θα αρνιόταν"* ]] \
    || fail "dry run με αλλαγή από την προετοιμασία: code=$code ($out)"

# 3β. Το HEAD μετακινείται όσο τρέχει το script: exit 2, καμία αποστολή.
root="$(fresh_root headmoved)"
FAKE_CAP_COMMIT=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 && "$out" == *"το HEAD άλλαξε"* ]] || fail "HEAD που άλλαξε: code=$code ($out)"

# 4. Snapshot χωρίς πακέτα: exit 2 (ένας έλεγχος που δεν ελέγχει δεν περνά).
root="$(fresh_root empty)"
FAKE_COUNT=0 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 ]] || fail "κενό snapshot: code=$code"

# 5. Το Gradle αποτυγχάνει: exit 2, καμία αποστολή.
root="$(fresh_root gradlefail)"
FAKE_GRADLE_EXIT=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 ]] || fail "αποτυχία Gradle: code=$code"
[[ "$out" == *"fake gradle failure"* ]] || fail "αποτυχία Gradle: δεν δείχνει το log"

# 5β. Το Gradle περνά χωρίς να γράψει snapshot: exit 2 (δεν τρέχει), όχι 1 (το GitHub αρνήθηκε).
root="$(fresh_root noreport)"
FAKE_GRADLE_NO_REPORT=1 run "$root"
[[ "$code" -eq 2 && "$out" == *"δεν έγραψε"* ]] || fail "χωρίς snapshot: code=$code ($out)"

# 6. --apply με αλλαγές στο checkout: exit 2 πριν από το Gradle, καμία κλήση στο GitHub.
root="$(fresh_root dirty)"
echo x > "$root/new-file"
run "$root" --apply
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" && "$(gh_calls)" -eq 0 ]] || fail "αλλαγές: code=$code"

# 7. --apply με HEAD που δεν είναι το master του repo στο GitHub: exit 2 πριν από το Gradle.
root="$(fresh_root ahead)"
FAKE_REMOTE_SHA=0123456789abcdef0123456789abcdef01234567 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 && ! -f "$FAKE_LOG.gradle" \
    && "$out" == *"master του JohnChourp/LearnByzantineMusic"* ]] || fail "άλλο commit στο GitHub: code=$code ($out)"

# 7α. Το master του GitHub μετακινείται όσο τρέχει το Gradle: exit 2, καμία αποστολή.
root="$(fresh_root remotemoved)"
FAKE_REMOTE_MOVES=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 && "$out" == *"μετακινήθηκε όσο έτρεχε"* ]] \
    || fail "master που μετακινήθηκε: code=$code ($out)"

# 7β. Το master του GitHub δεν διαβάζεται: exit 2, καμία αποστολή.
root="$(fresh_root nomaster)"
FAKE_GH_MASTER_FAIL=1 run "$root" --apply
[[ "$code" -eq 2 && "$(posts)" -eq 0 ]] || fail "master μη αναγνώσιμο: code=$code"

# 7γ. --apply χωρίς gh: exit 2 πριν από το Gradle.
root="$(fresh_root nogh)"
GH="$tmp/no-such-gh" run "$root" --apply
[[ "$code" -eq 2 && ! -f "$FAKE_LOG.gradle" && "$out" == *"χρειάζεται το gh"* ]] || fail "χωρίς gh: code=$code ($out)"

# 8. --apply σε άλλο branch: exit 2.
root="$(fresh_root branch)"
(cd "$root" && git checkout -q -b feature)
run "$root" --apply
[[ "$code" -eq 2 && "$(gh_calls)" -eq 0 ]] || fail "άλλο branch: code=$code"

# 9. --apply σωστό: ελέγχει το master του repo στο GitHub πριν από το Gradle και ξανά πριν από την αποστολή, μετά
#    δύο POST στο σωστό endpoint, ένα για κάθε έργο, με το commit του HEAD.
root="$(fresh_root apply)"
run "$root" --apply
[[ "$code" -eq 0 ]] || fail "apply: code=$code ($out)"
[[ "$(head -1 "$FAKE_LOG.gh")" == "api repos/JohnChourp/LearnByzantineMusic/commits/master --jq .sha" ]] \
    || fail "apply: πρώτη κλήση $(head -1 "$FAKE_LOG.gh")"
[[ "$(grep -c '/commits/master' "$FAKE_LOG.gh")" -eq 2 && "$(sed -n 2p "$FAKE_LOG.gh")" == *"/commits/master"* ]] \
    || fail "apply: το master δεν ελέγχθηκε ξανά πριν από την αποστολή"
[[ "$(posts)" -eq 2 ]] || fail "apply: $(posts) αποστολές"
grep -qx 'api --method POST repos/JohnChourp/LearnByzantineMusic/dependency-graph/snapshots --input .*local-gradle-native.json' \
    "$FAKE_LOG.gh" || fail "apply: endpoint $(sed -n 3p "$FAKE_LOG.gh")"
[[ "$(cat "$FAKE_LOG.sent")" == "local-gradle-native
local-gradle-ionic-android" ]] || fail "apply: στάλθηκαν $(cat "$FAKE_LOG.sent")"
sha="$(git -C "$root" rev-parse HEAD)"
jq -e --arg s "$sha" '.sha == $s and .ref == "refs/heads/master"' \
    "$root/build/dependency-graph/native/local-gradle-native.json" >/dev/null || fail "apply: λάθος sha/ref"

# 10. Το GitHub απαντά INVALID: exit 1, και δοκιμάζεται και το δεύτερο.
root="$(fresh_root invalid)"
FAKE_GH_BODY='{"result": "INVALID", "message": "bad"}' run "$root" --apply
[[ "$code" -eq 1 && "$(posts)" -eq 2 && "$out" == *"INVALID bad"* ]] || fail "INVALID: code=$code ($out)"

# 11. Το gh αποτυγχάνει χωρίς σώμα απάντησης (π.χ. 403): exit 1, και δοκιμάζεται και το δεύτερο.
root="$(fresh_root ghfail)"
FAKE_GH_EXIT=1 FAKE_GH_BODY='' run "$root" --apply
[[ "$code" -eq 1 && "$(posts)" -eq 2 ]] || fail "αποτυχία gh: code=$code ($out)"

# 12. Το gh περνά αλλά η απάντηση δεν είναι JSON: exit 1, και δοκιμάζεται και το δεύτερο.
root="$(fresh_root notjson)"
FAKE_GH_BODY='not json' run "$root" --apply
[[ "$code" -eq 1 && "$(posts)" -eq 2 && "$out" == *"χωρίς απάντηση JSON"* ]] || fail "όχι JSON: code=$code ($out)"

if [[ "$failures" -gt 0 ]]; then
    echo "test_submit_dependency_graph: $failures αποτυχίες"
    exit 1
fi
echo "test_submit_dependency_graph: OK"
