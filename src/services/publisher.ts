/** Hands Kotlin what the phone should show and hold (LLD §4.4, §13.2). */
import { buildAlarmPlan } from '../domain/alarmPlan';
import type { Sound } from '../domain/character';
import type { Settings } from '../domain/settings';
import type { CharacterState } from '../domain/task';
import type { ClockPort } from '../ports/clock';
import type { SoundFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { NativeBridge, PublishPayload } from '../ports/native';
import type { TaskStore } from '../ports/store';
import type { ActionDrain, Drained } from './drain';
import { errorCode } from './errorCode';
import { readSettings } from './readSettings';
import { widgetSnapshot } from './widgetSnapshot';

const MAX_REDRAINS = 3;
const STUCK_MS = 30_000;
const CREW_PACK = 'crew';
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
  sounds: Pick<SoundFiles, 'newest'>;
  /** False makes the widget ask to finish setup. */
  connected: (s: Settings) => boolean;
}

export class Publisher {
  private last: Promise<void> = Promise.resolve();
  /** `quietPast` requests made, and how many an accepted publish has carried out. */
  private quietAsked = 0;
  private quietDone = 0;

  constructor(private readonly d: PublisherDeps) {}

  /**
   * One at a time. Never rejects: a failed publish is logged and repeated at the next trigger, and
   * the recorded actions stay with Kotlin until a publish is accepted. `quietPast` stays wanted
   * until then too.
   */
  publish(opts: { quietPast?: boolean } = {}): Promise<void> {
    if (opts.quietPast) this.quietAsked += 1;
    this.last = this.last.then(() => this.watched());
    return this.last;
  }

  /** Only reports an attempt that hangs: the next one never starts beside it. */
  private async watched(): Promise<void> {
    const watchdog = setTimeout(() => this.d.logger.log('publish.stuck'), STUCK_MS);
    await this.attempt();
    clearTimeout(watchdog);
  }

  private async attempt(): Promise<void> {
    try {
      for (let redrains = 0; redrains <= MAX_REDRAINS; redrains += 1) {
        const seen = await this.d.drain.drain();
        const asked = this.quietAsked;
        const payload = await this.payload(seen, asked > this.quietDone);
        const { result } = await this.d.bridge.publish(payload);
        if (result === 'ok') this.quietDone = asked;
        if (result === 'older_store') this.d.logger.log('publish.older_store');
        if (result !== 'newer_actions') return;
      }
      this.d.logger.log('publish.gave_up');
    } catch (error) {
      this.d.logger.log('publish.failed', { code: errorCode(error) });
    }
  }

  private async payload(seen: Drained, quietPast: boolean): Promise<PublishPayload> {
    // Read first: tasks newer than this number only make the publish look older than it is.
    const storeSeq = await this.d.store.storeSeq();
    const tasks = await this.d.store.all();
    const settings = await readSettings(this.d.store);
    const now = this.d.clock.now();
    return {
      storeSeq,
      seenActionSeq: seen.seq,
      ackActionIds: seen.ids,
      alarms: buildAlarmPlan(tasks, settings, now),
      quietPast,
      alarmStyle: 'alarmClock',
      snapshot: widgetSnapshot(tasks, settings, now.day, this.d.connected(settings)),
      sounds: this.soundsFor(settings),
    };
  }

  /** A folder that cannot be read costs the sound, never the reminders (LLD §13.6). */
  private ownSound(packId: string): Sound | null {
    try {
      return this.d.sounds.newest(packId);
    } catch (error) {
      this.d.logger.log('sound.unreadable', { code: errorCode(error) });
      return null;
    }
  }

  /** The Crew has a tone per state. Another pack's newest sound serves every state (M1 proof). */
  private soundsFor(s: Settings): PublishPayload['sounds'] {
    const packId = s.selectedPackId;
    const own = packId === CREW_PACK ? null : this.ownSound(packId);
    const soundOf = (name: CharacterState): Sound | null =>
      packId === CREW_PACK ? { kind: 'crew', name } : own;
    const byState: PublishPayload['sounds']['byState'] = {};
    for (const state of STATES) {
      const sound = soundOf(state);
      if (sound) byState[state] = sound;
    }
    return { on: s.characterSoundsOn, packId, byState };
  }
}
