/** Restored tasks (`full` changes), the open question and unreadable records (D-85, D-87). */
import { expect, it } from '@jest/globals';

import { NotionUnavailableError } from '../../../src/domain/errors';
import { LEASE_MS } from '../../../src/services/sync/lease';
import { addTask, during, killedDuring, live, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const RESTORED = { title: 'Call Sam', source: 'Chat' } as const;

async function restored(source: 'Chat' | 'Notion' = 'Chat') {
  const s = await setup();
  const task = await s.pulled({ ...RESTORED, source: source === 'Chat' ? 'Chat' : '' });
  s.later(2 * MINUTE);
  await s.edit(task.id, {}, { full: true });
  return { s, task, page: task.notionPageId ?? '' };
}

const gone = {
  'answers 404': (s: Synced, page: string) => void s.notion.rows.delete(page),
  'moved to another database': (s: Synced, page: string) => {
    Object.assign(s.notion.rows.get(page) ?? {}, { dataSourceId: 'elsewhere' });
  },
};

const pagesHere = (s: Synced, old: string) => live(s).filter((row) => row.task.pageId !== old);

async function corrupt(s: Synced, id: string) {
  const driver = await s.connect();
  await driver.write((tx) => tx.run("UPDATE tasks SET base_json = 'x' WHERE id = ?", [id]));
}

it('is sent with all 12 columns and out of the trash', async () => {
  const { s, page } = await restored();
  Object.assign(s.rowOf(page), { inTrash: true });
  const sent: unknown[] = [];
  const update = s.notion.updatePage.bind(s.notion);
  s.notion.updatePage = async (id, fields, inTrash) => {
    sent.push([Object.keys(fields).length, inTrash]);
    return update(id, fields, inTrash);
  };

  await s.sync.syncNow('open');

  expect(sent).toEqual([[12, false]]);
  expect(s.rowOf(page)).toMatchObject({ inTrash: false });
  expect(await s.queued()).toEqual([]);
});

it.each(Object.entries(gone))('whose page %s gets one new page', async (_name, change) => {
  const { s, task, page } = await restored();
  change(s, page);

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  expect(pagesHere(s, page).map((row) => row.task.fields.source)).toEqual(['Chat']);
  expect((await s.get(task.id))?.notionPageId).toBe(pagesHere(s, page)[0]?.task.pageId);
  expect(await s.queued()).toEqual([]);
});

const timedOut = Object.entries(gone).flatMap(([name, change]) =>
  (['Chat', 'Notion'] as const).map((source) => [name, source, change] as const),
);

it.each(timedOut)(
  'whose page %s, source %s: a create that times out after saving makes no second page',
  async (_name, source, change) => {
    const { s, page } = await restored(source);
    change(s, page);
    s.notion.loseNextCreate();

    await s.sync.syncNow('open');
    s.later(2 * MINUTE);
    await s.sync.syncNow('open');

    const sources = pagesHere(s, page).map((row) => row.task.fields.source);
    expect(sources).toEqual([source === 'Chat' ? 'Chat' : '']);
    expect(await s.queued()).toEqual([]);
  },
);

it('an edit while the new page is made does not bring the old page back', async () => {
  const { s, task, page } = await restored();
  gone['moved to another database'](s, page);
  s.notion.loseNextCreate();
  during(s, 'createPage', false, () => s.edit(task.id, { title: 'Ring Sam' }));

  await s.sync.syncNow('open');
  expect(await s.queued()).toMatchObject([{ op: 'create', pageId: null, full: true }]);
  s.later(2 * MINUTE);
  await s.sync.syncNow('open');

  expect(pagesHere(s, page).map((row) => row.task.fields.title)).toEqual(['Ring Sam']);
  expect(await s.queued()).toEqual([]);
});

it('a killed create of a new page is looked for and not sent twice', async () => {
  const { s, page } = await restored();
  gone['answers 404'](s, page);
  const next = await killedDuring(s, 'createPage', true);

  await next.syncNow('open');

  expect(pagesHere(s, page).map((row) => row.task.fields.source)).toEqual(['Chat']);
  expect(await s.queued()).toEqual([]);
});

// The question about an empty Notion.
async function asked() {
  const s = await setup();
  const task = await s.pulled({ title: 'Ordinary' });
  const back = await s.pulled({ title: 'Restored' });
  await s.edit(task.id, { title: 'Edited' });
  await s.edit(back.id, {}, { full: true });
  for (const row of s.notion.rows.values()) row.inTrash = true;
  return { s, task, back };
}

it('while the question is open sends restored tasks and holds the rest', async () => {
  const { s } = await asked();

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ask_empty', count: 1 });

  expect(liveTitles(s)).toEqual(['Restored']);
  expect((await s.queued()).map((e) => [e.full, e.op])).toEqual([[false, 'update']]);
});

it('Remove keeps a restored task that was sent while the question was open', async () => {
  const { s } = await asked();
  s.notion.empty = true;
  await s.sync.syncNow('open');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['Restored']);
});

