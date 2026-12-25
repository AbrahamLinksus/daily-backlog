/** The notes limit, and what is still held after a save. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { AccessibilityInfo } from 'react-native';

import { saveFailedText } from '../../../src/domain/text';
import { answer, FRIDAY, ID, open, press, type, value } from './taskSheetSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const long = 'n'.repeat(3000);
const notesNote = (length: number) => screen.queryByText(new RegExp(`^${length} of 2000`));

describe('TaskSheet and notes over the limit', () => {
  it('TaskSheet shows the count and saves no changed notes over 2,000', async () => {
    const { edit, setDone } = await open({ notes: long, day: FRIDAY });

    await type('notes', `m${long.slice(1)}`);
    await press('task-save');
    await press('task-done');

    expect(notesNote(3000)).toBeTruthy();
    expect(screen.getByTestId('task-save')).toBeDisabled();
    expect(screen.getByTestId('task-done')).toBeDisabled();
    expect(screen.getByTestId('task-backlog')).toBeDisabled();
    expect(edit).not.toHaveBeenCalled();
    expect(setDone).not.toHaveBeenCalled();
  });

  it('TaskSheet says why, on screen and aloud, only when changed notes stop a save', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await open({ notes: long });
    // The preset's stand-in keeps the calls of earlier tests.
    say.mockClear();
    expect(screen.queryByText(/Shorten the notes/)).toBeNull();

    await type('notes', long.slice(1));
    await type('notes', long.slice(2));

    expect(screen.getByText('2998 of 2000. Shorten the notes to save.')).toBeTruthy();
    expect(say.mock.calls).toEqual([['Shorten the notes to save.']]);
  });
});

describe('TaskSheet and untouched long notes', () => {
  it('TaskSheet saves untouched long notes as stored', async () => {
    const { edit } = await open({ notes: long });

    await type('title', 'Call a plumber');
    await press('task-save');

    expect(notesNote(3000)).toBeTruthy();
    expect(edit).toHaveBeenCalledWith(ID, expect.objectContaining({ notes: long }));
  });
});

describe('TaskSheet and long notes brought down', () => {
  it('TaskSheet saves long notes once they are brought down to the limit', async () => {
    const { edit } = await open({ notes: long });

    await type('notes', long.slice(0, 2000));
    await press('task-save');

    expect(notesNote(2000)).toBeNull();
    expect(edit).toHaveBeenCalledWith(ID, expect.objectContaining({ notes: long.slice(0, 2000) }));
  });

  it('TaskSheet keeps the whole typed text when the stored notes become short', async () => {
    const { storeChange } = await open({ notes: long });

    await type('notes', `${long.slice(1)}m`);
    await storeChange({ notes: 'short' });

    expect(screen.getByTestId('task-notes').props.maxLength).toBe(3000);
    expect(screen.getByTestId('task-save')).toBeDisabled();
  });
});

describe('TaskSheet and text already saved', () => {
  it('TaskSheet lets a later change show when done fails after the text saved', async () => {
    const { setDone, toast, close, unsaved, storeChange } = await open();
    setDone.mockImplementation(answer(saveFailedText));

    await type('title', 'Mine ');
    await press('task-done');

    expect(close).not.toHaveBeenCalled();
    expect(toast.mock.calls).toEqual([[saveFailedText]]);
    expect(value('title')).toBe('Mine');
    expect(unsaved).toHaveBeenLastCalledWith(false);
    await storeChange({ title: 'Theirs' });
    expect(value('title')).toBe('Theirs');
  });

  it('TaskSheet shows one message for done with typed text', async () => {
    const { toast } = await open();

    await type('notes', 'Bathroom');
    await press('task-done');

    expect(toast.mock.calls).toEqual([['Done']]);
  });
});

describe('TaskSheet when the task is read again after the save has answered', () => {
  it('TaskSheet shows and saves the typed text until the task shows it', async () => {
    const { edit, setDone, storeChange, unsaved } = await open();
    edit.mockImplementation(answer('Saved'));
    setDone.mockImplementation(answer(saveFailedText));

    await type('title', 'Mine ');
    await type('notes', 'Bathroom');
    await press('task-done');
    await press('task-save');

    expect(value('notes')).toBe('Bathroom');
    expect(edit.mock.calls[1]?.[1]).toEqual(edit.mock.calls[0]?.[1]);
    await storeChange({ title: 'Mine', notes: 'Bathroom' });
    expect(value('title')).toBe('Mine');
    expect(unsaved).toHaveBeenLastCalledWith(false);
    await storeChange({ title: 'Mine', notes: 'Theirs' });
    expect(value('notes')).toBe('Theirs');
  });
});
