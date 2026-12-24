/**
 * @jest-environment node
 */
// Packs here are made up from a few bytes; pictures and sounds are put together at run time.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../..');
const { includePacks } = jest.requireActual<{
  includePacks: (root: string, android: string, print: (line: string) => void) => number;
}>('../../plugins/withIncludedPacks');

const data = (type: string) => `data:${type};base64,${'A'.repeat(8)}`;
const pack = (states: object) => JSON.stringify({ format: 1, name: 'Shapes', states });
const ASSETS = 'app/src/main/assets/included-packs';
const PERMISSIONS = [
  'POST_NOTIFICATIONS',
  'USE_EXACT_ALARM',
  "SCHEDULE_EXACT_ALARM' maxSdkVersion='32",
  'RECEIVE_BOOT_COMPLETED',
  'WAKE_LOCK',
  'VIBRATE',
  'INTERNET',
  'ACCESS_NETWORK_STATE',
  'FOREGROUND_SERVICE',
  'app.dailybacklog.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
];
const full = (name: string) => (name.startsWith('app.') ? name : `android.permission.${name}`);
const dump = (names: string[]) =>
  names.map((name) => `uses-permission: name='${full(name)}'\n`).join('');

let dir = '';

function put(path: string, content: string) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), content);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'build-apk-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('withIncludedPacks', () => {
  const printed: string[] = [];
  const include = () => includePacks(dir, join(dir, 'android'), (l: string) => printed.push(l));

  beforeEach(() => {
    printed.length = 0;
  });

  it('includePacks without the folder empties the old packs and says The Crew only', () => {
    put(`android/${ASSETS}/old.pack.json`, 'x');

    expect(include()).toBe(0);
    expect(readdirSync(join(dir, 'android', ASSETS))).toEqual([]);
    expect(printed).toEqual(['Building with The Crew only']);
  });

  it('includePacks copies picture packs and sound-only packs', () => {
    put('character-pack/a.pack.json', pack({ started: { image: data('image/png') } }));
    put('character-pack/b.pack.json', pack({ all_done: { sound: data('audio/mpeg') } }));
    put('character-pack/notes.txt', 'ignored');

    expect(include()).toBe(2);
    expect(readdirSync(join(dir, 'android', ASSETS))).toEqual(['a.pack.json', 'b.pack.json']);
  });

  it.each([
    ['is not JSON', 'nonsense'],
    ['has another format', '{"format":2,"name":"x","states":{}}'],
    ['has no name', '{"format":1,"name":" ","states":{}}'],
    ['has nothing usable', pack({ started: {} })],
    ['has a bad picture', pack({ started: { image: 'https://example.invalid/a.png' } })],
  ])('includePacks when a file %s stops and names it', (_case, content) => {
    put('character-pack/wrong.pack.json', content);

    expect(include).toThrow('character-pack/wrong.pack.json is not a character pack');
  });
});

describe('check-permissions', () => {
  const check = (input: string) =>
    spawnSync('node', [join(ROOT, 'scripts/check-permissions.mjs')], { input, encoding: 'utf8' });

  it('check-permissions with the permissions of the LLD passes', () => {
    expect(check(dump(PERMISSIONS)).status).toBe(0);
  });

  it('check-permissions with differences names each one', () => {
    const result = check(
      dump([...PERMISSIONS.slice(1), 'SYSTEM_ALERT_WINDOW', 'USE_BIOMETRIC', 'CALL_PHONE']),
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing from the APK: android.permission.POST_NOTIFICATIONS');
    expect(result.stdout).toContain('blocked but present: android.permission.SYSTEM_ALERT_WINDOW');
    expect(result.stdout).toContain('blocked but present: android.permission.USE_BIOMETRIC');
    expect(result.stdout).toContain('not in the LLD: android.permission.CALL_PHONE');
  });
});

// The script runs in a made-up repo where every tool only records how it was called.
const tool = (path: string, body: string) => {
  put(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(join(dir, path), 0o755);
};
const git = (...args: string[]) => {
  const identity = ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid'];
  execFileSync('git', [...identity, '-c', 'core.hooksPath=none', ...args], { cwd: dir });
};
const build = () => {
  const path = `${join(dir, 'bin')}${delimiter}${process.env['PATH']}`;
  const env = { ...process.env, PATH: path };
  return spawnSync('bash', ['scripts/build-apk.sh'], { cwd: dir, env, encoding: 'utf8' });
};
const calls = () => readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n');
const record = (name: string) => `echo "${name} $*" >>"$(git rev-parse --show-toplevel)/calls.log"`;

function makeRepo() {
  const apk = 'android/app/build/outputs/apk/release';
  mkdirSync(join(dir, 'scripts'));
  for (const file of ['build-apk.sh', 'check-permissions.mjs']) {
    copyFileSync(join(ROOT, 'scripts', file), join(dir, 'scripts', file));
  }
  tool('scripts/check.sh', record('check'));
  put('scripts/android-env.sh', 'export ANDROID_HOME="$PWD/sdk"\nGRADLE_ARGS=(-Pflags)\n');
  tool('bin/npm', record('npm'));
  tool(
    'bin/npx',
    [
      record('npx'),
      `mkdir -p ${apk} android/${ASSETS}`,
      `touch ${apk}/app-release.apk`,
      `echo '{"elements":[{"versionName":"9.9.9"}]}' >${apk}/output-metadata.json`,
      'cp gradlew.stub android/gradlew',
    ].join('\n'),
  );
  tool('gradlew.stub', record('gradlew'));
  tool('sdk/build-tools/37.0.0/aapt2', 'cat permissions.txt');
  put('permissions.txt', dump(PERMISSIONS));
  put('.gitignore', 'android/\ndist/\ncalls.log\n');
  git('init', '--quiet');
  git('add', '-A');
  git('commit', '--quiet', '-m', 'made up');
}

describe('build-apk.sh', () => {
  beforeEach(makeRepo);

  it('build-apk.sh on a clean repo runs the steps in order and prints the install command', () => {
    const result = build();

    expect(result.status).toBe(0);
    expect(calls()).toEqual([
      'check ',
      'npm ci --ignore-scripts',
      'npx --no-install expo prebuild --platform android --clean --no-install',
      'gradlew assembleRelease -Pflags',
    ]);
    expect(result.stdout).toContain('adb install -r dist/daily-backlog-9.9.9.apk');
    expect(result.stdout).not.toContain('Do not share');
  });

  it('build-apk.sh when a tracked file is changed stops before the checks', () => {
    put('permissions.txt', 'changed');

    const result = build();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('tracked files are changed');
  });

  it('build-apk.sh when the permissions differ stops without copying the APK', () => {
    put('permissions.txt', dump(PERMISSIONS.slice(1)));
    git('commit', '--quiet', '-am', 'fewer');

    const result = build();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('POST_NOTIFICATIONS');
    expect(() => readdirSync(join(dir, 'dist'))).toThrow();
  });
});

describe('build files', () => {
  it('build-apk.sh, android-env.sh and the plugins never touch Gradle property files', () => {
    const plugins = readdirSync(join(ROOT, 'plugins')).map((name) => `plugins/${name}`);
    for (const file of ['scripts/build-apk.sh', 'scripts/android-env.sh', ...plugins]) {
      expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(/gradle\.properties|\.gradle\//i);
    }
  });
});
