import { describe, expect, it } from '@jest/globals';

import { migrate } from '../../../src/adapters/sqlite/migrations';
import type { SqlDriver } from '../../../src/ports/sql';
import { DRIVERS, task, useSandbox } from './fixtures';

const version = async (driver: SqlDriver) =>
  (await driver.read<{ user_version: number }>('PRAGMA user_version'))[0]?.user_version;

const tables = async (driver: SqlDriver) =>
  (
    await driver.read<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
  ).map((row) => row.name);

describe.each(DRIVERS)('migrate on %s', (_name, open) => {
  const box = useSandbox(open);

  it('migrate when run twice keeps the data and store_seq', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));
    const driver = await box().driver();

    await migrate(driver);
    await migrate(driver);

    expect([await version(driver), await store.all(), await store.storeSeq()]).toEqual([
      2,
      [task()],
      1,
    ]);
  });

  it('open when two connections migrate a new file at once creates the schema once', async () => {
    const stores = await Promise.all([box().store(), box().store()]);

    const driver = await box().driver();

    expect(await tables(driver)).toEqual([
      'applied_actions',
      'included_seen',
      'meta',
      'outbox',
      'pack_pictures',
      'pack_sounds',
      'packs',
      'settings',
      'tasks',
    ]);
    expect(await stores[1].storeSeq()).toBe(0);
  });
});

describe.each(DRIVERS)('migrate that cannot run on %s', (_name, open) => {
  const box = useSandbox(open);

  it('migrate when a statement fails halfway changes nothing', async () => {
    const driver = await box().driver();
    await driver.write((tx) => tx.run('CREATE TABLE settings (old TEXT)'));

    await expect(migrate(driver)).rejects.toThrow(/settings/);

    expect([await tables(driver), await version(driver)]).toEqual([['settings'], 0]);
  });

  it('migrate when the file is from a newer version leaves it alone', async () => {
    const driver = await box().driver();
    await driver.write((tx) => tx.run('PRAGMA user_version = 9'));

    await migrate(driver);

    expect([await tables(driver), await version(driver)]).toEqual([[], 9]);
  });
});
