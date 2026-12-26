/**
 * The Expo modules the adapters talk to, so that the real container runs with fakes at the ports
 * only: the native module, the file system, the database and the ids.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { SqlValue } from '../../src/ports/sql';
import { fakeExpoDatabase } from '../adapters/sqlite/fakeExpoDatabase';

type Call =
  'openDatabase' | 'readActions' | 'publish' | 'includedPacks' | 'importPack' | 'readPacks';

export const files = new Map<string, { text: string; modified: number }>();

export const device = {
  /** A call named here rejects. */
  broken: new Set<Call>(),
  /** A call named here never answers. */
  stuck: new Set<Call>(),
  /** Every call, in order. */
  calls: [] as Call[],
  /** The names of the pack files that came with the app. */
  packs: [] as string[],
  /** Where the database is; kept, it is the same database after a restart. */
  folder: '',
  published: [] as string[],
  /** The recorded taps Kotlin still holds. */
  actions: [] as object[],
};

async function call<T>(name: Call, answer: () => T): Promise<T> {
  device.calls.push(name);
  if (device.stuck.has(name)) return new Promise<never>(() => undefined);
  if (device.broken.has(name)) {
    throw Object.assign(new Error('secret detail'), { code: 'ERR_FAKE' });
  }
  return answer();
}

const versioned = (value: object) => JSON.stringify({ version: 1, ...value });

export const nativeModule = {
  readActions: () =>
    call('readActions', () =>
      versioned({ seq: device.actions.length, actions: [...device.actions] }),
    ),
  includedPacks: () => call('includedPacks', () => versioned({ names: device.packs })),
  /** A pack with one sound, for the state `nothing_done`. */
  importPack: (_asset: string, folder: string) =>
    call('importPack', () => {
      const file = `${folder}/sounds/${'b'.repeat(64)}.wav`;
      files.set(`doc/${file}`, { text: 'x', modified: 0 });
      const sound = { file, hash: 'b'.repeat(64), type: 'wav', bytes: 1, durationMs: 1 };
      const sounds = { nothing_done: sound };
      return versioned({ name: 'Test tones', pictures: {}, sounds, soundsDropped: 0 });
    }),
  pickDate: async () => versioned({ value: '2026-12-31' }),
  pickTime: async () => versioned({ value: null }),
  publish: (json: string) =>
    call('publish', () => {
      device.published.push(json);
      const sent = JSON.parse(json) as { ackActionIds: string[] };
      device.actions = device.actions.filter(
        (a) => !sent.ackActionIds.includes((a as { id: string }).id),
      );
      return versioned({ result: 'ok' });
    }),
  addListener: () => ({ remove: () => undefined }),
};

let ids = 0;

export const expoModule = {
  requireNativeModule: () => nativeModule,
  // Asked for by the image picker as it loads; no test here opens it.
  createPermissionHook: () => () => null,
  uuid: { v4: () => `00000000-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}` },
};

class File {
  readonly uri: string;

  constructor(...parts: string[]) {
    this.uri = parts.join('/');
  }

  get exists() {
    return files.has(this.uri);
  }

  get size() {
    return files.get(this.uri)?.text.length ?? 0;
  }

  textSync() {
    return files.get(this.uri)?.text ?? '';
  }

  writeSync(text: string) {
    files.set(this.uri, { text, modified: 0 });
  }
}

class Directory {
  readonly exists = false;
}

export const fileSystemModule = { File, Directory, Paths: { document: 'doc' } };

export const sqliteModule = {
  openDatabaseAsync: (name: string) =>
    call('openDatabase', () => {
      device.folder ||= mkdtempSync(join(tmpdir(), 'backlog-app-'));
      const db = fakeExpoDatabase(join(device.folder, name));
      /** The first of the reads of the pack rows counts as `readPacks`. */
      const getAllAsync = async <T>(sql: string, args: SqlValue[]) => {
        if (sql.startsWith('SELECT * FROM packs ')) await call('readPacks', () => undefined);
        return db.getAllAsync<T>(sql, args);
      };
      return { ...db, getAllAsync };
    }),
};
