/**
 * @jest-environment node
 */
// Made-up test notes in a temporary folder; no audio file is left in the repo.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../scripts/build-crew-sounds.mjs');
const RAW = 'modules/backlog-native/android/src/main/res/raw';
const STATES = 'nothing_done started over_halfway nearly_there all_done given_up'.split(' ');
const NOTE = { start: 0, length: 0.5, from: 400, to: 400, wave: 'sine', loudness: 1, fade: 0.1 };
const NOTES = Object.fromEntries(STATES.map((state) => [state, [NOTE]]));

let root = '';

function putNotes(notes: unknown) {
  writeFileSync(join(root, 'assets/crew/crew-sounds.json'), JSON.stringify(notes));
}

function run(...args: string[]) {
  const result = spawnSync('node', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

const tone = (state: string) => readFileSync(join(root, RAW, `crew_${state}.wav`));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'crew-sounds-'));
  mkdirSync(join(root, 'assets/crew'), { recursive: true });
  putNotes(NOTES);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('build-crew-sounds output', () => {
  it('build-crew-sounds from test notes writes six WAV files in the required format', () => {
    const mixed = [
      { ...NOTE, to: 300, wave: 'triangle', length: 1.2 },
      { ...NOTE, start: 0.2, from: 500, loudness: 0.5 },
    ];
    putNotes({ ...NOTES, all_done: mixed });

    expect(run().status).toBe(0);

    expect(readdirSync(join(root, RAW)).sort()).toEqual(STATES.map((s) => `crew_${s}.wav`).sort());
    for (const state of STATES) {
      const wav = tone(state);
      const data = wav.subarray(44);
      const levels = Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2));
      expect(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 16)).toBe('RIFFWAVEfmt ');
      expect([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt16LE(34)]).toEqual([
        1, 1, 16,
      ]);
      expect(wav.readUInt32LE(24)).toBe(22_050);
      expect(wav.readUInt32LE(40)).toBe(data.length);
      expect(wav.length).toBeLessThanOrEqual(60_000);
      expect(levels.length / 22_050).toBeGreaterThanOrEqual(0.4);
      expect(levels.length / 22_050).toBeLessThanOrEqual(1.2);
      expect(Math.max(...levels.map(Math.abs))).toBe(16_384);
      expect([levels[0], levels.at(-1)]).toEqual([0, 0]);
    }
  });

  it('build-crew-sounds run twice on the same notes gives the same bytes', () => {
    run();
    const first = STATES.map(tone);
    run();

    expect(STATES.map(tone)).toEqual(first);
    expect(run('--check').status).toBe(0);
  });
});

describe('build-crew-sounds --check', () => {
  it('build-crew-sounds --check when a file has changed fails', () => {
    run();
    appendFileSync(join(root, RAW, 'crew_started.wav'), 'x');

    const result = run('--check');

    expect(result.status).toBe(1);
    expect(result.output).toContain('crew_started.wav differs');
  });

  it.each(['crew_other.wav', 'spare.wav', 'crew_started.ogg'])(
    'build-crew-sounds --check with the extra file %s fails',
    (name) => {
      run();
      writeFileSync(join(root, RAW, name), 'x');

      const result = run('--check');

      expect(result.status).toBe(1);
      expect(result.output).toContain(`${name} is an extra file`);
    },
  );

  it('build-crew-sounds --check with another resource in the folder passes', () => {
    run();
    writeFileSync(join(root, RAW, 'keep.xml'), '<resources />');

    expect(run('--check').status).toBe(0);
  });

  it('build-crew-sounds --check without the files fails and writes nothing', () => {
    const result = run('--check');

    expect(result.status).toBe(1);
    expect(result.output).toContain('is missing');
    expect(() => readdirSync(join(root, RAW))).toThrow();
  });
});

describe('build-crew-sounds notes', () => {
  it.each([
    ['a missing state', { started: [NOTE] }],
    ['an unknown state', { ...NOTES, other: [NOTE] }],
    ['an unknown field', { ...NOTES, started: [{ ...NOTE, extra: 1 }] }],
    ['an unknown wave', { ...NOTES, started: [{ ...NOTE, wave: 'square' }] }],
    ['a tone that is too short', { ...NOTES, started: [{ ...NOTE, length: 0.3 }] }],
    ['a tone that is too long', { ...NOTES, started: [{ ...NOTE, length: 1.3 }] }],
    ['a fade longer than the note', { ...NOTES, started: [{ ...NOTE, fade: 0.5 }] }],
    ['no loudness', { ...NOTES, started: [{ ...NOTE, loudness: 0 }] }],
  ])('build-crew-sounds with %s fails', (_case, notes) => {
    putNotes(notes);

    const result = run();

    expect(result.status).toBe(1);
    expect(result.output).toContain('crew tones: ');
  });
});
