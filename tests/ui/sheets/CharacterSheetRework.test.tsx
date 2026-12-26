/** Two taps in a row, and work that is still running (review of T-78, M1, M2 and M5). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { wait } from '../components/support';
import { editorServices, never, open, tap } from './editorSetup';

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

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const busy = (id: string) => screen.getByTestId(id).props.accessibilityState.busy;
const poor = async () => ({ cutOff: true, seeThrough: true, animated: false });
const CUT_OFF = 'Part of this picture is cut off';

/** A sheet with the question about the picture of Started. */
async function asked() {
  const services = editorServices(['started', 'over_halfway'], ['over_halfway']);
  services.characters.checkPicture = poor;
  const calls = await open(services);
  await tap('picture-started');
  return calls;
}

describe('CharacterSheet one picker at a time', () => {
  it('CharacterSheet opens no second picker from another state', async () => {
    const services = editorServices();
    services.pickers.pickSound = jest.fn(never);
    await open(services);

    await press('sound-add-started');
    await press('sound-add-over_halfway');
    await wait(500);

    expect(services.pickers.pickSound).toHaveBeenCalledTimes(1);
    expect(busy('sound-add-over_halfway')).toBe(false);
  });

  it('CharacterSheet opens no folder picker over the file picker', async () => {
    const services = editorServices(['started']);
    services.pickers.pickPackFile = jest.fn(never);
    await open(services);

    await press('pack-import');
    await press('pack-save');
    await press('picture-started');
    await wait(500);

    expect(services.pickers.pickFolder).not.toHaveBeenCalled();
    expect(services.pickers.pickPicture).not.toHaveBeenCalled();
    expect(busy('pack-save')).toBe(false);
  });

  it('CharacterSheet opens a picker again once the first is closed', async () => {
    const services = editorServices();
    services.pickers.pickSound = jest.fn(async () => null);
    await open(services);

    await tap('sound-add-started');
    await tap('sound-add-over_halfway');

    expect(services.pickers.pickSound).toHaveBeenCalledTimes(2);
  });
});

describe('CharacterSheet the answer to a picture question', () => {
  it('CharacterSheet keeps the question for a moment after Keep it', async () => {
    const { services } = await asked();

    await press('keep-started');
    await wait(100);

    expect(services.characters.setPicture).toHaveBeenCalledTimes(1);
    expect(screen.getByText(CUT_OFF)).toBeTruthy();
    expect(busy('keep-started')).toBe(true);
    expect(busy('another-started')).toBe(true);
    await wait(400);
    expect(screen.queryByText(CUT_OFF)).toBeNull();
  });

  it('CharacterSheet keeps the question for a moment after Choose another', async () => {
    const { services } = await asked();
    services.pickers.pickPicture = jest.fn(async () => null);

    await press('another-started');
    await press('another-started');
    await wait(100);

    expect(services.pickers.pickPicture).toHaveBeenCalledTimes(1);
    expect(screen.getByText(CUT_OFF)).toBeTruthy();
    await wait(400);
    expect(screen.queryByText(CUT_OFF)).toBeNull();
  });
});

describe('CharacterSheet the picture question beside a picker', () => {
  it('CharacterSheet keeps the question when Choose another meets an open picker', async () => {
    const { services } = await asked();
    services.pickers.pickSound = never;

    await press('sound-add-started');
    await press('another-started');
    await wait(1000);

    expect(screen.getByText(CUT_OFF)).toBeTruthy();
    expect(busy('another-started')).toBe(false);
  });
});

describe.each([
  ['pack-import', 'importFile'],
  ['pack-make', 'make'],
] as const)('CharacterSheet %s that runs on', (button, method) => {
  it('CharacterSheet starts it once until the call itself ends', async () => {
    const services = editorServices();
    let end: () => void = () => undefined;
    const call = jest.fn(
      () => new Promise<never>((_, reject) => (end = () => reject(new Error()))),
    );
    services.characters[method] = call;
    const { toast } = await open(services);
    await tap(button);
    await wait(10_000);

    await tap(button);

    expect(call).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls.at(-1)).toEqual(["That hasn't finished yet."]);
    end();
    await wait(0);
    await tap(button);
    expect(call).toHaveBeenCalledTimes(2);
  });
});
