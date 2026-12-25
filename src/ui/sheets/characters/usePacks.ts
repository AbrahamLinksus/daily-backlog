/** The packs there are and the one that is chosen, for Settings and Character. */
import { useCallback, useEffect, useState } from 'react';

import { CREW_PACK_ID, type PackSummary } from '../../../domain/packs';
import { useSetting } from '../../hooks/useSetting';
import { useServices } from '../../services';
import { useLoad } from '../../useLoad';
import { withLimit } from './withLimit';

export function usePacks() {
  const { characters, store } = useServices();
  const read = useCallback(() => withLimit(characters.list()), [characters]);
  const { state, reload } = useLoad(read);
  // A pack can be added while the sheet is open.
  useEffect(() => store.subscribe(() => void reload()), [store, reload]);
  const selected = useSetting('selectedPackId');
  // A later read that fails keeps the last list.
  const [kept, setKept] = useState<PackSummary[] | null>(null);
  if (state.status === 'ready' && state.value !== kept) setKept(state.value);
  const packs = state.status === 'ready' ? state.value : kept;
  // As Today does, a choice that names no pack counts as The Crew.
  const missing = packs !== null && !packs.some((pack) => pack.id === selected);
  const chosen = selected !== undefined && missing ? CREW_PACK_ID : selected;
  return { status: state.status, packs, chosen, reload };
}
