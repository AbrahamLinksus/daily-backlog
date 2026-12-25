import { describe, expect, it } from '@jest/globals';

import { NotAPackError, NothingToSaveError } from '../../src/domain/errors';
import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();
const CHOSEN = 'content://mine';

describe('importFile', () => {
  it('importFile adds the pack under a free name and chooses it', async () => {
    const app = await setup().started();
    setup().assets.assets.set(CHOSEN, 'Blue squares');

    const { pack, soundsDropped } = await app.characters.importFile(CHOSEN);

    expect(pack).toMatchObject({ name: 'Blue squares 2', origin: 'imported' });
    expect(soundsDropped).toBe(0);
    expect(await app.selected()).toBe(pack.id);
    expect(app.characters.artFor(pack.id, 'started')).toMatchObject({ kind: 'file' });
  });

  it('importFile of what is not a pack leaves nothing behind', async () => {
    const app = await setup().started();
    const before = [await app.names(), [...setup().files.disk], await app.selected()];
    setup().assets.assets.set(CHOSEN, new NotAPackError('ERR_NOT_A_PACK'));

    await expect(app.characters.importFile(CHOSEN)).rejects.toThrow(NotAPackError);

    expect([await app.names(), [...setup().files.disk], await app.selected()]).toEqual(before);
  });

  it('importFile whose rows cannot be saved removes the files', async () => {
    const app = await setup().started();
    const before = [...setup().files.disk];
    setup().assets.assets.set(CHOSEN, 'Mine');
    app.packs.mutate = () => Promise.reject(new Error('busy'));

    await expect(app.characters.importFile(CHOSEN)).rejects.toThrow('busy');

    expect([...setup().files.disk]).toEqual(before);
  });
});

describe('exportFile', () => {
  it('exportFile gives the phone the pack and a file name made of its name', async () => {
    const app = await setup().made();
    await app.characters.rename(app.id, 'My own: pack');
    await app.characters.setSound(app.id, 'started', 'a');

    const name = await app.characters.exportFile(app.id, 'content://folder');

    expect(name).toBe('my-own-pack.pack.json');
    expect(setup().assets.exports).toMatchObject([
      { folderUri: 'content://folder', fileName: name, manifest: { name: 'My own: pack' } },
    ]);
  });

  it('exportFile of an empty pack is refused', async () => {
    const app = await setup().made();

    await expect(app.characters.exportFile(app.id, 'content://f')).rejects.toThrow(
      NothingToSaveError,
    );
    expect(setup().assets.exports).toEqual([]);
  });

  it('exportFile that cannot write rejects', async () => {
    const app = await setup().made();
    await app.characters.setSound(app.id, 'started', 'a');
    setup().assets.exporting = () => Promise.reject(new Error('no access'));

    await expect(app.characters.exportFile(app.id, 'content://f')).rejects.toThrow('no access');
    expect(setup().logger.lines.map((l) => l.event)).toContain('pack.save_failed');
  });
});
