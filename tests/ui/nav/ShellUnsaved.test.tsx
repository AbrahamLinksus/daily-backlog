/** A link never closes a sheet that holds unsaved text (D-51). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';

import { Root } from '../../../src/ui/Root';
import { wait } from '../components/support';
import { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { heading, press, sheetsOpen } from '../fakes/shell';
import { shell } from '../fakes/standIns';
import { resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));
const mockStandIns = () =>
  jest.requireActual<typeof import('../fakes/standIns')>('../fakes/standIns');
jest.mock('../../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () => mockStandIns().TodayStandIn(),
}));
jest.mock('../../../src/ui/screens/BacklogScreen', () => ({
  BacklogScreen: () => mockStandIns().BacklogStandIn(),
}));
jest.mock('../../../src/ui/screens/WeekScreen', () => ({
  WeekScreen: () => mockStandIns().WeekStandIn(),
}));
jest.mock('../../../src/ui/sheets/SheetContent', () => ({
  SheetContent: (props: { sheet: import('../../../src/ui/nav/navReducer').Sheet }) => {
    const { SheetStandIn } = mockStandIns();
    return <SheetStandIn sheet={props.sheet} />;
  },
}));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function start(link: string | null = null) {
  const phone = fakePhone(link);
  await render(<Root open={async () => new FakeServices()} />);
  await wait(500);
  return phone;
}

describe('Shell links with unsaved text', () => {
  it('Shell keeps the sheet and its text, and changes the tab underneath', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');

    await phone.open('dailybacklog://backlog');

    expect(screen.getByText('typed in add')).toBeTruthy();
    await press('sheet-close');
    await press('discard-confirm');
    expect(screen.getByRole('tab', { name: 'Backlog' })).toBeSelected();
  });

  it('Shell opens the sheet of a link on top, and the text is there under it', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');

    await phone.open('dailybacklog://review');
    expect(heading('sheet review')).toBeTruthy();
    await phone.open('dailybacklog://today');
    expect(sheetsOpen()).toBe(2);
    await press('sheet-close');

    expect(screen.getByText('typed in add')).toBeTruthy();
  });
});

describe('Shell links after a cold start', () => {
  it('Shell keeps text typed in the sheet of the link that started the app', async () => {
    const phone = await start('dailybacklog://review?day=2026-12-23');
    await press('type-review');

    await phone.open('dailybacklog://today');
    await phone.open('dailybacklog://setup');
    expect(sheetsOpen()).toBe(2);
    await press('sheet-close');

    expect(screen.getByText('typed in review')).toBeTruthy();
  });

  it('Shell closes a sheet again for a link once its text is saved', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');
    await press('type-add');

    await phone.open('dailybacklog://today');

    expect(sheetsOpen()).toBe(0);
  });
});

describe('Shell and the link that started the app', () => {
  const link = 'dailybacklog://backlog';
  const backlog = () => screen.getByRole('tab', { name: 'Backlog' });
  /** Android closes the screen, keeps the process, and later makes a new screen. */
  const startAgain = async (startLink: string | null) => {
    await screen.unmount();
    jest.restoreAllMocks();
    await start(startLink);
  };

  it('Shell opens its place again after back has left the app', async () => {
    const phone = await start(link);
    await phone.back();
    expect(await phone.back()).toBe(false);

    await startAgain(link);

    expect(backlog()).toBeSelected();
  });

  it('Shell shows Today on a plain start afterwards', async () => {
    await start(link);

    await startAgain(null);

    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
  });
});

describe('Shell links while it asks about the text', () => {
  const question = () => heading('Discard what you typed?');

  it('Shell keeps the sheet for a link to a tab, and keeps asking', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');
    await press('sheet-close');

    await phone.open('dailybacklog://backlog');

    expect(question()).toBeTruthy();
    await press('discard-keep');
    expect(screen.getByText('typed in add')).toBeTruthy();
  });

  it('Shell puts the sheet of a link over the question, which is then gone', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');
    await press('sheet-close');

    await phone.open('dailybacklog://review');

    expect(heading('sheet review')).toBeTruthy();
    expect(question()).toBeNull();
    await wait(500);
    await press('sheet-close');
    expect(question()).toBeNull();
    expect(screen.getByText('typed in add')).toBeTruthy();
  });
});

describe('Shell and a sheet that no longer holds text', () => {
  it('Shell closes a sheet opened anew after its text was closed away', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');
    await press('sheet-close');
    await press('discard-confirm');
    await press('add-task');

    await phone.open('dailybacklog://today');

    expect(sheetsOpen()).toBe(0);
  });

  it('Shell closes the sheet that replaced one with text', async () => {
    const phone = await start();
    await press('add-task');
    await press('type-add');
    await act(async () => shell.nav?.replace({ k: 'plan' }));
    await wait(500);

    await phone.open('dailybacklog://today');

    expect(sheetsOpen()).toBe(0);
  });
});
