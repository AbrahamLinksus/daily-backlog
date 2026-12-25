/** What a cut, a failure or two actions at once leave behind. */
import { describe, expect, it } from '@jest/globals';

import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();

/** A promise and the function that resolves it. */
function gate() {
  let open: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => (open = resolve));
  return { closed, open };
}

const withPicture = async () => {
  const app = await setup().made();
  await app.characters.setPicture(app.id, 'started', 'content://p');
  return app;
};

describe('old files', () => {
  it('old files stay while the phone has not taken the publish, and go at the next start', async () => {
    const app = await withPicture();
    setup().accepts = false;
    await app.characters.setPicture(app.id, 'started', 'content://q');
    expect(app.onDisk()).toHaveLength(2);

    setup().accepts = true;
    await setup().started();

    expect(app.onDisk()).toEqual([(await app.pack()).pictures.started?.file]);
  });

  it('old files stay at a start whose publish fails', async () => {
    const app = await withPicture();
    setup().files.disk.add(`packs/${app.id}/unused.webp`);
    setup().accepts = false;

    await setup().started();

    expect(app.onDisk()).toHaveLength(2);
  });
});

describe('a change during a publish', () => {
  it('a change made during a publish keeps its old file until its own publish', async () => {
    const app = await withPicture();
    const [held, asked] = [gate(), gate()];
    let second: Promise<void> = Promise.resolve();
    // The first publish is answered once the second change has asked for its own.
    setup().onPublish = () => {
      setup().onPublish = () => {
        asked.open();
        return held.closed;
      };
      second = app.characters.setPicture(app.id, 'started', 'content://r');
      return asked.closed;
    };

    const first = app.characters.setPicture(app.id, 'started', 'content://q');
    await first;

    // The file the first publish named is still there for the phone.
    expect(app.onDisk()).toHaveLength(3);
    held.open();
    await second;
    expect(app.onDisk()).toHaveLength(1);
  });
});

describe('a change in progress', () => {
  it('its stored file survives the clean-up of another change and of a start', async () => {
    const app = await withPicture();
    const [held, stored] = [gate(), gate()];
    setup().assets.afterPicture = () => {
      setup().assets.afterPicture = () => undefined;
      stored.open();
      return held.closed;
    };
    const slow = app.characters.setPicture(app.id, 'all_done', 'content://slow');
    await stored.closed;

    await app.characters.setPicture(app.id, 'started', 'content://q');
    await app.characters.addIncluded();
    held.open();
    await slow;
    const { pictures } = await app.pack();
    expect(app.onDisk()).toEqual(
      expect.arrayContaining([pictures.started?.file, pictures.all_done?.file]),
    );
  });

  it('does not hold up rename, mirror, sounds or delete', async () => {
    const app = await withPicture();
    const stored = gate();
    setup().assets.afterPicture = () => {
      stored.open();
      return new Promise<void>(() => undefined);
    };
    void app.characters.setPicture(app.id, 'all_done', 'content://hangs');
    await stored.closed;

    await app.characters.rename(app.id, 'Other');
    await app.characters.mirror(app.id, 'started');
    await app.characters.setSound(app.id, 'started', 'a');
    await app.characters.remove(app.id);
    expect(await app.names()).not.toContain('Other');
    expect(app.onDisk()).toEqual([]);
  });
});

describe('a pack that goes, or arrives, meanwhile', () => {
  it('on a pack deleted meanwhile leaves no file', async () => {
    const app = await setup().made();
    setup().assets.afterPicture = async (file) => {
      await app.characters.remove(app.id);
      // The phone's write ends after the delete, and makes the folder again.
      setup().files.disk.add(file);
    };

    const change = app.characters.setPicture(app.id, 'started', 'content://p');

    await expect(change).rejects.toThrow('PackUnchangeableError');
    expect(app.onDisk()).toEqual([]);
  });
});

describe('an import in progress', () => {
  it('of an import is not removed by a start', async () => {
    const app = await setup().started();
    setup().assets.assets.set('content://mine', 'Mine');
    const [held, stored] = [gate(), gate()];
    setup().assets.afterFiles = () => stored.open();
    const real = setup().assets.importPack.bind(setup().assets);
    setup().assets.importPack = async (uri, folder) => {
      const answer = await real(uri, folder);
      await held.closed;
      return answer;
    };
    const importing = app.characters.importFile('content://mine');
    await stored.closed;
    setup().assets.assets.delete('content://mine');

    await app.characters.addIncluded();
    held.open();

    expect((await importing).pack.name).toBe('Mine');
  });
});
