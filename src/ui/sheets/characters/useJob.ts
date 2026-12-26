/** One button's work on the packs, and what is said about it. */
import { createContext, useCallback, useContext, useEffect } from 'react';

import { PackUnchangeableError } from '../../../domain/errors';

import { saveFailedText } from '../../../domain/text';
import { packText } from '../../../domain/textPacks';
import { useToast } from '../../nav/ToastContext';
import { useSettled } from '../task/useSettled';
import { withLimit } from './withLimit';

/**
 * True while one of the sheet's pickers is open. Sounds, pack files and folders share one launcher,
 * where a second one would take the first one's answer.
 */
export const PickerOpen = createContext({ current: false });

/** The character sheets on screen: one that is opened again still hears an earlier one's work. */
let sheets = 0;

/** For the sheet itself: a result that comes after the limit is said only while one is there. */
export function useLateResults(): void {
  useEffect(() => {
    sheets += 1;
    return () => void (sheets -= 1);
  }, []);
}

export interface Job<T> {
  call: () => Promise<T>;
  /** What to say when it worked; nothing if null or left out. */
  done?: (value: T) => string | null;
  /** What to say when it did not. Null says nothing. */
  failed?: (error: unknown) => string | null;
  /** What to say when the limit passes. */
  slow?: string;
  /** Reads the list again, also after a failure. */
  after?: () => unknown;
  /** True says the slow sentence and a late result only while a character sheet is there. */
  sheetOnly?: boolean;
}

/**
 * Runs a job and says how it ended. After the limit it says that it is slow and lets the button
 * go; the call goes on, and its real result is still said. It never rejects.
 */
export function useJob() {
  const show = useToast();
  return useCallback(
    async <T>({ call, done, failed, slow, after, sheetOnly }: Job<T>): Promise<void> => {
      const outcome = call().then(
        (value) => done?.(value) ?? null,
        (error: unknown) => {
          // The pack was deleted meanwhile: nothing is left to say about it.
          if (error instanceof PackUnchangeableError) return null;
          return failed ? failed(error) : saveFailedText;
        },
      );
      const heard = () => !sheetOnly || sheets > 0;
      const tell = (words: string | null) => {
        if (words !== null) show(words);
        void after?.();
      };
      try {
        tell(await withLimit(outcome));
      } catch {
        // `outcome` never rejects, so this is the limit.
        if (heard()) show(slow ?? packText.slow);
        void outcome.then((words) => (heard() ? tell(words) : undefined));
      }
    },
    [show],
  );
}

/**
 * Opens a picker. Null if it was closed, which is no error, or if it cannot be used. Undefined if
 * none was opened.
 */
export function usePick() {
  const show = useToast();
  const settled = useSettled();
  const openRef = useContext(PickerOpen);
  return useCallback(
    async (choose: () => Promise<string | null>, broken: string) => {
      // The second tap of the tap that opened the sheet opens nothing.
      if (!settled() || openRef.current) return undefined;
      openRef.current = true;
      try {
        return await choose();
      } catch {
        show(broken);
        return null;
      } finally {
        openRef.current = false;
      }
    },
    [openRef, settled, show],
  );
}
