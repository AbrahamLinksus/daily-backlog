/**
 * The pack's name as typed. It is saved when the box is left and when the sheet or the editor goes,
 * so there is never typed text to lose.
 */
import { useEffect, useRef, useState } from 'react';

import type { PackSummary } from '../../../domain/packs';
import { useServices } from '../../services';
import { useJob } from './useJob';

export function useName(pack: PackSummary, reload: () => Promise<void>) {
  const { characters } = useServices();
  const job = useJob();
  /** Null shows the stored name. */
  const [draft, setDraft] = useState<string | null>(null);
  /** Typed and not yet sent to be saved. */
  const waiting = useRef<string | null>(null);

  /** The name last sent, until the list has been read with it. */
  const sent = useRef<string | null>(null);

  const change = (text: string) => {
    waiting.current = text;
    setDraft(text);
  };

  const commit = () => {
    const name = waiting.current?.trim();
    const typed = waiting.current;
    waiting.current = null;
    if (typed === null) return;
    // Shown until the list is read again, unless something new is typed meanwhile.
    const settle = () => setDraft((now) => (now === typed ? null : now));
    if (!name || name === (sent.current ?? pack.name)) return settle();
    sent.current = name;
    let lost = false;
    void job({
      call: () =>
        characters.rename(pack.id, name).catch((error: unknown) => {
          lost = true;
          throw error;
        }),
      after: async () => {
        if (!lost) await reload();
        if (sent.current === name) sent.current = null;
        // A name that was not saved stays typed, to be tried again.
        if (lost) waiting.current ??= typed;
        else settle();
      },
    });
  };

  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  useEffect(() => () => latest.current(), []);

  return { value: draft ?? pack.name, change, commit };
}
