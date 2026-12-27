/** SPEC §5's examples for F-3, F-4 and F-11 on the screens, over the real store and actions. */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';

import { clockOf, dayOf, epochOf, type Day } from '../../../src/domain/dates';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { WeekScreen } from '../../../src/ui/screens/WeekScreen';
import { ContainerContext, type Services } from '../../../src/ui/services';
import { PickSheet } from '../../../src/ui/sheets/PickSheet';
import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { action } from '../../fakes/fakeNative';
import { wait } from '../components/support';
import { FakeServices, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { show as showToday } from '../today/harness';
import { AT, backlogTask, real, show as showBacklog, tap, titles } from './backlogSupport';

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

beforeEach(() => {
  jest.useFakeTimers();
  fakePhone();
});
afterEach(() => {
  jest.useRealTimers();
});

const MONDAY = dayOf(2026, 12, 28);
const nav: Nav = {
  tab: 'week',
  sheets: [],
  go: jest.fn(),
  open: jest.fn(),
  replace: jest.fn(),
  close: jest.fn(),
};

/** Pick a day on the task, choosing `day` at 9:00 AM, then Schedule. */
async function scheduleAtNine(services: Services, day: Day) {
  const sheet = await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={() => undefined}>
        <NavContext.Provider value={nav}>
          <SheetUnsaved.Provider value={() => undefined}>
            <PickSheet sheet={{ k: 'pick', id: taskId(1), inReview: false }} />
          </SheetUnsaved.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(500);
  await tap(`day-${day}`);
  await tap('time-pick');
  await tap('pick-submit');
  await sheet.unmount();
}

/** Week's headings and tasks as they are spoken, from the top. */
async function weekSpoken(services: Services) {
  await render(
    <ContainerContext.Provider value={services}>
      <NavContext.Provider value={nav}>
        <WeekScreen />
      </NavContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(0);
  return screen
    .getAllByRole(/^(header|button)$/)
    .map((node) => node.props.accessibilityLabel as string);
}

it('F-3: "Submit expense form" for Mon 28 Dec 9:00 AM leaves Backlog for Monday', async () => {
  const s = await real(backlogTask(1, { title: 'Submit expense form' }));
  const services: Services = {
    ...new FakeServices(),
    store: s.store,
    actions: s.actions,
    clock: s.clock,
    dialogs: { pickDate: async () => null, pickTime: async () => clockOf(9, 0) },
  };
  await screen.unmount();

  await scheduleAtNine(services, MONDAY);
  await act(() => s.publisher.publish());

  const backlog = await showBacklog(services);
  expect(screen.queryByText('Submit expense form')).toBeNull();
  await backlog.unmount();
  const spoken = await weekSpoken(services);
  const at = spoken.indexOf('Submit expense form, 9:00 AM');
  expect(spoken).toContain('Monday, 28 Dec');
  expect(at).toBeGreaterThan(spoken.indexOf('Monday, 28 Dec'));
  expect(at).toBeLessThan(spoken.indexOf('Tuesday, 29 Dec'));
  expect(s.native.published.at(-1)?.alarms.map((a) => a.id)).toContain(
    `task:${taskId(1)}:2026-12-28T09:00`,
  );
});

it('F-4: after "Numb it for 1h", Today still shows 5:30 PM', async () => {
  const thursday = dayOf(2026, 12, 24);
  const tapped = epochOf(thursday, clockOf(17, 30));
  const s = await real(
    backlogTask(1, { title: 'Book dentist appointment', day: thursday, time: clockOf(17, 30) }),
  );
  await screen.unmount();
  s.clock.value = { ms: tapped, day: thursday, time: clockOf(17, 30) };
  s.native.pending = [action({ kind: 'snooze', taskId: taskId(1), at: tapped })];
  await act(() => s.drain.drain());

  await showToday(Object.assign(new FakeServices(), { store: s.store, clock: s.clock }));

  expect((await s.saved(1))?.snoozedUntil).toBe(epochOf(thursday, clockOf(18, 30)));
  expect(screen.getByText('5:30 PM')).toBeTruthy();
  expect(screen.queryByText(/6:30/)).toBeNull();
});

it('F-11: "Submit expense form", due 31 Dec, lands between the gym and the desk drawer', async () => {
  const s = await real(
    backlogTask(1, { title: 'Sort the desk drawer' }),
    backlogTask(2, { title: 'Cancel the old gym membership', deadline: MONDAY }),
  );
  expect(titles()).toEqual(['Cancel the old gym membership', 'Sort the desk drawer']);
  expect(s.clock.value.ms).toBe(AT);

  await act(() =>
    s.actions.add({
      title: 'Submit expense form',
      day: null,
      time: null,
      deadline: dayOf(2026, 12, 31),
    }),
  );
  await wait(500);

  expect(titles()).toEqual([
    'Cancel the old gym membership',
    'Submit expense form',
    'Sort the desk drawer',
  ]);
});
