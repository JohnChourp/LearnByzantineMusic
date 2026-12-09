#!/usr/bin/env node
// Copies the app's offline datasets from the native app's assets (app/src/main/assets) into src/assets/datasets,
// which the Angular build copies to www/assets/datasets (ClickUp 1amndjntq9d). The files stay in the native project
// until it is removed, so git holds each one once and both apps read the same bytes; the Angular build takes no
// asset from outside its workspace, so they are copied in. Runs before start and build through npm's pre-scripts.
// Output is generated: ignored by git.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const nativeAssets = join(ionicDir, '..', 'app', 'src', 'main', 'assets');
const datasetsDir = join(ionicDir, 'src', 'assets', 'datasets');
const DATASETS = ['calendar_celebrations_v1.json', 'anastasimatarion_v1.json'];

mkdirSync(datasetsDir, { recursive: true });
for (const file of DATASETS) copyFileSync(join(nativeAssets, file), join(datasetsDir, file));
console.log(`datasets copied into src/assets/datasets: ${DATASETS.join(', ')}`);
