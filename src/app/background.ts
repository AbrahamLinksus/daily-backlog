/**
 * The task Android runs now and then with the app not on screen (LLD §5.4): publish, which drains
 * first, sync, publish again, then backup. The backup comes last and has what is left of the run; the steps before it have limits.
 */
import { BackgroundTaskResult } from 'expo-background-task';

import type { Logger } from '../ports/logger';
import type { Backup } from '../services/backup';
import { errorCode } from '../services/errorCode';
import type { Publisher } from '../services/publisher';
import type { SyncService } from '../services/sync/syncService';
import { quietSync } from './syncRequests';
import { PUBLISH_WAIT_MS, withinLimit } from './withinLimit';

export const BACKGROUND_TASK = 'BacklogBackground';

/** Under the 10 minutes Android gives a job. */
export const BACKGROUND_LIMIT_MS = 5 * 60_000;

/** With the two publishes, this leaves the backup most of two minutes of the limit above. */
export const SYNC_LIMIT_MS = 150_000;

const INTERVAL_MINUTES = 15;

type Open = () => Promise<{
  publisher: Pick<Publisher, 'publish'>;
  sync: Pick<SyncService, 'syncNow'>;
  backup: Pick<Backup, 'runDaily'>;
  logger: Pick<Logger, 'log'>;
}>;

interface TaskDefiner {
  defineTask(name: string, task: () => Promise<BackgroundTaskResult>): void;
}

interface Scheduler {
  registerTaskAsync(name: string, options: { minimumInterval: number }): Promise<void>;
}

/**
 * The first publish brings the phone up to date without waiting for Notion, and is all there is
 * while Notion is not connected. The second carries what a sync saved before it was given up, and
 * repeats an update that failed.
 */
async function steps({ publisher, sync, backup, logger }: Awaited<ReturnType<Open>>) {
  const publish = () => withinLimit(publisher.publish(), PUBLISH_WAIT_MS, undefined);
  await publish();
  await withinLimit(quietSync(sync, logger, 'background'), SYNC_LIMIT_MS, undefined);
  await publish();
  await backup.runDaily();
}

/**
 * Always resolves, within the limit. The backup comes last, so that a slow folder delays no
 * reminder and no widget.
 */
export async function runBackgroundTask(
  open: Open,
  limitMs = BACKGROUND_LIMIT_MS,
): Promise<BackgroundTaskResult> {
  const work = open()
    .then(async (app) => {
      await steps(app);
      return BackgroundTaskResult.Success;
    })
    // `getContainer` has logged the code, and no step rejects.
    .catch(() => BackgroundTaskResult.Failed);
  return withinLimit(work, limitMs, BackgroundTaskResult.Failed);
}

/**
 * Called as the entry file loads: a start by Android looks for the task at once. Registering waits
 * for nothing on the screen, and an already registered task stays as it is.
 */
export function startBackgroundTask(open: Open, tasks: TaskDefiner, scheduler: Scheduler): void {
  tasks.defineTask(BACKGROUND_TASK, () => runBackgroundTask(open));
  void register(open, scheduler);
}

async function register(open: Open, scheduler: Scheduler): Promise<void> {
  let logger: Pick<Logger, 'log'>;
  try {
    ({ logger } = await open());
  } catch {
    // `getContainer` has logged the code; the next start tries again.
    return;
  }
  try {
    await scheduler.registerTaskAsync(BACKGROUND_TASK, { minimumInterval: INTERVAL_MINUTES });
  } catch (error) {
    logger.log('background.register_failed', { code: errorCode(error) });
  }
}
