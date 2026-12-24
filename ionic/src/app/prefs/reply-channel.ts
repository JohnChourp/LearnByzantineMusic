import { Capacitor, WebView } from '@capacitor/core';

/**
 * The page's first message to Android, one whose answer nobody waits for (ClickUp 1amndjnxnf2).
 *
 * Capacitor answers through a channel that comes with each message, and its `MessageHandler` hands the message to the
 * plugin before it keeps the channel. After the app has loaded itself again (a new language, imported learning data) a
 * quick answer to the first message could still go to the page that was gone. That message was `Preferences.configure`
 * (`AppPrefStores`), which everything else waits for, so the screen stayed blank until the app was closed. By the
 * second message the channel is the new page's. The same in Capacitor 8.6.2 and 9.2.1.
 */
export function openReplyChannel(
  platform: string = Capacitor.getPlatform(),
  webView: Pick<typeof WebView, 'getServerBasePath'> = WebView,
): void {
  if (platform !== 'android') return;
  // It only reads a path. Its answer may be the one that is lost, or a refusal: neither matters.
  webView.getServerBasePath().catch(() => undefined);
}
