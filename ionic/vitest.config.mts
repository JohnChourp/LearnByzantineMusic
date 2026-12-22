import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Angular's unit-test builder bundles each spec with the code it imports, and
    // Vitest's file-system module cache can then serve a stale bundle after a
    // non-spec file changes. Turn the cache off so reruns always test current code.
    fsModuleCache: false,
    // Each spec file gets a page of its own. Angular's builder shares one between the files of a worker, and a
    // dialog Ionic was still opening when its test ended stayed there and failed whichever file came next
    // (ClickUp 1amndjnuzj2).
    isolate: true,
  },
});
