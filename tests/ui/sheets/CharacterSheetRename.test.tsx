/** A rename that fails late (T-93, review of T-78). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { editorServices, open, PACK } from './editorSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

/** A call that waits until the test ends it. */
function held() {
  let done: () => void = () => undefined;
  let fail: () => void = () => undefined;
  const promise = new Promise<void>((resolve, reject) => {
    done = () => resolve();
    fail = () => reject(new Error('made up'));
  });
  return { promise, done: () => done(), fail: () => fail() };
}

const name = () => screen.getByLabelText('Pack name');
const leave = async (text: string) => {
  await fireEvent.changeText(name(), text);
  await fireEvent(name(), 'endEditing');
};

/** Two renames under way, each ended by the test. */
async function renaming() {
  const [older, newer] = [held(), held()];
  const services = editorServices();
  const rename = jest
    .fn<FakeServices['characters']['rename']>(async () => undefined)
    .mockImplementationOnce(() => older.promise)
    .mockImplementationOnce(() => newer.promise);
  services.characters.rename = rename;
  await open(services);
  await leave('Circles');
  await leave('Squares');
  return { older, newer, rename };
}

describe('CharacterSheet a failed rename after the box was cleared', () => {
  it.each(['before', 'after'])(
    'CharacterSheet does not bring the name back when it fails %s the box is left',
    async (when) => {
      const save = held();
      const services = editorServices();
      const rename = jest.fn<FakeServices['characters']['rename']>(() => save.promise);
      services.characters.rename = rename;
      await open(services);
      await leave('Circles');
      await fireEvent.changeText(name(), '');
      if (when === 'before') save.fail();
      await wait(0);
      await fireEvent(name(), 'endEditing');
      save.fail();
      await wait(0);

      await screen.unmount();

      expect(rename.mock.calls).toEqual([[PACK.id, 'Circles']]);
    },
  );
});

describe('CharacterSheet a name typed again after the box was cleared', () => {
  it('CharacterSheet still sends the old name typed again while the first is saved', async () => {
    const save = held();
    const services = editorServices();
    const rename = jest.fn<FakeServices['characters']['rename']>(() => save.promise);
    services.characters.rename = rename;
    await open(services);
    await leave('Circles');
    await leave('');

    await leave('Shapes');

    expect(rename).toHaveBeenLastCalledWith(PACK.id, 'Shapes');
  });

  it('CharacterSheet tries a name typed again after the box was cleared', async () => {
    const save = held();
    const services = editorServices();
    const rename = jest.fn<FakeServices['characters']['rename']>(() => save.promise);
    services.characters.rename = rename;
    await open(services);
    await leave('Circles');
    await leave('');
    await leave('Circles');
    save.fail();
    await wait(0);

    await screen.unmount();

    expect(rename.mock.calls).toEqual([
      [PACK.id, 'Circles'],
      [PACK.id, 'Circles'],
    ]);
  });
});

describe('CharacterSheet an older rename that fails', () => {
  it.each(['done', 'still running'])(
    'CharacterSheet does not send it again when the newer one is %s',
    async (how) => {
      const { older, newer, rename } = await renaming();
      if (how === 'done') newer.done();
      await wait(0);
      older.fail();
      await wait(0);

      await screen.unmount();

      expect(rename.mock.calls).toEqual([
        [PACK.id, 'Circles'],
        [PACK.id, 'Squares'],
      ]);
    },
  );

  it('CharacterSheet tries the newer name again when both fail', async () => {
    const { older, newer, rename } = await renaming();
    newer.fail();
    await wait(0);
    older.fail();
    await wait(0);

    await screen.unmount();

    expect(rename).toHaveBeenCalledTimes(3);
    expect(rename).toHaveBeenLastCalledWith(PACK.id, 'Squares');
  });
});
