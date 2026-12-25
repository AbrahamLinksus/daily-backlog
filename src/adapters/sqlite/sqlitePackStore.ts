import type { Pack } from '../../domain/packs';
import type { PackStore, PackTx } from '../../ports/packs';
import type { SqlDriver, SqlTx } from '../../ports/sql';
import { readPacks } from './packRows';
import { text, type Row } from './rowFields';
import { writeSetting } from './sqliteTaskTx';

class SqlitePackTx implements PackTx {
  constructor(private readonly tx: SqlTx) {}

  packs(): Promise<Pack[]> {
    return readPacks(this.tx);
  }

  async insert(pack: Pack): Promise<void> {
    await this.tx.run('INSERT INTO packs (id, name, origin) VALUES (?, ?, ?)', [
      pack.id,
      pack.name,
      pack.origin,
    ]);
    await this.insertPictures(pack);
    await this.insertSounds(pack);
  }

  async update(pack: Pack): Promise<void> {
    await this.tx.run('UPDATE packs SET name = ? WHERE id = ?', [pack.name, pack.id]);
    await this.tx.run('DELETE FROM pack_pictures WHERE pack_id = ?', [pack.id]);
    await this.tx.run('DELETE FROM pack_sounds WHERE pack_id = ?', [pack.id]);
    await this.insertPictures(pack);
    await this.insertSounds(pack);
  }

  async remove(id: string): Promise<boolean> {
    const found = await this.tx.read('SELECT 1 FROM packs WHERE id = ?', [id]);
    // The pictures and sounds go with it (ON DELETE CASCADE).
    await this.tx.run('DELETE FROM packs WHERE id = ?', [id]);
    return found.length > 0;
  }

  async seen(): Promise<string[]> {
    const rows = await this.tx.read<Row>('SELECT asset_name FROM included_seen');
    return rows.map((row) => text(row, 'asset_name'));
  }

  async markSeen(assetName: string): Promise<void> {
    await this.tx.run('INSERT OR IGNORE INTO included_seen (asset_name) VALUES (?)', [assetName]);
  }

  async hasSelection(): Promise<boolean> {
    const rows = await this.tx.read("SELECT 1 FROM settings WHERE key = 'selectedPackId'");
    return rows.length > 0;
  }

  async isSelected(packId: string): Promise<boolean> {
    const rows = await this.tx.read(
      "SELECT 1 FROM settings WHERE key = 'selectedPackId' AND value_json = ?",
      [JSON.stringify(packId)],
    );
    return rows.length > 0;
  }

  select(packId: string): Promise<void> {
    return writeSetting(this.tx, 'selectedPackId', packId);
  }

  private async insertPictures({ id, pictures }: Pack): Promise<void> {
    for (const [state, p] of Object.entries(pictures)) {
      await this.tx.run(
        `INSERT INTO pack_pictures
          (pack_id, state, file, still_file, mirror, width, height, animated)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, state, p.file, p.stillFile, Number(p.mirror), p.width, p.height, Number(p.animated)],
      );
    }
  }

  private async insertSounds({ id, sounds }: Pack): Promise<void> {
    for (const [state, s] of Object.entries(sounds)) {
      await this.tx.run(
        `INSERT INTO pack_sounds (pack_id, state, file, hash, type, bytes, duration_ms)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, state, s.file, s.hash, s.type, s.bytes, s.durationMs],
      );
    }
  }
}

/** Shares the task store's driver, which has brought the schema up to date. */
export class SqlitePackStore implements PackStore {
  constructor(private readonly driver: SqlDriver) {}

  all(): Promise<Pack[]> {
    return readPacks(this.driver);
  }

  mutate<T>(work: (tx: PackTx) => Promise<T>): Promise<T> {
    return this.driver.write((tx) => work(new SqlitePackTx(tx)));
  }
}
