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

  it('keeps that page off the iPhone, where Capacitor would open it after any page load that fails', () => {
    const controller = readFileSync(resolve(process.cwd(), 'ios/App/App/MainViewController.swift'), 'utf8');
    expect(controller).toMatch(/override open func instanceDescriptor\(\)[^}]*descriptor\.errorPath = nil/);
  });
});
