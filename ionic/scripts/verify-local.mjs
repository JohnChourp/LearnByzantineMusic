#!/usr/bin/env node
// The local build signal of the Ionic app (ClickUp 1amndjntq95). Hosted CI is not a gate in this repository;
// run this before every commit, push or merge that touches ionic/, and write its result in the pull request.
//
//   npm run verify:local              secrets, lint, unit tests, web build, cap sync, Android and iOS builds
//   npm run verify:local -- --with-e2e   the same, plus the Playwright e2e tests
//   npm run verify:local -- --skip-ios   on a machine without Xcode (Android and web only)
//
// Builds run with one worker each (`--max-workers=1`, `-jobs 1`), so the machine stays usable while it runs.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = join(ionicDir, '..');
const args = new Set(process.argv.slice(2));

const steps = [
  ['secrets', 'bash', ['./scripts/check-no-secrets.sh'], repoDir],
  ['lint', 'npm', ['run', 'lint'], ionicDir],
  ['unit tests', 'npm', ['run', 'test:unit'], ionicDir],
  ['web build', 'npm', ['run', 'build'], ionicDir],
  ['cap sync', 'npx', ['cap', 'sync'], ionicDir],
  ['android debug build', './gradlew', ['--no-daemon', '--max-workers=1', 'assembleDebug'], join(ionicDir, 'android')],
];
if (!args.has('--skip-ios')) {
  steps.push([
    'ios simulator build',
    'xcodebuild',
    [
      '-project', 'App.xcodeproj', '-scheme', 'App', '-configuration', 'Debug',
      '-destination', 'generic/platform=iOS Simulator', '-jobs', '1', '-quiet',
      'CODE_SIGNING_ALLOWED=NO', 'build',
    ],
    join(ionicDir, 'ios', 'App'),
  ]);
}
if (args.has('--with-e2e')) steps.push(['e2e', 'npm', ['run', 'test:e2e'], ionicDir]);

const results = [];
for (const [name, cmd, cmdArgs, cwd] of steps) {
  const started = Date.now();
  process.stdout.write(`\n==> ${name}\n`);
  const run = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit' });
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  results.push(`${run.status === 0 ? 'PASS' : 'FAIL'}  ${name} (${seconds}s)`);
  if (run.status !== 0) {
    console.error(`\n${results.join('\n')}\nverify:local FAILED at "${name}".`);
    process.exit(1);
  }
}
console.log(`\n${results.join('\n')}\nverify:local passed.`);
