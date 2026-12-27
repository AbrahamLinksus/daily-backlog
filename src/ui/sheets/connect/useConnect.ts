/** Where the Connect Notion sheet stands, and its taps (LLD §5.5). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import { OldDatabaseBackError, OldDatabaseGoneError } from '../../../domain/errors';
import { isConnected } from '../../../domain/settings';
import {
  changeDatabaseText,
  connectScreenText,
  connectText,
  disconnectText,
} from '../../../domain/textSync';
import { connectMessage } from '../../../services/sync/connect';
import { IGNORED } from '../../components/useOnce';
import { useToast } from '../../nav/ToastContext';
import { useServices, type Database, type Services } from '../../services';
import { useStill } from '../restore/useRestore';
import { useUnsaved } from '../useUnsaved';
import { chooseFailure, keyRefused, type Failure } from './words';

export type Step =
  /** `rekey`: only the key changes, so the database in use is chosen again by itself. */
  | { k: 'key'; rekey: boolean }
  | { k: 'list'; found: Database[]; rekey: boolean }
  | { k: 'connected' };

export type Asked =
  /** `unsent`: changes wait, and `choose` may refuse because of them. */
  | { k: 'change'; database: Database; unsent: number }
  | { k: 'gone'; database: Database; deletions: number }
  /** `refused`: the saved key is, so only another key can send what waits. */
  | { k: 'disconnect'; unsent: number; refused: boolean };

/** The database the app syncs with; null when it is not connected. */
export async function connectedDatabase(store: Services['store']): Promise<string | null> {
  const dataSourceId = await store.setting('dataSourceId');
  const sync = await store.setting('sync');
  return isConnected({ dataSourceId, sync }) ? dataSourceId : null;
}

/** False once the sheet is closed: a late answer then changes nothing. */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  return alive;
}

/** The typed key, gone once it is used or the app is left. The sheet's own end drops it too. */
function useKey() {
  const [key, setKey] = useState('');
  useUnsaved(key !== '');
  useEffect(() => {
    const changed = AppState.addEventListener('change', (state) => {
      if (state === 'background') setKey('');
    });
    return () => changed.remove();
  }, []);
  return [key, setKey] as const;
}

