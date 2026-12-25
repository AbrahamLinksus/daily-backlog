/** Outbox merges in every order, with a sender's steps in between (LLD §3.5, §5). */
import { describe, expect, it } from '@jest/globals';

import { mergeEdit, type QueuedEntry } from '../../../src/adapters/sqlite/outboxMerge';
import type { OutboxState, TaskStore } from '../../../src/ports/store';
import { DRIVERS, task, useSandbox } from './fixtures';

const STEPS = ['edit', 'editFull', 'trash', 'restore', 'send', 'doubt', 'fail', 'ack'] as const;
type Step = (typeof STEPS)[number];

interface Model {
  exists: boolean;
  /** The page on the task's row, and the one Notion really has (kept by a restore). */
  pageId: string | null;
  knownPage: string | null;
  localRev: number;
  row: QueuedEntry | null;
  problems: string[];
}

const start = (): Model => ({
  exists: true,
  pageId: null,
  knownPage: null,
  localRev: 0,
  row: null,
  problems: [],
});

/** A create that may be on its way, so trashing the task must still leave something to send. */
const inFlight = (row: QueuedEntry | null) =>
  row?.state === 'sending' || row?.state === 'uncertain';

interface Merge {
  m: Model;
  before: QueuedEntry | null;
  after: QueuedEntry | null;
  trash: boolean;
}

/** True when a merge breaks the rule. */
const RULES: Record<string, (x: Merge) => unknown> = {
  'rev did not rise': (x) => x.before && x.after && x.after.rev <= x.before.rev,
  'trash lost': (x) => x.trash && !x.after && (x.m.knownPage || inFlight(x.before)),
  'not a trash': (x) => x.trash && x.after && x.after.op !== 'trash',
  'edit lost': (x) => !x.trash && !x.after,
  'create and page disagree': (x) =>
    !x.trash && x.after && (x.after.op === 'create') !== (x.after.pageId === null),
  'state lost': (x) => x.after && inFlight(x.before) && x.after.state !== x.before?.state,
  'still failed after an edit': (x) => x.after?.state === 'failed',
  'full forgotten': (x) => x.before?.full && x.after && !x.after.full,
};

function record(m: Model, op: 'update' | 'trash', full: boolean) {
  const before = m.row;
  m.row = mergeEdit(before && { ...before, seq: 1 }, m, { taskId: 't', op, at: 1, full });
  if (m.row) m.localRev = m.row.rev;
  const merge = { m, before, after: m.row, trash: op === 'trash' };
  m.problems.push(...Object.keys(RULES).filter((name) => RULES[name]?.(merge)));
}

const mark = (m: Model, state: OutboxState) => {
  if (m.row) m.row = { ...m.row, state };
};

/** The sender's success: the page exists (or is gone) and the row is cleared. */
function ack(m: Model) {
  if (!m.row) return;
  m.knownPage = m.row.op === 'trash' ? null : (m.row.pageId ?? 'page');
  m.pageId = m.exists ? m.knownPage : null;
  m.row = null;
}

const APPLY: Record<Step, (m: Model) => void> = {
  edit: (m) => m.exists && record(m, 'update', false),
  editFull: (m) => m.exists && record(m, 'update', true),
  trash: (m) => {
    if (!m.exists) return;
    record(m, 'trash', false);
    m.exists = false;
  },
  restore: (m) => {
    if (m.exists) return;
    Object.assign(m, { exists: true, pageId: m.knownPage, localRev: 0 });
    record(m, 'update', true);
  },
  send: (m) => mark(m, 'sending'),
  doubt: (m) => m.row?.state === 'sending' && mark(m, 'uncertain'),
  fail: (m) => m.row?.state === 'sending' && mark(m, 'failed'),
  ack,
};

describe('mergeEdit over every sequence', () => {
  it('holds its rules for all sequences of 6 steps', () => {
    const broken = new Set<string>();
    const walk = (model: Model, path: Step[]) => {
      for (const step of STEPS) {
        const next: Model = { ...model, problems: [] };
        APPLY[step](next);
        next.problems.forEach((p) => broken.add(`${p}: ${[...path, step].join(' ')}`));
        if (path.length < 5 && next.problems.length === 0) walk(next, [...path, step]);
      }
    };

    walk(start(), []);

    expect([...broken].slice(0, 10)).toEqual([]);
  }, 60_000);
});

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

const create = (store: TaskStore, n: number) =>
  store.mutate(async (tx) => {
    await tx.put(task({ id: id(n) }));
    await tx.enqueue(id(n), 'create', n);
  });
const edit = (store: TaskStore, n: number) =>
  store.mutate((tx) => tx.enqueue(id(n), 'update', 100));
const trash = (store: TaskStore, n: number) =>
  store.mutate(async (tx) => {
    await tx.enqueue(id(n), 'trash', 200);
    await tx.remove(id(n));
  });
const queued = async (store: TaskStore) =>
  (await store.mutate((tx) => tx.outbox.all())).map(
    (e) => `${e.taskId.slice(-1)} ${e.op} r${e.rev} ${e.state}`,
  );

describe.each(DRIVERS)('outbox sequences in the store on %s', (_name, open) => {
  const box = useSandbox(open);

  it('create, edit, edit, trash leaves no row, and the task can come back', async () => {
    const store = await box().store();
    await create(store, 1);
    await edit(store, 1);
    await edit(store, 1);
    await trash(store, 1);
    const empty = await queued(store);

    await create(store, 1);

    expect([empty, await queued(store)]).toEqual([[], ['1 create r1 ready']]);
  });

  it('trash while sending, then restore, gives one create still marked sending', async () => {
    const store = await box().store();
    await create(store, 1);
    await store.mutate(async (tx) => {
      const [entry] = await tx.outbox.all();
      if (entry) await tx.outbox.update({ ...entry, state: 'sending', sentAt: 5 });
    });
    await trash(store, 1);

    await create(store, 1);

    expect(await queued(store)).toEqual(['1 create r3 sending']);
  });
});

describe.each(DRIVERS)('outbox order after merges on %s', (_name, open) => {
  const box = useSandbox(open);

  it('edits, removals and new tasks keep the order in which changes began', async () => {
    const store = await box().store();
    for (const n of [1, 2, 3, 4]) await create(store, n);

    await edit(store, 3);
    await edit(store, 1);
    await trash(store, 2);
    await trash(store, 4);
    await create(store, 5);
    await create(store, 2);
    await edit(store, 3);

    expect((await queued(store)).map((row) => row[0])).toEqual(['1', '3', '5', '2']);
  });
});

describe.each(DRIVERS)('outbox from two instances on %s', (_name, open) => {
  const box = useSandbox(open);

  it('edits of one task at once give one row that counts every edit', async () => {
    const stores = [await box().store(), await box().store()] as const;
    await create(stores[0], 1);

    await Promise.all([0, 1, 2, 3, 4, 5].map((n) => edit(stores[n % 2 ? 1 : 0], 1)));

    expect(await queued(stores[0])).toEqual(['1 create r7 ready']);
  });
});
