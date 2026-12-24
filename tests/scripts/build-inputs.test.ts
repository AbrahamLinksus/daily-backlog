/**
 * @jest-environment node
 */
// Packs, permissions and the signing block. Packs are made up from a few bytes.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ALLOWED, dump, full, ROOT } from './build-repo';

const { includePacks } = jest.requireActual<{
  includePacks: (root: string, android: string, print: (line: string) => void) => number;
}>('../../plugins/withIncludedPacks');

const ASSETS = 'android/app/src/main/assets/included-packs';
const picture = `data:image/png;base64,${'A'.repeat(8)}`;
const good = JSON.stringify({ format: 1, name: 'Shapes', states: { started: { image: picture } } });
const ofSize = (bytes: number) => good + ' '.repeat(bytes - good.length);

let dir = '';
const pack = (name: string, content: string) =>
  writeFileSync(join(dir, 'character-pack', name), content);
const include = () => includePacks(dir, join(dir, 'android'), () => undefined);
const copied = () => readdirSync(join(dir, ASSETS));
const makeFolder = () => {
  dir = mkdtempSync(join(tmpdir(), 'packs with spaces '));
  mkdirSync(join(dir, 'character-pack'));
};
const removeFolder = () => rmSync(dir, { recursive: true, force: true });

describe('withIncludedPacks edges', () => {
  beforeEach(makeFolder);
  afterEach(removeFolder);

  it.each(['my shapes (copy).pack.json', 'UPPER.PACK.JSON', 'formes é & #1.pack.json'])(
    'includePacks with a file named %s copies it',
    (name) => {
      pack(name, good);

      expect(include()).toBe(1);
      expect(copied()).toEqual([name]);
    },
  );

  it.each([
    ['empty', ''],
    ['cut off', good.slice(0, 40)],
    ['a list', '[]'],
    ['null', 'null'],
    ['over 40 MB', ofSize(40_000_001)],
  ])('includePacks when a pack is %s stops, names it and copies nothing', (_case, content) => {
    pack('a-good.pack.json', good);
    pack('z bad.pack.json', content);

    expect(include).toThrow('character-pack/z bad.pack.json is not a character pack');
    expect(copied()).toEqual([]);
  });
});

describe('withIncludedPacks limits', () => {
  beforeEach(makeFolder);
  afterEach(removeFolder);

  it('includePacks with a pack of exactly 40 MB copies it', () => {
    pack('big.pack.json', ofSize(40_000_000));

    expect(include()).toBe(1);
  });

  it('includePacks when a file is broken does not quote its content', () => {
    pack('a.pack.json', 'private-words');

    expect(include).toThrow(/^(?!.*private-words).*a\.pack\.json/);
  });
});

const check = (input: string) =>
  spawnSync('node', [join(ROOT, 'scripts/check-permissions.mjs')], { input, encoding: 'utf8' });
const lld = readFileSync(join(ROOT, 'docs/LLD.md'), 'utf8');
const names = (text: string) => [...text.matchAll(/`([A-Z_]{4,})`/g)].map(([, name]) => name ?? '');
const line = (pattern: RegExp) => pattern.exec(lld)?.[0] ?? '';
// SYSTEM_ALERT_WINDOW is D-27; the two biometric ones are D-28.
const BLOCKED = [
  ...names(line(/Blocked permissions:.*/)),
  'SYSTEM_ALERT_WINDOW',
  'USE_BIOMETRIC',
  'USE_FINGERPRINT',
];

describe('check-permissions against the LLD', () => {
  it('check-permissions with the LLD 13.2 list and the D-28 additions passes', () => {
    const listed = names(line(/\*\*Manifest:\*\*[^.]*\./)).map((name) =>
      name === 'SCHEDULE_EXACT_ALARM' ? `${name}' maxSdkVersion='32` : name,
    );

    expect(listed).toHaveLength(7);
    expect(check(dump([...listed, ...ALLOWED.slice(7)])).status).toBe(0);
  });

  it('app.config.ts blocks every blocked permission', () => {
    const config = jest.requireActual<{ default: { android: { blockedPermissions: string[] } } }>(
      '../../app.config',
    );

    expect(config.default.android.blockedPermissions).toEqual(BLOCKED.map(full));
  });

  it.each(BLOCKED)('check-permissions with blocked %s names it', (name) => {
    const result = check(dump([...ALLOWED, name]));

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`blocked but present: android.permission.${name}`);
    expect(result.stdout).toContain('permissions: 1 differences');
  });

  it.each(ALLOWED.map((name) => [name.split("'")[0], name]))(
    'check-permissions without %s names it',
    (short, name) => {
      const result = check(dump(ALLOWED.filter((other) => other !== name)));

      expect(result.status).toBe(1);
      expect(result.stdout).toContain(`missing from the APK: ${full(short ?? '')}`);
    },
  );
});

describe('check-permissions input', () => {
  it('check-permissions with no input fails', () => {
    expect(check('').status).toBe(1);
  });

  it('check-permissions with Windows line ends and a declared permission passes', () => {
    const declared = `package: app.dailybacklog\npermission: ${ALLOWED.at(-1)}\n`;

    expect(check((declared + dump(ALLOWED)).replace(/\n/g, '\r\n')).status).toBe(0);
  });

  it.each([
    ['has no limit', "SCHEDULE_EXACT_ALARM' maxSdkVersion='32", 'SCHEDULE_EXACT_ALARM'],
    ['has a higher limit', "maxSdkVersion='32", "maxSdkVersion='33"],
    ['is limited but should not be', 'VIBRATE', "VIBRATE' maxSdkVersion='30"],
  ])('check-permissions when a permission %s reports the limit', (_case, from, to) => {
    const result = check(dump(ALLOWED).replace(from, to));

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('wrong limit');
  });

  it('check-permissions with an extra sdk-23 permission names it', () => {
    const extra = "uses-permission-sdk-23: name='android.permission.CALL_PHONE'\n";

    expect(check(dump(ALLOWED) + extra).stdout).toContain('android.permission.CALL_PHONE');
  });
});

type Gradle = { modResults: { contents: string } };

describe('withReleaseSigning', () => {
  const apply = (contents: string) => {
    jest.doMock('expo/config-plugins', () => ({
      withAppBuildGradle: (config: Gradle, change: (gradle: Gradle) => Gradle) => change(config),
    }));
    const plugin = jest.requireActual<(config: Gradle) => Gradle>(
      '../../plugins/withReleaseSigning',
    );
    return plugin({ modResults: { contents } }).modResults.contents;
  };

  it('withReleaseSigning signs release with its own config and never the debug key', () => {
    const block = apply('');

    expect(block).toContain('signingConfig signingConfigs.release');
    expect(block).not.toMatch(/signingConfigs\.debug|debug\.keystore/);
    expect(block).toContain("throw new GradleException('Release signing values are missing: '");
  });

  it('withReleaseSigning applied twice adds the block once', () => {
    const once = apply('android {}');

    expect(apply(once)).toBe(once);
  });
});

describe('build scripts', () => {
  it('no script, plugin or package command names a Gradle properties file', () => {
    const files = ['scripts', 'plugins'].flatMap((folder) =>
      readdirSync(join(ROOT, folder)).map((name) => `${folder}/${name}`),
    );

    for (const file of [...files, 'package.json']) {
      expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(/gradle\.properties|\.gradle\//i);
    }
  });
});
