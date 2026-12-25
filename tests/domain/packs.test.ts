import { describe, expect, it } from '@jest/globals';

import {
  artOf,
  filesOf,
  freeName,
  packFileBytes,
  packFileName,
  PACK_NAME_LIMIT,
  soundOf,
  type Pack,
} from '../../src/domain/packs';

const HASH = 'a'.repeat(64);
const picture = {
  file: 'packs/p/started.gif',
  stillFile: 'packs/p/started_still.webp',
  mirror: true,
  width: 10,
  height: 20,
  animated: true,
};
const sound = {
  file: `packs/p/sounds/${HASH}.wav`,
  hash: HASH,
  type: 'wav' as const,
  bytes: 1,
  durationMs: 1,
};
const pack: Pack = {
  id: 'p',
  name: 'Blue squares',
  origin: 'included',
  pictures: { started: picture },
  sounds: { started: sound },
};
const there = (path: string) => `file:///app/${path}`;
const gone = () => null;

describe('artOf', () => {
  it('artOf a stored picture gives its addresses and flags', () => {
    expect(artOf(pack, 'started', there)).toEqual({
      kind: 'file',
      uri: there(picture.file),
      stillUri: there(picture.stillFile),
      mirror: true,
      width: 10,
      height: 20,
      animated: true,
    });
  });

  it.each([
    ['no pack', undefined, 'started', there],
    ['no picture for the state', pack, 'all_done', there],
    ['a missing file', pack, 'started', gone],
    ['a missing still', pack, 'started', (p: string) => (p.endsWith('gif') ? p : null)],
  ] as const)('artOf %s gives The Crew', (_case, of, state, locate) => {
    expect(artOf(of, state, locate)).toEqual({ kind: 'crew', name: state });
  });
});

describe('soundOf', () => {
  it('soundOf The Crew gives its tone for the state', () => {
    expect(soundOf('crew', undefined, 'all_done', gone)).toEqual({
      kind: 'crew',
      name: 'all_done',
    });
  });

  it('soundOf a stored sound gives its path and hash', () => {
    expect(soundOf('p', pack, 'started', there)).toEqual({
      kind: 'file',
      path: sound.file,
      hash: HASH,
    });
  });

  it.each([
    ['no pack', undefined, 'started', there],
    ['no sound for the state', pack, 'all_done', there],
    ['a missing file', pack, 'started', gone],
  ] as const)('soundOf %s gives the default', (_case, of, state, locate) => {
    expect(soundOf('p', of, state, locate)).toBeNull();
  });
});

it('filesOf a pack names every picture and sound file', () => {
  expect(filesOf(pack)).toEqual([picture.file, picture.stillFile, sound.file]);
});

describe('freeName', () => {
  it('freeName a free name keeps it', () => {
    expect(freeName('My pack', ['Other'])).toBe('My pack');
  });

  it('freeName a taken name counts up', () => {
    expect(freeName('My pack', ['My pack', 'My pack 2'])).toBe('My pack 3');
  });

  it('freeName a long taken name stays within 30 characters', () => {
    const long = 'x'.repeat(30);
    expect(freeName(long, [long])).toBe(`${'x'.repeat(28)} 2`);
  });
});

describe('packFileBytes', () => {
  const size = () => 3;

  it('packFileBytes is at least the size of the file the pack would be', () => {
    const data = (type: string) => `data:${type};base64,AAAA`;
    const file = JSON.stringify({
      format: 1,
      name: 'Blue squares',
      states: { started: { image: data('image/gif'), mirror: false, sound: data('audio/wav') } },
    });

    const counted = packFileBytes(pack, size);

    expect(counted).toBeGreaterThanOrEqual(file.length);
    expect(counted).toBeLessThan(file.length + 6 * PACK_NAME_LIMIT + 100);
  });

  it('packFileBytes counts any name as the longest, so a rename cannot fill the pack', () => {
    const named = (name: string) => packFileBytes({ ...pack, name }, size);

    expect(named('a')).toBe(named('"'.repeat(PACK_NAME_LIMIT)));
    const bare = JSON.stringify({ format: 1, name: '', states: {} }).length;
    const empty = packFileBytes({ ...pack, pictures: {}, sounds: {} }, size);
    expect(empty).toBe(bare + 6 * PACK_NAME_LIMIT);
  });

  it('packFileBytes counts a picture once and not its still frame', () => {
    const big = packFileBytes(pack, (path) => (path === picture.file ? 3_000 : 3));

    expect(big - packFileBytes(pack, size)).toBe(3_996);
  });
});

it.each([
  ['Blue squares', 'blue-squares.pack.json'],
  [' a/b: c?. ', 'a-b-c.pack.json'],
  ['???', 'pack.pack.json'],
])('packFileName of %s is %s', (name, file) => {
  expect(packFileName(name)).toBe(file);
});
