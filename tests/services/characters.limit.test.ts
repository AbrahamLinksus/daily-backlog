/** The size limit on a replacement, and a change to a pack that is not the chosen one. */
import { describe, expect, it } from '@jest/globals';

import { PackFullError } from '../../src/domain/errors';
import { PACK_BYTES_LIMIT } from '../../src/domain/packs';
import { charactersFixture } from './charactersSetup';

const setup = charactersFixture();
/** Base64 makes four bytes of three, so this is over half the limit and only one fits. */
const LARGE = PACK_BYTES_LIMIT / 2;

describe('the size limit on a replacement', () => {
  it('a large picture replaces another, as the old one is not counted', async () => {
    const app = await setup().made();
    setup().assets.pictureBytes = LARGE;
    await app.characters.setPicture(app.id, 'started', 'content://p');
    const [old] = app.onDisk();

    await app.characters.setPicture(app.id, 'started', 'content://q');

    expect(app.onDisk()).toHaveLength(1);
    expect(app.onDisk()).not.toContain(old);
  });

  it('a large sound replaces another', async () => {
    const app = await setup().made();
    setup().sounds.bytes = LARGE;
    await app.characters.setSound(app.id, 'started', 'a');

    await app.characters.setSound(app.id, 'started', 'c');

    expect((await app.pack()).sounds.started?.hash).toBe('c'.repeat(64));
  });

  it('a pack over the limit takes a smaller replacement and refuses a larger one', async () => {
    const app = await setup().made();
    await app.characters.setPicture(app.id, 'started', 'content://p');
    // As an import can leave it: stored pictures larger than they were in its file.
    setup().files.sizes.set(app.onDisk()[0] ?? '', PACK_BYTES_LIMIT);
    setup().assets.pictureBytes = PACK_BYTES_LIMIT - 1;

    await app.characters.setPicture(app.id, 'started', 'content://q');
    setup().assets.pictureBytes = PACK_BYTES_LIMIT;
    const larger = app.characters.setPicture(app.id, 'started', 'content://r');

    await expect(larger).rejects.toThrow(PackFullError);
  });
});

describe('a change to a pack that is not chosen', () => {
  it('changes that pack only and keeps the choice', async () => {
    const app = await setup().made();
    await app.characters.setSound(app.id, 'started', 'a');
    const chosen = await app.characters.make();

    await app.characters.setSound(app.id, 'started', 'c');

    expect(await app.selected()).toBe(chosen);
    expect((await app.pack()).sounds.started?.hash).toBe('c'.repeat(64));
    expect(app.onDisk()).toHaveLength(1);
    expect((await app.packs.all()).find((p) => p.id === chosen)?.sounds).toEqual({});
  });
});
