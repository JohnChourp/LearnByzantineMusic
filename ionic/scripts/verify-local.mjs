#!/usr/bin/env node
// The local build signal of the repository (ClickUp 1amndjntq95), for ionic/ and for scripts/. Hosted CI is not a gate
// here; run this before every commit, push or merge, and write its result in the pull request. The native app has its
// own, scripts/verify-local.sh, until it goes.
//
//   npm run verify:local              secrets, the tests of scripts/, lint, unit tests, web build, cap sync, Android and
//                                     iOS builds, Android's lint
//   npm run verify:local -- --with-e2e   the same, plus the Playwright e2e tests
//   npm run verify:local -- --skip-ios   on a machine without Xcode (Android and web only)
//
// Builds run with one worker each (`--max-workers=1`, `-jobs 1`), so the machine stays usable while it runs.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = join(ionicDir, '..');
const args = new Set(process.argv.slice(2));

// check-no-secrets.sh reads the git index (`git ls-files`, `git grep`), so on its own it would not see a new
// file that is not staged yet. It runs on a temporary copy of the index with every untracked, not-ignored file
// added, so the real index stays as it is and nothing is staged for the developer.
function secretsIndex() {
  const git = (gitArgs, env = process.env) => {
    const run = spawnSync('git', gitArgs, { cwd: repoDir, env, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`git ${gitArgs.join(' ')} failed: ${run.stderr}`);
    return run.stdout.trim();
  };
  const dir = mkdtempSync(join(tmpdir(), 'lbm-secrets-'));
  const indexFile = join(dir, 'index');
  copyFileSync(join(repoDir, git(['rev-parse', '--git-path', 'index'])), indexFile);
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  git(['add', '-A', '--', '.'], env);
  return { env, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const secrets = secretsIndex();
process.on('exit', secrets.cleanup);

const steps = [
  ['secrets (tracked and new files)', 'bash', ['./scripts/check-no-secrets.sh'], repoDir, secrets.env],
  // The release, Play upload, calendar and hymn scripts of the repository (ClickUp 1amndjntq9k).
  ['script tests (Python)', 'python3', ['-m', 'unittest', 'discover', '-s', 'scripts/tests', '-p', 'test_*.py'], repoDir],
  [
    'script tests (Node and shell)',
    'bash',
    ['-ec', 'node --test --test-concurrency=1 scripts/tests/*.mjs; for t in scripts/tests/test_*.sh; do bash "$t"; done'],
    repoDir,
  ],
  ['lint', 'npm', ['run', 'lint'], ionicDir],
  ['unit tests', 'npm', ['run', 'test:unit'], ionicDir],
  ['web build', 'npm', ['run', 'build'], ionicDir],
  ['cap sync', 'npx', ['cap', 'sync'], ionicDir],
  // In one run: the recorder's JVM tests (ClickUp 1amndjntq9a), and the unsigned release that the release scripts build
  // (ClickUp 1amndjntq9j), with its lint vital.
  [
    'android debug and release builds, unit tests',
    './gradlew',
    ['--no-daemon', '--max-workers=1', 'assembleDebug', 'testDebugUnitTest', 'assembleRelease'],
    join(ionicDir, 'android'),
  ],
  // Configuration only: the update-test build has its own versionCode and applicationId (ClickUp 1amndjntq99).
  [
    'android update-test configuration',
    './gradlew',
    ['--no-daemon', '--max-workers=1', '-PlbmUpgradeTest', ':app:help'],
    join(ionicDir, 'android'),
  ],
  // It fails on a call that the oldest Android of the app does not have (ClickUp 1amndjnxbc1).
  ['android lint', './gradlew', ['--no-daemon', '--max-workers=1', ':app:lintDebug'], join(ionicDir, 'android')],
];
if (!args.has('--skip-ios')) {
  // The iPhone recorder's core on the Mac (ClickUp 1amndjntq9a): compiled into the ignored App/build, then run.
  const coreTests = join('App', 'build', 'recorder-core-tests');
  steps.push([
    'ios recorder core tests',
    'sh',
    [
      '-c',
      `mkdir -p App/build && swiftc -o ${coreTests} App/App/RecorderCore.swift App/App/RecordingFileOps.swift App/App/NotesSnapshots.swift App/App/LecternPdf.swift App/App/LecternKeys.swift App/App/IsonTone.swift App/RecorderCoreTests/main.swift && ${coreTests}`,
    ],
    join(ionicDir, 'ios'),
  ]);
  steps.push([
    'ios simulator build',
    'xcodebuild',
    [
      '-project',
      'App.xcodeproj',
      '-scheme',
      'App',
      '-configuration',
      'Debug',
      '-destination',
      'generic/platform=iOS Simulator',
      '-jobs',
      '1',
      '-quiet',
      'CODE_SIGNING_ALLOWED=NO',
      'build',
    ],
    join(ionicDir, 'ios', 'App'),
  ]);
}
if (args.has('--with-e2e')) steps.push(['e2e', 'npm', ['run', 'test:e2e'], ionicDir]);

const results = [];
for (const [name, cmd, cmdArgs, cwd, env] of steps) {
  const started = Date.now();
  process.stdout.write(`\n==> ${name}\n`);
  const run = spawnSync(cmd, cmdArgs, { cwd, env: env ?? process.env, stdio: 'inherit' });
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  results.push(`${run.status === 0 ? 'PASS' : 'FAIL'}  ${name} (${seconds}s)`);
  if (run.status !== 0) {
    console.error(`\n${results.join('\n')}\nverify:local FAILED at "${name}".`);
    process.exit(1);
  }
}
console.log(`\n${results.join('\n')}\nverify:local passed.`);
