#!/usr/bin/env bash
# Στέλνει στο GitHub τη λίστα των πακέτων Gradle της εφαρμογής (dependency graph snapshot), ώστε να βγαίνουν
# Dependabot alerts και για τα πακέτα Gradle χωρίς hosted workflow (1amndjnrvr4). Κάνει τοπικά ό,τι έκανε το
# Automatic Dependency Submission, που σβήστηκε στις 2026-11-29: από τότε το GitHub δεν ξέρει κανένα πακέτο Gradle.
#
# Ένα snapshot για κάθε έργο Gradle, πάντα με τον ίδιο correlator, άρα το νέο αντικαθιστά το παλιό:
#   native         το Android app στη ρίζα (./gradlew)
#   ionic-android  το Android της Ionic (ionic/android/gradlew)
# Πριν από το ionic-android, το script φέρνει το ionic/ στο commit: npm install --prefer-offline (το node_modules
# ταιριάζει με το package-lock.json), npm run build μόνο όταν λείπει το www/ (το θέλει το cap sync), και
# npx cap sync android (τα αρχεία του Capacitor ταιριάζουν με το node_modules).
# Κανένα πακέτο δεν δηλώνεται runtime ή development, όπως έστελνε και το Automatic Dependency Submission.
#
# Χρήση:
#   submit-dependency-graph.sh           φτιάχνει τα snapshots και τυπώνει τι θα στελνόταν· καμία κλήση στο GitHub
#   submit-dependency-graph.sh --apply   τα στέλνει: POST /repos/<repo>/dependency-graph/snapshots
# Το --apply τρέχει μόνο σε καθαρό checkout του master, με HEAD ίσο με το master του <repo> στο GitHub, γιατί το
# snapshot δένεται σε αυτό το commit· και στέλνει μόνο αν το checkout έμεινε καθαρό ως το τέλος. Το τρέχει το AI
# session μετά από κάθε merge στο master.
# Exit 0 όταν όλα πέρασαν, 1 όταν το GitHub αρνήθηκε ένα snapshot, 2 όταν ο έλεγχος δεν μπορεί να τρέξει.
# Τα GH, NPM, NPX αντικαθιστούν τα gh, npm, npx (για το scripts/tests/test_submit_dependency_graph.sh).
set -euo pipefail

REPO="JohnChourp/LearnByzantineMusic"
REF="refs/heads/master"
GH="${GH:-gh}"
NPM="${NPM:-npm}"
NPX="${NPX:-npx}"

usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }
die() { echo "submit-dependency-graph: $1" >&2; exit 2; }
# field <jq path> <json>: ένα πεδίο μιας απάντησης· κενό όταν η απάντηση δεν είναι JSON.
field() { jq -r "$1 // \"\"" <<<"$2" 2>/dev/null || true; }

APPLY=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        --apply) APPLY=1; shift ;;
        -h|--help) usage; exit 0 ;;
        *) die "άγνωστο όρισμα: $1 (δες --help)" ;;
    esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
INIT="$ROOT/scripts/dependency-graph.init.gradle"
[[ -f "$INIT" ]] || die "λείπει το $INIT"
command -v jq >/dev/null || die "χρειάζεται το jq"
SHA="$(git rev-parse HEAD)" || die "δεν είναι git checkout: $ROOT"

# clean_master: το checkout είναι καθαρό, στο master, και το HEAD είναι ακόμα το $SHA.
clean_master() {
    [[ -z "$(git status --porcelain)" ]] || die "το checkout έχει αλλαγές· το --apply θέλει καθαρό master ($1)"
    [[ "$(git symbolic-ref -q HEAD || true)" == "$REF" ]] || die "το --apply τρέχει μόνο στο master"
    [[ "$(git rev-parse HEAD)" == "$SHA" ]] || die "το HEAD άλλαξε όσο έτρεχε το script"
}

if [[ "$APPLY" -eq 1 ]]; then
    command -v "$GH" >/dev/null || die "χρειάζεται το gh"
    clean_master "πριν από το Gradle"
    remote="$("$GH" api "repos/$REPO/commits/master" --jq .sha)" || die "δεν διαβάστηκε το master του $REPO"
    [[ "$remote" == "$SHA" ]] || die "το HEAD ($SHA) δεν είναι το master του $REPO ($remote)· κάνε πρώτα pull ή push"
