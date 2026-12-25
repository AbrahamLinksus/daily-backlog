/** The last 200 log lines, one JSON object per line, in a file in the app's private folder. */
import { File, Paths } from 'expo-file-system';

import type { ClockPort } from '../../ports/clock';
import type { LogEntry, Logger } from '../../ports/logger';

const LIMIT = 200;

function parseEntry(line: string): LogEntry[] {
  try {
    const value: unknown = JSON.parse(line);
    return isEntry(value) ? [value] : [];
  } catch {
    return [];
  }
}

function isEntry(value: unknown): value is LogEntry {
  if (typeof value !== 'object' || value === null) return false;
  if (!('at' in value) || !('event' in value) || !('data' in value)) return false;
  return (
    typeof value.at === 'number' &&
    typeof value.event === 'string' &&
    typeof value.data === 'object' &&
    value.data !== null
  );
}

export class FileLogger implements Logger {
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly clock: ClockPort,
    private readonly name = 'log.jsonl',
  ) {}

  log(event: string, data: LogEntry['data'] = {}): void {
    try {
      const entries = [...this.entries(), { at: this.clock.now().ms, event, data }];
      const lines = entries.slice(-LIMIT).map((entry) => JSON.stringify(entry));
      this.file().writeSync(lines.join('\n'));
    } catch {
      // A log line is never worth failing the work it describes.
    }
    this.listeners.forEach((listener) => queueMicrotask(listener));
  }

  entries(): LogEntry[] {
    const file = this.file();
    return file.exists ? file.textSync().split('\n').flatMap(parseEntry) : [];
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private file(): File {
    return new File(Paths.document, this.name);
  }
}
