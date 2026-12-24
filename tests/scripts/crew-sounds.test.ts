/**
 * @jest-environment node
 */
// The committed tones themselves, held against the table of LLD section 8.7.
import { describe, expect, it } from '@jest/globals';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO = resolve(__dirname, '../..');
const RAW = 'modules/backlog-native/android/src/main/res/raw';
const RATE = 22_050;

/** One sounding stretch: start and length in seconds, start and end pitch in Hz. */
type Played = [start: number, length: number, from: number, to: number];

const TABLE: Record<string, Played[]> = {
  nothing_done: [[0, 0.7, 196, 196]],
  started: [
    [0, 0.12, 233, 233],
    [0.28, 0.12, 233, 233],
  ],
  over_halfway: [
    [0, 0.25, 294, 294],
    [0.25, 0.25, 262, 262],
  ],
  nearly_there: [
    [0, 0.15, 311, 311],
    [0.15, 0.15, 349, 349],
    [0.3, 0.15, 311, 311],
  ],
  all_done: [
    [0, 0.9, 262, 262],
    [0, 0.9, 392, 392],
  ],
  given_up: [[0, 0.9, 220, 165]],
};
const STATES = Object.keys(TABLE);

const wavOf = (state: string) => readFileSync(join(REPO, RAW, `crew_${state}.wav`));

function levelsOf(state: string): number[] {
  const data = wavOf(state).subarray(44);
  return Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2));
}

/** Strength of one pitch in a stretch of samples, with a Hann window. */
function strength(levels: number[], hz: number): number {
  let re = 0;
  let im = 0;
  levels.forEach((level, i) => {
    const value = level * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / levels.length));
    re += value * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += value * Math.sin((2 * Math.PI * hz * i) / RATE);
  });
  return Math.hypot(re, im);
}

/** The pitches from 100 to 1000 Hz at least 0.3 times as strong as the strongest. */
function pitches(levels: number[]): number[] {
  const scan = Array.from({ length: 901 }, (_, i) => strength(levels, 100 + i));
  const floor = 0.3 * Math.max(...scan);
  return scan.flatMap((value, i) =>
    value > floor && value > (scan[i - 1] ?? 0) && value >= (scan[i + 1] ?? 0) ? [100 + i] : [],
  );
}

const cut = (levels: number[], start: number, length: number) =>
  levels.slice(Math.round(start * RATE), Math.round((start + length) * RATE));

describe('the notes of The Crew', () => {
  it('crew-sounds.json for each state holds only the notes of the table', () => {
    const text = readFileSync(join(REPO, 'assets/crew/crew-sounds.json'), 'utf8');
    const notes = JSON.parse(text) as Record<string, Record<string, number>[]>;

    const played = Object.fromEntries(
      Object.entries(notes).map(([state, list]) => [
        state,
        list.map((n) => [n['start'], n['length'], n['from'], n['to']]),
      ]),
    );

    expect(played).toEqual(TABLE);
  });
});

describe('the sound of The Crew', () => {
  // The slide has no steady pitch, so it is measured in three short stretches below.
  it.each(STATES.filter((s) => s !== 'given_up'))(
    'crew_%s.wav when measured sounds the pitches of the table',
    (state) => {
      const levels = levelsOf(state);
      const notes = TABLE[state] ?? [];

      for (const [start, length] of notes) {
        const together = notes.filter((n) => n[0] === start).map((n) => n[2]);
        const heard = pitches(cut(levels, start, length));

        expect(heard).toHaveLength(together.length);
        heard.forEach((hz, i) => expect(Math.abs(hz - (together[i] ?? 0))).toBeLessThanOrEqual(2));
      }
    },
  );

  it.each([
    [0, 215.4],
    [0.375, 192.5],
    [0.75, 169.6],
  ])('crew_given_up.wav from %s s slides downwards through %s Hz', (start, expected) => {
    const heard = pitches(cut(levelsOf('given_up'), start, 0.15));

    expect(heard).toHaveLength(1);
    expect(Math.abs((heard[0] ?? 0) - expected)).toBeLessThanOrEqual(3);
  });

  it('crew_started.wav between its two notes is silent', () => {
    const gap = cut(levelsOf('started'), 0.12, 0.16);

    expect(gap.every((level) => level === 0)).toBe(true);
  });
});

describe('the committed tone files', () => {
  it.each(STATES)('crew_%s.wav is mono 16 bit 22,050 Hz PCM of at most 60 KB', (state) => {
    const wav = wavOf(state);

    expect(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 16)).toBe('RIFFWAVEfmt ');
    expect([20, 22, 34].map((at) => wav.readUInt16LE(at))).toEqual([1, 1, 16]);
    expect(wav.readUInt32LE(24)).toBe(RATE);
    expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
    expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
    expect(wav.length).toBeLessThanOrEqual(60_000);
  });

  it.each(STATES)('crew_%s.wav lasts as its notes do, peaks at half and has no click', (state) => {
    const levels = levelsOf(state);
    const seconds = Math.max(...(TABLE[state] ?? []).map(([start, length]) => start + length));

    expect(levels.length).toBe(Math.round(seconds * RATE));
    expect(Math.max(...levels.map(Math.abs))).toBe(16_384);
    expect([levels[0], levels.at(-1)]).toEqual([0, 0]);
    // The first and last millisecond stay quiet, so neither end jumps.
    expect(Math.max(...levels.slice(0, 22).map(Math.abs))).toBeLessThan(2_000);
    expect(Math.max(...levels.slice(-22).map(Math.abs))).toBeLessThan(500);
  });
});

describe('the committed tone set', () => {
  it('build-crew-sounds --check on the committed files passes', () => {
    const run = spawnSync('node', ['scripts/build-crew-sounds.mjs', '--check'], {
      cwd: REPO,
      encoding: 'utf8',
    });

    expect(run.stdout).toContain('6 files, 0 problems');
    expect(run.status).toBe(0);
  });

  it('the repo holds no audio file but the six tones', () => {
    const files = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], {
      cwd: REPO,
      encoding: 'utf8',
    });

    const audio = files
      .split('\0')
      .filter((path) => /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|aiff?|wma|amr|midi?)$/i.test(path));

    expect(audio.sort()).toEqual(STATES.map((state) => `${RAW}/crew_${state}.wav`).sort());
  });
});

// Only the file is checked here; that the release build obeys it is proven in T-15.
describe('the keep rule', () => {
  const xml = readFileSync(join(REPO, RAW, 'backlog_keep.xml'), 'utf8');

  it('backlog_keep.xml is one empty resources element with the tools namespace', () => {
    const body = xml.replace(/<\?xml[^>]*\?>/, '').replace(/<!--(?:(?!--)[\s\S])*-->/g, '');

    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(body.trim()).toMatch(
      /^<resources\s+xmlns:tools="http:\/\/schemas\.android\.com\/tools"\s+tools:keep="[^"<>&]*"\s*\/>$/,
    );
  });

  it('backlog_keep.xml with its tools:keep pattern names all six tones', () => {
    const rules = (/tools:keep="([^"]*)"/.exec(xml)?.[1] ?? '').split(',');
    const patterns = rules.map((r) => new RegExp(`^${r.trim().replaceAll('*', '.*')}$`));
    const tones = readdirSync(join(REPO, RAW)).filter((name) => name.endsWith('.wav'));

    expect(tones).toHaveLength(6);
    for (const tone of tones) {
      const resource = `@raw/${tone.replace('.wav', '')}`;
      expect(patterns.some((p) => p.test(resource))).toBe(true);
    }
  });
});
