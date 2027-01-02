import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Same id as the native app on Google Play, and the App Store bundle id (decision 6 of subtask 00, 2026-12-03).
  // Android debug builds add the suffix `.debug.ionic` (android/app/build.gradle), so a test build never replaces
  // the released app on a phone.
  appId: 'com.johnchourp.learnbyzantinemusic.app',
  appName: 'LearnByzantineMusic',
  webDir: 'www',
  // Never log plugin calls, not even in debug builds (same rule as anime-watch-planner, task 3.4).
  loggingBehavior: 'none',
  // The app needs Chrome 111 (.browserslistrc). An older WebView leaves colours out, or stays blank, so a page that says
  // what to update is shown first (ClickUp 1amndjntq9j, 1amndjny1w9). Android only: `MainViewController.swift` clears
  // `errorPath`.
  android: { minWebViewVersion: 111 },
  server: { errorPath: 'assets/webview-too-old.html' },
};

export default config;
