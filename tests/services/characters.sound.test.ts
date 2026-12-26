import { describe, expect, it } from '@jest/globals';

import { SoundRejectedError } from '../../src/domain/errors';
import { PACK_BYTES_LIMIT } from '../../src/domain/packs';
import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();

const withSound = async () => {
  const app = await setup().made();
  await app.characters.setSound(app.id, 'started', 'a');
  return app;
};

describe('setSound', () => {
  it('setSound adds the sound and publishes it', async () => {
    const app = await setup().made();
    const before = setup().published;

    await app.characters.setSound(app.id, 'started', 'a');

    expect(app.characters.soundFor(app.id, 'started')).toMatchObject({ hash: 'a'.repeat(64) });
    expect(setup().published).toBe(before + 1);
  });

  it('setSound again replaces it and removes the old file after the publish', async () => {
    const app = await withSound();
    const [old] = app.onDisk();
    let atPublish: string[] = [];
    setup().onPublish = () => void (atPublish = app.onDisk());

    await app.characters.setSound(app.id, 'started', 'c');

    expect(atPublish).toContain(old);
    expect(app.onDisk()).toEqual([(await app.pack()).sounds.started?.file]);
  });

  it.each(['not_audio', 'too_large', 'too_long'] as const)(
    'setSound refused as %s keeps the old sound',
    async (problem) => {
      const app = await withSound();
      const before = app.onDisk();
      setup().sounds.problem = problem;

      const change = app.characters.setSound(app.id, 'started', 'c');

      await expect(change).rejects.toMatchObject({ name: 'SoundRejectedError', problem });
      expect(app.onDisk()).toEqual(before);
      expect((await app.pack()).sounds.started?.hash).toBe('a'.repeat(64));
    },
  );
});

describe('setSound when the pack or the store is in the way', () => {
  it('setSound that fills the pack is pack_full and deletes the new file', async () => {
    const app = await withSound();
    const before = app.onDisk();
    setup().sounds.bytes = PACK_BYTES_LIMIT;

    const change = app.characters.setSound(app.id, 'started', 'c');

    await expect(change).rejects.toThrow(new SoundRejectedError('pack_full'));
    expect(app.onDisk()).toEqual(before);
  });

  it('setSound counts a sound once for each state that uses it', async () => {
    const app = await setup().made();
    setup().sounds.bytes = PACK_BYTES_LIMIT / 2;
    await app.characters.setSound(app.id, 'started', 'a');

    const change = app.characters.setSound(app.id, 'all_done', 'a');

    await expect(change).rejects.toThrow(SoundRejectedError);
    expect(app.onDisk()).toHaveLength(1);
  });
});

describe('setSound twice, and a failed save', () => {
  it('setSound of two states at once keeps both', async () => {
    const app = await setup().made();

    await Promise.all([
      app.characters.setSound(app.id, 'started', 'a'),
      app.characters.setSound(app.id, 'all_done', 'c'),
    ]);

    expect(Object.keys((await app.pack()).sounds).sort()).toEqual(['all_done', 'started']);
    expect(app.onDisk()).toHaveLength(2);
  });

  it('setSound whose row cannot be saved keeps the old sound and removes the new file', async () => {
    const app = await withSound();
    const before = app.onDisk();
    const real = app.packs.mutate.bind(app.packs);
    let fail = true;
    app.packs.mutate = (work) => {
      if (!fail) return real(work);
      fail = false;
      return Promise.reject(new Error('busy'));
    };
    // The first transaction after the file is stored is the row change.
    fail = false;
    setup().sounds.afterFile = () => void (fail = true);

    await expect(app.characters.setSound(app.id, 'started', 'c')).rejects.toThrow('busy');

    expect(app.onDisk()).toEqual(before);
    expect((await app.pack()).sounds.started?.hash).toBe('a'.repeat(64));
  });
});

describe('removeSound, playSound and stopSound', () => {
  it('removeSound removes the row, publishes, then the file', async () => {
    const app = await withSound();
    const before = setup().published;

    await app.characters.removeSound(app.id, 'started');

    expect((await app.pack()).sounds).toEqual({});
    expect(app.onDisk()).toEqual([]);
    expect(setup().published).toBe(before + 1);
  });

  it('removeSound keeps a file another state uses', async () => {
    const app = await withSound();
    await app.characters.setSound(app.id, 'all_done', 'a');

    await app.characters.removeSound(app.id, 'started');

    expect(app.onDisk()).toHaveLength(1);
  });

  it('playSound plays the stored sound, and The Crew its tone', async () => {
    const app = await withSound();

    await app.characters.playSound(app.id, 'started');
    await app.characters.playSound('crew', 'all_done');
    await app.characters.playSound(app.id, 'all_done');
    await app.characters.stopSound();

    expect(setup().sounds.played).toEqual([
      expect.objectContaining({ kind: 'file' }),
      { kind: 'crew', name: 'all_done' },
    ]);
    expect(setup().sounds.stops).toBe(1);
  });
});

describe('playSound for the sound played last', () => {
  it('a second playSound of a sound still playing stops it', async () => {
    const app = await withSound();
    await app.characters.playSound(app.id, 'started');

    await app.characters.playSound(app.id, 'started');

    expect(setup().sounds.played).toHaveLength(1);
    expect(setup().sounds.playing).toBe(false);
  });

  it('a second playSound of a sound that has ended plays it again', async () => {
    const app = await withSound();
    await app.characters.playSound(app.id, 'started');
    setup().sounds.playing = false;

    await app.characters.playSound(app.id, 'started');

    expect(setup().sounds.played).toHaveLength(2);
  });

  it('playSound of another state plays it over the one before', async () => {
    const app = await withSound();
    await app.characters.playSound(app.id, 'started');

    await app.characters.playSound('crew', 'started');

    expect(setup().sounds.played).toHaveLength(2);
    expect(setup().sounds.stops).toBe(0);
  });
});

describe('playSound after a stop', () => {
  it('playSound after a stop plays at once', async () => {
    const app = await withSound();
    await app.characters.playSound(app.id, 'started');
    await app.characters.stopSound();

    await app.characters.playSound(app.id, 'started');

    expect(setup().sounds.played).toHaveLength(2);
  });
});
