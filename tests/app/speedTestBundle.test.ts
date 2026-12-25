/**
 * @jest-environment node
 */
// What is really bundled: the same `expo export:embed` that Gradle runs, on the same entry files.
import { expect, it } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../..');
/** The made-up ids' prefix and some of the made-up words. */
const MADE_UP = ['00000000-5eed', 'the sock drawer', 'the winter blankets', 'Ask at the counter'];

/** The environment of a build, without what Jest adds to it. */
function buildEnv() {
  const env = { ...process.env };
  for (const name of ['NODE_ENV', 'BABEL_ENV', 'ENTRY_FILE', 'BACKLOG_SPEED_TEST']) {
    delete env[name];
  }
  return env;
}

const node = (args: string[]) =>
  execFileSync(process.execPath, args, { cwd: ROOT, env: buildEnv(), encoding: 'utf8' });

/** Where Gradle starts a normal build, asked as its build.gradle asks. */
const normalEntry = () =>
  node(['-e', "require('expo/scripts/resolveAppEntry')", ROOT, 'android', 'absolute']).trim();

/** Where build-apk.sh makes Gradle start the speed test. */
function speedEntry() {
  const script = readFileSync(join(ROOT, 'scripts/build-apk.sh'), 'utf8');
  return /ENTRY_FILE=(\S+)/.exec(script)?.[1] ?? '';
}

function bundle(entry: string): string {
  const out = mkdtempSync(join(tmpdir(), 'bundle-'));
  const cli = require.resolve('@expo/cli', {
    paths: [dirname(require.resolve('expo/package.json'))],
  });
  const file = join(out, 'index.android.bundle');
  try {
    node([
      cli,
      'export:embed',
      ...['--platform', 'android', '--dev', 'false', '--minify', 'false', '--max-workers', '1'],
      ...['--entry-file', entry, '--bundle-output', file, '--assets-dest', join(out, 'res')],
    ]);
    return readFileSync(file, 'utf8');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const found = (code: string) => MADE_UP.filter((text) => code.includes(text));

it('a normal build bundles no made-up task, the speed test build does', () => {
  const normal = bundle(normalEntry());

  expect(normal).toContain('BacklogDrain');
  expect(found(normal)).toEqual([]);

  const speed = bundle(speedEntry());

  expect(speed).toContain('BacklogDrain');
  expect(found(speed)).toEqual(MADE_UP);
}, 600_000);