/** One job at a time. `busy` names the one that runs. */
function useJob(alive: { current: boolean }) {
  const running = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (
    name: string,
    job: () => Promise<void>,
    failed: (e: unknown) => void | Promise<void>,
  ) => {
    if (running.current) return;
    running.current = true;
    setBusy(name);
    try {
      await job();
    } catch (error) {
      if (alive.current) await failed(error);
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { busy, run };
}

function useView(first: Step) {
  const [view, setView] = useState<{ step: Step; asked: Asked | null }>({
    step: first,
    asked: null,
  });
  const [error, setError] = useState<Failure | null>(null);
  // A new object with each view, so that a button just drawn takes no tap meant for another.
  const still = useStill(useMemo(() => ({ view }), [view]));
  return {
    ...view,
    error,
    setError,
    still,
    to: (step: Step) => {
      setError(null);
      setView({ step, asked: null });
    },
    ask: (asked: Asked | null) => {
      setError(null);
      setView(({ step }) => ({ step, asked }));
    },
  };
}

function useParts(first: Step) {
  const services = useServices();
  const alive = useAlive();
  const view = useView(first);
  // The count of the question about a database that is gone, once `choose` has said it is.
  const gone = useRef<number | null>(null);
  return { ...services, alive, view, gone, job: useJob(alive), tell: useToast() };
}

type Ctx = ReturnType<typeof useParts>;

async function choose({ sync, alive, view, gone }: Ctx, database: Database, keepAll = false) {
  AccessibilityInfo.announceForAccessibility(connectText.connecting);
  const { count } = await sync.choose(database, ...(keepAll ? [{ keepAll }] : []));
  if (!alive.current) return;
  gone.current = null;
  view.to({ k: 'connected' });
  AccessibilityInfo.announceForAccessibility(connectText.connected(count));
}

/** `choose`, with its failure in words or, for a database that is gone, its question. */
function chooseJob(ctx: Ctx, database: Database, job: () => Promise<void>) {
  return ctx.job.run(database.id, job, async (error) => {
    if (error instanceof OldDatabaseGoneError) {
      ctx.gone.current = error.deletions;
      ctx.view.ask({ k: 'gone', database, deletions: error.deletions });
      return;
    }
    if (error instanceof OldDatabaseBackError) ctx.gone.current = null;
    const failure = await chooseFailure(ctx.store, error);
    if (!ctx.alive.current) return;
    ctx.view.ask(null);
    ctx.view.setError(failure);
  });
}

/**
 * Changes that wait are told before the question. With a refused key, or after a disconnect, the
 * old database may be gone, which only `choose` can tell: then the question says both.
 */
async function askChange({ sync, store, alive, view }: Ctx, database: Database) {
  const { waiting, failed, asked } = await sync.pending();
  const { kind } = await store.setting('sync');
  if (!alive.current) return;
  const unsent = waiting + failed;
  const unsure = kind === 'no_access' || kind === 'not_connected';
  if (unsent === 0 || unsure) return view.ask({ k: 'change', database, unsent });
  const words = asked ? changeDatabaseText.unsentAsked : changeDatabaseText.unsent;
  view.setError({ text: words(unsent) });
}

/** A tap on a database: another one than before asks first. */
function pick(ctx: Ctx, database: Database) {
  return chooseJob(ctx, database, async () => {
    ctx.view.setError(null);
    const before = await ctx.store.setting('dataSourceId');
    if (!ctx.alive.current) return;
    const deletions = ctx.gone.current;
    if (before === null || before === database.id) await choose(ctx, database);
    // "Will be replaced" is not true for a database known to be gone.
    else if (deletions !== null) ctx.view.ask({ k: 'gone', database, deletions });
    else await askChange(ctx, database);
  });
}

/** Answers the database to choose again by itself, after a change of key only. */
async function connect(ctx: Ctx, key: string, rekey: boolean): Promise<Database | undefined> {
  const { sync, store, view, gone } = ctx;
  view.setError(null);
  AccessibilityInfo.announceForAccessibility(connectText.connecting);
  const found = await sync.connect(key);
  // Another key may open the database that could not be opened.
  gone.current = null;
  if (found.length === 0) {
    view.setError({ text: connectText.noDatabases });
    return undefined;
  }
  const current = rekey ? await connectedDatabase(store) : null;
  const same = found.find((database) => database.id === current);
  const unseen = current !== null && !same ? await store.setting('databaseName') : null;
  view.to({ k: 'list', found, rekey });
  if (unseen !== null) view.setError({ text: connectScreenText.keyCannotSee(unseen) });
  return same;
}

/** `used` runs when "Connecting" ends, however it ends: nothing typed meanwhile stays. */
function submit(ctx: Ctx, key: string, rekey: boolean, used: () => void) {
  let same: Database | undefined;
  const work = async () => {
    same = await connect(ctx, key, rekey).finally(used);
  };
  return ctx.job
    .run('connect', work, (error) => ctx.view.setError({ text: connectMessage('connect', error) }))
    .then(() => (same ? pick(ctx, same) : undefined));
}

function askDisconnect({ sync, store, alive, view, job }: Ctx) {
  const work = async () => {
    const { waiting, failed } = await sync.pending();
    const refused = await keyRefused(store);
    if (alive.current) view.ask({ k: 'disconnect', unsent: waiting + failed, refused });
  };
  return job.run('ask', work, () => view.setError({ text: connectText.failed }));
}

function disconnect({ sync, store, alive, view, job, tell }: Ctx) {
  const work = async () => {
    try {
      await sync.disconnect();
    } catch (error) {
      // What follows the disconnect can fail, and the disconnect still stands.
      if ((await connectedDatabase(store)) !== null) throw error;
    }
    if (!alive.current) return;
    view.to({ k: 'key', rekey: false });
    tell(disconnectText.done);
  };
  return job.run('disconnect', work, () => {
    view.ask(null);
    view.setError({ text: connectText.failed });
  });
}

export function useConnect(connected: boolean) {
  const [key, setKey] = useKey();
  const ctx = useParts(connected ? { k: 'connected' } : { k: 'key', rekey: false });
  const { view, job } = ctx;
  const guarded = <T>(tap: () => T) => (view.still() ? tap() : IGNORED);
  return {
    key,
    setKey,
    step: view.step,
    asked: view.asked,
    error: view.error,
    busy: job.busy,
    submit: () => {
      const typed = key.trim();
      if (typed === '' || view.step.k !== 'key') return IGNORED;
      setKey('');
      return submit(ctx, typed, view.step.rekey, () => setKey(''));
    },
    pick: (database: Database) => guarded(() => pick(ctx, database)),
    keyAgain: (rekey: boolean) => guarded(() => view.to({ k: 'key', rekey })),
    askDisconnect: () => guarded(() => askDisconnect(ctx)),
    cancel: () => guarded(() => view.ask(null)),
    confirmChange: (database: Database) =>
      guarded(() => {
        view.ask(null);
        return chooseJob(ctx, database, () => choose(ctx, database));
      }),
    confirmGone: (database: Database) =>
      guarded(() => {
        view.ask(null);
        return chooseJob(ctx, database, () => choose(ctx, database, true));
      }),
    confirmDisconnect: () => guarded(() => disconnect(ctx)),
  };
}

export type Connect = ReturnType<typeof useConnect>;
