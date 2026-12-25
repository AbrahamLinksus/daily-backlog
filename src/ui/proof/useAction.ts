import { useCallback, useRef, useState } from 'react';

import { useOnReturn } from '../useOnReturn';

export interface Notice {
  text: string;
  bad: boolean;
  /** A publish was not accepted. Returning to the app repeats it, so the notice then goes. */
  retried?: boolean;
  /** A second line about settings, which may have changed once the app is returned to. */
  warning?: string;
}

/** What is still true of a notice after the app was left and opened again. */
function afterReturn(notice: Notice | null): Notice | null {
  if (!notice || notice.retried) return null;
  return notice.warning ? { text: notice.text, bad: notice.bad } : notice;
}

/**
 * Runs one action at a time: `busy` disables the buttons, and a second tap before that is drawn is
 * ignored. A thrown error shows `failure`, never the error itself.
 */
export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useOnReturn(useCallback(() => setNotice(afterReturn), []));

  const run = useCallback(async (work: () => Promise<Notice | null>, failure: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await work());
    } catch {
      setNotice({ text: failure, bad: true });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, notice, run };
}
