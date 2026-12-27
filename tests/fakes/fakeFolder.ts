import type { FolderAccess, FolderFile } from '../../src/ports/files';

export const FOLDER = 'content://made-up/tree/Backups';

/** One folder in memory, with the faults a real one can have. */
export class FakeFolder implements FolderAccess {
  readonly disk = new Map<string, string>();
  /** Every write and removal, in order. */
  readonly changes: string[] = [];
  /** What the picker gives; an `Error` is thrown, as for a folder that is refused. */
  picked: string | null | Error = FOLDER;
  listings = 0;
  reads = 0;
  missing = false;
  /** The folder is still loading, so these names are left out of its listings. */
  partial: Set<string> | null = null;
  /** A write keeps only the first half of the text: `throws` as a full folder, else silently. */
  half: 'throws' | 'silent' | null = null;
  readonly unreadable = new Set<string>();
  readonly stuck = new Set<string>();

  async pick() {
    if (this.picked instanceof Error) throw this.picked;
    return this.picked;
  }

  async files() {
    this.reach();
    this.listings += 1;
    const complete = this.partial === null;
    const listed = [...this.disk.keys()].filter((name) => !this.partial?.has(name));
    return { files: listed.map((name) => this.file(name, complete)), complete };
  }

  async create(_folder: string, name: string) {
    this.reach();
    if (this.disk.has(name)) throw new Error('name taken');
    this.disk.set(name, '');
    return this.file(name);
  }

  private file(name: string, listedWhole = true): FolderFile {
    return {
      name,
      read: async () => {
        this.reach();
        this.reads += 1;
        const text = this.disk.get(name);
        if (text === undefined || this.unreadable.has(name)) throw new Error('cannot read');
        return text;
      },
      write: async (text) => {
        this.reach();
        this.changes.push(`write ${name}`);
        this.disk.set(name, this.half ? text.slice(0, text.length / 2) : text);
        if (this.half === 'throws') throw new Error('no space left');
      },
      remove: async () => {
        this.reach();
        if (!listedWhole) throw new Error('listing incomplete');
        if (this.stuck.has(name)) throw new Error('cannot delete');
        this.changes.push(`remove ${name}`);
        this.disk.delete(name);
      },
    };
  }

  private reach(): void {
    if (this.missing) throw new Error('folder is gone');
  }
}
