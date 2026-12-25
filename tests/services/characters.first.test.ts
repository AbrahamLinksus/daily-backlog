/** Which pack is selected by itself, and which folders the clean-up keeps. */
import { describe, expect, it } from '@jest/globals';

import type { ExpoDatabase } from '../../src/adapters/sqlite/expoSqlDriver';
import { NotAPackError } from '../../src/domain/errors';
import { M1_SOUND_PACK_ID } from '../../src/domain/packs';
import { FIRST, HASH, SECOND } from '../fakes/fakePacks';
import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();

const damaged = () => new NotAPackError('ERR_NOT_A_PACK');
const only = (answer: string | Error) => new Map([[FIRST, answer]]);

describe('the first selection', () => {
  it('addIncluded with the only pack damaged and then repaired selects it', async () => {
    setup().assets.assets = only(damaged());
    await setup().started();
    setup().assets.assets = only('Blue squares');

    const app = await setup().started();

    expect(await app.selected()).toBe(await app.idOf('Blue squares'));
  });

  it('addIncluded with a repaired first pack adds it and keeps the second selected', async () => {
    setup().assets.assets.set(FIRST, damaged());
    await setup().started();
    setup().assets.assets.set(FIRST, 'Blue squares');

    const app = await setup().started();

    expect(await app.names()).toHaveLength(3);
    expect(await app.selected()).toBe(await app.idOf('Red circles'));
  });

  it('addIncluded after The Crew was tapped on a failed first start keeps The Crew', async () => {
    setup().assets.assets = only(new Error('storage full'));
    const first = await setup().started();
    await first.characters.select('crew');
    setup().assets.assets = only('Blue squares');

    const app = await setup().started();

    expect(await app.names()).toHaveLength(2);
    expect(await app.selected()).toBe('crew');
  });
});

describe('the first selection, later starts', () => {
  it('addIncluded after all packs were deleted adds a new one and keeps The Crew', async () => {
    const first = await setup().started();
    await first.characters.remove(await first.idOf('Red circles'));
    await first.characters.remove(await first.idOf('Blue squares'));
    setup().assets.assets.set('third.pack.json', 'Green lines');

    const app = await setup().started();

    expect(await app.names()).toEqual(['The Crew', 'Green lines']);
    expect(await app.selected()).toBe('crew');
  });

  it('addIncluded with files removed before the rows selects at the next start', async () => {
    setup().assets.afterFiles = (folder) =>
      setup().files.removeFolder(folder.slice('packs/'.length));
    const first = await setup().started();
    expect(await first.selected()).toBe('crew');
    expect(setup().logger.lines.map((l) => l.event)).toEqual([
      'pack.files_missing',
      'pack.files_missing',
    ]);
    setup().assets.afterFiles = () => undefined;

    const app = await setup().started();

    expect(await app.selected()).toBe(await app.idOf('Blue squares'));
  });
});

describe('a failure after the commit', () => {
  it('addIncluded with a connection that fails to close keeps the rows and files', async () => {
    setup().assets.assets.delete(SECOND);
    let failNext = false;
    setup().assets.afterFiles = () => {
      failNext = true;
    };
    const failingClose = (db: ExpoDatabase): ExpoDatabase => ({
      ...db,
      withExclusiveTransactionAsync: async (work) => {
        await db.withExclusiveTransactionAsync(work);
        if (!failNext) return;
        failNext = false;
        throw new Error('close failed');
      },
    });
    const first = await setup().start(failingClose);

    await first.characters.addIncluded();

    expect(setup().logger.lines.map((l) => l.event)).toEqual(['pack.include_failed']);
    const app = await setup().started();
    const id = await app.idOf('Blue squares');
    expect(await app.selected()).toBe(id);
    expect(app.characters.artFor(id, 'started')).toMatchObject({ kind: 'file' });
    expect(app.characters.soundFor(id, 'started')).toMatchObject({ hash: HASH });
  });
});

describe('the sound of the M1 test screen', () => {
  it('addIncluded keeps its folder although no row uses it', async () => {
    const kept = `packs/${M1_SOUND_PACK_ID}/sounds/${HASH}.wav`;
    setup().files.disk.add(kept);

    await setup().started();

    expect(setup().files.disk).toContain(kept);
  });
});
