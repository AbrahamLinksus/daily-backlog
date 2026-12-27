import type { NativeFolderApi } from '../../src/adapters/native/nativeModule';

/** The module's folder functions over a folder in memory. A file's address is not its name. */
export class FakeNativeFolder implements NativeFolderApi {
  usable = true;
  complete = true;
  /** Every call fails, as for a folder that is gone or does not answer. */
  broken = false;
  listings = 0;
  readonly checked: string[] = [];
  private readonly disk = new Map<string, { name: string; text: string | null }>();
  private made = 0;

  /** A text of null makes a folder. */
  add(name: string, text: string | null): string {
    this.made += 1;
    const uri = `content://made-up.cloud/document/${this.made}`;
    this.disk.set(uri, { name, text });
    return uri;
  }

  texts(): string[] {
    return [...this.disk.values()].flatMap(({ text }) => (text === null ? [] : [text]));
  }

  async checkFolder(folder: string) {
    this.reach();
    this.checked.push(folder);
    return JSON.stringify({ version: 1, usable: this.usable });
  }

  async listFolder() {
    this.reach();
    this.listings += 1;
    const files = [...this.disk]
      .filter(([, entry]) => entry.text !== null)
      .map(([uri, { name }]) => ({ name, uri }));
    return JSON.stringify({ version: 1, complete: this.complete, files });
  }

  async createFile(_folder: string, name: string) {
    this.reach();
    return JSON.stringify({ version: 1, uri: this.add(name, '') });
  }

  async readFile(uri: string) {
    return JSON.stringify({ version: 1, text: this.entry(uri).text });
  }

  async writeFile(uri: string, text: string) {
    this.entry(uri).text = text;
  }

  async deleteFile(_folder: string, uri: string, name: string) {
    if (this.entry(uri).name !== name) throw new Error('ERR_FOLDER');
    this.disk.delete(uri);
  }

  rename(uri: string, name: string): void {
    this.entry(uri).name = name;
  }

  private entry(uri: string) {
    this.reach();
    const found = this.disk.get(uri);
    if (!found) throw new Error('no such file');
    return found;
  }

  private reach(): void {
    if (this.broken) throw new Error('ERR_FOLDER');
  }
}
