/** What the sync has not finished, for the screens. It only reads. */
import type { ClockPort } from '../../ports/clock';
import type { TaskStore } from '../../ports/store';
import { askedCount, type Counted } from './emptyRead';

export function readPending(
  store: Pick<TaskStore, 'view'>,
  clock: ClockPort,
  counted: Counted | null = null,
) {
  return store.view(async (view) => {
    const entries = await view.outbox.all();
    const failed = entries.filter((entry) => entry.state === 'failed').length;
    const asked = await askedCount(view, clock.now().day, counted);
    return { waiting: entries.length - failed, failed, asked };
  });
}
