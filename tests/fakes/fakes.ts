import type { Sound } from '../../src/domain/character';
import { clockOf, dayOf, type Now } from '../../src/domain/dates';
import type { ClockPort } from '../../src/ports/clock';
import type { SoundFiles } from '../../src/ports/files';
import type { LogEntry, Logger } from '../../src/ports/logger';
import type { SavedSound, SoundTools } from '../../src/ports/native';

export class FakeClock implements ClockPort {
  value: Now = { ms: 1000, day: dayOf(2026, 12, 24), time: clockOf(14, 10) };

  now(): Now {
    return this.value;
  }
}

export class FakeLogger implements Logger {
  readonly lines: LogEntry[] = [];
  private readonly listeners = new Set<() => void>();

  log(event: string, data: LogEntry['data'] = {}): void {
    this.lines.push({ at: 1, event, data });
    this.listeners.forEach((listener) => listener());
  }

  entries(): LogEntry[] {
    return this.lines;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export class FakeSoundFiles implements SoundFiles {
  picked: string | null = null;
  stored: Sound | null = null;
  readonly kept: string[] = [];

  async pick() {
    return this.picked;
  }

  folder(packId: string) {
    return `packs/${packId}/sounds`;
  }

  newest() {
    return this.stored;
  }

  removeOthers(_packId: string, keep: string) {
    this.kept.push(keep);
  }
}

export class FakeSoundTools implements SoundTools {
  answer: SavedSound | { problem: 'too_long' } = { problem: 'too_long' };

  async save() {
    return this.answer;
  }

  async play() {
    return { muted: false };
  }

  async stop() {}
}
