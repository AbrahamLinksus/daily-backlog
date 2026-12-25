import type { FolderAccess } from '../../src/ports/files';

export const FOLDER = 'content://made-up/tree/Backups';

/** One folder in memory, with the faults a real one can have. */
export class FakeFolder implements FolderAccess {
  readonly files = new Map<string, string>();
  /** Every write and removal, in order. */
  readonly changes: string[] = [];
  picked: string | null = FOLDER;
  missing = false;
  /** A write keeps only the first half of the text: `throws` as a full folder, else silently. */
  half: 'throws' | 'silent' | null = null;
  readonly unreadable = new Set<string>();
  readonly stuck = new Set<string>();

  async pick() {
    return this.picked;
  }

  async names() {
    this.reach();
    return [...this.files.keys()];
  }

  async read(_folder: string, name: string) {
    this.reach();
    const text = this.files.get(name);
    if (text === undefined || this.unreadable.has(name)) throw new Error('cannot read');
    return text;
  }

  async write(_folder: string, name: string, text: string) {
    this.reach();
    this.changes.push(`write ${name}`);
    this.files.set(name, this.half ? text.slice(0, text.length / 2) : text);
    if (this.half === 'throws') throw new Error('no space left');
  }

  async remove(_folder: string, name: string) {
    this.reach();
    if (this.stuck.has(name)) throw new Error('cannot delete');
    this.changes.push(`remove ${name}`);
    this.files.delete(name);
  }

  private reach(): void {
    if (this.missing) throw new Error('folder is gone');
  }
}
