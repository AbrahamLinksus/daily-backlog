import { describe, expect, it } from '@jest/globals';

import { NotAPackError } from '../../src/domain/errors';
import type { CharacterState } from '../../src/domain/task';
import { FIRST, HASH } from '../fakes/fakePacks';
import { charactersFixture } from './charactersSetup';

const LEFT = '00000000-0000-4000-8000-0000000000ff';
const setup = charactersFixture();

describe('addIncluded', () => {
  it('addIncluded on the first start adds every pack once and selects the first', async () => {
    const app = await setup().started();
    await app.characters.addIncluded();

    expect(await app.names()).toEqual(['The Crew', 'Blue squares', 'Red circles']);
    expect(await app.selected()).toBe(await app.idOf('Blue squares'));
    expect(setup().assets.imports).toBe(2);
    expect(setup().published).toBe(1);
  });

  it('addIncluded called twice at once adds each pack once', async () => {
    const app = await setup().start();

    await Promise.all([app.characters.addIncluded(), app.characters.addIncluded()]);

    expect(setup().assets.imports).toBe(2);
    expect(setup().files.folders()).toHaveLength(2);
  });

  it('addIncluded from two instances at once leaves one row and one folder per pack', async () => {
    const [one, two] = [await setup().start(), await setup().start()];
    // No clean-up of the other's folders: this is about the rows.
    setup().files.folders = () => [];

    await Promise.all([one.characters.addIncluded(), two.characters.addIncluded()]);

    const packs = await one.packs.all();
    expect(packs.map((p) => p.name).sort()).toEqual(['Blue squares', 'Red circles']);
    expect([...setup().files.disk].every((path) => packs.some((p) => path.includes(p.id)))).toBe(
      true,
    );
  });
});

describe('addIncluded cut off between files and rows', () => {
  it('addIncluded with files removed before the rows does not add the pack', async () => {
    setup().assets.afterFiles = (folder) =>
      setup().files.removeFolder(folder.slice('packs/'.length));
    const app = await setup().started();
    expect(await app.names()).toEqual(['The Crew']);

    setup().assets.afterFiles = () => undefined;
    await app.characters.addIncluded();

    expect(await app.names()).toHaveLength(3);
  });
});

describe('addIncluded and leftover folders', () => {
  it('addIncluded after a cut between files and rows removes the folder and adds it', async () => {
    setup().files.disk.add(`packs/${LEFT}/.staging/0`);

    const app = await setup().started();

    expect(setup().files.folders()).not.toContain(LEFT);
    expect(await app.names()).toHaveLength(3);
  });

  it('addIncluded keeps the folders that rows use', async () => {
    await setup().started();
    const before = [...setup().files.disk];

    await setup().started();

    expect([...setup().files.disk]).toEqual(before);
  });
});

describe('addIncluded after an app update', () => {
  it('addIncluded after an update replaces no edited pack and brings back no deleted one', async () => {
    const first = await setup().started();
    await first.characters.remove(await first.idOf('Red circles'));
    const driver = await setup().driver();
    await driver.write((tx) => tx.run("UPDATE packs SET name = 'Mine'"));

    const app = await setup().started();

    expect(await app.names()).toEqual(['The Crew', 'Mine']);
    expect(setup().assets.imports).toBe(2);
  });

  it('addIncluded after an update with a new pack adds it and keeps the choice', async () => {
    const first = await setup().started();
    await first.characters.select('crew');
    setup().assets.assets.set('third.pack.json', 'Blue squares');

    const app = await setup().started();

    expect(await app.names()).toContain('Blue squares 2');
    expect(await app.selected()).toBe('crew');
  });
});

describe('addIncluded when something is wrong', () => {
  it('addIncluded with a damaged pack adds the others and selects the first of them', async () => {
    setup().assets.assets.set(FIRST, new NotAPackError('ERR_NOT_A_PACK'));

    const app = await setup().started();

    expect(await app.names()).toEqual(['The Crew', 'Red circles']);
    expect(await app.selected()).toBe(await app.idOf('Red circles'));
    expect(setup().files.folders()).toHaveLength(1);
    expect(setup().logger.lines.map((l) => l.data)).toEqual([{ code: 'NotAPackError' }]);
  });

  it('addIncluded after a passing failure on the first start selects at the next one', async () => {
    setup().assets.assets = new Map([[FIRST, new Error('storage full')]]);
    await setup().started();
    setup().assets.assets = new Map([[FIRST, 'Blue squares']]);

    const app = await setup().started();

    expect(await app.selected()).toBe(await app.idOf('Blue squares'));
  });
});

