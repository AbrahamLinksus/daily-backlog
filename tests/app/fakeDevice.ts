/**
 * The Expo modules the adapters talk to, so that the real container runs with fakes at the ports
 * only: the native module, the file system, the database and the ids.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fakeExpoDatabase } from '../adapters/sqlite/fakeExpoDatabase';

type Call =
  'openDatabase' | 'pick' | 'readActions' | 'publish' | 'status' | 'openSettings' | 'saveSound';

export const files = new Map<string, { text: string; modified: number }>();

export const device = {
  /** A call named here rejects, or never answers. */
  broken: new Map<Call, 'throws' | 'hangs'>(),
  /** Finishes the calls that hang. */
  held: [] as (() => void)[],
  published: [] as string[],
  opened: [] as string[],
  actions: [] as object[],
  picked: null as string | null,
  /** What `saveSound` answers: a new file named by this hex digit, or a refusal. */
  sound: { digit: 'a' } as { digit: string } | { problem: string },
  status: {
    notifications: true,
    channelOn: true,
    exactAlarms: true,
    batteryUnrestricted: true,
  },
};

async function call<T>(name: Call, answer: () => T): Promise<T> {
  const how = device.broken.get(name);
  if (how === 'throws') throw Object.assign(new Error('secret detail'), { code: 'ERR_FAKE' });
  if (how === 'hangs') await new Promise<void>((resolve) => device.held.push(resolve));
  return answer();
}

const versioned = (value: object) => JSON.stringify({ version: 1, ...value });

let written = 0;
const write = (path: string, text: string) =>
  void files.set(path, { text, modified: (written += 1) });

export const nativeModule = {
  readActions: () =>
    call('readActions', () =>
      versioned({ seq: device.actions.length, actions: [...device.actions] }),
    ),
  publish: (json: string) =>
    call('publish', () => {
      device.published.push(json);
      const sent = JSON.parse(json) as { ackActionIds: string[] };
      device.actions = device.actions.filter(
        (a) => !sent.ackActionIds.includes((a as { id: string }).id),
      );
      return versioned({ result: 'ok' });
    }),
  status: () => call('status', () => versioned(device.status)),
  openSettings: (page: string) => call('openSettings', () => void device.opened.push(page)),
  saveSound: (_uri: string, folder: string) =>
    call('saveSound', () => {
      if ('problem' in device.sound) return versioned(device.sound);
      const hash = device.sound.digit.repeat(64);
      const file = `${folder}/${hash}.wav`;
      write(`doc/${file}`, 'tone');
      return versioned({ file, hash, type: 'wav', bytes: 4, durationMs: 500 });
    }),
  addListener: () => ({ remove: () => undefined }),
};

let ids = 0;
export const expoModule = {
  requireNativeModule: () => nativeModule,
  uuid: { v4: () => `00000000-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}` },
};

class File {
  readonly uri: string;

  constructor(...parts: string[]) {
    this.uri = parts.join('/');
  }

  static pickFileAsync() {
    return call('pick', () =>
      device.picked === null
        ? { canceled: true, result: null }
        : { canceled: false, result: { uri: device.picked } },
    );
  }

  get name() {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists() {
    return files.has(this.uri);
  }

  get lastModified() {
    return files.get(this.uri)?.modified ?? null;
  }

  textSync() {
    return files.get(this.uri)?.text ?? '';
  }

  writeSync(text: string) {
    write(this.uri, text);
  }

  delete() {
    files.delete(this.uri);
  }
}

class Directory {
  private readonly path: string;

  constructor(...parts: string[]) {
    this.path = `${parts.join('/')}/`;
  }

  get exists() {
    return [...files.keys()].some((key) => key.startsWith(this.path));
  }

  list() {
    return [...files.keys()].filter((key) => key.startsWith(this.path)).map((key) => new File(key));
  }
}

export const fileSystemModule = { File, Directory, Paths: { document: 'doc' } };

export const sqliteModule = {
  openDatabaseAsync: (name: string) =>
    call('openDatabase', () =>
      fakeExpoDatabase(join(mkdtempSync(join(tmpdir(), 'backlog-app-')), name)),
    ),
};
