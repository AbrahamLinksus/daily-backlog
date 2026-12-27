/**
 * The name of a picked folder, where its address says it: the phone's storage and cards, and
 * Downloads. Null for any other, as a cloud folder, whose address is only a number.
 */
import { backupText } from '../../../domain/textBackup';

const STORAGE = 'com.android.externalstorage.documents';
const DOWNLOADS = 'com.android.providers.downloads.documents';

const lastPart = (path: string): string | null => path.split('/').filter(Boolean).at(-1) ?? null;

function decoded(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

export function folderName(uri: string): string | null {
  const [, provider, tree] = /^content:\/\/([^/]+)\/tree\/([^/]+)/.exec(uri) ?? [];
  const id = tree === undefined ? null : decoded(tree);
  if (id === null) return null;
  // 'primary:Documents/Backlog': the volume, then the path on it.
  if (provider === STORAGE) return lastPart(id.slice(id.indexOf(':') + 1));
  if (provider !== DOWNLOADS) return null;
  if (id === 'downloads') return backupText.downloads;
  return id.startsWith('raw:') ? lastPart(id.slice(4)) : null;
}
