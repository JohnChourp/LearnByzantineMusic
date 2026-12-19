import { registerPlugin } from '@capacitor/core';

/** Android only (`ExternalPagePlugin.kt`): a web page in the phone's browser; `opened` is false when none could. */
export interface ExternalPagePlugin {
  open(options: { url: string }): Promise<{ opened: boolean }>;
}

export const ExternalPage = registerPlugin<ExternalPagePlugin>('ExternalPage');
