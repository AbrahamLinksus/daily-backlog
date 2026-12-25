/** Kotlin's side of the bridge, with the publish rules of LLD §13.2. */
import { dayOf } from '../../src/domain/dates';
import type { NativeBridge, PublishPayload, RecordedAction } from '../../src/ports/native';

export const TASK_ID = '00000000-0000-4000-8000-000000000001';

export const action = (changes: Partial<RecordedAction> = {}): RecordedAction => ({
  id: '00000000-0000-4000-8000-0000000000a1',
  seq: 1,
  kind: 'complete',
  taskId: TASK_ID,
  at: 5000,
  tapDay: dayOf(2026, 12, 24),
  from: 'widget',
  ...changes,
});

export class FakeNative implements NativeBridge {
  pending: RecordedAction[] = [];
  readonly published: PublishPayload[] = [];
  private lastStoreSeq = 0;
  private listener: (() => void) | null = null;
  /** Runs before each publish: a test adds a tap or throws here. */
  beforePublish: () => void = () => undefined;

  async readActions() {
    const actions = [...this.pending];
    return { seq: Math.max(0, ...actions.map((a) => a.seq)), actions };
  }

  async publish(p: PublishPayload) {
    this.beforePublish();
    this.published.push(p);
    const unseen = this.pending.some(
      (a) => a.seq > p.seenActionSeq && !p.ackActionIds.includes(a.id),
    );
    if (unseen) return { result: 'newer_actions' as const };
    if (p.storeSeq < this.lastStoreSeq) return { result: 'older_store' as const };
    this.lastStoreSeq = p.storeSeq;
    this.pending = this.pending.filter((a) => !p.ackActionIds.includes(a.id));
    return { result: 'ok' as const };
  }

  onActionsRecorded(cb: () => void): () => void {
    this.listener = cb;
    return () => {
      this.listener = null;
    };
  }

  emit(): void {
    this.listener?.();
  }
}
