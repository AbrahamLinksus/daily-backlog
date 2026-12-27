/** The open question about an empty Notion, and its two answers (LLD §5.3 C). */
import { useEffect, useSyncExternalStore } from 'react';

import type { SyncState } from '../../domain/settings';
import { saveFailedText } from '../../domain/text';
import { emptyNotionText } from '../../domain/textSync';
import { useNav } from '../nav/NavContext';
import { useToast } from '../nav/ToastContext';
import { useServices, type SyncPending } from '../services';
import { jobsOf } from './syncJobs';
import { useSetting } from './useSetting';
import { useSyncPending } from './useSyncPending';

/** Null for none, undefined while that is not known yet. */
function openCount(state: SyncState | undefined, pending: SyncPending | undefined) {
  if (state === undefined) return undefined;
  if (state.kind === 'not_connected') return null;
  // Open is the stored mark, not the state (LLD §5.3 C); the state serves until the mark is read.
  const asked = pending ? pending.asked : state.kind === 'ask_empty' ? state.count : undefined;
  return asked === 0 ? null : asked;
}

/** What is open and what is being done about it. The one rule for every place. */
function useOpenQuestion() {
  const jobs = jobsOf(useServices().sync);
  const { answering, syncing } = useSyncExternalStore(jobs.subscribe, jobs.get);
  const open = openCount(useSetting('sync'), useSyncPending());
  return { jobs, answering, syncing, open };
}

/**
 * Whether to show the line that leads to the question (D-94). `apart` is false where the question
 * itself is on screen. Not while an answer runs: there is nothing left to answer then, and the line
 * comes back if the answer fails. Under a sheet it is not said, as a reader hears only the sheet.
 */
export function useEmptyQuestionPointer(apart: boolean): boolean {
  const { jobs, answering, open } = useOpenQuestion();
  const covered = useNav().sheets.length > 0;
  const asked = answering === null && open !== undefined ? open !== null : undefined;
  const speaks = apart && !covered;
  useEffect(() => {
    if (asked === false) jobs.announce(null);
    if (asked && speaks) jobs.point(emptyNotionText.onToday);
  }, [jobs, asked, speaks]);
  return apart && asked === true;
}

export function useEmptyQuestion() {
  const { jobs, answering, syncing, open } = useOpenQuestion();
  // It stays while it is being answered.
  const count = answering ?? open;
  const message = typeof count === 'number' ? emptyNotionText.question(count) : count;
  const tell = useToast();

  useEffect(() => {
    if (message !== undefined) jobs.announce(message);
  }, [jobs, message]);

  if (typeof count !== 'number' || !message) return null;
  const answer = async (remove: boolean) => {
    const failed = remove ? emptyNotionText.notRemoved : saveFailedText;
    try {
      if ((await jobs.answer(count, remove)) === false) tell(failed);
    } catch {
      tell(failed);
    }
  };
  return {
    message,
    busy: answering !== null || syncing,
    onKeep: () => answer(false),
    onRemove: () => answer(true),
  };
}
