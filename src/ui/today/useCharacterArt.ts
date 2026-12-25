import { useCallback, useState } from 'react';

import type { Art } from '../../domain/packs';
import type { CharacterState } from '../../domain/task';
import { useServices } from '../services';

/**
 * The chosen pack's picture for the state; null until the choice is read. A picture that will not
 * load is replaced by The Crew's (LLD §8.1), which also sets the size it is drawn at.
 */
export function useCharacterArt(packId: string | undefined, state: CharacterState) {
  const { characters } = useServices();
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const found = packId === undefined ? null : characters.artFor(packId, state);
  const broken =
    found?.kind === 'file' && (failed.has(found.uri) || !(found.width > 0 && found.height > 0));
  const art: Art | null = broken ? { kind: 'crew', name: state } : found;
  // Takes the address of the picture that failed: by now another may be wanted.
  const onFail = useCallback((uri: string) => setFailed((before) => new Set([...before, uri])), []);
  return { art, onFail };
}
