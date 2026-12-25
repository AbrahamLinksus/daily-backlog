/** The sheet when things go wrong for a while: unreadable rows, a busy store, leaving the app. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { Characters } from '../../../src/services/characters';
import { PackReader } from '../../../src/services/packReader';
import { CharacterSheet } from '../../../src/ui/sheets/CharacterSheet';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { draw, PACK, packServices } from './charactersSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const LIST_FAILED = "The characters couldn't be loaded.";
const NOT_YET = "The character hasn't switched yet.";
const hidden = { includeHiddenElements: true };
const row = (id: string) => screen.getByTestId(`pack-${id}`);
const checked = (id: string) => row(id).props.accessibilityState.checked;
const never = () => new Promise<never>(() => undefined);
const broken = async (): Promise<never> => {
  throw new Error('unreadable row');
};

/** The real service, over pack rows that cannot be read. */
function withUnreadableRows(services: FakeServices) {
  const packs = { all: broken, mutate: broken };
  const files = {
    ...{ uri: () => null, folders: () => [], removeFolder: () => undefined },
    ...{ stored: () => [], remove: () => undefined, size: () => 0 },
  };
  const logger = { log: () => undefined };
  const reader = new PackReader({ packs, files, logger });
  const tx = {
    setSetting: async (_: string, value: string) => {
      services.store.settings.selectedPackId = value;
    },
  };
  services.characters = new Characters({
    reader,
    packs,
    files,
    logger,
    pictures: {
      ...{ importPack: broken, includedPacks: async () => [] },
      ...{ inspect: broken, save: broken, exportPack: broken },
    },
    sounds: { save: broken, play: broken, stop: broken },
    store: {
      mutate: async (work: (t: never) => Promise<unknown>) => {
        await work(tx as never);
        services.store.change([]);
      },
    } as never,
    publisher: { publish: async () => undefined, publishChecked: async () => true },
    ids: { newId: () => PACK.id },
  });
}

async function open(services: FakeServices = packServices()) {
  const calls = await draw(<CharacterSheet />, services);
  await wait(500);
  return { services, ...calls };
}

async function press(id: string) {
  await fireEvent.press(row(id));
  await wait(500);
}

let phone: ReturnType<typeof fakePhone>;

beforeEach(() => {
  jest.useFakeTimers();
  phone = fakePhone();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('CharacterSheet with unreadable pack rows', () => {
  it('CharacterSheet still switches to The Crew', async () => {
    const services = packServices();
    withUnreadableRows(services);
    services.store.settings.selectedPackId = PACK.id;
    const { toast } = await open(services);
    expect(screen.getByText(LIST_FAILED)).toBeTruthy();

    await press('crew');

    expect(services.store.settings.selectedPackId).toBe('crew');
    expect(checked('crew')).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet reading the list again', () => {
  it('CharacterSheet keeps the list when a later read fails', async () => {
    const { services } = await open();
    services.characters.list = broken;

    services.store.change([]);
    await wait(0);

    expect(screen.getByText('Shapes')).toBeTruthy();
    expect(screen.getByText(LIST_FAILED)).toBeTruthy();
    expect(checked('crew')).toBe(true);
  });

  it('CharacterSheet shows that Try again is working', async () => {
    const services = packServices();
    services.characters.list = broken;
    await open(services);
    services.characters.list = never;

    await fireEvent.press(screen.getByTestId('packs-retry'));
    await wait(0);

    expect(screen.getByLabelText('Loading characters')).toBeTruthy();
    await wait(10_000);
    expect(screen.getByText(LIST_FAILED)).toBeTruthy();
  });
});

describe('CharacterSheet while the app is away', () => {
  const away = async () => {
    await phone.appState('background');
    await wait(60_000);
    await phone.appState('active');
  };

  it('CharacterSheet gives a picture its whole time again on return', async () => {
    await open();

    await away();
    await wait(4000);

    expect(screen.queryAllByTestId('pack-thumb', hidden)).toHaveLength(3);
    await wait(1000);
    expect(screen.queryAllByTestId('pack-thumb', hidden)).toHaveLength(0);
  });

  it('CharacterSheet does not count the time away against a switch', async () => {
    const services = packServices();
    services.characters.select = never;
    const { toast } = await open(services);
    await press(PACK.id);

    await away();
    await wait(9000);

    expect(toast).not.toHaveBeenCalled();
    await wait(1000);
    expect(toast).toHaveBeenCalledWith(NOT_YET);
  });
});
