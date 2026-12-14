import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Platform files that no screen shows but the stores check (ClickUp 1amndjntq9f). */
const ionic = process.cwd();
const repo = resolve(ionic, '..');
const iosApp = resolve(ionic, 'ios/App/App');

describe('iOS privacy manifest', () => {
  const manifest = readFileSync(resolve(iosApp, 'PrivacyInfo.xcprivacy'), 'utf8');
  const swift = readdirSync(iosApp)
    .filter((name) => name.endsWith('.swift'))
    .map((name) => readFileSync(resolve(iosApp, name), 'utf8'))
    .join('\n');

  // Apple's required-reason API categories, with the calls of each that this app could make.
  const categories: Record<string, RegExp> = {
    NSPrivacyAccessedAPICategoryUserDefaults: /\bUserDefaults\b/,
    NSPrivacyAccessedAPICategoryFileTimestamp:
      /\b(creationDate|modificationDate|contentModificationDate\w*|fileModificationDate)\b/,
    NSPrivacyAccessedAPICategorySystemBootTime: /\b(systemUptime|mach_absolute_time)\b/,
    NSPrivacyAccessedAPICategoryDiskSpace: /\b(volumeAvailableCapacity\w*|systemFreeSize|systemSize|statfs)\b/,
    NSPrivacyAccessedAPICategoryActiveKeyboards: /\bactiveInputModes\b/,
  };

  it('tracks nothing and collects nothing, as the app makes no network call', () => {
    expect(manifest).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    expect(manifest).toMatch(/<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
    expect(manifest).toMatch(/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  });

  it('declares exactly the API categories the Swift code calls', () => {
    const used = Object.keys(categories).filter((category) => categories[category].test(swift));
    const declared = Object.keys(categories).filter((category) => manifest.includes(`<string>${category}</string>`));
    expect(used.length).toBeGreaterThan(0);
    expect(declared).toEqual(used);
  });

  it('is copied into the app', () => {
    const project = readFileSync(resolve(ionic, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
    expect(project).toContain('/* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile;');
    const resources = project.slice(project.indexOf('/* Begin PBXResourcesBuildPhase section */'));
    expect(resources.slice(0, resources.indexOf('/* End PBXResourcesBuildPhase section */'))).toContain(
      'PrivacyInfo.xcprivacy in Resources',
    );
  });
});

describe('Android launcher icon', () => {
  const native = resolve(repo, 'app/src/main/res');
  const port = resolve(ionic, 'android/app/src/main/res');

  it('is the native one, file for file', () => {
    const files = [
      'mipmap-anydpi-v26/ic_launcher.xml',
      'drawable/ic_launcher_foreground.xml',
      ...['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map((density) => `mipmap-${density}/ic_launcher.png`),
    ];
    for (const file of files) {
      expect(readFileSync(resolve(port, file)).equals(readFileSync(resolve(native, file))), file).toBe(true);
    }
  });

  it('uses the same icon when the launcher asks for a round one, as the native manifest does', () => {
    const manifest = readFileSync(resolve(ionic, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android:roundIcon="@mipmap/ic_launcher"');
  });
});
