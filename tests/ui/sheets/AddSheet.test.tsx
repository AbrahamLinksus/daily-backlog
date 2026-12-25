import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { clockOf, dayOf } from '../../../src/domain/dates';
import { saveFailedText } from '../../../src/domain/text';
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

describe('AddSheet', () => {
  it('AddSheet keeps Add disabled with an empty or blank title', async () => {
    const { add } = await open();

    await type('   ');
    await press('add-submit');
    await fireEvent(screen.getByTestId('add-title'), 'submitEditing');

    expect(screen.getByTestId('add-submit')).toBeDisabled();
    expect(add).not.toHaveBeenCalled();
  });

  it('AddSheet adds to the backlog, shows the message and stays open and empty', async () => {
    const { add, toast, unsaved, close } = await open();

    await type('Milk');
    expect(unsaved).toHaveBeenLastCalledWith(true);
    await press('add-submit');

    expect(add).toHaveBeenCalledWith({ title: 'Milk', day: null, time: null, deadline: null });
    expect(toast).toHaveBeenCalledWith('Added');
    expect(title()).toBe('');
    expect(unsaved).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('add-submit')).toBeDisabled();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('AddSheet while typing and saving', () => {
  it('AddSheet keeps what was typed when nothing was saved', async () => {
    const { services, toast } = await open();
    services.actions.add = async () => ({ task: null, message: saveFailedText });

    await type('Milk');
    await press('add-submit');

    expect(toast).toHaveBeenCalledWith(saveFailedText);
    expect(title()).toBe('Milk');
  });

  it('AddSheet adds once when the enter key and the button come together', async () => {
    const { services } = await open();
    const add = jest.fn<FakeServices['actions']['add']>(() => new Promise(() => undefined));
    services.actions.add = add;

    await type('Milk');
    await fireEvent(screen.getByTestId('add-title'), 'submitEditing');
    await fireEvent(screen.getByTestId('add-title'), 'submitEditing');
    await press('add-submit');

    expect(add).toHaveBeenCalledTimes(1);
  });

  it('AddSheet shows the counter from 180 characters', async () => {
    await open();

    await type('a'.repeat(179));
    expect(screen.queryByText('179 of 200')).toBeNull();
    await type('a'.repeat(180));

    expect(screen.getByText('180 of 200')).toBeTruthy();
  });
});

describe('AddSheet with a day', () => {
  it('AddSheet keeps the days open after adding, with nothing chosen', async () => {
    const { add } = await open();

    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('add-submit');

    expect(add).toHaveBeenCalledWith({ title: 'Milk', day: FRIDAY, time: null, deadline: null });
    expect(screen.getByTestId(`day-${FRIDAY}`)).not.toBeSelected();
    expect(screen.getByText('Add to backlog')).toBeTruthy();
  });

  it('AddSheet takes a day back on a second tap', async () => {
    await open();

    await press('add-plan');
    await press(`day-${FRIDAY}`);
    expect(screen.getByText('Add to Friday')).toBeTruthy();
    await press(`day-${FRIDAY}`);

    expect(screen.getByText('Add to backlog')).toBeTruthy();
  });
});

describe('AddSheet on a full day', () => {
  it('AddSheet warns before a sixth task and can add it anyway', async () => {
    const { add } = await open(fullFriday());

    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('add-submit');
    expect(screen.getByText('Friday already has 5 tasks')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
    await press('add-anyway');

    expect(add).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('full-day')).toBeNull();
  });

  it('AddSheet does not take the second tap of a double tap as Add anyway', async () => {
    const { add } = await open(fullFriday());

    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await fireEvent.press(screen.getByTestId('add-submit'));
    await fireEvent.press(screen.getByTestId('add-anyway'));

    expect(add).not.toHaveBeenCalled();
  });
});

describe('AddSheet around the full day warning', () => {
  it('AddSheet does not add to the backlog on a double tap of Pick another day', async () => {
    const { add } = await open(fullFriday());

    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('add-submit');
    await fireEvent.press(screen.getByTestId('pick-another'));
    await fireEvent.press(screen.getByTestId('add-submit'));

    expect(add).not.toHaveBeenCalled();
  });

  it('AddSheet keeps the title when another day is picked instead', async () => {
    await open(fullFriday());

    await type('Milk');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    await press('add-submit');
    await press('pick-another');

    expect(screen.queryByTestId('full-day')).toBeNull();
    expect(screen.getByTestId(`day-${FRIDAY}`)).not.toBeSelected();
    expect(title()).toBe('Milk');
  });
});

describe('AddSheet with a time or a deadline', () => {
  it('AddSheet refuses a time that has passed', async () => {
    const { services, add } = await open();
    services.dialogs.pickTime = async () => clockOf(14, 10);

    await type('Milk');
    await press('add-plan');
    await press(`day-${TODAY}`);
    await press('time-pick');
    await press('add-submit');

    expect(screen.getByText('That time has passed. Pick a later one.')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
    await press('time-clear');
    expect(screen.queryByText('That time has passed. Pick a later one.')).toBeNull();
  });

  it('AddSheet saves a day after the deadline and says so', async () => {
    const { services, add } = await open();
    services.dialogs.pickDate = async () => TODAY;

    await type('Milk');
    await press('deadline-pick');
    await press('add-plan');
    await press(`day-${FRIDAY}`);
    expect(screen.getByText("That's after the deadline, Thursday 24 Dec.")).toBeTruthy();
    await press('add-submit');

    expect(add).toHaveBeenCalledWith({ title: 'Milk', day: FRIDAY, time: null, deadline: TODAY });
  });
});

describe('AddSheet and Later', () => {
  const LATER = dayOf(2027, 1, 8);

  it('AddSheet opens the date dialog from today on Later, and adds to that date', async () => {
    const { services, add } = await open();
    const pickDate = jest.fn<FakeServices['dialogs']['pickDate']>(async () => LATER);
    services.dialogs.pickDate = pickDate;

    await type('Milk');
    await press('add-plan');
    await press('day-later');
    await press('add-submit');

    expect(pickDate).toHaveBeenCalledWith(null, TODAY);
    expect(add).toHaveBeenCalledWith({ title: 'Milk', day: LATER, time: null, deadline: null });
  });

  it('AddSheet keeps the date field after a dialog that could not be shown', async () => {
    const { services } = await open();
    services.dialogs.pickDate = async () => {
      throw Object.assign(new Error('no dialog'), { code: 'ERR_DIALOG' });
    };

    await press('add-plan');
    await press('day-later');
    expect(screen.getByText('Choose a date')).toBeTruthy();
    services.dialogs.pickDate = async () => LATER;
    await press('date-pick');

    expect(screen.getByText('Friday 8 Jan')).toBeTruthy();
  });
});
