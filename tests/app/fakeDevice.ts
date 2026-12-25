/**
 * The Expo modules the adapters talk to, so that the real container runs with fakes at the ports
 * only: the native module, the file system, the database and the ids.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fakeExpoDatabase } from '../adapters/sqlite/fakeExpoDatabase';

type Call = 'openDatabase' | 'publish';

export const files = new Map<string, { text: string; modified: number }>();

export const device = {
  /** A call named here rejects. */
  broken: new Set<Call>(),
  published: [] as string[],
  /** The recorded taps Kotlin still holds. */
  actions: [] as object[],
};

async function call<T>(name: Call, answer: () => T): Promise<T> {
  if (device.broken.has(name)) {
    throw Object.assign(new Error('secret detail'), { code: 'ERR_FAKE' });
  }
  return answer();
}

const versioned = (value: object) => JSON.stringify({ version: 1, ...value });

export const nativeModule = {
  readActions: async () => versioned({ seq: device.actions.length, actions: [...device.actions] }),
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

export const expoModule = { requireNativeModule: () => nativeModule };

class File {
  readonly uri: string;

  constructor(...parts: string[]) {
    this.uri = parts.join('/');
  }

  get exists() {
    return files.has(this.uri);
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
    call('openDatabase', () =>
      fakeExpoDatabase(join(mkdtempSync(join(tmpdir(), 'backlog-app-')), name)),
    ),
};
