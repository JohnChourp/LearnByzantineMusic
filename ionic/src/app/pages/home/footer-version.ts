/**
 * The version in the home's footer, as the native `BuildConfig.VERSION_NAME`: the native app's version, with the
 * `-debug` its debug builds carry (ClickUp 1amndjntq9b). This app's own debug build says so in its version name
 * (`-debug-ionic`, `android/app/build.gradle`); a release build, or a page with no native shell, shows it plain.
 */
export function footerVersion(nativeVersion: string, appVersion: string | null): string {
  return appVersion?.includes('-debug') ? `${nativeVersion}-debug` : nativeVersion;
}
