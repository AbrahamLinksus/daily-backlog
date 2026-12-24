/**
 * @jest-environment node
 */
// Every bad sample is put together at run time, so this file passes the check itself.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../scripts/check-private.mjs');
const hex = 'ab12'.repeat(8);
const picture = `data:image/png;base64,${'A'.repeat(201)}`;
const sound = `data:audio/ogg;base64,${'A'.repeat(201)}`;
const raw = 'modules/backlog-native/android/src/main/res/raw';
// Made-up file headers followed by zeros; none of them is a real recording.
const header = (...parts: (string | number[])[]) =>
  Buffer.concat([...parts.map((p) => Buffer.from(p as string)), Buffer.alloc(16)]);
const wav = header('RIFF', [0, 0, 0, 0], 'WAVE');
const password = ['store', 'Password'].join('');
const envPassword = ['BACKLOG', 'STORE', 'PASSWORD'].join('_');

const AUDIO_NAMES = 'mp3 m4a aac ogg oga opus flac wav aif aiff wma amr mid midi'.split(' ');

const BAD: [string, string, string | Buffer, string][] = [
  ...AUDIO_NAMES.map((ext): [string, string, string, string] => [
    `.${ext} name`,
    `a.${ext}`,
    'x',
    'sound file',
  ]),
  ['other wav in the sound folder', `${raw}/crew_other.wav`, wav, 'sound file'],
  ['crew name in another folder', 'assets/crew_started.wav', wav, 'sound file'],
  ['disguised MP3 tag', 'a.txt', header('ID3', [4, 0]), 'sound file'],
  ['disguised MP3 frame', 'a.bin', header([0xff, 0xfb, 0x90, 0]), 'sound file'],
  ['disguised M4A', 'a.dat', header([0, 0, 0, 32], 'ftypM4A '), 'sound file'],
  ['disguised OGG', 'a.json', header('OggS'), 'sound file'],
  ['disguised WAV', 'docs/design/a.png', wav, 'sound file'],
  ['embedded sound', 'a.ts', sound, 'embedded picture or sound'],
  ['sound pack content', 'b.json', '{"states":{},"a":"data:audio/ogg"}', 'pack file'],
  ['pack folder', 'character-pack/a.txt', 'x', 'pack file'],
  ['pack name', 'made-up.pack.json', '{}', 'pack file'],
  ['pack content', 'a.json', '{"states":{},"a":"data:image/png"}', 'pack file'],
  ['embedded picture', 'a.ts', picture, 'embedded picture'],
  ['picture file', 'art/a.png', 'x', 'picture file'],
  ['Notion key', 'a.ts', ['ntn', 'a1'.repeat(12)].join('_'), 'Notion key'],
  ['old Notion key', 'a.md', ['secret', 'a1'.repeat(12)].join('_'), 'Notion key'],
  ['plain id', 'a.ts', hex, 'database or page ID'],
  ['UUID', 'a.ts', [8, 4, 4, 4, 12].map((n) => hex.slice(0, n)).join('-'), 'database or page ID'],
  ['skill', 'skill/backlog/SKILL.md', 'no placeholder', 'skill placeholder'],
  ['keystore name', 'release.jks', 'x', 'keystore or secret file'],
  ['env file', '.env', 'x', 'keystore or secret file'],
  ['gradle password', 'build.gradle', `${password} 'made-up'`, 'literal value'],
  ['property password', 'gradle.properties', `${envPassword}=made-up`, 'literal value'],
  ['app file', 'a.apk', 'x', 'app file'],
  ['Windows path', 'a.md', ['C:', 'Users', 'someone', 'x'].join('\\'), 'local user path'],
  ['Git Bash path', 'a.md', ['', 'c', 'Users', 'someone'].join('/'), 'local user path'],
  ['Linux path', 'a.md', ['', 'home', 'someone'].join('/'), 'local user path'],
  ['home folder', 'a.json', JSON.stringify(homedir()), 'local user path'],
];

const GOOD: [string, string, string | Buffer][] = [
  ...['nothing_done', 'started', 'over_halfway', 'nearly_there', 'all_done', 'given_up'].map(
    (state): [string, string, Buffer] => [`crew tone ${state}`, `${raw}/crew_${state}.wav`, wav],
  ),
  ['fake id', 'a.ts', '00000000-0000-4000-8000-000000000001'],
  ['lock file hash', 'package-lock.json', hex],
  ['long hash', 'a.md', 'ab12'.repeat(16)],
  ['fake key', 'a.ts', 'test-key'],
  ['env example', '.env.example', '# nothing'],
  ['profile variable', 'a.md', '%USERPROFILE%\\android-dev and ~/x'],
  ['password lookup', 'build.gradle', `${password} findProperty('${envPassword}')`],
  ['approved picture', 'docs/design/a.png', 'x'],
  ['skill', 'skill/backlog/SKILL.md', 'REPLACE_DURING_SETUP'],
];

let repo = '';

function git(...args: string[]) {
  const identity = ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid'];
  execFileSync('git', [...identity, '-c', 'core.hooksPath=none', ...args], { cwd: repo });
}

function put(path: string, content: string | Buffer) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

function check(...args: string[]) {
  const run = spawnSync('node', [SCRIPT, ...args], { cwd: repo, encoding: 'utf8' });
  return { status: run.status, output: run.stdout };
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'private-check-'));
  git('init', '--quiet');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe('check-private', () => {
  it.each(BAD)('check-private %s fails', (_case, path, content, rule) => {
    put(path, content);

    const result = check();

    expect(result.status).toBe(1);
    expect(result.output).toContain(rule);
    const shown = typeof content === 'string' && content.length > 8 ? content : '\0';
    expect(result.output).not.toContain(shown);
  });

  it.each(GOOD)('check-private %s passes', (_case, path, content) => {
    put(path, content);

    expect(check().status).toBe(0);
  });

  it('check-private --history when a bad file was deleted fails', () => {
    put('release.keystore', 'x');
    git('add', '-A');
    git('commit', '--quiet', '-m', 'add');
    git('rm', '--quiet', 'release.keystore');
    git('commit', '--quiet', '-m', 'remove');

    expect(check().status).toBe(0);
    expect(check('--history').status).toBe(1);
  });
});
