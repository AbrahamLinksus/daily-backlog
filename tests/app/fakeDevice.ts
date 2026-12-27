/**
 * The Expo modules the adapters talk to, so that the real container runs with fakes at the ports
 * only: the native module, the file system, the database and the ids.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { SqlValue } from '../../src/ports/sql';
import { FakeNativeFolder } from '../fakes/fakeNativeFolder';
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
  /** What a file or folder picker answers, and how often one was opened. */
  pick: async (): Promise<{ uri: string }> => ({ uri: '' }),
  picks: 0,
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

/** The folder the backup's picker chooses from, as our module sees it. */
export const backupFolder = new FakeNativeFolder();

export const nativeModule = {
  checkFolder: (folder: string) => backupFolder.checkFolder(folder),
  listFolder: () => backupFolder.listFolder(),
  createFile: (folder: string, name: string) => backupFolder.createFile(folder, name),
  readFile: (uri: string) => backupFolder.readFile(uri),
  writeFile: (uri: string, text: string) => backupFolder.writeFile(uri, text),
  deleteFile: (folder: string, uri: string, name: string) =>
    backupFolder.deleteFile(folder, uri, name),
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

const launch = () => {
  device.picks += 1;
  return device.pick();
};

const pathOf = (parts: (string | { uri: string })[]) =>
  parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');

class File {
  static pickFileAsync = launch;
  readonly uri: string;

  constructor(...parts: (string | { uri: string })[]) {
    this.uri = pathOf(parts);
  }

  get name() {
    return this.uri.split('/').at(-1) ?? '';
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

  async text() {
    return this.textSync();
  }

  writeSync(text: string) {
    files.set(this.uri, { text, modified: 0 });
  }

  async write(text: string) {
    this.writeSync(text);
  }

  create() {
    if (this.exists) throw new Error('exists');
    this.writeSync('');
  }

  delete() {
    files.delete(this.uri);
  }
}

/** The app's own folders exist once they hold a file; a `content://` folder never does. */
class Directory {
  static pickDirectoryAsync = launch;
  readonly uri: string;

  constructor(...parts: (string | { uri: string })[]) {
    this.uri = pathOf(parts);
  }

  get exists() {
    return !this.uri.startsWith('content:') && this.list().length > 0;
  }

  create() {}

  list() {
    const inside = [...files.keys()].filter((path) => path.startsWith(`${this.uri}/`));
    return inside.map((path) => new File(path));
  }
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

/** Every request the app makes. Nothing leaves this PC: each one fails as with no network. */
export const network = { requests: [] as string[] };

type Answer = (url: string, method: string, body: string) => { status: number; json: object };

/** Null for no network. A test may answer in Notion's place. */
export const notion = { answer: null as Answer | null };

export const fetchModule = {
  fetch: async (url: string, init: { method: string; body?: string }) => {
    network.requests.push(url);
    if (!notion.answer) throw new TypeError('no network');
    const { status, json } = notion.answer(url, init.method, init.body ?? '');
    return { status, headers: { get: () => null }, text: async () => JSON.stringify(json) };
  },
};

/** Android's secure storage, with how often it was read. */
export const keyStore = { items: new Map<string, string>(), reads: 0 };

export const secureStoreModule = {
  getItemAsync: async (name: string) => {
    keyStore.reads += 1;
    return keyStore.items.get(name) ?? null;
  },
  setItemAsync: async (name: string, value: string) => void keyStore.items.set(name, value),
  deleteItemAsync: async (name: string) => void keyStore.items.delete(name),
};
