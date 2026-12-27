import type { Task } from '../../src/domain/task';
import type { FolderFile } from '../../src/ports/files';
import type { PickedFiles, RestoreSync, SafetyCopies } from '../../src/ports/restore';
import { FakeFolder } from './fakeFolder';

export class FakePicked implements PickedFiles {
  readonly files = new Map<string, string>();
  /** What the picker gives. */
  chosen: string | null = null;

  async pick() {
    return this.chosen;
  }

  async read(uri: string) {
    const text = this.files.get(uri);
    if (text === undefined) throw new Error('cannot read');
    return text;
  }
}

/** The private folder in memory, with the faults of `FakeFolder`. */
export class FakeCopies implements SafetyCopies {
  readonly inner = new FakeFolder();

  async files(): Promise<FolderFile[]> {
    return (await this.inner.files()).files;
  }

  create(name: string): Promise<FolderFile> {
    return this.inner.create('', name);
  }

  names(): string[] {
    return [...this.inner.disk.keys()].sort();
  }
}

export class FakeRestoreSync implements RestoreSync {
  older: Task[] = [];
  error: Error | null = null;
  /** Runs while the sync is under way, as a pull or a tap would. */
  during: () => Promise<void> = async () => {};

  async beforeRestore() {
    if (this.error) throw this.error;
    await this.during();
    return this.older;
  }
}
