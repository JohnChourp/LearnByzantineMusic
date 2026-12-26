/**
 * The version in the home's footer: the app's own (`theme/native-app.json`, written by `scripts/bump-version.sh`), with
 * the `-debug` that the native debug builds carried (ClickUp 1amndjntq9b). A debug build says so in its version name
 * (`-debug-ionic`, `android/app/build.gradle`); a release build, or a page with no native shell, shows it plain.
 */
export function footerVersion(nativeVersion: string, appVersion: string | null): string {
  return appVersion?.includes('-debug') ? `${nativeVersion}-debug` : nativeVersion;
}