describe('addIncluded with nothing to add or a fault', () => {
  it('addIncluded without included packs keeps The Crew, also when a later update has one', async () => {
    const all = setup().assets.assets;
    setup().assets.assets = new Map();
    const first = await setup().started();
    expect(await first.names()).toEqual(['The Crew']);
    expect(await first.selected()).toBe('crew');
    expect(setup().published).toBe(0);

    setup().assets.assets = all;
    const app = await setup().started();

    expect(await app.selected()).toBe('crew');
  });

  it('addIncluded that cannot list the packs logs it and ends', async () => {
    setup().assets.includedPacks = () => Promise.reject(new Error('no assets'));

    await setup().started();

    expect(setup().logger.lines.map((l) => l.event)).toEqual(['pack.start_failed']);
  });

  it('addIncluded that cannot delete a leftover still adds the packs', async () => {
    setup().files.disk.add(`packs/${LEFT}/x`);
    setup().files.removeFolder = () => {
      throw new Error('in use');
    };

    const app = await setup().started();

    expect(await app.names()).toHaveLength(3);
    expect(setup().logger.lines.map((l) => l.event)).toEqual(['pack.cleanup_failed']);
  });
});

describe('a loaded pack', () => {
  const state: CharacterState = 'started';

  it('artFor and soundFor a stored pack give its files', async () => {
    const app = await setup().started();
    const id = await app.selected();

    expect(app.characters.artFor(id, state)).toMatchObject({ kind: 'file', mirror: false });
    expect(app.characters.soundFor(id, state)).toMatchObject({ kind: 'file', hash: HASH });
  });

  it('artFor and soundFor missing files give The Crew and the default', async () => {
    const app = await setup().started();
    const id = await app.selected();
    setup().files.disk.clear();

    expect(app.characters.artFor(id, state)).toEqual({ kind: 'crew', name: state });
    expect(app.characters.soundFor(id, state)).toBeNull();
  });

  it('artFor and soundFor unreadable files give The Crew and the default', async () => {
    const app = await setup().started();
    const id = await app.selected();
    setup().files.uri = () => {
      throw new Error('unreadable');
    };

    expect(app.characters.artFor(id, state)).toEqual({ kind: 'crew', name: state });
    expect(app.characters.soundFor(id, state)).toBeNull();
  });
});

describe('select and remove', () => {
  it('select an unknown pack selects The Crew and publishes', async () => {
    const app = await setup().started();

    await app.characters.select('00000000-0000-4000-8000-0000000000ee');

    expect(await app.selected()).toBe('crew');
    expect(setup().published).toBe(2);
  });

  it('remove the selected pack selects The Crew and deletes rows and folder', async () => {
    const app = await setup().started();
    const id = await app.selected();

    await app.characters.remove(id);

    expect(await app.selected()).toBe('crew');
    expect(await app.names()).toEqual(['The Crew', 'Red circles']);
    expect(setup().files.folders()).not.toContain(id);
    const driver = await setup().driver();
    expect(await driver.read('SELECT * FROM pack_sounds WHERE pack_id = ?', [id])).toEqual([]);
  });

  it('remove The Crew changes nothing', async () => {
    const app = await setup().started();

    await app.characters.remove('crew');

    expect(await app.names()).toHaveLength(3);
    expect(setup().published).toBe(1);
  });
});

const unreadable = () => Promise.reject(new Error('Unexpected value in column origin.'));

describe('select when the pack rows cannot be read', () => {
  it('select The Crew saves it and publishes', async () => {
    const app = await setup().started();
    app.packs.all = unreadable;

    await app.characters.select('crew');

    expect(await app.selected()).toBe('crew');
    expect(setup().published).toBe(2);
  });

  it('select another pack rejects and keeps the choice', async () => {
    const app = await setup().started();
    const [chosen, other] = [await app.selected(), await app.idOf('Red circles')];
    app.packs.all = unreadable;

    await expect(app.characters.select(other)).rejects.toThrow('column origin');

    expect(await app.selected()).toBe(chosen);
  });
});

describe('select overtaken by a later one', () => {
  it('select that answers late leaves the later choice', async () => {
    const app = await setup().started();
    const other = await app.idOf('Red circles');
    const all = app.packs.all.bind(app.packs);
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    app.packs.all = async () => {
      await held;
      return all();
    };

    const first = app.characters.select(other);
    await app.characters.select('crew');
    answer();
    await first;

    expect(await app.selected()).toBe('crew');
  });
});
