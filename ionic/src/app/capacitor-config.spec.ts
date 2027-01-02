import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import config from '../../capacitor.config';

describe('capacitor.config', () => {
  it('keeps the Google Play application id, so the new app updates the native one in place', () => {
    expect(config.appId).toBe('com.johnchourp.learnbyzantinemusic.app');
  });

  it('never logs plugin calls, not even in debug builds', () => {
    expect(config.loggingBehavior).toBe('none');
  });

  it('asks for the oldest WebView the build supports, and has a page for an older one', () => {
    const browsers = readFileSync(resolve(process.cwd(), '.browserslistrc'), 'utf8');
    expect(browsers).toMatch(new RegExp(`^Chrome >=${config.android?.minWebViewVersion}$`, 'm'));
    expect(existsSync(resolve(process.cwd(), 'src', config.server?.errorPath ?? ''))).toBe(true);
  });

  it('asks for WebView 111 at least, the first with the `color-mix()` of the app’s colours', () => {
    expect(config.android?.minWebViewVersion).toBeGreaterThanOrEqual(111);
  });

  it('installs on the iPhone from the oldest iOS the build supports, and on none older', () => {
    const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
    const project = read('ios/App/App.xcodeproj/project.pbxproj');
    const targets = [...project.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);/g)].map((match) => match[1]);
    const [minimum] = targets;
    expect(new Set(targets)).toEqual(new Set([minimum]));

    const browsers = read('.browserslistrc').split(/\r?\n/);
    expect(browsers).toContain(`iOS >=${minimum}`);
    expect(browsers).toContain(`Safari >=${minimum}`);
    // `cap sync` writes it, from the major number of the project's.
    expect(read('ios/App/CapApp-SPM/Package.swift')).toContain(`platforms: [.iOS(.v${parseInt(minimum, 10)})]`);
  });

  it('keeps that page off the iPhone, where Capacitor would open it after any page load that fails', () => {
    const controller = readFileSync(resolve(process.cwd(), 'ios/App/App/MainViewController.swift'), 'utf8');
    expect(controller).toMatch(/override open func instanceDescriptor\(\)[^}]*descriptor\.errorPath = nil/);
  });
});
