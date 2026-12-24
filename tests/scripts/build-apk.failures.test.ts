/**
 * @jest-environment node
 */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

import { AAPT2, ALLOWED, dump, makeBuildRepo } from './build-repo';

let repo: ReturnType<typeof makeBuildRepo>;

beforeEach(() => {
  repo = makeBuildRepo();
});

afterEach(() => {
  repo.remove();
});

const commitPermissions = (names: string[]) => {
  repo.put('permissions.txt', dump(names));
  repo.git('commit', '--quiet', '-am', 'other permissions');
};

describe('build-apk.sh steps', () => {
  it('build-apk.sh with the real android-env.sh passes both Gradle flags', () => {
    const result = repo.run();

    expect(result.status).toBe(0);
    expect(repo.calls()[3]).toBe(
      'gradlew assembleRelease -Pandroid.cmakeVersion=3.31.6' +
        ' -Pandroid.builder.sdkDownload=false --no-daemon',
    );
    expect(repo.dist()).toEqual(['daily-backlog-9.9.9.apk']);
  });

  it('build-apk.sh with packs prints their count and the warning', () => {
    repo.put('character-pack/my shapes (1).pack.json', 'x');
    repo.put('character-pack/b.pack.json', 'x');

    const result = repo.run();

    expect(result.out).toContain('Packs included: 2');
    expect(result.out).toContain('Contains private pictures or sounds. Do not share this file.');
    expect(result.out).toContain('adb install -r dist/daily-backlog-9.9.9.apk');
  });

  it.each(['check', 'npm', 'npx', 'gradlew'])(
    'build-apk.sh when %s fails stops there and leaves no APK in dist',
    (failing) => {
      const result = repo.run({ FAIL_AT: failing });

      expect(result.status).not.toBe(0);
      expect(repo.calls().at(-1)).toContain(failing);
      expect(repo.dist()).toEqual([]);
      expect(result.all).not.toContain('adb install');
    },
  );
});

describe('build-apk.sh stops', () => {
  it('build-apk.sh when aapt2 is missing stops and leaves no APK in dist', () => {
    rmSync(repo.at(AAPT2));

    const result = repo.run();

    expect(result.status).toBe(1);
    expect(result.all).toContain('aapt2');
    expect(repo.dist()).toEqual([]);
  });

  it('build-apk.sh without USERPROFILE stops before installing packages', () => {
    const result = repo.run({ USERPROFILE: '' });

    expect(result.status).not.toBe(0);
    expect(repo.dist()).toEqual([]);
  });

  it('build-apk.sh when a permission is extra names it and leaves no APK in dist', () => {
    commitPermissions([...ALLOWED, 'CALL_PHONE']);

    const result = repo.run();

    expect(result.status).toBe(1);
    expect(result.out).toContain('not in the LLD: android.permission.CALL_PHONE');
    expect(repo.dist()).toEqual([]);
  });
});

describe('build-apk.sh half-made APK', () => {
  it('build-apk.sh when the copy to dist fails leaves no half-made APK there', () => {
    // A copy that writes part of the file and then fails, as on a full disk.
    const hook = repo.at('fail-cp.sh');
    writeFileSync(
      hook,
      'cp() { case "$2" in *dist/*) printf a >"$2"; return 1 ;; esac; command cp "$@"; }\n',
    );

    const result = repo.run({ BASH_ENV: hook });

    expect(result.status).not.toBe(0);
    expect(repo.dist().filter((file) => file.endsWith('.apk'))).toEqual([]);
  });

  it('build-apk.sh when the copy to dist fails keeps the older APK and no temporary file', () => {
    const name = 'daily-backlog-9.9.9.apk';
    const hook = repo.at('fail-cp.sh');
    writeFileSync(
      hook,
      'cp() { case "$2" in *dist/*) printf a >"$2"; return 1 ;; esac; command cp "$@"; }\n',
    );
    repo.put(`dist/${name}`, 'older');

    const result = repo.run({ BASH_ENV: hook });

    expect(result.status).not.toBe(0);
    expect(repo.dist()).toEqual([name]);
    expect(readFileSync(repo.at(`dist/${name}`), 'utf8')).toBe('older');
  });
});

describe('build-apk.sh pack count', () => {
  it('build-apk.sh when the packs cannot be counted leaves no APK in dist', () => {
    const hook = repo.at('fail-find.sh');
    writeFileSync(hook, 'find() { return 1; }\n');

    const result = repo.run({ BASH_ENV: hook });

    expect(result.status).not.toBe(0);
    expect(repo.calls().at(-1)).toContain('gradlew');
    expect(repo.dist()).toEqual([]);
  });
});

describe('build-apk.sh output', () => {
  it('build-apk.sh never shows signing values or the Gradle properties file', () => {
    const secret = ['made', 'up', 'value', String(process.pid)].join('-');
    const names = ['STORE_FILE', 'STORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD'];
    const signing = Object.fromEntries(
      names.map((name) => [`ORG_GRADLE_PROJECT_BACKLOG_${name}`, secret]),
    );
    repo.put('home dir/.gradle/gradle.properties', `BACKLOG_KEY_ALIAS=${secret}\n`);
    const env = { ...signing, GRADLE_USER_HOME: repo.at('home dir/.gradle') };

    const passed = repo.run(env);
    const failed = repo.run({ ...env, FAIL_AT: 'gradlew' });

    expect(passed.status).toBe(0);
    expect(failed.status).not.toBe(0);
    expect(passed.all + failed.all).not.toContain(secret);
  });
});
