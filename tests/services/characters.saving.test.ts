/** Saving a pack to a folder that hangs, while the owner goes on. */
import { describe, expect, it } from '@jest/globals';

import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();
const CLOUD = 'content://cloud';

/** A pack with a sound, and saves into the cloud folder that hang until `answer`. */
async function hanging() {
  const app = await setup().made();
  await app.characters.setSound(app.id, 'started', 'a');
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (answer = resolve));
  setup().assets.exporting = async (folder) => {
    if (folder === CLOUD) await held;
  };
  return { ...app, answer: () => answer() };
}

/** Another pack with a sound, to be saved behind the first. */
async function second(app: Awaited<ReturnType<typeof hanging>>) {
  const id = await app.characters.make();
  await app.characters.rename(id, 'Second');
  await app.characters.setSound(id, 'started', 'c');
  return { id, onDisk: () => setup().files.stored(id) };
}

describe('a delete during a save', () => {
  it('a pack deleted while its save waits is written whole, then its folder goes', async () => {
    const app = await hanging();
    const b = await second(app);
    const saveA = app.characters.exportFile(app.id, CLOUD);
    const saveB = app.characters.exportFile(b.id, 'content://downloads');

    await app.characters.remove(b.id);

    expect(await app.names()).not.toContain('Second');
    expect(b.onDisk()).toHaveLength(1);
    app.answer();
    await Promise.all([saveA, saveB]);
    expect(setup().assets.written).toEqual(['my-pack.pack.json', 'second.pack.json']);
    expect(b.onDisk()).toEqual([]);
  });

  it('a pack deleted while it is being saved keeps its files until the save ends', async () => {
    const app = await hanging();
    const save = app.characters.exportFile(app.id, CLOUD);

    await app.characters.remove(app.id);
    await app.characters.addIncluded();

    expect(app.onDisk()).toHaveLength(1);
    app.answer();
    await save;
    expect(app.onDisk()).toEqual([]);
  });
});

describe('a delete during a save, and the app going', () => {
  it('a pack deleted during a save that the app does not survive goes at the next start', async () => {
    const app = await hanging();
    void app.characters.exportFile(app.id, CLOUD);
    await app.characters.remove(app.id);
    expect(app.onDisk()).toHaveLength(1);

    await setup().started();

    expect(app.onDisk()).toEqual([]);
  });
});

describe('a replace or remove during a save', () => {
  it('the files the save reads stay until it has ended', async () => {
    const app = await hanging();
    await app.characters.setPicture(app.id, 'started', 'content://p');
    const read = app.onDisk();
    const save = app.characters.exportFile(app.id, CLOUD);

    await app.characters.setPicture(app.id, 'started', 'content://q');
    await app.characters.setSound(app.id, 'started', 'c');
    await app.characters.removeSound(app.id, 'started');

    expect(app.onDisk()).toEqual(expect.arrayContaining(read));
    app.answer();
    await save;
    await setup().started();
    expect(app.onDisk()).toEqual([(await app.pack()).pictures.started?.file]);
  });
});
