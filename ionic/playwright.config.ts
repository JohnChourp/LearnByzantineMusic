import { defineConfig, devices } from '@playwright/test';

// A port of its own, so another project's dev server on the default one does not stop the run.
const port = 4210;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    // Not watching the files: one saved during the run would load the open pages again, in the middle of a test
    // (ClickUp 1amndjnxbwf). The app's code stays as it was when the run started. The files of `src/assets` and the
    // tests themselves are still read from the disk during the run.
    command: `npm start -- --port ${port} --no-watch`,
    url: baseURL,
    // Never a server found running: it may be another app, or another copy of this one (ClickUp 1amndjnuzj2). With
    // the port taken, the run stops at once and says so. A run that was killed can leave its own server there:
    // `lsof -i :4210` names the process to end.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
