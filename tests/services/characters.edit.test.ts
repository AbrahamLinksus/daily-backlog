import { describe, expect, it } from '@jest/globals';

import { PackFullError, PackUnchangeableError } from '../../src/domain/errors';
import { PACK_BYTES_LIMIT } from '../../src/domain/packs';
import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();

describe('make and rename', () => {
  it('make adds an empty pack called My pack and chooses it', async () => {
    const app = await setup().made();

    expect(await app.pack()).toMatchObject({ name: 'My pack', origin: 'made', pictures: {} });
    expect(await app.selected()).toBe(app.id);
  });

  it('make twice calls the second My pack 2', async () => {
    const app = await setup().made();

    await app.characters.make();

    expect(await app.names()).toEqual(expect.arrayContaining(['My pack', 'My pack 2']));
  });

  it('make twice at once gives two different names', async () => {
    const app = await setup().started();

    await Promise.all([app.characters.make(), app.characters.make()]);

    expect((await app.names()).slice(-2)).toEqual(['My pack', 'My pack 2']);
  });

  it('rename trims, cuts to 30 characters and keeps the place in the list', async () => {
    const app = await setup().made();
    await app.characters.make();

    await app.characters.rename(app.id, `  ${'x'.repeat(40)}  `);

    expect((await app.names()).slice(-2)).toEqual(['x'.repeat(30), 'My pack 2']);
  });
});

describe('rename, and The Crew', () => {
  it('rename to a taken name adds a number, and to its own name adds none', async () => {
    const app = await setup().made();

    await app.characters.rename(app.id, 'My pack');
    expect((await app.pack()).name).toBe('My pack');

    await app.characters.rename(app.id, 'The Crew');
    expect((await app.pack()).name).toBe('The Crew 2');
  });

  it('rename to a blank name keeps the old one', async () => {
    const app = await setup().made();

    await app.characters.rename(app.id, '   ');

    expect((await app.pack()).name).toBe('My pack');
  });

  it('every change of The Crew is refused', async () => {
    const { characters } = await setup().started();

    for (const change of [
      () => characters.rename('crew', 'Mine'),
      () => characters.setPicture('crew', 'started', 'content://p'),
      () => characters.mirror('crew', 'started'),
      () => characters.setSound('crew', 'started', 'a'),
      () => characters.removeSound('crew', 'started'),
      () => characters.exportFile('crew', 'content://f'),
    ]) {
      await expect(change()).rejects.toThrow(PackUnchangeableError);
    }
    expect(setup().files.stored('crew')).toEqual([]);
  });
});

describe('setPicture and mirror', () => {
  it('setPicture stores the picture, shows it and publishes', async () => {
    const app = await setup().made();
    const before = setup().published;

    await app.characters.setPicture(app.id, 'started', 'content://p');

    expect(app.characters.artFor(app.id, 'started')).toMatchObject({ kind: 'file' });
    expect(setup().published).toBe(before + 1);
  });

  it('setPicture again uses a new name, resets mirror and removes the old file', async () => {
    const app = await setup().made();
    await app.characters.setPicture(app.id, 'started', 'content://p');
    await app.characters.mirror(app.id, 'started');
    const [old] = app.onDisk();

    await app.characters.setPicture(app.id, 'started', 'content://q');

    const { file, mirror } = (await app.pack()).pictures.started ?? {};
    expect(file).not.toBe(old);
    expect(mirror).toBe(false);
    expect(app.onDisk()).toEqual([file]);
  });
});

describe('mirror and the limit', () => {
  it('mirror flips the flag and publishes', async () => {
    const app = await setup().made();
    await app.characters.setPicture(app.id, 'started', 'content://p');
    const before = setup().published;

    await app.characters.mirror(app.id, 'started');

    expect(app.characters.artFor(app.id, 'started')).toMatchObject({ mirror: true });
    expect(setup().published).toBe(before + 1);
  });

  it('mirror twice at once flips twice', async () => {
    const app = await setup().made();
    await app.characters.setPicture(app.id, 'started', 'content://p');

    await Promise.all([1, 2].map(() => app.characters.mirror(app.id, 'started')));

    expect((await app.pack()).pictures.started?.mirror).toBe(false);
  });

  it('mirror of a state without a picture changes nothing', async () => {
    const app = await setup().made();
    const before = setup().published;

    await app.characters.mirror(app.id, 'started');

    expect(setup().published).toBe(before);
  });
});

describe('the pack size limit and the picture check', () => {
  it('setPicture that fills the pack keeps the old picture and removes the new file', async () => {
    const app = await setup().made();
    await app.characters.setPicture(app.id, 'started', 'content://p');
    const old = app.onDisk();
    setup().assets.pictureBytes = PACK_BYTES_LIMIT;

    const change = app.characters.setPicture(app.id, 'started', 'content://q');

    await expect(change).rejects.toThrow(PackFullError);
    expect(app.onDisk()).toEqual(old);
    expect((await app.pack()).pictures.started?.file).toBe(old[0]);
  });

  it('checkPicture answers what the phone reports', async () => {
    const app = await setup().started();

    expect(await app.characters.checkPicture('content://p')).toMatchObject({ cutOff: true });
  });
});
