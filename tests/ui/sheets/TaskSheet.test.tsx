import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';

import { clockOf } from '../../../src/domain/dates';
import { saveFailedText } from '../../../src/domain/text';
import { answer, FRIDAY, ID, open, press, SUNDAY, type, value } from './taskSheetSetup';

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

describe('TaskSheet saving', () => {
  it('TaskSheet saves the changed title, notes and deadline, then closes', async () => {
    const { services, edit, toast, close } = await open();
    services.dialogs.pickDate = async () => SUNDAY;

    await type('title', 'Call a plumber');
    await type('notes', 'Bathroom');
    await press('deadline-pick');
    await press('task-save');

    expect(edit).toHaveBeenCalledWith(ID, {
      title: 'Call a plumber',
      notes: 'Bathroom',
      deadline: SUNDAY,
    });
    expect(toast).toHaveBeenCalledWith('Saved');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('TaskSheet hands untouched text back exactly as stored', async () => {
    const title = `  ${'long '.repeat(50)}`;
    const notes = `line\r\n${'n'.repeat(2100)}  `;
    const { edit } = await open({ title, notes });

    await press('task-save');

    expect(edit).toHaveBeenCalledWith(ID, { title, notes, deadline: null });
    expect(screen.getByTestId('task-title').props.maxLength).toBe(title.length);
  });
});

describe('TaskSheet when a save cannot go through', () => {
  it('TaskSheet keeps the typed text and says so when saving fails', async () => {
    const { edit, toast, close, unsaved } = await open();
    edit.mockImplementation(answer(saveFailedText));

    await type('title', 'Call a plumber');
    await press('task-save');

    expect(value('title')).toBe('Call a plumber');
    expect(toast).toHaveBeenCalledWith(saveFailedText);
    expect(close).not.toHaveBeenCalled();
    expect(unsaved).toHaveBeenLastCalledWith(true);
  });

  it('TaskSheet stays open when more is typed while it saves', async () => {
    const { edit, close } = await open();
    let finish = () => undefined as void;
    edit.mockImplementation(
      () => new Promise((resolve) => (finish = () => resolve({ task: null, message: 'Saved' }))),
    );

    await type('notes', 'Bath');
    await press('task-save');
    await type('notes', 'Bathroom');
    await act(async () => finish());

    expect(value('notes')).toBe('Bathroom');
    expect(close).not.toHaveBeenCalled();
  });
});

describe('TaskSheet with a blank title', () => {
  it('TaskSheet allows no save of a title typed blank', async () => {
    const { edit, setDone } = await open({ day: FRIDAY });

    await type('title', '  ');
    await press('task-save');
    await press('task-done');

    expect(screen.getByTestId('task-save')).toBeDisabled();
    expect(screen.getByTestId('task-backlog')).toBeDisabled();
    expect(edit).not.toHaveBeenCalled();
    expect(setDone).not.toHaveBeenCalled();
  });
});

describe('TaskSheet and a change made meanwhile', () => {
  it('TaskSheet shows it in untouched fields and keeps what was typed', async () => {
    const { storeChange } = await open();

    await type('title', 'Mine');
    await storeChange({ title: 'Theirs', notes: 'Theirs too', done: true });

    expect(value('title')).toBe('Mine');
    expect(value('notes')).toBe('Theirs too');
    expect(screen.getByText('Mark as not done')).toBeTruthy();
  });

  it('TaskSheet follows the task again once a field is typed back', async () => {
    const { storeChange, unsaved } = await open();

    await type('notes', 'Hall');
    await type('notes', 'Kitchen');
    await storeChange({ notes: 'Garage' });

    expect(value('notes')).toBe('Garage');
    expect(unsaved).toHaveBeenLastCalledWith(false);
  });
});

describe('TaskSheet day and done', () => {
  it('TaskSheet shows the day and reminder, and opens Pick a day to change them', async () => {
    const { openSheet, close, storeChange } = await open({ day: FRIDAY, time: clockOf(17, 30) });

    expect(screen.getByText('Friday 25 Dec')).toBeTruthy();
    expect(screen.getByText('5:30 PM')).toBeTruthy();
    await type('notes', 'Bathroom');
    await press('task-day');
    await storeChange({ day: SUNDAY, time: null });

    expect(openSheet).toHaveBeenCalledWith({ k: 'pick', id: ID });
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByText('Sunday 27 Dec')).toBeTruthy();
    expect(screen.getByText('No reminder')).toBeTruthy();
    expect(value('notes')).toBe('Bathroom');
  });

  it('TaskSheet offers Pick a day and no Back to backlog without a day', async () => {
    await open();

    expect(screen.getByText('No day yet')).toBeTruthy();
    expect(screen.getByText('Pick a day')).toBeTruthy();
    expect(screen.queryByTestId('task-backlog')).toBeNull();
  });
});

describe('TaskSheet done, backlog and delete', () => {
  it('TaskSheet marks an open task done and closes', async () => {
    const { edit, setDone, close } = await open();

    await press('task-done');

    expect(setDone).toHaveBeenCalledWith(ID, true);
    expect(edit).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('TaskSheet marks a done task not done', async () => {
    const { setDone } = await open({ done: true, doneOn: FRIDAY });

    await press('task-done');

    expect(setDone).toHaveBeenCalledWith(ID, false);
  });
});

describe('TaskSheet buttons with typed text', () => {
  it('TaskSheet saves typed text before it moves the task to the backlog', async () => {
    const { edit, toBacklog, close } = await open({ day: FRIDAY });

    await type('notes', 'Bathroom');
    await press('task-backlog');

    expect(edit).toHaveBeenCalledTimes(1);
    expect(toBacklog).toHaveBeenCalledWith(ID);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('TaskSheet does nothing more when that save fails', async () => {
    const { edit, setDone, close } = await open();
    edit.mockImplementation(answer(saveFailedText));

    await type('notes', 'Bathroom');
    await press('task-done');

    expect(setDone).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(value('notes')).toBe('Bathroom');
  });

  it('TaskSheet asks before deleting', async () => {
    const { openSheet } = await open();

    await press('task-delete');

    expect(openSheet).toHaveBeenCalledWith({ k: 'delete', id: ID });
  });
});
