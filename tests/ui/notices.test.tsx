import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Root } from '../../src/ui/Root';
import { DUE_AT, FakeServices } from './fakeServices';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

const PROBLEM = "Saved, but it isn't set.";
const FAILED = "That didn't save. Try again.";

type Answer = 'problem' | 'nothing' | 'reject';

/** The next call of either change gives `next.answer`. */
async function show() {
  const services = new FakeServices();
  const next: { answer: Answer } = { answer: 'nothing' };
  const change = async () => {
    if (next.answer === 'reject') throw new Error('secret detail');
    return next.answer === 'problem' ? PROBLEM : undefined;
  };
  services.proof.setReminder = async () => {
    const problem = await change();
    return problem ? { dueAt: DUE_AT, problem } : { dueAt: DUE_AT };
  };
  services.proof.useCrewTone = change;
  await render(<Root open={async () => services} />);
  const press = async (testID: string, answer: Answer) => {
    next.answer = answer;
    await fireEvent.press(screen.getByTestId(testID));
  };
  return press;
}

const liveRegionOf = (testID: string) =>
  screen.getByTestId(testID).parent?.props.accessibilityLiveRegion;

describe('ReminderSection notice', () => {
  it('ReminderSection shows a returned problem instead of saying saved', async () => {
    const press = await show();

    await press('reminder-2', 'problem');

    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(PROBLEM);
    expect(screen.queryByText(/The reminder is due/)).toBeNull();
    expect(liveRegionOf('reminder-notice')).toBe('polite');
  });

  it('ReminderSection replaces each notice with the next result', async () => {
    const press = await show();

    await press('reminder-2', 'nothing');
    expect(screen.getByText('Saved. The reminder is due at 2:13:00 PM.')).toBeTruthy();
    expect(liveRegionOf('reminder-notice')).toBe('polite');

    await press('reminder-7', 'reject');
    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(FAILED);
    expect(screen.queryByText(/The reminder is due|secret/)).toBeNull();

    await press('reminder-7', 'problem');
    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(PROBLEM);
    expect(screen.queryByText(FAILED)).toBeNull();

    await press('reminder-60', 'nothing');
    expect(screen.getByText('Saved. The reminder is due at 2:13:00 PM.')).toBeTruthy();
    expect(screen.queryByText(PROBLEM)).toBeNull();
  });
});

describe('SoundSection notice', () => {
  it('SoundSection shows a returned problem in a live region', async () => {
    const press = await show();

    await press('use-crew-tone', 'problem');

    expect(screen.getByTestId('sound-notice')).toHaveTextContent(PROBLEM);
    expect(liveRegionOf('sound-notice')).toBe('polite');
  });

  it('SoundSection replaces each notice with the next result', async () => {
    const press = await show();

    await press('use-crew-tone', 'reject');
    expect(screen.getByTestId('sound-notice')).toHaveTextContent(FAILED);
    expect(screen.queryByText(/secret/)).toBeNull();

    await press('use-crew-tone', 'problem');
    expect(screen.getByTestId('sound-notice')).toHaveTextContent(PROBLEM);
    expect(screen.queryByText(FAILED)).toBeNull();

    await press('use-crew-tone', 'nothing');
    expect(screen.queryByTestId('sound-notice')).toBeNull();
  });
});
