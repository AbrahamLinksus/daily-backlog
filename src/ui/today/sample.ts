/** Sample data of the trial screen (T-17), replaced by the real day in Today's own task. */
import { characterLines } from '../../domain/text';

export interface SampleRow {
  id: string;
  title: string;
  meta?: string;
  done: boolean;
}

const row = (id: number, title: string, done = false, meta?: string): SampleRow => ({
  id: `sample-${id}`,
  title,
  done,
  ...(meta === undefined ? {} : { meta }),
});

export const SAMPLE_ROWS: SampleRow[] = [
  row(1, 'Water the plants', true, '9:00 AM'),
  row(2, 'Reply to the school email', true),
  row(3, 'Pick up the parcel', false, '4:00 PM'),
  row(4, 'Book the car in for its service', false, '5:30 PM'),
  row(5, 'Read through the meeting notes before tomorrow', false, 'Due tomorrow'),
];

export function summaryOf(rows: SampleRow[]) {
  const done = rows.filter((r) => r.done).length;
  const line =
    done === rows.length ? characterLines.all_done.line : characterLines.over_halfway(done).line;
  return { line, count: `${done} of ${rows.length} done` };
}

export const TRIAL_WORDS = {
  character: {
    nothing_done: 'Character: snail',
    started: 'Character: frog',
    over_halfway: 'Character: owl',
    nearly_there: 'Character: bear',
    all_done: 'Character: lion',
    given_up: 'Character: resting snail',
  },
  oneRow: 'Show one row',
  allRows: 'Show all rows',
  tabs: ['Today', 'Backlog', 'Week'],
  add: 'Add task',
} as const;
