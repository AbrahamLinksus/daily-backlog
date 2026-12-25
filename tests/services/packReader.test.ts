import { expect, it } from '@jest/globals';

import type { Pack } from '../../src/domain/packs';
import { FakeLogger } from '../fakes/fakes';
import { packShelf, soundPack } from '../fakes/fakePacks';

const sound = 'packs/x/sounds/y.wav';

it('load when an older read answers after a newer one keeps the newer rows', async () => {
  const shelf = packShelf(new FakeLogger());
  shelf.add(soundPack('x', sound));
  const answers: ((packs: Pack[]) => void)[] = [];
  shelf.store.all = () => new Promise<Pack[]>((resolve) => answers.push(resolve));
  const [older, newer] = [shelf.reader.load(), shelf.reader.load()];

  answers[1]?.([soundPack('x', sound)]);
  await newer;
  answers[0]?.([]);
  await older;

  expect(shelf.reader.has('x')).toBe(true);
});

it('tryLoad after a failed read logs the code and keeps the last good rows', async () => {
  const logger = new FakeLogger();
  const shelf = packShelf(logger);
  shelf.add(soundPack('x', sound));
  await shelf.reader.load();
  shelf.store.all = () => Promise.reject(Object.assign(new Error('private'), { code: 'EBUSY' }));

  await shelf.reader.tryLoad();

  expect(shelf.reader.soundFor('x', 'started')).toMatchObject({ path: sound });
  expect(logger.lines.map((l) => [l.event, l.data])).toEqual([
    ['pack.load_failed', { code: 'EBUSY' }],
  ]);
});

it('load running while a pack is removed does not bring it back', async () => {
  const shelf = packShelf(new FakeLogger());
  shelf.add(soundPack('x', sound));
  await shelf.reader.load();
  let answer: (packs: Pack[]) => void = () => undefined;
  shelf.store.all = () => new Promise<Pack[]>((resolve) => (answer = resolve));
  const running = shelf.reader.load();

  shelf.reader.forget('x');
  answer([soundPack('x', sound)]);
  await running;

  expect(shelf.reader.has('x')).toBe(false);
});

it('a delete during a read does not lose the pack that the read brings', async () => {
  const shelf = packShelf(new FakeLogger());
  shelf.add(soundPack('x', sound));
  await shelf.reader.load();
  let answer: (packs: Pack[]) => void = () => undefined;
  shelf.store.all = () => new Promise<Pack[]>((resolve) => (answer = resolve));
  const running = shelf.reader.load();

  shelf.reader.forget('x');
  answer([soundPack('x', sound), soundPack('imported', sound)]);
  await running;

  expect([shelf.reader.has('x'), shelf.reader.has('imported')]).toEqual([false, true]);
});

/** A pack with one still picture for `started`, mirrored. */
function picturePack(): Pack {
  const picture = {
    file: 'packs/x/a.gif',
    stillFile: 'packs/x/a_still.webp',
    mirror: true,
    width: 4,
    height: 4,
    animated: true,
  };
  return { id: 'x', name: 'x', origin: 'made', pictures: { started: picture }, sounds: {} };
}

it('stillFor gives the still picture, and null where The Crew shows', async () => {
  const shelf = packShelf(new FakeLogger());
  shelf.add(picturePack());
  await shelf.reader.load();

  expect(shelf.reader.stillFor('x', 'started')).toEqual({
    file: 'packs/x/a_still.webp',
    mirror: true,
  });
  expect(shelf.reader.stillFor('x', 'all_done')).toBeNull();
  expect(shelf.reader.stillFor('crew', 'started')).toBeNull();
  shelf.files.disk.delete('packs/x/a_still.webp');
  expect(shelf.reader.stillFor('x', 'started')).toBeNull();
});

it('stillFor with files that cannot be read is null and logs once', async () => {
  const logger = new FakeLogger();
  const shelf = packShelf(logger);
  shelf.add(picturePack());
  await shelf.reader.load();
  shelf.files.uri = () => {
    throw Object.assign(new Error('private'), { code: 'EACCES' });
  };

  expect(shelf.reader.stillFor('x', 'started')).toBeNull();
  expect(shelf.reader.stillFor('x', 'started')).toBeNull();
  expect(logger.lines.map((l) => l.event)).toEqual(['pack.unreadable']);
});
