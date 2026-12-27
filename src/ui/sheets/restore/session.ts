/**
 * A restore from the chosen file to its result. It lives beside the sheet and not in it, so that a
 * sheet closed and opened again shows the same restore, and a result is never lost.
 */
import { needsAsking, type RestorePlan } from '../../../domain/backup/restorePlan';
import { restoreText } from '../../../domain/textBackup';
import type { ShowToast } from '../../nav/ToastContext';
import type { Services } from '../../services';
import { ANSWER_LIMIT_MS, startLimit } from '../characters/withLimit';
import type { Chosen, RestoreState } from './state';
import { openSentence, restoreSentence } from './words';

const START: RestoreState = { k: 'start', picking: false, error: null };

export class RestoreSession {
  private state: RestoreState = START;
  /** Raised to give up a choice that is still on its way: it then restores nothing. */
  private turn = 0;
  private readonly watchers = new Set<() => void>();

  constructor(private readonly backup: Services['backup']) {}

  get = (): RestoreState => this.state;

  /** When the last sheet goes, all but a running restore is forgotten. */
  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
      if (this.watchers.size === 0 && this.state.k !== 'restoring') this.reset();
    };
  };

  /** `tell` is for a result that comes when no sheet is there to show it. */
  async choose(tell: ShowToast): Promise<void> {
    if (this.state.k === 'restoring') return;
    const turn = (this.turn += 1);
    this.set({ k: 'start', picking: true, error: null });
    try {
      const uri = await this.backup.chooseFile();
      if (turn !== this.turn) return;
      if (uri === null) return this.set(START);
      const chosen = await this.read(uri, turn);
      if (turn !== this.turn) return;
      if (needsAsking(chosen.plan)) {
        this.set({ k: 'ask', ...chosen, note: null, failed: false });
      } else await this.run(chosen, false, tell);
    } catch (error) {
      if (turn !== this.turn) return;
      this.set({ k: 'start', picking: false, error: openSentence(error) });
    }
  }

  /** The tap on Restore. A second one finds nothing to do. */
  async confirm(tell: ShowToast): Promise<void> {
    if (this.state.k !== 'ask') return;
    const { opened, plan } = this.state;
    await this.run({ opened, plan }, true, tell);
  }

  private async read(uri: string, turn: number): Promise<Chosen> {
    this.set({ k: 'reading', slow: false });
    const end = startLimit(ANSWER_LIMIT_MS, () => {
      if (turn === this.turn) this.set({ k: 'reading', slow: true });
    });
    try {
      const opened = await this.backup.open(uri);
      return { opened, plan: await this.backup.plan(opened.file) };
    } finally {
      end();
    }
  }

  private async run(chosen: Chosen, asked: boolean, tell: ShowToast): Promise<void> {
    const running = { k: 'restoring' as const, ...chosen, asked };
    this.set({ ...running, slow: false });
    const end = startLimit(ANSWER_LIMIT_MS, () => this.set({ ...running, slow: true }));
    const { next, words } = await this.attempt(chosen).finally(end);
    this.set(next);
    if (this.watchers.size > 0) return;
    // A changed list is kept, so that the sheet opened again shows it.
    const changed = next.k === 'ask' && !next.failed;
    tell(changed ? restoreText.listChangedAway : words);
    if (!changed) this.reset();
  }

  private async attempt({ opened, plan }: Chosen) {
    const ask = (shown: RestorePlan, note: string, failed: boolean) => ({
      next: { k: 'ask' as const, opened, plan: shown, note, failed },
      words: note,
    });
    try {
      const result = await this.backup.restore(opened.file, plan);
      if (result.kind === 'changed') return ask(result.plan, restoreText.listChanged, false);
      return { next: { k: 'done' as const, opened, plan }, words: restoreText.done };
    } catch (error) {
      return ask(plan, restoreSentence(error), true);
    }
  }

  private reset(): void {
    this.turn += 1;
    this.state = START;
  }

  private set(state: RestoreState): void {
    this.state = state;
    this.watchers.forEach((watcher) => watcher());
  }
}
