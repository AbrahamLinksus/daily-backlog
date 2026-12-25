/** What the app says about reminders: a tapped one's task, and whether they are behind. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { reminderMessageText } from '../../domain/textReminders';
import { linkedTaskId } from '../nav/links';
import type { ShowToast } from '../nav/ToastContext';
import { useServices } from '../services';
import type { IncomingLink } from './useIncomingLink';

/** A failure that is over sooner, as one at app start can be, is never shown. */
export const BEHIND_AFTER_MS = 2000;

/** True once the reminders have been behind for a moment, until they are right again (D-65). */
export function useRemindersBehind(): boolean {
  const { publisher } = useServices();
  const subscribe = useCallback(
    (listener: () => void) => publisher.subscribe(listener),
    [publisher],
  );
  const behind = !useSyncExternalStore(subscribe, () => publisher.upToDate());
  const [lasted, setLasted] = useState(false);
  useEffect(() => {
    if (!behind) return undefined;
    const timer = setTimeout(() => setLasted(true), BEHIND_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setLasted(false);
    };
  }, [behind]);
  return behind && lasted;
}

/**
 * Says once per link that a tapped reminder's task is already done or gone (D-61). An answer that a
 * newer link has overtaken is dropped, and one that cannot be had says nothing.
 */
export function useTappedReminder(link: IncomingLink | null, show: ShowToast): void {
  const { reminders } = useServices();
  useEffect(() => {
    const id = link && linkedTaskId(link.url);
    if (!id) return undefined;
    let live = true;
    void reminders.taskState(id).then(
      (state) => {
        if (!live || state === 'open') return;
        show(state === 'done' ? reminderMessageText.alreadyDone : reminderMessageText.taskGone);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [link, reminders, show]);
}
