import { useContext, useEffect } from 'react';

import { SheetUnsaved } from './SheetContext';

/**
 * For a sheet with fields: pass true while what is typed differs from what is saved. A link then
 * leaves the sheet open (D-51). Call it once in a sheet: two calls would overwrite each other.
 */
export function useUnsaved(unsaved: boolean): void {
  const tell = useContext(SheetUnsaved);
  useEffect(() => {
    if (!unsaved) return undefined;
    tell(true);
    // Saved, or the part of the sheet that held the fields is gone.
    return () => tell(false);
  }, [unsaved, tell]);
}
