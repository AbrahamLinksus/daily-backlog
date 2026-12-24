/**
 * @jest-environment node
 */
// Gaps: limits, note timing and pitch, bad input, --check states and check.sh wiring.
// Made-up notes in a temporary folder; no audio file is left in the repo.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = resolve(__dirname, '../..');
const SCRIPT = join(REPO, 'scripts/build-crew-sounds.mjs');
const SOURCE = 'assets/crew/crew-sounds.json';
const RAW = 'modules/backlog-native/android/src/main/res/raw';
const STATES = 'nothing_done started over_halfway nearly_there all_done given_up'.split(' ');
const NOTE = { start: 0, length: 0.5, from: 400, to: 400, wave: 'sine', loudness: 1, fade: 0.1 };
const NOTES = Object.fromEntries(STATES.map((state) => [state, [NOTE]]));
const RATE = 22_050;

let root = '';

const putText = (text: string) => writeFileSync(join(root, SOURCE), text);
const putNotes = (notes: unknown) => putText(JSON.stringify(notes));
/** All six states valid except "started", which gets these notes. */
const putStarted = (...notes: unknown[]) => putNotes({ ...NOTES, started: notes });
const rawFile = (name: string) => join(root, RAW, name);
const started = () => rawFile('crew_started.wav');

function run(...args: string[]) {
  const result = spawnSync('node', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

function levels(): number[] {
  const data = readFileSync(started()).subarray(44);
  return Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2));
}

const peak = (values: number[]) => Math.max(...values.map(Math.abs));

/** Rising zero crossings, so a steady tone of f Hz gives about f per second. */
const cycles = (values: number[]) =>
  values.filter((value, i) => i > 0 && (values[i - 1] ?? 0) < 0 && value >= 0).length;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'crew-sounds-'));
  mkdirSync(join(root, 'assets/crew'), { recursive: true });
  putNotes(NOTES);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('build-crew-sounds limits', () => {
  it.each([0.4, 1.2])('build-crew-sounds with a tone of exactly %s s writes it', (seconds) => {
    putStarted({ ...NOTE, length: seconds });

    expect(run().status).toBe(0);

    expect(levels()).toHaveLength(Math.round(seconds * RATE));
    expect(readFileSync(started()).length).toBeLessThanOrEqual(60_000);
  });

  it('build-crew-sounds with a late note ending past 1.2 s fails', () => {
    putStarted(NOTE, { ...NOTE, start: 0.8 });

    const result = run();

    expect(result.status).toBe(1);
    expect(result.output).toContain('started: the tone must last');
  });

  it('build-crew-sounds with a fade shorter than one sample keeps the peak', () => {
    putStarted({ ...NOTE, fade: 0.00001 });

    const result = run();

    // Either the note is refused, or the file it writes has the fixed peak.
    expect(result.status === 0 ? peak(levels()) : 16_384).toBe(16_384);
  });
});

describe('build-crew-sounds sound', () => {
  it('build-crew-sounds with a steady pitch writes that frequency', () => {
    run();

    expect(cycles(levels())).toBeGreaterThanOrEqual(198);
    expect(cycles(levels())).toBeLessThanOrEqual(200);
  });

  it('build-crew-sounds with a pitch slide writes the average frequency', () => {
    putStarted({ ...NOTE, length: 1, from: 200, to: 400 });

    run();

    expect(cycles(levels())).toBeGreaterThanOrEqual(298);
    expect(cycles(levels())).toBeLessThanOrEqual(301);
  });

  it('build-crew-sounds with a later start keeps silence before the note', () => {
    putStarted({ ...NOTE, start: 0.3 });

    run();

    expect(levels()).toHaveLength(Math.round(0.8 * RATE));
    expect(peak(levels().slice(0, Math.round(0.3 * RATE)))).toBe(0);
  });

  it('build-crew-sounds with notes of different loudness keeps their ratio', () => {
    putStarted({ ...NOTE, length: 0.3 }, { ...NOTE, start: 0.3, length: 0.3, loudness: 0.5 });

    run();

    const half = Math.round(0.3 * RATE);
    expect(peak(levels().slice(0, half))).toBe(16_384);
    expect(peak(levels().slice(half))).toBeGreaterThan(8_100);
    expect(peak(levels().slice(half))).toBeLessThan(8_300);
  });
});

