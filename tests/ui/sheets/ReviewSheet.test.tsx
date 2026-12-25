/** The evening review: one task at a time, each choice saved as it is made (SPEC F-5). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { clockOf, dayOf } from '../../../src/domain/dates';
import { saveFailedText } from '../../../src/domain/text';
import { wait } from '../components/support';
import { taskId } from '../fakes/fakeServices';
import { press, sheetsOpen } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';
import { FRIDAY, TODAY, YESTERDAY, asked, on, reviewServices, start, stored } from './reviewSetup';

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
jest.mock('../../../src/ui/today/TodayScreen', () => ({ TodayScreen: () => null }));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const two = () => [on(1, YESTERDAY, { deadline: TODAY }), on(2, TODAY), on(3, null)];

describe('ReviewSheet choices', () => {
  it('ReviewSheet offers the five choices for one task, with the count', async () => {
    await start(reviewServices(two()));

    expect(asked('Task 1')).toBeTruthy();
    expect(asked('Task 2')).toBeNull();
    expect(screen.getByText('2 left to decide')).toBeTruthy();
    for (const words of ['Move to Friday', 'Another day', 'Back to backlog', 'I did this']) {
      expect(screen.getByText(words)).toBeTruthy();
    }
    expect(screen.getByText('Delete')).toBeTruthy();
  });

  it.each([
    ['review-tomorrow', { day: FRIDAY }],
    ['review-backlog', { day: null }],
    ['review-done', { done: true }],
  ])('ReviewSheet %s saves at once and asks about the next task', async (button, saved) => {
    const services = reviewServices(two());
    await start(services);

    await press(button);

    expect(stored(services, 1)).toMatchObject(saved);
    expect(asked('Task 2')).toBeTruthy();
    expect(screen.getByText('1 left to decide')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });
});

describe('ReviewSheet buttons', () => {
  it('ReviewSheet shows the words alone for a task with plain labels', async () => {
    await start(reviewServices([on(1, TODAY, { plainLabels: true })]));

    expect(screen.queryByText('Move to tomorrow')).toBeNull();
    expect(screen.getByText('Move to Friday')).toBeTruthy();
  });

  it('ReviewSheet stays on the task when nothing was saved', async () => {
    const services = reviewServices(two());
    services.actions.toTomorrow = async () => ({ task: null, message: saveFailedText });
    await start(services);

    await press('review-tomorrow');

    expect(asked('Task 1')).toBeTruthy();
    expect(screen.getByText(saveFailedText)).toBeTruthy();
  });
});

describe('ReviewSheet taps', () => {
  it('ReviewSheet never decides the next task with the second tap of a double tap', async () => {
    const services = reviewServices(two());
    await start(services);

    await fireEvent.press(screen.getByTestId('review-tomorrow'));
    await wait(100);
    await fireEvent.press(screen.getByTestId('review-tomorrow'));
    await fireEvent.press(screen.getByTestId('review-done'));
    await wait(500);

    expect(stored(services, 2)).toMatchObject({ day: TODAY, done: false });
    expect(asked('Task 2')).toBeTruthy();
  });

  it('ReviewSheet takes one choice while a save is running', async () => {
    const services = reviewServices(two());
    const slow = jest.fn(() => new Promise<never>(() => undefined));
    services.actions.toTomorrow = slow;
    await start(services);

    await press('review-tomorrow');
    await press('review-done');
    await press('review-delete');

    expect(services.actions.setDone).not.toHaveBeenCalled();
    expect(sheetsOpen()).toBe(1);
  });
});

describe('ReviewSheet other sheets', () => {
  it('ReviewSheet asks before it deletes, and then goes on', async () => {
    const services = reviewServices(two());
    await start(services);

    await press('review-delete');
    expect(services.actions.remove).not.toHaveBeenCalled();
    await press('delete-confirm');

    expect(stored(services, 1)).toBeUndefined();
    expect(asked('Task 2')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });

  it('ReviewSheet keeps the task after Cancel', async () => {
    await start(reviewServices(two()));

    await press('review-delete');
    await press('delete-cancel');

    expect(asked('Task 1')).toBeTruthy();
  });
});

describe('ReviewSheet and back again', () => {
  it('ReviewSheet opens the day picker and goes on once the task has its day', async () => {
    const services = reviewServices(two());
    await start(services);

    await press('review-another-day');
    await press(`day-${FRIDAY}`);
    await press('pick-submit');

    expect(stored(services, 1)).toMatchObject({ day: FRIDAY });
    expect(asked('Task 2')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });

  it('ReviewSheet keeps the choices made when it is closed halfway', async () => {
    const services = reviewServices(two());
    const phone = await start(services);

    await press('review-tomorrow');
    await press('sheet-close');
    await phone.open('dailybacklog://review');
    await wait(500);

    expect(stored(services, 1)).toMatchObject({ day: FRIDAY });
    expect(asked('Task 2')).toBeTruthy();
    expect(screen.getByText('1 left to decide')).toBeTruthy();
  });
});

describe('ReviewSheet changes from elsewhere', () => {
  it('ReviewSheet drops a task finished elsewhere, and waits before it answers', async () => {
    const services = reviewServices(two());
    await start(services);

    await act(async () =>
      services.store.change(
        services.store.tasks.map((t) => (t.id === taskId(1) ? { ...t, done: true } : t)),
      ),
    );
    await fireEvent.press(screen.getByTestId('review-tomorrow'));

    expect(services.actions.toTomorrow).not.toHaveBeenCalled();
    expect(asked('Task 2')).toBeTruthy();
  });

  it('ReviewSheet goes to the plan when the last task is deleted elsewhere', async () => {
    const services = reviewServices([on(1, TODAY)]);
    await start(services);

    await act(async () => services.store.change([]));

    expect(asked('Plan Friday')).toBeTruthy();
  });
});

describe('ReviewSheet days', () => {
  it('ReviewSheet with nothing unfinished goes straight to the plan', async () => {
    await start(reviewServices([on(1, TODAY, { done: true })]));

    expect(asked('Plan Friday')).toBeTruthy();
    expect(sheetsOpen()).toBe(1);
  });

  it('ReviewSheet opened after midnight leaves out the new day and names the days', async () => {
    const services = reviewServices([on(1, TODAY), on(2, FRIDAY)]);
    services.clock.set(FRIDAY, 0, 20);

    await start(services, `dailybacklog://review?day=${TODAY}`);

    expect(screen.getByText('1 left to decide')).toBeTruthy();
    expect(screen.getByText('Move to Saturday')).toBeTruthy();
    await press('review-tomorrow');
    expect(stored(services, 1)).toMatchObject({ day: dayOf(2026, 12, 26) });
    expect(asked('Plan Saturday')).toBeTruthy();
    expect(stored(services, 2)).toMatchObject({ day: FRIDAY });
  });
});

describe('ReviewSheet another day', () => {
  it('ReviewSheet starts Another day with no day, so one tap there decides nothing', async () => {
    const services = reviewServices(two());
    await start(services);
    await press('review-tomorrow');

    await press('review-another-day');
    await press('pick-submit');

    expect(screen.getByTestId('pick-submit')).toBeDisabled();
    expect(screen.getByTestId(`day-${TODAY}`)).not.toBeSelected();
    expect(services.actions.schedule).not.toHaveBeenCalled();
  });

  it('ReviewSheet closes an untouched Another day without the discard question', async () => {
    await start(reviewServices([on(1, TODAY, { time: clockOf(18, 0) })]));

    await press('review-another-day');
    await press('sheet-close');

    expect(screen.queryByTestId('discard-confirm')).toBeNull();
    expect(sheetsOpen()).toBe(1);
  });

  it('ReviewSheet asks before a chosen day is thrown away, today included', async () => {
    await start(reviewServices(two()));

    await press('review-another-day');
    await press(`day-${TODAY}`);
    await press('sheet-close');

    expect(screen.getByTestId('discard-confirm')).toBeTruthy();
  });
});

describe('ReviewSheet while it stays open', () => {
  it('ReviewSheet at midnight names the new tomorrow and offers no task of the new day', async () => {
    const services = reviewServices([on(1, TODAY), on(2, FRIDAY)]);
    await start(services);

    await act(async () => services.clock.set(FRIDAY, 0, 0));
    await wait(60_000);

    expect(asked('Task 1')).toBeTruthy();
    expect(screen.getByText('1 left to decide')).toBeTruthy();
    expect(screen.getByText('Move to Saturday')).toBeTruthy();
    await press('review-tomorrow');
    expect(asked('Plan Saturday')).toBeTruthy();
  });

  it('ReviewSheet puts a screen reader on the next task', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    await start(reviewServices(two()));
    focus.mockClear();

    await press('review-tomorrow');

    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    const at = focus.mock.calls.at(-1)?.[0] as unknown as { props: { children: string } };
    expect(at.props.children).toBe('Task 2');
  });
});
