# LearnByzantineMusic

Δωρεάν βοήθημα για τη θεωρία και την εξάσκηση της Βυζαντινής Μουσικής, στα ελληνικά και στα αγγλικά. Δεν αντικαθιστά
τον δάσκαλο.

- Σελίδα της εφαρμογής: <https://johnchourp.github.io/LearnByzantineMusic/>
- Τελευταία έκδοση για Android: [GitHub Releases](https://github.com/JohnChourp/LearnByzantineMusic/releases/latest)
- Απόρρητο: [PRIVACY.md](PRIVACY.md). Η εφαρμογή δεν έχει λογαριασμό, server, διαφημίσεις ή άδεια internet.
- Ασφάλεια: [SECURITY.md](SECURITY.md)

## Τι έχει η εφαρμογή

- **Μαθήματα:** φθόγγοι, χρόνος, ανιόντες, κατιόντες, συνθέσεις ανάβασης, χαρακτήρες ποιότητας και χρόνου, μαρτυρίες.
- **8 Ήχοι:** κλίμακες με διαστήματα σε μόρια, απηχήματα, ισοκράτημα, μεταφορά βάσης και σελίδες θεωρίας.
- **Εξάσκηση:** Γυμναστής Μελωδίας, «Μάντεψε τον ήχο», καθημερινή εξάσκηση με υπενθυμίσεις.
- **Ημερολόγιο:** ήχος της εβδομάδας, εορτές και αναγνώσματα.
- **Αναστασιματάριο, Ψηφιακό αναλόγιο** (PDF), **Ηχογραφήσεις** με ανάλυση φθόγγων, **Σημειώσεις** με αντίγραφα σε
  φάκελο του χρήστη.

## Τι υπάρχει στο repo

| Φάκελος | Τι είναι |
|---|---|
| `ionic/` | Η εφαρμογή: Angular, Ionic και Capacitor. Το `ionic/android` είναι το έργο Android, και το `ionic/ios` του iPhone. |
| `ionic/docs/` | Σημειώσεις της μεταφοράς από την παλιά εφαρμογή, και πώς ανανεώνονται τα αρχεία αναφοράς των τεστ. |
| `scripts/` | Έκδοση, υπογραφή, ανέβασμα στο Google Play, δεδομένα ημερολογίου και ύμνων. Τα τεστ τους είναι στο `scripts/tests/`. |
| `play-store/` | Εικόνες και εικονίδιο του Google Play. |
| `docs/` | Η σελίδα της εφαρμογής (GitHub Pages). |

## Χτίσιμο

Θέλει Node 26, JDK 21 και Android SDK. Για το iPhone θέλει και Xcode.

```bash
cd ionic
npm install
npm run build
npx cap sync
cd android && ./gradlew assembleDebug
```

Η δοκιμαστική έκδοση (`….app.debug.ionic`) μπαίνει δίπλα στην κανονική και δεν την αγγίζει.

## Έλεγχος πριν από κάθε commit

```bash
cd ionic
npm run verify:local                  # όλα, μαζί με Android και iPhone
npm run verify:local -- --with-e2e    # και τα τεστ στον browser
npm run verify:local -- --skip-ios    # σε υπολογιστή χωρίς Xcode
```

Τρέχει τον έλεγχο μυστικών, τα τεστ των `scripts/`, και το lint, τα τεστ και τα builds της εφαρμογής. Στο GitHub δεν τρέχει
κανένας έλεγχος σε push ή pull request: αυτός ο έλεγχος είναι η πύλη.

## Νέα έκδοση

```bash
source "$HOME/.android/learnbyzantine/release-signing.env"
./scripts/release-and-tag.sh --bump patch
```

- Το `versionCode` και το `versionName` είναι στο `ionic/android/app/build.gradle`. Τα αλλάζει το `scripts/bump-version.sh`,
  που γράφει το `versionName` και στο `ionic/src/app/theme/native-app.json`, για την αρχική της εφαρμογής.
- Το script χτίζει, υπογράφει, ελέγχει την υπογραφή, κάνει commit και tag, και βγάζει GitHub Release με ένα αρχείο, το
  `apk-release.apk`. Χωρίς κλειδί υπογραφής σταματά. **Στο commit μπαίνει ό,τι υπάρχει στον φάκελο**, και τα νέα αρχεία:
  τρέξε το σε καθαρό checkout.
- Κάθε tag `vX.Y.Z` ξεκινά και το `android-release.yml`, που χτίζει στο GitHub το ίδιο release και το AAB του Google Play.
- Τις σημειώσεις της έκδοσης τις γράφει το `scripts/generate-release-notes.sh`.
- Στο Google Play ανεβαίνει μόνο με το χέρι, από το `play-upload.yml`, για tag που έχει ήδη βγει.

Πρώτη ρύθμιση του κλειδιού: `./scripts/setup-release-signing.sh --set-github-secrets`. Τα μυστικά στο GitHub είναι τα
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` και `ANDROID_KEY_PASSWORD`.

## Δεδομένα ημερολογίου και ύμνων

Είναι στο `ionic/src/assets/datasets/`. Δεν γράφεται ποτέ μέσα τους από πού προέρχονται.

- `./scripts/fill_calendar_month.py YYYY-MM` γεμίζει τα αναγνώσματα ενός μήνα και αφήνει τους άλλους όπως είναι.
- `./scripts/seed_protected_days.py 2027 2028` προσθέτει τις σταθερές εορτές και αργίες, όπου λείπουν.
- Μετά από αλλαγή στα δεδομένα ανανεώνονται και τα αρχεία αναφοράς των τεστ:
  [ionic/docs/logic-port.md](ionic/docs/logic-port.md), «After new data».

## GitHub Actions

| Workflow | Πότε τρέχει |
|---|---|
| `android-release.yml` | σε κάθε tag `v*.*.*` |
| `play-upload.yml` | με το χέρι |
| `security-guard.yml` | με το χέρι· τον ίδιο έλεγχο τρέχει και το `verify:local` |
| `codeql.yml` | είναι σταματημένο στο GitHub |

## Ασφάλεια

- Το repo είναι δημόσιο. Δεν μπαίνουν ποτέ `.env*`, `*.jks`, `*.keystore`, `*.p12`, `*.pfx`, `*.pem` ή `key.properties`. Το
  `scripts/check-no-secrets.sh` τα σταματά.
- Παλιές εκδόσεις βιβλιοθηκών σε εργαλεία του Android ανεβαίνουν από το `ionic/android/security-floors.gradle`. Σε νέα
  ειδοποίηση του Dependabot αλλάζει ο αριθμός εκεί. Εξαίρεση: το Kotlin plugin είναι στο `ionic/android/build.gradle`, και το
  Gradle στο `gradle-wrapper.properties`.
- Μετά από merge, το `scripts/submit-dependency-graph.sh --apply` στέλνει στο GitHub τη λίστα των βιβλιοθηκών του Android,
  ώστε να βγαίνουν ειδοποιήσεις.

## Η παλιά εφαρμογή

Ως την v1.19.5 η εφαρμογή ήταν γραμμένη σε Kotlin, μόνο για Android. Ο κώδικάς της αφαιρέθηκε τον Ιανουάριο του 2027 και
μένει στο tag `archive/native-kotlin-v1`:

```bash
git fetch origin tag archive/native-kotlin-v1
git worktree add ../lbm-native archive/native-kotlin-v1
```

Όταν τελειώσεις:

```bash
git worktree remove --force ../lbm-native
```

Χρειάζεται σε δύο περιπτώσεις: για την ανανέωση των αρχείων αναφοράς που λέει το `logic-port.md`, και για τη δοκιμή ότι μια
ενημέρωση κρατά τα δεδομένα όσων έχουν ακόμα την παλιά (`-PlbmUpgradeTest`, στο `ionic/android/app/build.gradle`). Η νέα
εφαρμογή διαβάζει αυτά τα δεδομένα στο πρώτο άνοιγμα.

## Συχνές ερωτήσεις

### Γιατί γράφει «App not installed as package appears to be invalid»;

Το APK δεν κατέβηκε ολόκληρο ή δεν είναι υπογεγραμμένο. Κατέβασε το `apk-release.apk` από την τελευταία έκδοση στο GitHub.

### Γιατί δεν βγήκε release μετά το push;

- Το script θέλει ενεργό `gh auth login`. Με `--skip-gh-release` το release το βγάζει το `android-release.yml`.
- Έλεγξε ότι ανέβηκε και το tag, όχι μόνο το branch.
- Αν το script έβγαλε ήδη το release, το workflow παραλείπει τη δημοσίευση. Είναι αναμενόμενο.
