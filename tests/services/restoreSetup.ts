/** `Backup` restoring on the real store, with fakes for the files, the phone and Notion. */
import { afterEach, beforeEach } from '@jest/globals';

import { buildBackup, serializeBackup } from '../../src/domain/backup/format';
import { clockOf, dayOf } from '../../src/domain/dates';
import { SqliteTaskStore } from '../../src/adapters/sqlite/sqliteTaskStore';
import type { SqlDriver, SqlTx } from '../../src/ports/sql';
import type { StoredTask } from '../../src/ports/store';
import { Backup } from '../../src/services/backup';
import { ActionDrain } from '../../src/services/drain';
import { Publisher } from '../../src/services/publisher';
import { fixedClock, openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { FakeClock, FakeLogger, FakeSync } from '../fakes/fakes';
import { FakeFolder, FOLDER } from '../fakes/fakeFolder';
import { FakeNative } from '../fakes/fakeNative';
import { packShelf } from '../fakes/fakePacks';
import { FakeCopies, FakePicked, FakeRestoreSync } from '../fakes/fakeRestore';
import { silenceRetries } from '../fakes/retries';

export const NOW = Date.parse('2026-12-24T13:10:00.000Z');
export const MADE = Date.parse('2026-12-20T10:00:00.000Z');
export const URI = 'content://made-up/file';
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const page = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

export const SETTINGS = {
  morning: clockOf(7, 0),
  evening: clockOf(20, 0),
  remindersOn: true,
  hideNamesOnWidget: true,
  characterSoundsOn: false,
};

export const fileText = (tasks: StoredTask[], settings = SETTINGS) =>
  serializeBackup(
    buildBackup(tasks, settings, { ms: MADE, day: dayOf(2026, 12, 20), time: clockOf(11, 0) }),
  );

/** Fails the `failAt`th statement of the next transactions; one past the last is the commit. */
function faultyDriver(inner: SqlDriver) {
  const fault = { failAt: 0, count: 0, hit: false };
  const step = () => {
    fault.count += 1;
    if (fault.count !== fault.failAt) return;
    fault.hit = true;
    throw new Error('died');
  };
  const wrap = (tx: SqlTx): SqlTx => ({
    read: async (sql, args) => {
      step();
      return tx.read(sql, args);
    },
    run: async (sql, args) => {
      step();
      return tx.run(sql, args);
    },
  });
  const driver: SqlDriver = {
    read: (sql, args) => inner.read(sql, args),
    write: (work) =>
      inner.write(async (tx) => {
        const result = await work(wrap(tx));
        step();
        return result;
      }),
  };
  const arm = (failAt: number) => Object.assign(fault, { failAt, count: 0, hit: false });
  return { driver, fault, arm };
}

type Box = ReturnType<typeof sandbox>;
interface Phone {
  folder: FakeFolder;
  copies: FakeCopies;
}

async function services(box: Box, phone: Phone) {
  const inner = await box.driver();
  const { driver, fault, arm } = faultyDriver(inner);
  const store = await SqliteTaskStore.open({ driver, clock: fixedClock });
  const clock = new FakeClock();
  clock.value = { ms: NOW, day: dayOf(2026, 12, 24), time: clockOf(14, 10) };
  const logger = new FakeLogger();
  const native = new FakeNative();
  const drain = new ActionDrain({ store, bridge: native, logger, clock });
  const publisher = new Publisher({
    ...{ store, drain, bridge: native, clock, logger, packs: packShelf(logger).reader },
    connected: () => true,
  });
  const picked = new FakePicked();
  const sync = new FakeRestoreSync();
  const sender = new FakeSync();
  const backup = new Backup({
    ...{ store, clock, logger, picked, drain, publisher, sync, sender },
    ...phone,
  });
  return {
    ...{ backup, store, clock, logger, native, publisher, picked, sync, sender, drain },
    ...{ inner, fault, arm, phone, folder: phone.folder, copies: phone.copies },
  };
}

type Services = Awaited<ReturnType<typeof services>>;

function helpers({ backup, store, inner, picked }: Services) {
  const put = (...tasks: StoredTask[]) =>
    store.mutate(async (tx) => {
      for (const t of tasks) await tx.put(t);
    });
  const queued = () => inner.read<Record<string, unknown>>('SELECT * FROM outbox ORDER BY seq');
  return {
    put,
    queued,
    /** Opens the text as the owner would, and makes the plan. */
    async pick(text: string) {
      picked.files.set(URI, text);
      const { file } = await backup.open(URI);
      return { file, shown: await backup.plan(file) };
    },
    titles: async () => (await store.all()).map((t) => t.title).sort(),
    /** Everything a restore may change. */
    state: async () => ({
      tasks: await inner.read('SELECT * FROM tasks ORDER BY id'),
      outbox: await queued(),
      settings: await inner.read(
        "SELECT * FROM settings WHERE key NOT IN ('lastBackup') ORDER BY key",
      ),
    }),
    /** A renamed task, one added since the backup, and a backup folder. */
    async seed() {
      await put(
        task({ id: id(1), title: 'Renamed since', notionPageId: page(1) }),
        task({ id: id(2), title: 'Added since', createdAt: MADE + 3_600_000 }),
      );
      await store.mutate((tx) => tx.setSetting('backupFolderUri', FOLDER));
    },
    FILE_TEXT: fileText([
      task({ id: id(1), title: 'Water the plants', notionPageId: page(1) }),
      task({ id: id(3), title: 'Deleted since' }),
    ]),
  };
}

/** A new database for every test of the calling file; `setup` again on it is a restart. */
export function restoreFixture() {
  let box: Box;
  const made: Publisher[] = [];
  beforeEach(() => {
    box = sandbox(openFakeExpo);
  });
  afterEach(() => {
    made.splice(0).forEach(silenceRetries);
    box.dispose();
  });
  return async (phone: Phone = { folder: new FakeFolder(), copies: new FakeCopies() }) => {
    const built = await services(box, phone);
    made.push(built.publisher);
    return { ...built, ...helpers(built) };
  };
}

export const RESTORED = ['Deleted since', 'Water the plants'];
export const BEFORE = ['Added since', 'Renamed since'];
