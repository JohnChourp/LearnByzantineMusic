import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

  it('is the first thing `main.ts` does, before the app starts', () => {
    const main = readFileSync(resolve('src/main.ts'), 'utf8');
    const statements = main.split('\n').filter((line) => /^[a-z]/i.test(line) && !line.startsWith('import '));
    expect(statements[0]).toBe('openReplyChannel();');
  });
});
