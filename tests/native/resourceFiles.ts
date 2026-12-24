// Reads the module's Android resource files as text. No XML package is needed for files this small.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MAIN = join(__dirname, '../../modules/backlog-native/android/src/main');

export const read = (path: string): string =>
  readFileSync(join(MAIN, path), 'utf8').replace(/<!--[\s\S]*?-->/g, '');

export const resFolders = (): string[] => readdirSync(join(MAIN, 'res'));

export const resFiles = (folder: string): string[] => readdirSync(join(MAIN, 'res', folder));

export const allXml = (): string[] =>
  resFolders()
    .filter((folder) => folder !== 'raw')
    .flatMap((folder) => resFiles(folder).map((file) => read(`res/${folder}/${file}`)));

export const captures = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? '');

/** The android: attributes of a piece of XML, by name. */
export const attributes = (xml: string): Record<string, string> =>
  Object.fromEntries(
    [...xml.matchAll(/android:(\w+)="([^"]*)"/g)].map((match) => [match[1], match[2]]),
  );

/** Every element's tag name, in order. */
export const tags = (xml: string): string[] => captures(xml, /<([A-Za-z][\w.-]*)/g);

/** The element carrying this id, from its '<' to its '>'. */
export const element = (xml: string, id: string): string =>
  xml.match(/<[A-Za-z][^<>]*>/g)?.find((part) => part.includes(`"@+id/${id}"`)) ?? '';

/** The <string> values as Android shows them (only the escapes these files use). */
export const strings = (): Record<string, string> =>
  Object.fromEntries(
    [
      ...read('res/values/strings.xml').matchAll(/<string name="(\w+)"[^>]*>([\s\S]*?)<\/string>/g),
    ].map((match) => [match[1], (match[2] ?? '').replace(/\\(['"])/g, '$1')]),
  );

/** Names of a kind that exist: files in that folder, or entries in the values files. */
export function defined(kind: string): string[] {
  if (kind === 'layout' || kind === 'drawable' || kind === 'xml') {
    return resFiles(kind).map((file) => file.replace(/\.\w+$/, ''));
  }
  if (kind === 'id') return captures(allXml().join(''), /@\+id\/(\w+)/g);
  const values = resFiles('values').map((file) => read(`res/values/${file}`));
  return captures(values.join(''), new RegExp(`<${kind} name="(\\w+)"`, 'g'));
}