describe('build-crew-sounds bad input', () => {
  it.each([
    ['a negative start', { start: -0.1 }, 'start'],
    ['no length', { length: 0 }, 'length'],
    ['a pitch of zero', { from: 0 }, 'from'],
    ['a pitch at half the sample rate', { to: RATE / 2 }, 'to'],
    ['a loudness above one', { loudness: 1.1 }, 'loudness'],
    ['no fade out', { fade: 0 }, 'fade'],
    ['a number given as text', { from: '400' }, 'from'],
  ])('build-crew-sounds with %s names the field', (_case, change, field) => {
    putStarted({ ...NOTE, ...change });

    const result = run();

    expect(result.status).toBe(1);
    expect(result.output).toContain(`started note 1: bad "${field}"`);
  });
});

describe('build-crew-sounds unusable input', () => {
  it.each([
    ['text that is not JSON', '{', 'is not valid JSON'],
    ['a list instead of states', '[]', 'one list of notes per state'],
    ['null', 'null', 'one list of notes per state'],
    ['an empty list of notes', JSON.stringify({ ...NOTES, started: [] }), 'needs a list'],
    ['a note that is null', JSON.stringify({ ...NOTES, started: [null] }), 'must be an object'],
  ])('build-crew-sounds with %s fails and writes nothing', (_case, text, message) => {
    putText(text);

    const result = run();

    expect(result.status).toBe(1);
    expect(result.output).toContain(message);
    expect(existsSync(join(root, RAW))).toBe(false);
  });

  it('build-crew-sounds with an unknown argument fails and writes nothing', () => {
    const result = run('--chek');

    expect(result.status).toBe(1);
    expect(result.output).toContain('usage:');
    expect(existsSync(join(root, RAW))).toBe(false);
  });
});

describe('build-crew-sounds --check states', () => {
  it('build-crew-sounds --check with one missing file names it and leaves it missing', () => {
    run();
    unlinkSync(started());

    const result = run('--check');

    expect(result.status).toBe(1);
    expect(result.output).toContain('crew_started.wav is missing');
    expect(result.output).toContain('1 problems');
    expect(existsSync(started())).toBe(false);
  });

  it('build-crew-sounds --check after the notes change fails for that tone only', () => {
    run();
    const before = readFileSync(started());
    putStarted({ ...NOTE, from: 401 });

    const result = run('--check');

    expect(result.status).toBe(1);
    expect(result.output).toContain('crew_started.wav differs');
    expect(result.output).toContain('1 problems');
    expect(readFileSync(started())).toEqual(before);
  });
});

describe('build-crew-sounds --check without its source', () => {
  it('build-crew-sounds --check without the notes file fails', () => {
    run();
    unlinkSync(join(root, SOURCE));

    const result = run('--check');

    expect(result.status).toBe(1);
    expect(result.output).toContain('does not exist');
  });
});

/** Runs a copy of check.sh in the temporary folder. Only the tone step is real. */
function runCheckSh() {
  mkdirSync(join(root, 'scripts'), { recursive: true });
  for (const name of ['check.sh', 'build-crew-sounds.mjs']) {
    copyFileSync(join(REPO, 'scripts', name), join(root, 'scripts', name));
  }
  writeFileSync(
    join(root, 'stubs.sh'),
    'npx() { :; }\nnode() { case "$1" in *crew-sounds.mjs) command node "$@" ;; esac; }\n',
  );
  const env = { ...process.env, BASH_ENV: join(root, 'stubs.sh').replaceAll('\\', '/') };
  const result = spawnSync('bash', ['scripts/check.sh'], { cwd: root, env, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

describe('check.sh generated tones step', () => {
  it('check.sh with current tones passes the step', () => {
    run();

    const result = runCheckSh();

    expect(result.output).toContain('PASS generated tones');
    expect(result.status).toBe(0);
  });

  it('check.sh with a changed tone fails', () => {
    run();
    appendFileSync(started(), 'x');

    const result = runCheckSh();

    expect(result.output).toContain('FAIL generated tones');
    expect(result.status).toBe(1);
  });

  it('check.sh with a tone file but no notes file fails', () => {
    run();
    unlinkSync(join(root, SOURCE));

    const result = runCheckSh();

    expect(result.output).toContain('FAIL generated tones');
    expect(result.status).toBe(1);
  });

  it('check.sh with no notes and no tones skips the step', () => {
    unlinkSync(join(root, SOURCE));

    const result = runCheckSh();

    expect(result.output).toContain('SKIPPED generated tones');
    expect(result.status).toBe(0);
  });
});
