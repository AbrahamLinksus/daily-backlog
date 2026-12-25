/** What the review of the proof screen asked for. */
import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { notAcceptedText, saveFailedText, soundProblemText } from '../../src/domain/text';
import { Root } from '../../src/ui/Root';
import { FakeServices } from './fakeServices';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

const listeners = new Set<(state: AppStateStatus) => void>();
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
});

const comeBack = () => act(async () => listeners.forEach((listener) => listener('active')));
const show = async (services = new FakeServices()) => {
  await render(<Root open={async () => services} />);
  return services;
};
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const at = (...time: [number, number]) => new Date(2026, 11, 25, ...time).getTime();

describe('due time', () => {
  it.each([
    [2, at(14, 13), 'at 2:13:00 PM'],
    [2, at(0, 2), 'tomorrow at 12:02:00 AM'],
    [2, at(0, 3), 'at 12:03:00 AM'],
    [60, at(0, 30), 'tomorrow at 12:30:00 AM'],
    [7, at(23, 59), 'at 11:59:00 PM'],
  ])('a %i minute reminder says when it is due', async (minutes, dueAt, words) => {
    const services = new FakeServices();
    services.proof.setReminder = async () => ({ dueAt });
    await show(services);

    await press(`reminder-${minutes}`);

    expect(screen.getByText(`Saved. The reminder is due ${words}.`)).toBeTruthy();
  });
});

describe('notice after returning to the app', () => {
  it('a reminder that was not accepted is no longer claimed', async () => {
    const services = new FakeServices();
    services.proof.setReminder = async () => ({ dueAt: 0, problem: notAcceptedText.reminder });
    await show(services);
    await press('reminder-2');

    await comeBack();

    expect(screen.queryByTestId('reminder-notice')).toBeNull();
  });

  it('the due time stays', async () => {
    await show();
    await press('reminder-2');

    await comeBack();

    expect(screen.getByText('Saved. The reminder is due at 2:13:00 PM.')).toBeTruthy();
  });

  it.each([
    ['use-crew-tone', notAcceptedText.sound, false],
    ['choose-sound', notAcceptedText.sound, false],
    ['choose-sound', soundProblemText.too_long, true],
  ])('after %s the notice "%s" stays: %s', async (testID, words, stays) => {
    const services = new FakeServices();
    services.proof.useCrewTone = async () => words;
    services.proof.chooseSound = async () => words;
    await show(services);
    await press(testID);

    await comeBack();

    expect(screen.queryByText(words) !== null).toBe(stays);
  });
});

describe('a permission or category off', () => {
  it.each(['notifications', 'channelOn', 'exactAlarms'] as const)(
    '%s off warns that the reminder may not appear, until the app is returned to',
    async (field) => {
      const services = new FakeServices();
      services.status[field] = false;
      await show(services);

      await press('reminder-7');
      expect(screen.getByTestId('reminder-warning')).toHaveTextContent(/may not appear/);

      await comeBack();
      expect(screen.queryByTestId('reminder-warning')).toBeNull();
      expect(screen.getByTestId('reminder-notice')).toBeTruthy();
    },
  );

  it('a restricted battery alone gives no warning', async () => {
    const services = new FakeServices();
    services.status.batteryUnrestricted = false;
    await show(services);

    await press('reminder-7');

    expect(screen.queryByTestId('reminder-warning')).toBeNull();
  });

  it('a status that cannot be read still reports the reminder as saved', async () => {
    const services = new FakeServices();
    services.reminders.status = async () => Promise.reject(new Error('native'));
    await show(services);

    await press('reminder-2');

    expect(screen.getByText('Saved. The reminder is due at 2:13:00 PM.')).toBeTruthy();
    expect(screen.queryByText(saveFailedText)).toBeNull();
  });
});

describe('missing sound file', () => {
  it('a chosen file that is gone is said to be missing, also on return', async () => {
    const services = new FakeServices();
    services.current = 'file';
    await show(services);
    expect(screen.getByText('Using your sound file')).toBeTruthy();

    services.missing = true;
    await comeBack();

    expect(screen.getByTestId('sound-current')).toHaveTextContent(
      "Your sound file is missing. The phone's default plays.",
    );
  });
});

describe('recent problems', () => {
  it('with none says so, then lists new ones with their times', async () => {
    const services = await show();
    expect(screen.getByTestId('problems-empty')).toHaveTextContent('None');

    services.problems = [{ at: at(14, 10), code: 'publish.failed ERR_BAD_PAYLOAD' }];
    await act(async () => services.listener());

    expect(screen.getByTestId('problem-0').props.accessibilityLabel).toBe(
      'publish.failed ERR_BAD_PAYLOAD, 25 Dec, 2:10:00 PM',
    );
  });

  it('are read again on return to the app', async () => {
    const services = await show();
    services.problems = [{ at: at(14, 10), code: 'publish.stuck' }];

    await comeBack();

    expect(screen.getByTestId('problem-0')).toBeTruthy();
  });

  it('that cannot be read show an error with a retry', async () => {
    const services = new FakeServices();
    services.proof.events = async () => Promise.reject(new Error('secret detail'));
    await show(services);

    expect(screen.getByText('The recent problems could not be read.')).toBeTruthy();
    expect(screen.getByTestId('problems-retry')).toBeTruthy();
  });
});
