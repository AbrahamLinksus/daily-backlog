/**
 * Picking a backup folder, from the tap until the service answers. It lives beside the sheet, so
 * that Settings opened again still waits: a second choice would drop the first without a word.
 * The service does not say when the picker closes and the check begins, so the screen claims no
 * check. After a time it says the call has not finished, and later lets the button go, as the
 * picker may never answer. Both times count only while the app is in front.
 */
import { FolderNotSupportedError } from '../../../domain/errors';
import { saveFailedText } from '../../../domain/text';
import { backupText } from '../../../domain/textBackup';
import type { ShowToast } from '../../nav/ToastContext';
import type { Services } from '../../services';
import { ANSWER_LIMIT_MS, startLimit } from '../characters/withLimit';

/** Past the 30 s that the check of a slow folder may take. */
export const GIVE_UP_MS = 35_000;

export type ChoiceState = 'idle' | 'busy' | 'slow';

export class FolderChoice {
  private state: ChoiceState = 'idle';
  /** Which choice is the newest. An older one that answers late changes nothing here. */
  private turn = 0;
  private readonly watchers = new Set<() => void>();

  constructor(private readonly backup: Services['backup']) {}

  get = (): ChoiceState => this.state;

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => void this.watchers.delete(watcher);
  };

  /**
   * `tell` says an error, however late. A closed picker is no error and no result: the day's run
   * that follows does nothing without a folder, or with today's file made.
   */
  async choose(tell: ShowToast): Promise<void> {
    if (this.state !== 'idle') return;
    const turn = (this.turn += 1);
    this.set('busy');
    const end = this.startLimits();
    try {
      await this.backup.chooseFolder();
      // Not awaited: the folder is chosen, and the row shows the result when it is there.
      void this.backup.runDaily();
    } catch (error) {
      const refused = error instanceof FolderNotSupportedError;
      if (turn === this.turn) tell(refused ? backupText.cannotSaveThere : saveFailedText);
    } finally {
      end();
      if (turn === this.turn) this.set('idle');
    }
  }

  private startLimits(): () => void {
    const slow = startLimit(ANSWER_LIMIT_MS, () => this.set('slow'));
    const giveUp = startLimit(GIVE_UP_MS, () => this.set('idle'));
    return () => {
      slow();
      giveUp();
    };
  }

  private set(state: ChoiceState): void {
    this.state = state;
    this.watchers.forEach((watcher) => watcher());
  }
}
