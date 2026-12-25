import { useEffect, useState } from 'react';

import { DOUBLE_TAP_MS } from '../components/useOnce';

/**
 * True for a double tap's time after the question has gone, by an answer, back or a save. The
 * second tap would otherwise land on the sheet that shows again.
 */
export function useJustAnswered(asking: boolean): boolean {
  const [was, setWas] = useState(asking);
  const [just, setJust] = useState(false);
  // Adjusted while drawing, so that no frame takes a touch in between.
  if (was !== asking) {
    setWas(asking);
    setJust(!asking);
  }
  useEffect(() => {
    if (!just) return undefined;
    const timer = setTimeout(() => setJust(false), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [just]);
  return just;
}
