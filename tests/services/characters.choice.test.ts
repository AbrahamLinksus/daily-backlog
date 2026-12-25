/** Which pack is chosen and heard when the owner is quicker than the phone. */
import { describe, expect, it } from '@jest/globals';

import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();

/** A started app whose next read of the packs waits for `answer`. */
async function slowRead() {
  const app = await setup().made();
  await app.characters.setSound(app.id, 'started', 'a');
  const red = await app.idOf('Red circles');
  const all = app.packs.all.bind(app.packs);
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (answer = resolve));
  app.packs.all = async () => {
    app.packs.all = all;
    await held;
    return all();
  };
  return { ...app, red, answer: () => answer() };
}

describe('select and a new pack', () => {
  it('an earlier select does not override make', async () => {
    const app = await slowRead();
    const earlier = app.characters.select(app.red);

    const made = await app.characters.make();
    app.answer();
    await earlier;

    expect(await app.selected()).toBe(made);
  });

  it('an earlier select does not override import', async () => {
    const app = await slowRead();
    setup().assets.assets.set('content://mine', 'Mine');
    const earlier = app.characters.select(app.red);

    const { pack } = await app.characters.importFile('content://mine');
    app.answer();
    await earlier;

    expect(await app.selected()).toBe(pack.id);
  });

  it('an earlier select still counts when the import fails', async () => {
    const app = await slowRead();
    setup().assets.assets.set('content://mine', new Error('no'));
    const earlier = app.characters.select(app.red);

    await expect(app.characters.importFile('content://mine')).rejects.toThrow('no');
    app.answer();
    await earlier;

    expect(await app.selected()).toBe(app.red);
  });
});

describe('select during remove', () => {
  it.each([0, 1, 2, 3, 4, 5])('never leaves a missing pack chosen (%i turns later)', async (n) => {
    const app = await setup().made();
    const removal = app.characters.remove(app.id);
    for (let i = 0; i < n; i += 1) await Promise.resolve();

    await Promise.all([removal, app.characters.select(app.id)]);

    expect(await app.selected()).toBe('crew');
  });

  it('a select that read the pack before the delete chooses The Crew', async () => {
    const app = await setup().made();
    const real = app.store.mutate.bind(app.store);
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    app.store.mutate = async (work) => {
      app.store.mutate = real;
      await held;
      return real(work);
    };
    const selecting = app.characters.select(app.id);

    await app.characters.remove(app.id);
    answer();
    await selecting;

    expect(await app.selected()).toBe('crew');
  });
});

describe('stopSound', () => {
  it('no sound starts after stop', async () => {
    const app = await slowRead();
    const playing = app.characters.playSound(app.id, 'started');

    await app.characters.stopSound();
    app.answer();
    await playing;

    expect(setup().sounds.played).toEqual([]);
  });

  it('of two plays only the later one is heard', async () => {
    const app = await slowRead();
    const first = app.characters.playSound(app.id, 'started');

    await app.characters.playSound('crew', 'all_done');
    app.answer();
    await first;

    expect(setup().sounds.played).toEqual([{ kind: 'crew', name: 'all_done' }]);
  });
});
