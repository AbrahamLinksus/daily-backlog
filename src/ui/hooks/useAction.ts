import { useCallback } from 'react';

import { saveFailedText } from '../../domain/text';
import { useToast } from '../nav/ToastContext';

/** What an action may answer: a `TaskActions` outcome, or nothing. */
type Answer = { message: string } | void;

/**
 * Runs one call that changes something and shows its message. False when nothing was saved, so
 * that a sheet keeps what was typed. It never rejects.
 */
export function useAction(): (call: () => Promise<Answer>) => Promise<boolean> {
  const show = useToast();
  return useCallback(
    async (call) => {
      try {
        const answer = await call();
        if (answer) show(answer.message);
        return answer?.message !== saveFailedText;
      } catch {
        show(saveFailedText);
        return false;
      }
    },
    [show],
  );
}
