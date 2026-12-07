import { footerVersion } from './footer-version';

describe('footerVersion', () => {
  it('adds -debug for a debug build, as the native footer does', () => {
    expect(footerVersion('1.19.3', '1.0-debug-ionic')).toBe('1.19.3-debug');
  });

  it('shows the plain version for a release build or without a native shell', () => {
    expect(footerVersion('1.19.3', '1.0')).toBe('1.19.3');
    expect(footerVersion('1.19.3', null)).toBe('1.19.3');
  });
});
