import { useMemo } from 'react';

import { errorCode } from '../../services/errorCode';
import { useServices, type Services } from '../services';

/** A dialog that cannot be shown answers like one that was closed without a choice. */
function orNothing<T>(answer: Promise<T | null>): Promise<T | null> {
  return answer.catch((error: unknown) => {
    if (errorCode(error) === 'ERR_DIALOG') return null;
    throw error;
  });
}

/** The date and time dialogs. Screens and sheets open them through this. */
export function useDialogs(): Services['dialogs'] {
  const { dialogs } = useServices();
  return useMemo(
    () => ({
      pickDate: (start, min) => orNothing(dialogs.pickDate(start, min)),
      pickTime: (start) => orNothing(dialogs.pickTime(start)),
    }),
    [dialogs],
  );
}
