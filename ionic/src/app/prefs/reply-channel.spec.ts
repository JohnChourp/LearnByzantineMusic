import { openReplyChannel } from './reply-channel';

describe('openReplyChannel', () => {
  it('sends one message on Android and waits for no answer', () => {
    const getServerBasePath = vi.fn(() => new Promise<{ path: string }>(() => undefined));
    expect(openReplyChannel('android', { getServerBasePath })).toBeUndefined();
    expect(getServerBasePath).toHaveBeenCalledTimes(1);
  });

  it('does not mind a refusal', async () => {
    const refusal = Promise.reject(new Error('no such plugin'));
    openReplyChannel('android', { getServerBasePath: () => refusal });
    // An unhandled rejection would fail the run.
    await expect(refusal).rejects.toThrow('no such plugin');
  });

  it.each(['ios', 'web'])('sends nothing on %s', (platform) => {
    const getServerBasePath = vi.fn(() => Promise.resolve({ path: '' }));
    openReplyChannel(platform, { getServerBasePath });
    expect(getServerBasePath).not.toHaveBeenCalled();
  });
});
