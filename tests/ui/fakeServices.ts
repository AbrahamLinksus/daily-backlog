import type { Services } from '../../src/ui/services';

/** The fake's due time: 25 Dec, 2:13 PM. */
export const DUE_AT = new Date(2026, 11, 25, 14, 13).getTime();

export const allOn = {
  notifications: true,
  channelOn: true,
  exactAlarms: true,
  batteryUnrestricted: true,
};

type Entry = ReturnType<Services['proof']['actions']>[number];

/** Each test overrides the methods it is about. */
export class FakeServices implements Services {
  readonly calls: string[] = [];
  entries: Entry[] = [];
  status = { ...allOn };
  current: 'crew' | 'file' = 'crew';
  missing = false;
  problems: Awaited<ReturnType<Services['proof']['events']>> = [];
  private readonly listeners = new Set<() => void>();
  /** A new log line. */
  readonly listener = () => this.listeners.forEach((listener) => listener());

  proof: Services['proof'] = {
    setReminder: async (minutes) => {
      this.calls.push(`reminder ${minutes}`);
      return { dueAt: DUE_AT };
    },
    sound: async () => this.current,
    soundMissing: async () => this.missing,
    events: async () => this.problems,
    useCrewTone: async () => void (this.current = 'crew'),
    chooseSound: async () => {
      this.current = 'file';
      return null;
    },
    actions: () => this.entries,
    subscribe: (listener) => {
      this.listeners.add(listener);
      return () => void this.listeners.delete(listener);
    },
  };

  reminders: Services['reminders'] = {
    status: async () => ({ ...this.status }),
    open: async (page) => void this.calls.push(`open ${page}`),
  };
}

export const tap = (kind: string, from: string, tappedAt: number, at = tappedAt): Entry => ({
  at,
  event: 'action',
  data: { kind, from, tappedAt },
});
