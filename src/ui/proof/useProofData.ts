/** The screen's reads. Each is read again when what it shows can have changed. */
import { useCallback, useEffect } from 'react';

import { useServices } from '../services';
import { useLoad } from '../useLoad';
import { useOnReturn } from '../useOnReturn';

export function useSound() {
  const { proof } = useServices();
  const load = useLoad(
    useCallback(
      async () => ({ choice: await proof.sound(), missing: await proof.soundMissing() }),
      [proof],
    ),
  );
  useOnReturn(load.reload);
  return load;
}

export function usePermissions() {
  const { reminders } = useServices();
  const load = useLoad(useCallback(() => reminders.status(), [reminders]));
  useOnReturn(load.reload);
  return load;
}

/** A read of the log: again on return and on each new line. */
function useLogRead<T>(read: () => T | Promise<T>) {
  const { proof } = useServices();
  const load = useLoad(read);
  const { reload } = load;
  useOnReturn(reload);
  useEffect(() => proof.subscribe(() => void reload()), [proof, reload]);
  return load;
}

/** Newest first. */
export function useRecordedActions() {
  const { proof } = useServices();
  return useLogRead(useCallback(() => [...proof.actions()].reverse(), [proof]));
}

/** Newest first, as the service gives them. */
export function useProblems() {
  const { proof } = useServices();
  return useLogRead(useCallback(() => proof.events(), [proof]));
}
