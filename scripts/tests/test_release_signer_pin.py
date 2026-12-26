"""Every release is signed by the release key, and every path that publishes one checks it first.

Android updates an installed app only when the new APK carries the same signing certificate. v1.17.0 was signed by a
machine-local upload key instead, so no v1.16.0 install could update, and uninstalling lost the user's data. Both keys
had the same DN, so the check compares the certificate's SHA-256 with a pin (its branches are tested by
test_check_release_signer.sh). This test keeps the pin and its callers, and that the release script never wipes the app
on the owner's phone.

The native `ReleaseSignerPinTest`, ported so that it stays when the native app goes (ClickUp 1amndjntq9k). Lines are
matched whole and comments are dropped first, so neither a commented-out call nor a renamed one counts.
"""

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# The release certificate of `com.johnchourp.learnbyzantinemusic.app`: changing it strands every installed copy. It is
# the key that was wrong for v1.17.0 under the old package. The pin moved to it once, from `f14d6379…`, when the app took
# the new package with v1.18.0, before anyone had installed it. Read with `apksigner verify --print-certs` on 2026-10-16,
# and the owner's keystore matched it.
RELEASE_CERT_SHA256 = "89cfbf95a5ef70b1122ccc03d7a97d8ea238819720790cc574a3d250c0b70939"


def code(path):
    """The code lines of a repository file, trimmed, without comment lines."""
    lines = (line.strip() for line in (ROOT / path).read_text(encoding="utf-8").splitlines())
    return [line for line in lines if line and not line.startswith("#")]


class ReleaseSignerPinTest(unittest.TestCase):
    def single(self, lines, line):
        """The index of the one line equal to `line`."""
        hits = [index for index, text in enumerate(lines) if text == line]
        self.assertEqual(1, len(hits), f"expected exactly one line `{line}`, found at {hits}")
        return hits[0]

    def assert_order(self, *indices):
        self.assertEqual(sorted(set(indices)), list(indices))

    def test_the_pin_is_the_release_certificate_of_the_app(self):
        self.single(code("scripts/check-release-signer.sh"), f'EXPECTED_CERT_SHA256="{RELEASE_CERT_SHA256}"')

    def test_the_release_script_checks_the_keystore_before_the_bump_and_the_files_before_commit_and_tag(self):
        lines = code("scripts/release-and-tag.sh")
        self.single(lines, 'SIGNER_CHECK_SCRIPT="$SCRIPT_DIR/check-release-signer.sh"')
        keystore = self.single(
            lines, '"$BASH" "$SIGNER_CHECK_SCRIPT" --keystore "$ANDROID_SIGNING_STORE_FILE" "$ANDROID_SIGNING_KEY_ALIAS"'
        )
        bump = self.single(lines, 'mapfile -t bump_output < <("$BUMP_SCRIPT" "${BUMP_ARGS[@]}")')
        build = self.single(lines, '(cd "$ROOT_DIR/ionic/android" && ./gradlew clean assembleRelease bundleRelease)')
        commit = self.single(lines, 'git commit -m "$COMMIT_MESSAGE"')
        tag = self.single(lines, 'git tag -a "$TAG" -m "Release $TAG"')
        self.assert_order(keystore, bump, build)
        for check in (
            '"$BASH" "$SIGNER_CHECK_SCRIPT" "$APK_PATH"',
            '"$BASH" "$SIGNER_CHECK_SCRIPT" --bundle "$AAB_PATH"',
            'python3 "$SCRIPT_DIR/check-16kb-pages.py" "$APK_PATH" "$AAB_PATH"',
        ):
            with self.subTest(check):
                self.assert_order(build, self.single(lines, check), commit, tag)

    def test_the_tag_workflow_checks_the_apk_before_either_publish_step(self):
        lines = code(".github/workflows/android-release.yml")
        found = self.single(
            lines,
            'APK_PATH="$(find ionic/android/app/build/outputs/apk/release -maxdepth 1 -type f -name \'*.apk\' '
            "! -name '*-unsigned.apk' | sort | tail -n1 || true)\"",
        )
        check = self.single(lines, './scripts/check-release-signer.sh "$APK_PATH"')
        publishes = [index for index, line in enumerate(lines) if line.startswith("uses: softprops/action-gh-release@")]
        self.assertEqual(2, len(publishes), "both publish steps (notes and fallback notes)")
        self.assert_order(found, check, *publishes)

    def test_the_tag_workflow_checks_the_aab_before_it_keeps_it_for_google_play(self):
        lines = code(".github/workflows/android-release.yml")
        found = self.single(
            lines,
            'AAB_PATH="$(find ionic/android/app/build/outputs/bundle/release -maxdepth 1 -type f -name \'*.aab\' '
            '| sort | tail -n1 || true)"',
        )
        output = self.single(lines, 'echo "aab_path=$AAB_PATH" >> "$GITHUB_OUTPUT"')
        kept = self.single(lines, "path: ${{ steps.package.outputs.aab_path }}")
        for check in (
            './scripts/check-release-signer.sh --bundle "$AAB_PATH"',
            'python3 scripts/check-16kb-pages.py "$APK_PATH" "$AAB_PATH"',
        ):
            with self.subTest(check):
                self.assert_order(found, self.single(lines, check), output, kept)

    def test_the_release_smoke_test_never_uninstalls_the_shipped_app(self):
        # It runs on the owner's phone, where the shipped package holds real notes: neither an uninstall nor a
        # `pm clear` / `cmd package clear` may touch it.
        wipes = [
            line
            for line in code("scripts/release-and-tag.sh")
            for words in [f" {line.lower()} "]
            if " uninstall " in words or (" clear " in words and (" pm " in words or " package " in words))
        ]
        self.assertEqual([], wipes)

    def test_the_setup_script_checks_the_keystore_before_it_overwrites_the_github_secrets(self):
        lines = code("scripts/setup-release-signing.sh")
        check = self.single(
            lines,
            'ANDROID_SIGNING_STORE_PASSWORD="$STORE_PASSWORD" "$BASH" "$SCRIPT_DIR/check-release-signer.sh" '
            '--keystore "$KEYSTORE_PATH" "$KEY_ALIAS"',
        )
        secrets = [index for index, line in enumerate(lines) if line.startswith("gh secret set ")]
        self.assertEqual(4, len(secrets), "the four signing secrets")
        self.assert_order(check, *secrets)


if __name__ == "__main__":
    unittest.main()
