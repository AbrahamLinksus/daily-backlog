/** T-80: what holds on every screen size and with a screen reader (SPEC §9, LLD §9.7). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { characterText, commonText, startFailedText } from '../../src/domain/text';
import { packText } from '../../src/domain/textPacks';
import { Tick } from '../../src/ui/components/Tick';
import { SwitchRow } from '../../src/ui/components/SwitchRow';
import { Root } from '../../src/ui/Root';
import { BacklogHeader } from '../../src/ui/screens/backlog/BacklogHeader';
import { CharacterSheet } from '../../src/ui/sheets/CharacterSheet';
import { STATES } from '../../src/ui/sheets/characters/states';
import { DeletePackSheet } from '../../src/ui/sheets/DeletePackSheet';
import { GearButton } from '../../src/ui/today/GearButton';
import { styleOf, wait } from './components/support';
import { FakeServices } from './fakes/fakeServices';
import { fakePhone } from './fakes/phone';
import { say, openSheet, hidden, sheetsOpen } from './fakes/shell';
import { resetMotion } from './reanimatedMock';
import { draw, PACK, packServices } from './sheets/charactersSetup';

type Mocks = typeof import('./reanimatedMock');

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual<{ default: object }>(
    'react-native-safe-area-context/jest/mock',
  ).default;
  return { ...actual, useSafeAreaInsets: () => ({ top: 24, right: 48, bottom: 0, left: 32 }) };
});
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('./reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('./reanimatedMock').reanimated,
);
const mockStandIns = () =>
  jest.requireActual<typeof import('./fakes/standIns')>('./fakes/standIns');
jest.mock('../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () => mockStandIns().TodayStandIn(),
}));
jest.mock('../../src/ui/screens/BacklogScreen', () => ({
  BacklogScreen: () => mockStandIns().BacklogStandIn(),
}));
jest.mock('../../src/ui/screens/WeekScreen', () => ({
  WeekScreen: () => mockStandIns().WeekStandIn(),
}));

let announce: jest.Spied<typeof AccessibilityInfo.announceForAccessibility>;

const timesSaid = (words: string) => announce.mock.calls.filter(([said]) => said === words).length;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  fakePhone();
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  // The preset's mock is one for the whole file and keeps the calls of the tests before.
  announce.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Touch areas', () => {
  it.each([
    ['the tick', <Tick key="t" checked={false} title="Milk" onPress={() => {}} testID="it" />],
    ['the gear', <GearButton key="g" onPress={() => {}} />],
    ['a switch', <SwitchRow key="s" title="Sounds" on onChange={() => {}} testID="it" />],
  ])('%s keeps a face of 48 dp', async (name, control) => {
    await render(control);

    const id = name === 'the gear' ? 'today-settings' : 'it';

    // The height less the padding is the face's.
    expect(styleOf(id)).toMatchObject({ height: 52, paddingVertical: 2 });
  });
});

describe('Large text in a narrow column', () => {
  it('BacklogHeader shrinks its title rather than breaking the word', async () => {
    await render(<BacklogHeader count={3} gutter={12} />);

    const title = screen.getByRole('header', { name: commonText.backlog });

    expect(title.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  });
});

describe('A switch row', () => {
  it('SwitchRow leaves its words to the switch, which says them', async () => {
    await render(<SwitchRow note="Off uses the default" title="Sounds" on onChange={() => {}} />);

    expect(screen.queryByText('Sounds')).toBeNull();
    expect(screen.queryByText('Off uses the default')).toBeNull();
    const control = screen.getByRole('switch', { name: 'Sounds' });
    expect(control.props.accessibilityHint).toBe('Off uses the default');
  });
});

describe('A failure is said', () => {
  it('Root says that the start failed', async () => {
    await render(<Root open={() => Promise.reject(new Error('no'))} />);
    await wait(0);

    expect(timesSaid(startFailedText)).toBe(1);
  });

  it('CharacterSheet says that the packs cannot be read', async () => {
    const services = packServices();
    services.characters.list = async () => Promise.reject(new Error('broken'));

    await draw(<CharacterSheet />, services);
    await wait(0);

    expect(timesSaid(characterText.listFailed)).toBe(1);
  });

  it('DeletePackSheet says that the pack cannot be read', async () => {
    const services = packServices();
    services.characters.list = async () => Promise.reject(new Error('broken'));

    await draw(<DeletePackSheet sheet={{ k: 'deletePack', id: 'x' }} />, services);
    await wait(0);

    expect(timesSaid(characterText.listFailed)).toBe(1);
  });
});

describe('A picture that fails in the pack editor', () => {
  it('CharacterSheet lets a screen reader hear it at its row', async () => {
    const services = packServices();
    services.store.settings.selectedPackId = PACK.id;
    await draw(<CharacterSheet />, services);
    await wait(500);

    for (const picture of screen.getAllByTestId('pack-thumb', hidden)) {
      await fireEvent(picture, 'error', { nativeEvent: { error: 'gone' } });
    }

    const lines = screen.getAllByText(characterText.pictureFailed);
    const said = lines.map((line) => line.props.accessibilityLabel as string);
    lines.forEach((line) => expect(line.props.accessibilityLiveRegion).toBe('polite'));
    const names = [PACK.name, ...STATES.map((state) => packText.states[state].name)];
    expect(said).toEqual(names.map((name) => `${name}, ${characterText.pictureFailed}`));
  });
});

async function shellWithSheet() {
  const services = new FakeServices();
  await render(<Root open={async () => services} />);
  await wait(0);
  await openSheet({ k: 'connect' });
  await wait(500);
}

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);

describe('Sheets on a phone turned on its side', () => {
  it('SheetHost keeps a sheet clear of what the system draws at the sides', async () => {
    await shellWithSheet();

    expect(flat('sheet-place')).toMatchObject({ paddingLeft: 32, paddingRight: 48 });
  });
});

const measure = (height: number) =>
  fireEvent(screen.getByTestId('toast-box', hidden), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
  });

describe('A message over a short sheet', () => {
  it('SheetHost takes a tap on the message before the backdrop can', async () => {
    await shellWithSheet();
    await say('Saved');
    await wait(0);

    await measure(52);

    const guard = screen.getByTestId('toast-guard', hidden);
    expect(flat('toast-guard')).toMatchObject({ height: 52, top: 32 });
    expect(guard.props.collapsable).toBe(false);
    // Without it the touch would go to the backdrop under it.
    expect(guard.props.onStartShouldSetResponder?.()).toBe(true);
    expect(sheetsOpen()).toBe(1);
  });
});

describe('The guard under a message', () => {
  it('SheetHost lays the guard over the backdrop and under the sheets', async () => {
    await shellWithSheet();
    await say('Saved');
    await wait(0);

    await measure(52);

    const layers = ['backdrop', 'toast-guard', 'sheet-place', 'toast'];
    const drawn = screen.root
      ?.queryAll((node) => layers.includes(node.props.testID as string))
      .map((node) => node.props.testID as string);
    expect(drawn).toEqual(layers);
  });

  it('SheetHost has nothing there once the message has gone', async () => {
    await shellWithSheet();
    await say('Saved');
    await wait(0);
    await measure(52);

    await wait(3000);

    expect(screen.queryByTestId('toast-guard', hidden)).toBeNull();
  });
});
