import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { CREW_SUMMARY } from '../../../src/domain/packs';
import { saveFailedText } from '../../../src/domain/text';
import { CharacterSheet } from '../../../src/ui/sheets/CharacterSheet';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { draw, PACK, packServices } from './charactersSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const hidden = { includeHiddenElements: true };
const thumbs = () => screen.queryAllByTestId('pack-thumb', hidden);
const row = (id: string) => screen.getByTestId(`pack-${id}`);
const checked = (id: string) => row(id).props.accessibilityState.checked;
const never = () => new Promise<never>(() => undefined);

async function open(services: FakeServices = packServices()) {
  const calls = await draw(<CharacterSheet />, services);
  await wait(500);
  return { services, ...calls };
}

async function press(id: string) {
  await fireEvent.press(row(id));
  await wait(500);
}

async function loadAll() {
  for (const thumb of thumbs()) await fireEvent(thumb, 'load', { nativeEvent: { source: {} } });
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('CharacterSheet', () => {
  it('CharacterSheet lists every pack with three still pictures', async () => {
    await open();

    expect(screen.getByText('The Crew')).toBeTruthy();
    expect(screen.getByText('Shapes')).toBeTruthy();
    // Three beside The Crew's name, and three of its six in the editor below.
    expect(
      screen.getAllByTestId(/^crew-(nothing_done|nearly_there|all_done)$/, hidden),
    ).toHaveLength(6);
    expect(thumbs().map((t) => [t.props.source].flat()[0].uri)).toEqual(
      Array(3).fill('file:///shape-still.webp'),
    );
  });

  it('CharacterSheet switches the pack with one tap and marks it', async () => {
    const { services, toast } = await open();
    expect([checked('crew'), checked(PACK.id)]).toEqual([true, false]);

    await press(PACK.id);

    expect(services.characters.select).toHaveBeenCalledWith(PACK.id);
    expect([checked('crew'), checked(PACK.id)]).toEqual([false, true]);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet double taps', () => {
  it('CharacterSheet switches once for a double tap', async () => {
    const { services } = await open();

    await fireEvent.press(row(PACK.id));
    await fireEvent.press(row(PACK.id));

    expect(services.characters.select).toHaveBeenCalledTimes(1);
  });

  it('CharacterSheet ignores the second tap of the tap that opened it', async () => {
    const services = packServices();
    await draw(<CharacterSheet />, services);
    await wait(100);

    await fireEvent.press(row(PACK.id));

    expect(services.characters.select).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet failed switch', () => {
  it('CharacterSheet keeps the old pack and says so when the switch fails', async () => {
    const services = packServices();
    services.characters.select = async () => {
      throw new Error('secret detail');
    };
    const { toast } = await open(services);

    await press(PACK.id);

    expect(toast).toHaveBeenCalledWith(saveFailedText);
    expect(checked('crew')).toBe(true);
  });
});

describe('CharacterSheet switch that never answers', () => {
  it('CharacterSheet gives up a switch that never answers', async () => {
    const services = packServices();
    services.characters.select = never;
    const { toast } = await open(services);

    await press(PACK.id);
    await wait(10_000);

    expect(toast.mock.calls).toEqual([["The character hasn't switched yet."]]);
    expect(checked('crew')).toBe(true);
    expect(row(PACK.id).props.accessibilityState.disabled).toBe(false);
  });

  it('CharacterSheet says nothing when the choice was saved but the call hangs', async () => {
    const services = packServices();
    services.characters.select = (packId) => {
      services.store.settings.selectedPackId = packId;
      services.store.change([]);
      return never();
    };
    const { toast } = await open(services);

    await press(PACK.id);

    expect(checked(PACK.id)).toBe(true);
    expect(row('crew').props.accessibilityState.disabled).toBe(false);
    await wait(10_000);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet slow or broken files', () => {
  it('CharacterSheet shows The Crew and a message for a picture that never answers', async () => {
    await open();

    await wait(5000);

    expect(thumbs()).toHaveLength(0);
    expect(screen.getByText("A picture couldn't be loaded.")).toBeTruthy();
    expect(screen.getAllByTestId('crew-all_done', hidden)).toHaveLength(3);
  });

  it('CharacterSheet shows The Crew and a message for a broken picture', async () => {
    await open();

    await fireEvent(thumbs()[0] as never, 'error', { nativeEvent: { error: 'no' } });

    expect(thumbs()).toHaveLength(2);
    expect(screen.getByText("A picture couldn't be loaded.")).toBeTruthy();
  });

  it('CharacterSheet says nothing about pictures that loaded', async () => {
    await open();

    await loadAll();
    await wait(5000);

    expect(thumbs()).toHaveLength(3);
    expect(screen.queryByText("A picture couldn't be loaded.")).toBeNull();
  });
});

describe('CharacterSheet unreadable list', () => {
  it('CharacterSheet keeps The Crew to choose when the list never answers', async () => {
    const services = packServices();
    services.characters.list = never;
    services.store.settings.selectedPackId = PACK.id;
    await open(services);

    await wait(10_000);
    await press('crew');

    expect(screen.getByText("The characters couldn't be loaded.")).toBeTruthy();
    expect(services.characters.select).toHaveBeenCalledWith('crew');
  });

  it('CharacterSheet reads the list again on Try again', async () => {
    const services = packServices();
    services.characters.list = async () => {
      throw new Error('secret detail');
    };
    await open(services);
    services.characters.list = async () => [CREW_SUMMARY, PACK];

    await fireEvent.press(screen.getByTestId('packs-retry'));
    await wait(0);

    expect(screen.getByText('Shapes')).toBeTruthy();
    expect(screen.queryByText("The characters couldn't be loaded.")).toBeNull();
  });
});
