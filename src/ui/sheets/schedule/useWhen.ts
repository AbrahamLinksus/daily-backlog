/** The day and time being chosen in a sheet, and whether they may be saved (SPEC F-3, US-07). */
import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import type { Clock24, Day } from '../../../domain/dates';
import { checkWhen, dayIsFull } from '../../../domain/day';
import type { Task } from '../../../domain/task';
import { DOUBLE_TAP_MS } from '../../components/useOnce';
import { useServices } from '../../services';

export interface When {
  day: Day | null;
  time: Clock24 | null;
  /** True while the day comes from the calendar. */
  later: boolean;
}

export const NO_DAY: When = { day: null, time: null, later: false };

/**
 * The warning's buttons and the button it replaces stand in the same place. For a double tap's time
 * after one takes over from the other, none of them answers, so that no second tap speaks for the
 * owner.
 */
function useSettled(full: boolean): () => boolean {
  const settled = useRef(true);
  const was = useRef(full);
  useEffect(() => {
    if (was.current === full) return undefined;
    was.current = full;
    settled.current = false;
    const timer = setTimeout(() => (settled.current = true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [full]);
  return () => settled.current;
}

export function useWhen(initial: When) {
  const { clock } = useServices();
  const [when, setWhen] = useState(initial);
  // Counts the refusals in a row, so that each one is said again.
  const [refusals, setRefusals] = useState(0);
  const [full, setFull] = useState(false);
  const settled = useSettled(full);

  const change = (patch: Partial<When>) => {
    setWhen((now) => ({ ...now, ...patch }));
    setRefusals(0);
    if ('day' in patch) setFull(false);
  };

  /**
   * False when the choice must not be saved yet, and the sheet then says why. `others` are the
   * tasks the chosen day already has to hold. `anyway` accepts a full day, never a passed time.
   */
  const allows = (others: Task[], anyway: boolean): boolean => {
    if (!settled()) return false;
    const refused = checkWhen(when.day, when.time, clock.now()) !== 'ok';
    const crowded = !refused && !anyway && when.day !== null && dayIsFull(others, when.day);
    setRefusals((count) => (refused ? count + 1 : 0));
    setFull(crowded);
    // What the sheet says now is below the keyboard.
    if (refused || crowded) Keyboard.dismiss();
    return !refused && !crowded;
  };

  /** Back to no day, unless the choice has changed since `saved` was taken from it. */
  const reset = (saved: When) => {
    setWhen((now) =>
      now.day === saved.day && now.time === saved.time && now.later === saved.later ? NO_DAY : now,
    );
    setRefusals(0);
    setFull(false);
  };
  /** The day to warn about: refused as full, and `others` still fill it. */
  const fullDay = (others: Task[]): Day | null =>
    full && when.day !== null && dayIsFull(others, when.day) ? when.day : null;
  const another = () => {
    if (settled()) change({ day: null });
  };

  return { ...when, refusals, change, allows, reset, another, fullDay };
}

export type Choice = ReturnType<typeof useWhen>;
