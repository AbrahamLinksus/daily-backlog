/** The shell's one toast, and whether it has been said already. */
import { useCallback, useMemo, useRef, useState } from 'react';

import type { ShowToast } from './ToastContext';

export interface ToastState {
  message: string | null;
  id: number;
  /** The id of the last toast that was drawn somewhere. */
  drawn: number;
  markDrawn: (id: number) => void;
  hide: () => void;
}

export function useToastState(): { toast: ToastState; show: ShowToast } {
  const [shown, setShown] = useState<{ message: string | null; id: number }>({
    message: null,
    id: 0,
  });
  const [drawn, setDrawn] = useState(0);
  const last = useRef(0);
  const show = useCallback((message: string) => {
    last.current += 1;
    setShown({ message, id: last.current });
  }, []);
  const hide = useCallback(() => setShown(({ id }) => ({ message: null, id })), []);
  const toast = useMemo(
    () => ({ ...shown, drawn, markDrawn: setDrawn, hide }),
    [shown, drawn, hide],
  );
  return { toast, show };
}
