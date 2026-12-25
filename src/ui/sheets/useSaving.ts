import { useContext, useEffect } from 'react';

import { ANSWER_LIMIT_MS, startLimit } from './characters/withLimit';
import { SheetSaving } from './SheetContext';

/**
 * For a sheet that saves: pass true while the call runs. Close, back and a tap beside the sheet
 * then do nothing. A save that has not answered by the limit lets go, or the sheet could never be
 * left. Call it once in a sheet, as `useUnsaved`.
 */
export function useSaving(saving: boolean): void {
  const tell = useContext(SheetSaving);
  useEffect(() => {
    if (!saving) return undefined;
    tell(true);
    const end = startLimit(ANSWER_LIMIT_MS, () => tell(false));
    return () => {
      end();
      tell(false);
    };
  }, [saving, tell]);
}
