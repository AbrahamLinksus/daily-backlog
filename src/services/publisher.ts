/** Hands Kotlin what the phone should show and hold (LLD §4.4, §13.2). */
import { buildAlarmPlan } from '../domain/alarmPlan';
import type { Settings } from '../domain/settings';
import type { CharacterState } from '../domain/task';
import type { ClockPort } from '../ports/clock';
import type { Logger } from '../ports/logger';
import type { NativeBridge, PublishPayload } from '../ports/native';
import type { TaskStore } from '../ports/store';
import type { ActionDrain, Drained } from './drain';
import { errorCode } from './errorCode';
import type { PackReader } from './packReader';
import { readSettings } from './readSettings';
import { widgetSnapshot } from './widgetSnapshot';

const MAX_REDRAINS = 3;
const STUCK_MS = 30_000;
/** The waits before the first retries; every later one waits `LATER_RETRY_MS` (D-62). */
const FIRST_RETRIES_MS = [5_000, 15_000];
const LATER_RETRY_MS = 60_000;
const STATES: CharacterState[] = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];

interface PublisherDeps {
  store: TaskStore;
  drain: ActionDrain;
  bridge: NativeBridge;
  clock: ClockPort;
  logger: Pick<Logger, 'log'>;
  packs: Pick<PackReader, 'tryLoad' | 'soundFor' | 'stillFor'>;
  /** False makes the widget ask to finish setup. */
  connected: (s: Settings) => boolean;
}

/** What became of one attempt. `older_store`: a newer publish has won already. */
type Answer = 'ok' | 'older_store' | 'failed';

/** Whether the phone's reminders are behind, and the retry while they are (D-62). In memory only. */
class Freshness {
  private behind = false;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Failures logged since the last accepted attempt: retries must not fill the log. */
  private readonly logged = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly logger: Pick<Logger, 'log'>,
    private readonly retry: () => void,
  ) {}

  upToDate(): boolean {
    return !this.behind;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Any attempt takes the place of a waiting retry. */
  started(): void {
    clearTimeout(this.timer);
  }

  /** No retry beside an attempt that hangs: its answer, if one comes, is handled as usual. */
  noAnswer(): void {
    this.logger.log('publish.stuck');
    this.setBehind(true);
  }

  logFailure(event: string, code?: string): void {
    const key = code ?? event;
    if (this.logged.has(key)) return;
    this.logged.add(key);
    this.logger.log(event, code === undefined ? {} : { code });
  }

  answered(answer: Answer): void {
    if (answer === 'failed') {
      this.scheduleRetry();
    } else {
      this.retries = 0;
      this.logged.clear();
    }
    this.setBehind(answer === 'failed');
  }

  private scheduleRetry(): void {
    const wait = FIRST_RETRIES_MS[this.retries] ?? LATER_RETRY_MS;
    this.timer = setTimeout(() => {
      this.retries += 1;
      this.retry();
    }, wait);
  }

  private setBehind(behind: boolean): void {
    if (behind === this.behind) return;
    this.behind = behind;
    this.listeners.forEach((listener) => this.tell(listener));
  }

  private tell(listener: () => void): void {
    try {
      listener();
    } catch (error) {
      this.logger.log('publish.listener_failed', { code: errorCode(error) });
    }
  }
}

export class Publisher {
  private last: Promise<unknown> = Promise.resolve();
  /** `quietPast` requests made, and how many an accepted publish has carried out. */
  private quietAsked = 0;
  private quietDone = 0;
  private readonly freshness: Freshness;

  constructor(private readonly d: PublisherDeps) {
    this.freshness = new Freshness(d.logger, () => void this.publishChecked());
  }

  /** False while the phone's reminders are behind what is saved (D-62). */
  upToDate(): boolean {
    return this.freshness.upToDate();
  }

  /** Told only when `upToDate()` changes. Returns the function that unsubscribes. */
  subscribe(listener: () => void): () => void {
    return this.freshness.subscribe(listener);
  }

  /**
   * One at a time. Never rejects: a failed publish is logged and repeated, by a retry of its own
   * or the next trigger, and the recorded actions stay with Kotlin until a publish is accepted.
   * `quietPast` stays wanted until then too.
   */
  async publish(opts: { quietPast?: boolean } = {}): Promise<void> {
    await this.publishChecked(opts);
  }

  /**
   * `publish` that answers whether Kotlin accepted it. Each call has an attempt of its own, which
   * starts after the call, so it carries every change saved before it.
   */
  publishChecked(opts: { quietPast?: boolean } = {}): Promise<boolean> {
    if (opts.quietPast) this.quietAsked += 1;
    const accepted = this.last.then(() => this.watched());
    this.last = accepted;
    return accepted;
  }

  /** An attempt that hangs is only reported: the next one never starts beside it. */
  private async watched(): Promise<boolean> {
    this.freshness.started();
    const watchdog = setTimeout(() => this.freshness.noAnswer(), STUCK_MS);
    const answer = await this.attempt();
    clearTimeout(watchdog);
    this.freshness.answered(answer);
    return answer === 'ok';
  }

  private async attempt(): Promise<Answer> {
    try {
      for (let redrains = 0; redrains <= MAX_REDRAINS; redrains += 1) {
        const seen = await this.d.drain.drain();
        const asked = this.quietAsked;
        const payload = await this.payload(seen, asked > this.quietDone);
        // A `quietPast` change was saved during the reading: read again, or it could ring.
        if (asked !== this.quietAsked) continue;
        const { result } = await this.d.bridge.publish(payload);
        if (result === 'ok') this.quietDone = asked;
        if (result === 'older_store') this.d.logger.log('publish.older_store');
        if (result !== 'newer_actions') return result;
      }
      this.freshness.logFailure('publish.gave_up');
    } catch (error) {
      this.freshness.logFailure('publish.failed', errorCode(error));
    }
    return 'failed';
  }

  private async payload(seen: Drained, quietPast: boolean): Promise<PublishPayload> {
    // Read first: tasks newer than this number only make the publish look older than it is.
    const storeSeq = await this.d.store.storeSeq();
    const tasks = await this.d.store.all();
    const settings = await readSettings(this.d.store);
    // Loaded here, so that a start with no screen has them too.
    await this.d.packs.tryLoad();
    const now = this.d.clock.now();
    return {
      storeSeq,
      seenActionSeq: seen.seq,
      ackActionIds: seen.ids,
      alarms: buildAlarmPlan(tasks, settings, now),
      quietPast,
      alarmStyle: 'alarmClock',
      snapshot: widgetSnapshot(tasks, settings, now.day, this.d.connected(settings), (state) =>
        this.d.packs.stillFor(settings.selectedPackId, state),
      ),
      sounds: this.soundsFor(settings),
    };
  }

  /** A pack that cannot be read costs the sound, never the reminders (LLD §13.6). */
  private soundsFor(s: Settings): PublishPayload['sounds'] {
    const packId = s.selectedPackId;
    const byState: PublishPayload['sounds']['byState'] = {};
    for (const state of STATES) {
      const sound = this.d.packs.soundFor(packId, state);
      if (sound) byState[state] = sound;
    }
    return { on: s.characterSoundsOn, packId, byState };
  }
}
