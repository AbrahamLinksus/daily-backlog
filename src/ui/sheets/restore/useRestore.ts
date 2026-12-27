import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { DOUBLE_TAP_MS } from '../../components/useOnce';
import { useToast } from '../../nav/ToastContext';
import { useServices, type Services } from '../../services';
import { useSaving } from '../useSaving';
import { RestoreSession } from './session';
import { spokenFor } from './words';

const sessions = new WeakMap<Services['backup'], RestoreSession>();

function sessionOf(backup: Services['backup']): RestoreSession {
  const session = sessions.get(backup) ?? new RestoreSession(backup);
  sessions.set(backup, session);
  return session;
}

/** The sheet's state and taps. While a restore runs the sheet is not left, for the limit. */
export function useRestore() {
  const session = sessionOf(useServices().backup);
  const tell = useToast();
  const state = useSyncExternalStore(session.subscribe, session.get);
  useSaving(state.k === 'restoring');
  const words = spokenFor(state);
  useEffect(() => {
    if (words !== null) AccessibilityInfo.announceForAccessibility(words);
  }, [words]);
  return {
    state,
    choose: () => void session.choose(tell),
    confirm: () => void session.confirm(tell),
  };
}

/**
 * False for a double tap's time after `shown` changes: a button that has just appeared or moved
 * takes no tap meant for what was there before.
 */
export function useStill(shown: object): () => boolean {
  const ready = useRef<object>(null);
  useEffect(() => {
    const timer = setTimeout(() => (ready.current = shown), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  return () => ready.current === shown;
}
