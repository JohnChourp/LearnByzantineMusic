import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ISON_SHORTCUT, NEW_RECORDING_SHORTCUT } from './shortcuts/app-shortcuts';
import nativeApp from './theme/native-app.json';

/** Platform files that no screen shows but the stores check (ClickUp 1amndjntq9f). */
const ionic = process.cwd();
const iosApp = resolve(ionic, 'ios/App/App');

describe('iOS privacy manifest', () => {
  const manifest = readFileSync(resolve(iosApp, 'PrivacyInfo.xcprivacy'), 'utf8');
  /** Native sources under [dir], in every folder below it. */
  const sources = (dir: string): string[] =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((name) => /\.(swift|m|h)$/.test(name))
      .map((name) => readFileSync(resolve(dir, name), 'utf8'));
  // The app's own code, and the plugins CapApp-SPM links from node_modules: they are built into the app, and only
  // Capacitor's core ships a manifest of its own.
  const spm = resolve(ionic, 'ios/App/CapApp-SPM');
  const plugins = [...readFileSync(resolve(spm, 'Package.swift'), 'utf8').matchAll(/path: "([^"]+)"/g)].map((m) =>
    resolve(spm, m[1], 'ios'),
  );
  const native = [iosApp, ...plugins].flatMap(sources).join('\n');

  // Apple's required-reason API categories, with the calls of each that this app could make.
  const categories: Record<string, RegExp> = {
    NSPrivacyAccessedAPICategoryUserDefaults: /\bUserDefaults\b/,
    NSPrivacyAccessedAPICategoryFileTimestamp:
      /\b(\w*(creation|modification|Creation|Modification)Date\w*|f?l?stat|getattrlist(bulk)?|getattrlistat)\b/,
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
    const used = Object.keys(categories).filter((category) => categories[category].test(native));
    const declared = Object.keys(categories).filter((category) => manifest.includes(`<string>${category}</string>`));
    expect(plugins.length).toBeGreaterThan(0);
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

describe('Android version', () => {
  const build = readFileSync(resolve(ionic, 'android/app/build.gradle'), 'utf8');

  it('is the one the home’s footer shows', () => {
    // `scripts/bump-version.sh` writes both.
    expect(build.match(/^ *versionName = "([^"]+)"$/m)?.[1]).toBe(nativeApp.versionName);
  });

  // Without these exact lines the release notes and `play-upload.yml` find no version: only the tags up to v2.0.2 have the
  // native `app/build.gradle.kts` to read instead.
  it('and the app id are written as the release scripts read them', () => {
    expect(build).toMatch(/^ *versionCode = \d+$/m);
    expect(build).toMatch(/^ *applicationId = "com\.johnchourp\.learnbyzantinemusic\.app"$/m);
  });
});

describe('Android tablets', () => {
  const read = (file: string): string => readFileSync(resolve(ionic, 'android', file), 'utf8');

  it('keep the portrait lock until the pages have layouts for them', () => {
    // Android 16 ignores the lock on screens 600dp and wider without the property, and honours the property only for
    // targetSdk 36: before 37 the large screens need layouts of their own (ClickUp 1amndjnx8v5).
    const [application, ...activities] = read('app/src/main/AndroidManifest.xml')
      .replace(/<!--[\s\S]*?-->/g, '')
      .split(/<(?=activity\b)/);
    expect(application).toMatch(
      /<property\s+android:name="android\.window\.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY"\s+android:value="true"\s*\/>/,
    );
    const main = activities.filter((part) => part.includes('android:name=".MainActivity"'));
    expect(main).toHaveLength(1);
    expect(main[0]).toContain('android:screenOrientation="portrait"');
    expect(read('variables.gradle')).toMatch(/^ *targetSdkVersion = 36$/m);
  });
});

describe('Android launcher icon', () => {
  const port = resolve(ionic, 'android/app/src/main/res');
  // SHA-256 of the native app's files (`app/src/main/res`, master ee50e26). Kept as hashes, not read from the native
  // app, so the check outlives the removal of the Kotlin app (subtask 14).
  const nativeIcon: Record<string, string> = {
    'mipmap-anydpi-v26/ic_launcher.xml': 'd5e2ed9356f8f9ef2d28f1a821ff2aa99b361a5ebd0cddbe3e38c4ecff8c2086',
    'drawable/ic_launcher_foreground.xml': 'ec48bc68545b5c24679a998745bb66602b596150b2d0fac26d77faee4aa7016c',
    'mipmap-mdpi/ic_launcher.png': 'e896c2ce1747ccc6af4643dbfe659ee9b5ef1c424032223a1e50a823baf50416',
    'mipmap-hdpi/ic_launcher.png': '81bcfd80c67fd9511b81efdedbe4454e1811d75e20541f695a3f109d5a6ab9c5',
    'mipmap-xhdpi/ic_launcher.png': '037c97375f24d02b3901e6c618573ad0873adb685af96794df9435724344aaea',
    'mipmap-xxhdpi/ic_launcher.png': '62dd009cf73bb69d8fbefa83ae63467bca3019558b028bf79588ccbdf0eedb49',
    'mipmap-xxxhdpi/ic_launcher.png': '8cc446e4883219f8d62a6d474c155ddbd60c57ee423f5dee83c3e2672c4547fe',
  };

  it('is the native one, file for file', () => {
    for (const [file, hash] of Object.entries(nativeIcon)) {
      expect(
        createHash('sha256')
          .update(readFileSync(resolve(port, file)))
          .digest('hex'),
        file,
      ).toBe(hash);
    }
  });

  it('has no second foreground: one in a versioned folder, as Capacitor’s template has, wins over the native one', () => {
    const foregrounds = readdirSync(port, { recursive: true, encoding: 'utf8' }).filter((file) =>
      /ic_launcher_foreground\./.test(file),
    );
    expect(foregrounds).toEqual(['drawable/ic_launcher_foreground.xml']);
  });

  it('uses the same icon when the launcher asks for a round one, as the native manifest does', () => {
    const manifest = readFileSync(resolve(ionic, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('android:roundIcon="@mipmap/ic_launcher"');
  });

  it('is opened by the name of the native launcher activity, so an update keeps the icon on the home screen', () => {
    const manifest = readFileSync(resolve(ionic, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    const launchers = manifest
      .split(/<(?=activity)/)
      .filter((part) => part.includes('android.intent.category.LAUNCHER'));
    expect(launchers).toHaveLength(1);
    expect(launchers[0]).toMatch(/^activity-alias\s+android:name="com\.johnchourp\.learnbyzantinemusic\.MainActivity"/);
  });
});

describe('Android launcher shortcuts', () => {
  const src = resolve(ionic, 'android/app/src');
  const read = (file: string): string => readFileSync(resolve(src, file), 'utf8');
  const main = read('main/res/xml/shortcuts.xml');
  const values = (xml: string, attribute: string): string[] =>
    [...xml.matchAll(new RegExp(`android:${attribute}="([^"]+)"`, 'g'))].map((m) => m[1]);
  const appId = 'com.johnchourp.learnbyzantinemusic.app';

  it('are declared under the native ids, so one the user pinned survives the update', () => {
    expect(values(main, 'shortcutId')).toEqual([NEW_RECORDING_SHORTCUT, ISON_SHORTCUT]);
    expect(values(main, 'value')).toEqual([NEW_RECORDING_SHORTCUT, ISON_SHORTCUT]);
    expect(read('main/AndroidManifest.xml')).toMatch(
      /<activity-alias[\s\S]*android:name="android\.app\.shortcuts"\s+android:resource="@xml\/shortcuts"[\s\S]*<\/activity-alias>/,
    );
  });

  it('have the labels of the app’s own texts, which the iPhone shows', () => {
    for (const [folder, language] of [
      ['values', 'el'],
      ['values-en', 'en'],
    ]) {
      const texts = JSON.parse(readFileSync(resolve(ionic, `src/app/i18n/strings/${language}.json`), 'utf8'));
      const labels = [...read(`main/res/${folder}/strings.xml`).matchAll(/name="(shortcut_\w+)">([^<]+)</g)];
      expect(labels).toHaveLength(4);
      for (const [, name, label] of labels) expect(label, `${language} ${name}`).toBe(texts[name]);
    }
  });

  it('carry the extra that the plugin reads', () => {
    const plugin = read('main/java/com/johnchourp/learnbyzantinemusic/app/AppShortcutsPlugin.kt');
    const extra = plugin.match(/EXTRA_SHORTCUT = "([^"]+)"/)?.[1];
    expect(values(main, 'name')).toEqual([extra, extra]);
  });

  it('open their own build: the debug copy differs only in the package', () => {
    const body = (xml: string): string => xml.slice(xml.indexOf('<shortcuts'));
    expect(values(main, 'targetPackage')).toEqual([appId, appId]);
    expect(body(read('debug/res/xml/shortcuts.xml'))).toBe(
      body(main).replaceAll(`targetPackage="${appId}"`, `targetPackage="${appId}.debug.ionic"`),
    );
  });
});
