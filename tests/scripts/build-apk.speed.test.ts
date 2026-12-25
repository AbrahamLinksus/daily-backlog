/**
 * @jest-environment node
 */
// scripts/build-apk.sh --speed-test and the permission check for the speed test's app.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ALLOWED, dump, makeBuildRepo, ROOT } from './build-repo';

const OWN = 'DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION';
const SPEED_ALLOWED = [...ALLOWED.slice(0, -1), `app.dailybacklog.speedtest.${OWN}`];
const SPEED = ['--speed-test'];

const check = (input: string, ...args: string[]) => {
  const script = join(ROOT, 'scripts/check-permissions.mjs');
  return spawnSync('node', [script, ...args], { input, encoding: 'utf8' });
};

describe('check-permissions for the speed test', () => {
  it('check-permissions --speed-test passes the speed test app only', () => {
    expect(check(dump(SPEED_ALLOWED), '--speed-test').status).toBe(0);

    const real = check(dump(ALLOWED), '--speed-test');

    expect(real.status).toBe(1);
    expect(real.stdout).toContain(`not in the LLD: app.dailybacklog.${OWN}`);
    expect(real.stdout).toContain(`missing from the APK: app.dailybacklog.speedtest.${OWN}`);
  });

  it('check-permissions without --speed-test refuses the speed test app', () => {
    const result = check(dump(SPEED_ALLOWED));

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`not in the LLD: app.dailybacklog.speedtest.${OWN}`);
    expect(result.stdout).toContain(`missing from the APK: app.dailybacklog.${OWN}`);
  });

  it('check-permissions --speed-test is as strict about everything else', () => {
    const more = check(dump([...SPEED_ALLOWED, 'CALL_PHONE']), '--speed-test');
    const fewer = check(dump(SPEED_ALLOWED.slice(1)), '--speed-test');

    expect([more.status, fewer.status]).toEqual([1, 1]);
    expect(check(dump(SPEED_ALLOWED), '--speed').status).not.toBe(0);
  });
});

let repo: ReturnType<typeof makeBuildRepo>;
const left = () => existsSync(repo.at('android'));

/** A new made-up repo for every test of the enclosing `describe`. */
function useRepo() {
  beforeEach(() => {
    repo = makeBuildRepo();
  });
  afterEach(() => {
    repo.remove();
  });
}

describe('build-apk.sh --speed-test', () => {
  useRepo();

  it('build-apk.sh --speed-test makes a second app, without packs, under its own name', () => {
    repo.put('character-pack/a.pack.json', 'x');

    const result = repo.run({}, SPEED);

    expect(result.status).toBe(0);
    expect(repo.environment()).toEqual([
      'npx src/app/speedTest/entry.ts 1',
      'gradlew src/app/speedTest/entry.ts 1',
    ]);
    expect(repo.dist()).toEqual(['daily-backlog-speedtest-9.9.9.apk']);
    expect(result.out).toContain('Packs included: 0');
    expect(result.out).toContain('adb uninstall app.dailybacklog.speedtest\n');
    expect(result.out).toContain('adb install -r dist/daily-backlog-speedtest-9.9.9.apk');
    expect(result.out).toContain('skips the Kotlin tests unless you first run: npx --no-install');
    expect(left()).toBe(false);
  });
});

describe('build-apk.sh --speed-test clean-up', () => {
  useRepo();

  it('build-apk.sh --speed-test that fails leaves no Android project behind', () => {
    const result = repo.run({ FAIL_AT: 'gradlew' }, SPEED);

    expect(result.status).not.toBe(0);
    expect(repo.dist()).toEqual([]);
    expect(left()).toBe(false);
  });

  it('build-apk.sh --speed-test when android/ cannot be removed says what to do', () => {
    const hook = repo.at('fail-rm.sh');
    writeFileSync(hook, 'rm() { [ "$*" != "-rf android" ] || return 1; command rm "$@"; }\n');

    const result = repo.run({ BASH_ENV: hook }, SPEED);

    expect(result.status).toBe(0);
    expect(result.all).toContain('Could not remove android/. Close what is using it and delete it');
  });

  it('build-apk.sh after a speed test makes the normal APK as before', () => {
    expect(repo.run({}, SPEED).status).toBe(0);

    const result = repo.run();

    expect(result.status).toBe(0);
    expect(repo.environment().slice(2)).toEqual(['npx none none', 'gradlew none none']);
    expect(repo.dist()).toContain('daily-backlog-9.9.9.apk');
    expect(result.out).not.toContain('SPEED TEST');
  });
});

describe('build-apk.sh without --speed-test', () => {
  useRepo();

  it('build-apk.sh without an argument ignores speed test variables left in the shell', () => {
    const set = { ENTRY_FILE: 'src/app/speedTest/entry.ts', BACKLOG_SPEED_TEST: '1' };

    const result = repo.run(set);

    expect(result.status).toBe(0);
    expect(repo.environment()).toEqual(['npx none none', 'gradlew none none']);
    expect(repo.dist()).toEqual(['daily-backlog-9.9.9.apk']);
  });

  it.each(['check', 'npx', 'gradlew'])(
    'build-apk.sh with `file` exported deletes nothing of it when %s fails',
    (failing) => {
      repo.put('outside.part', 'mine');

      const result = repo.run({ file: repo.at('outside'), FAIL_AT: failing });

      expect(result.status).not.toBe(0);
      expect(existsSync(repo.at('outside.part'))).toBe(true);
    },
  );

  it.each([[['--speedtest']], [['--speed-test', 'more']]])(
    'build-apk.sh %s stops before doing anything',
    (args) => {
      const result = repo.run({}, args);

      expect(result.status).toBe(1);
      expect(result.all).toContain('usage:');
      expect(existsSync(repo.at('calls.log'))).toBe(false);
    },
  );
});
