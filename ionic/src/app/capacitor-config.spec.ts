import config from '../../capacitor.config';

describe('capacitor.config', () => {
  it('keeps the Google Play application id, so the new app updates the native one in place', () => {
    expect(config.appId).toBe('com.johnchourp.learnbyzantinemusic.app');
  });

  it('never logs plugin calls, not even in debug builds', () => {
    expect(config.loggingBehavior).toBe('none');
  });
});
