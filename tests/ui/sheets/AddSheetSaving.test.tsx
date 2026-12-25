/** New task around a save, the full-day warning, refusals and the title box. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { clockOf, dayOf } from '../../../src/domain/dates';
import { styleOf, wait } from '../components/support';
import { FakeServices } from '../fakes/fakeServices';
import { FRIDAY, TODAY, fullFriday, open, press, title, type } from './addSheetSteps';

type Mocks = typeof import('../reanimatedMock');

const mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
  mockWindow.width = 390;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** An add that answers when the test says so. */
function slowAdd(services: FakeServices) {
  let answer: () => void = () => undefined;
  const add = jest.fn<FakeServices['actions']['add']>(
    () =>
      new Promise((resolve) => {
        answer = () => resolve({ task: null, message: 'Added' });
      }),
  );
  services.actions.add = add;
  return { add, answer: () => answer() };
}

describe('AddSheet just after a save', () => {
  it('AddSheet ignores an enter key that arrives before the emptied title is drawn', async () => {
    const { services } = await open();
    const slow = slowAdd(services);
    await type('Milk');
    const enter = screen.getByTestId('add-title').props.onSubmitEditing as () => void;

    // Inside one act nothing is drawn again, so `enter` is still the handler on screen.
    await act(async () => {
      enter();
      slow.answer();
      for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
      enter();
    });

    expect(slow.add).toHaveBeenCalledTimes(1);
  });

  it('AddSheet adds one task after another', async () => {
    const { add } = await open();

    await type('Milk');
    await fireEvent(screen.getByTestId('add-title'), 'submitEditing');
    await type('Bread');
    await fireEvent(screen.getByTestId('add-title'), 'submitEditing');

    expect(add.mock.calls.map(([input]) => input.title)).toEqual(['Milk', 'Bread']);
  });
});

describe('AddSheet changes made during a save', () => {
  it('AddSheet keeps the title, day and deadline chosen while it was saving', async () => {
    const { services } = await open();
    const slow = slowAdd(services);
    services.dialogs.pickDate = async () => TODAY;
    await type('Milk');
    await press('add-plan');

    await press('add-submit');
    await type('Bread');
    await press(`day-${FRIDAY}`);
    await press('deadline-pick');
    await act(async () => slow.answer());

    expect(title()).toBe('Bread');
    expect(screen.getByTestId(`day-${FRIDAY}`)).toBeSelected();
    expect(screen.getByTestId('deadline-clear')).toBeTruthy();
  });

  it('AddSheet marks Later for a date that arrives after a day was tapped', async () => {
    const { services } = await open();
    let choose: () => void = () => undefined;
    services.dialogs.pickDate = () =>
      new Promise((resolve) => {
        choose = () => resolve(dayOf(2027, 1, 8));
      });
    await press('add-plan');
    await press('day-later');

    await press(`day-${FRIDAY}`);
    await act(async () => choose());

    expect(screen.getByTestId('day-later')).toBeSelected();
    expect(screen.getByText('Friday 8 Jan')).toBeTruthy();
  });
});

async function warned() {
  const opened = await open(fullFriday());
  await type('Milk');
  await press('add-plan');
  await press(`day-${FRIDAY}`);
  await press('add-submit');
  return opened;
}

describe('AddSheet while the warning shows', () => {
  it('AddSheet disables Add anyway with an empty title', async () => {
    await warned();

    await type('');

    expect(screen.getByTestId('add-anyway')).toBeDisabled();
  });

  it('AddSheet drops the warning once the day is no longer full', async () => {
    const { services } = await warned();

    await act(async () => services.store.change(fullFriday().slice(1)));

    expect(screen.queryByTestId('full-day')).toBeNull();
  });
});

describe('AddSheet warning checks and layout', () => {
  it('AddSheet refuses Add anyway once the time has passed', async () => {
    const { services, add } = await open(fullFriday());
    services.dialogs.pickTime = async () => clockOf(9, 0);
    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('time-pick');
    await press('add-submit');

    services.clock.set(FRIDAY, 9, 30);
    await press('add-anyway');

    expect(screen.getByText('That time has passed. Pick a later one.')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
  });

  it.each([
    [390, 'row'],
    [320, undefined],
  ])('AddSheet at %s dp lays the warning buttons out as %s', async (width, direction) => {
    mockWindow.width = width;

    await warned();

    expect(styleOf('full-day-buttons').flexDirection).toBe(direction);
  });
});

describe('AddSheet refusals and dialogs', () => {
  it('AddSheet says a passed time again on each try', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    said.mockClear();
    const { services } = await open();
    services.dialogs.pickTime = async () => clockOf(9, 0);
    await type('Milk');
    await press('add-plan');
    await press(`day-${TODAY}`);
    await press('time-pick');

    await press('add-submit');
    await press('add-submit');

    const message = 'That time has passed. Pick a later one.';
    expect(said.mock.calls.filter(([text]) => text === message)).toHaveLength(2);
  });

  it('AddSheet keeps a time when its dialog is cancelled', async () => {
    const { services } = await open();
    services.dialogs.pickTime = async () => clockOf(18, 0);
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('time-pick');

    services.dialogs.pickTime = async () => null;
    await press('time-pick');

    expect(screen.getByText('6:00 PM')).toBeTruthy();
  });
});

describe('AddSheet past midnight', () => {
  it('AddSheet refuses a day that became yesterday while it was open', async () => {
    const { services, add } = await open();
    await type('Milk');
    await press('add-plan');
    await press(`day-${TODAY}`);

    services.clock.set(FRIDAY, 0, 1);
    await wait(60_000);
    await press('add-submit');

    expect(screen.queryByTestId(`day-${TODAY}`)).toBeNull();
    expect(screen.getByText('That time has passed. Pick a later one.')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
  });
});

describe('AddSheet title box', () => {
  it('AddSheet stops the title at 200 and returns to it after adding', async () => {
    await open();
    // The preset's text box shares these with every host view.
    const { focus } = jest.requireActual<{ default: { focus: jest.Mock } }>(
      '@react-native/jest-preset/jest/MockNativeMethods',
    ).default;
    focus.mockClear();

    expect(screen.getByTestId('add-title').props.maxLength).toBe(200);
    await type('Milk');
    await press('add-submit');

    expect(focus).toHaveBeenCalled();
  });
});
