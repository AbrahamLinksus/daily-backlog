/** A setting that shows a change at once and goes back if it was not saved. */
import { useEffect, useRef, useState } from 'react';

import type { Settings } from '../../../domain/settings';
import { useAction } from '../../hooks/useAction';
import { useSetting } from '../../hooks/useSetting';

/**
 * `value` is undefined until first read. The control that calls `change` must stay busy until it
 * answers, as `Press` does, so that only one save of a setting runs at a time.
 */
export function useSavedSetting<K extends keyof Settings>(
  key: K,
  save: (value: Settings[K]) => Promise<{ message: string }>,
) {
  const saved = useSetting(key);
  const run = useAction();
  const [pending, setPending] = useState<{ value: Settings[K]; stored: boolean }>();
  // Kept until the store is read again, so that the old value does not flash in between.
  if (pending?.stored && pending.value === saved) setPending(undefined);
  const latest = useRef(saved);
  useEffect(() => {
    latest.current = saved;
  });
  const change = async (value: Settings[K]) => {
    const before = pending;
    const read = saved;
    setPending({ value, stored: false });
    const stored = await run(() => save(value));
    if (stored) return setPending({ value, stored });
    // The store may not be read since the save before this one: what that saved still shows.
    setPending(latest.current === read ? before : undefined);
  };
  return { value: pending ? pending.value : saved, change };
}