fi

OUT="$ROOT/build/dependency-graph"
rm -rf "$OUT"
mkdir -p "$OUT"
JOB_ID="local-$(date -u +%Y%m%dT%H%M%SZ)"
FILES=()

# snapshot <όνομα> <φάκελος του gradlew>: φτιάχνει το snapshot ενός έργου και ελέγχει ότι έχει πακέτα.
snapshot() {
    local name="$1" dir="$2" correlator="local-gradle-$1" report="$OUT/$1" log="$OUT/$1.log" file count
    echo "==> $name: Gradle ($dir)"
    if ! (cd "$dir" && \
        GITHUB_DEPENDENCY_GRAPH_JOB_CORRELATOR="$correlator" \
        GITHUB_DEPENDENCY_GRAPH_JOB_ID="$JOB_ID" \
        GITHUB_DEPENDENCY_GRAPH_REF="$REF" \
        GITHUB_DEPENDENCY_GRAPH_SHA="$SHA" \
        GITHUB_DEPENDENCY_GRAPH_WORKSPACE="$ROOT" \
        DEPENDENCY_GRAPH_REPORT_DIR="$report" \
        ./gradlew --no-daemon --max-workers=1 -I "$INIT" --dependency-verification=off --no-configuration-cache \
            --no-configure-on-demand :ForceDependencyResolutionPlugin_resolveAllDependencies) >"$log" 2>&1; then
        tail -20 "$log" >&2
        die "$name: το Gradle απέτυχε (όλο το log: $log)"
    fi
    file="$(find "$report" -type f -name "$correlator.json" 2>/dev/null | head -1 || true)"
    [[ -n "$file" ]] || die "$name: το Gradle δεν έγραψε $correlator.json στο $report"
    jq -e --arg sha "$SHA" --arg ref "$REF" '.sha == $sha and .ref == $ref' "$file" >/dev/null \
        || die "$name: το snapshot δεν δείχνει το $SHA στο $REF"
    count="$(jq '[.manifests[]?.resolved | length] | add // 0' "$file")"
    [[ "$count" -gt 0 ]] || die "$name: το snapshot δεν έχει κανένα πακέτο"
    echo "    $count πακέτα σε $(jq '.manifests | length' "$file") manifest(s): $file"
    FILES+=("$file")
}

# prepare_ionic: το node_modules και τα αρχεία του Capacitor όπως τα ορίζει αυτό το commit.
prepare_ionic() {
    local log="$OUT/ionic-prepare.log"
    echo "==> ionic-android: npm install, npx cap sync android"
    if ! (cd ionic && "$NPM" install --prefer-offline \
        && { [[ -f www/index.html ]] || "$NPM" run build; } \
        && "$NPX" cap sync android) >"$log" 2>&1; then
        tail -20 "$log" >&2
        die "ionic-android: η προετοιμασία απέτυχε (όλο το log: $log)"
    fi
}

snapshot native "$ROOT"
prepare_ionic
snapshot ionic-android "$ROOT/ionic/android"

if [[ "$APPLY" -eq 0 ]]; then
    echo "Dry run: δεν στάλθηκε τίποτα. Με --apply πηγαίνουν στο $REPO για το $SHA."
    exit 0
fi

# Η προετοιμασία δεν πρέπει να άλλαξε αρχείο του commit: αλλιώς τα snapshots δεν περιγράφουν το $SHA.
clean_master "μετά την προετοιμασία της Ionic"

failed=0
for file in "${FILES[@]}"; do
    response="$("$GH" api --method POST "repos/$REPO/dependency-graph/snapshots" --input "$file")" || {
        echo "submit-dependency-graph: το GitHub αρνήθηκε το $(basename "$file")" >&2
        failed=1
        continue
    }
    result="$(field .result "$response")"
    case "$result" in
        SUCCESS|ACCEPTED) echo "==> $(basename "$file"): $result (id $(field .id "$response"))" ;;
        *) echo "submit-dependency-graph: $(basename "$file"): ${result:-χωρίς απάντηση JSON} $(field .message "$response")" >&2
           failed=1 ;;
    esac
done
[[ "$failed" -eq 0 ]] || exit 1
echo "Στάλθηκαν ${#FILES[@]} snapshots για το $SHA."
