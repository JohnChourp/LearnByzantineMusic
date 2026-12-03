#!/usr/bin/env node
// Bundles the AudioWorklet processors (ionic/worklets) into src/assets/worklets, which the Angular
// build copies to www/assets/worklets. A worklet is loaded by URL with audioWorklet.addModule(), so it
// cannot be part of the Angular bundle; esbuild inlines the shared audio code it imports instead.
// Runs before start, build and the unit tests through npm's pre-scripts. Output is generated: ignored by git.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ionicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  absWorkingDir: ionicDir,
  entryPoints: {
    'tone-processor': 'worklets/tone-processor.ts',
    'pitch-processor': 'worklets/pitch-processor.ts',
  },
  outdir: 'src/assets/worklets',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: false,
  sourcemap: false,
  logLevel: 'warning',
});
console.log('worklets built into src/assets/worklets');
