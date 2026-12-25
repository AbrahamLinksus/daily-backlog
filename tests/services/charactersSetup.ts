/** `Characters` on the real store over Node's SQLite, with made-up packs and folders. */
import { afterEach, beforeEach } from '@jest/globals';

import { ExpoSqlDriver, type ExpoDatabase } from '../../src/adapters/sqlite/expoSqlDriver';
import { SqlitePackStore } from '../../src/adapters/sqlite/sqlitePackStore';
import { Characters } from '../../src/services/characters';
import { PackReader } from '../../src/services/packReader';
import { fakeExpoDatabase } from '../adapters/sqlite/fakeExpoDatabase';
import { openFakeExpo, sandbox } from '../adapters/sqlite/fixtures';
import { FakeLogger } from '../fakes/fakes';
import { FakeAssets, FakePackFiles } from '../fakes/fakePacks';

type Change = (db: ExpoDatabase) => ExpoDatabase;

/** The database file and the disk of one test. */
class World {
  box = sandbox(openFakeExpo);
  files = new FakePackFiles();
  assets = new FakeAssets(this.files);
  logger = new FakeLogger();
  published = 0;
  private ids = 0;
  private readonly closers: (() => void)[] = [];

  driver() {
    return this.box.driver();
  }

  /** A new start of the app. `change` may make the pack store's database misbehave. */
  async start(change: Change = (db) => db) {
    const store = await this.box.store();
    const packs = await this.packStore(change);
    const reader = new PackReader({ packs, files: this.files, logger: this.logger });
    const characters = new Characters({
      reader,
      packs,
      files: this.files,
      pictures: this.assets,
      store,
      publisher: {
        publish: async () => {
          this.published += 1;
        },
      },
      ids: { newId: () => `00000000-0000-4000-8000-00000000000${(this.ids += 1)}` },
      logger: this.logger,
    });
    const selected = () => store.setting('selectedPackId');
    const names = async () => (await characters.list()).map((pack) => pack.name);
    const idOf = async (name: string) =>
      (await characters.list()).find((pack) => pack.name === name)?.id ?? '';
    return { characters, store, packs, selected, names, idOf };
  }

  async started() {
    const app = await this.start();
    await app.characters.addIncluded();
    return app;
  }

  dispose(): void {
    this.closers.forEach((close) => close());
    this.box.dispose();
  }

  private async packStore(change: Change) {
    const db = fakeExpoDatabase(this.box.path);
    this.closers.push(() => db.close());
    return new SqlitePackStore(await ExpoSqlDriver.open(change(db)));
  }
}

/** Every test of the file gets an empty database and disk. */
export function charactersFixture(): () => World {
  let world: World;
  beforeEach(() => {
    world = new World();
  });
  afterEach(() => world.dispose());
  return () => world;
}