it('while the question is open a change added meanwhile waits', async () => {
  const { s } = await asked();
  s.notion.empty = true;
  await s.sync.syncNow('open');
  await addTask(s, { title: 'New' });

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('createPage');
});

it('a failed send leaves the question open', async () => {
  const { s } = await asked();
  during(s, 'updatePage', false, async () => s.notion.fail('offline'));

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ask_empty' });
});

it('a failed read does not replace the question', async () => {
  const { s } = await asked();
  s.notion.empty = true;
  await s.sync.syncNow('open');
  s.notion.fail('server_error');

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ask_empty' });
  s.notion.incomplete = true;
  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ask_empty' });
});

it('after a failed read the changes are still sent', async () => {
  const s = await setup();
  await addTask(s);
  s.notion.fail('server_error');

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });
  expect(await s.state()).toEqual({ kind: 'read_failed' });
  expect(live(s)).toHaveLength(1);
});

// An unreadable sync record.
it('holds back an ordinary change of a task with an unreadable record', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  await corrupt(s, task.id);

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toHaveLength(1);
});

it('sends a restored task with an unreadable record, and the record is whole again', async () => {
  const { s, task, page } = await restored();
  await s.edit(task.id, { title: 'Restored' }, { full: true });
  await corrupt(s, task.id);

  await s.sync.syncNow('change');

  expect(s.rowOf(page).task.fields.title).toBe('Restored');
  expect(await s.record(task.id)).toMatchObject({ base: { fields: { title: 'Restored' } } });
  expect(await s.queued()).toEqual([]);
});

it('renews the lease before the request that follows a slow one', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  const leases: (number | null)[] = [];
  for (const call of ['getPage', 'updatePage'] as const) {
    during(s, call as 'updatePage', false, async () => {
      const until = await s.store.mutate((tx) => tx.sync.mark('lease'));
      leases.push((until ?? 0) - s.clock.value.ms);
      s.later(130_000);
    });
  }

  await s.sync.syncNow('change');

  expect(leases).toEqual([LEASE_MS, LEASE_MS]);
});

it('a restore is put back when it arrives while the trash is being sent', async () => {
  const s = await setup();
  const task = await s.pulled({ ...RESTORED });
  await s.edit(task.id, {}, { op: 'trash' });
  during(s, 'updatePage', true, () =>
    s.store.mutate(async (tx) => {
      await tx.put(task);
      await tx.enqueue(task.id, 'update', s.clock.value.ms, true);
    }),
  );

  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['Call Sam']);
  expect(await s.queued()).toEqual([]);
});

it('a lost answer of an update leaves a restore that the next sync settles', async () => {
  const { s, task } = await restored();
  await s.edit(task.id, { title: 'Call Sam back' }, { full: true });
  during(s, 'updatePage', true, async () => {
    throw new NotionUnavailableError('/fake');
  });

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  expect(await s.queued()).toEqual([]);
});

it('a restore that arrives during an ordinary update keeps its puns', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.edit(task.id, { title: 'Ring Sam' });
  during(s, 'updatePage', false, () =>
    s.edit(task.id, { labels: { ...task.labels, done: 'Rang' } }, { full: true }),
  );

  await s.sync.syncNow('change');
  expect((await s.get(task.id))?.labels.done).toBe('Rang');
  await s.sync.syncNow('change');

  expect(s.rowOf(task.notionPageId).task.fields.doneLabel).toBe('Rang');
  expect(await s.queued()).toEqual([]);
});

it('a restored create whose send crosses a minute still gets its source', async () => {
  const { s, page } = await restored();
  gone['answers 404'](s, page);
  during(s, 'createPage', false, async () => s.later(MINUTE));

  await s.sync.syncNow('open');

  expect(pagesHere(s, page).map((row) => row.task.fields.source)).toEqual(['Chat']);
  expect(await s.queued()).toEqual([]);
});

it('a pun approved after a restore was sent does not drop an edit made during the send', async () => {
  const { s, task, page } = await restored();
  await s.edit(task.id, { title: 'Call Sam back' }, { full: true });
  during(s, 'updatePage', false, () => s.edit(task.id, { title: 'Ring Sam' }));
  await s.sync.syncNow('open');
  expect(await s.queued()).toMatchObject([{ full: false }]);
  s.later(2 * MINUTE);
  await s.inNotion(page, { doneLabel: 'Rang' });

  await s.sync.syncNow('open');

  expect(s.rowOf(page).task.fields).toMatchObject({ title: 'Ring Sam', doneLabel: 'Rang' });
});
