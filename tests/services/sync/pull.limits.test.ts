/** Time, clocks, half reads and damaged rows. */
import { expect, it } from '@jest/globals';

import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture({ sends: false });

it('syncNow corrects the phone clock by Notion skew before it compares', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  s.later(5 * MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Notion words' });
  // The phone's clock is ten minutes behind Notion's.
  s.notion.skew = 10 * MINUTE;
  s.clock.value = { ...s.clock.value, ms: s.clock.value.ms - 8 * MINUTE };
  await s.edit(task.id, { title: 'Phone words' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Phone words']);
  expect(await s.queued()).toHaveLength(1);
});

it('syncNow stops checking pages after a minute, and the rest wait', async () => {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const pages = ['A', 'B', 'C', 'D', 'E'].map((title) => s.notion.seed({ title }).pageId);
  await s.sync.syncNow('open');
  pages.forEach((page) => Object.assign(s.rowOf(page), { inTrash: true }));
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    s.later(25_000);
    return real(id);
  };
  s.notion.calls.length = 0;

  await s.sync.syncNow('open');

  expect(s.notion.calls.filter((call) => call === 'getPage')).toHaveLength(3);
  expect(await s.tasks()).toHaveLength(3);
  await s.sync.syncNow('open');
  expect(await s.titles()).toEqual(['Stays']);
});

/** Trashed pages beside one that stays; asking for one of `slow` takes over a minute and fails. */
async function timingOut(titles: string[], slow: string[]) {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const pages = titles.map((title) => s.notion.seed({ title }).pageId);
  await s.sync.syncNow('open');
  const stuck = pages.slice(0, slow.length);
  // Noted as 404 first, so that these pages are at the head of the checks.
  stuck.forEach((page) => s.notion.hidden.add(page));
  await s.sync.syncNow('open');
  pages.forEach((page) => Object.assign(s.rowOf(page), { inTrash: true }));
  const asked: string[] = [];
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    asked.push(s.rowOf(id).task.fields.title);
    if (stuck.includes(id)) {
      s.later(67_000);
      s.notion.fail('timeout');
    }
    return real(id);
  };
  return { s, asked };
}

it('syncNow asks about a page that timed out after the others', async () => {
  const { s, asked } = await timingOut(['Slow', 'B', 'C'], ['Slow']);

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  expect(asked).toEqual(['Slow', 'B', 'C', 'Slow']);
  expect(await s.titles()).toEqual(['Slow', 'Stays']);
});

it('syncNow asks pages that keep timing out in turn', async () => {
  const { s, asked } = await timingOut(['One', 'Two'], ['One', 'Two']);

  for (let turn = 0; turn < 4; turn += 1) await s.sync.syncNow('open');

  expect(asked).toEqual(['One', 'Two', 'One', 'Two']);
});

it('syncNow gives a page that answers again its place back', async () => {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const back = s.notion.seed({ title: 'Back' }).pageId;
  const later = s.notion.seed({ title: 'Later' }).pageId;
  await s.sync.syncNow('open');
  s.notion.hidden.add(back);
  const asked: string[] = [];
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    asked.push(s.rowOf(id).task.fields.title);
    if (asked.length === 1) s.notion.fail('timeout');
    return real(id);
  };
  // It times out, then answers 404.
  await s.sync.syncNow('open');
  await s.sync.syncNow('open');
  s.notion.hidden.add(later);

  await s.sync.syncNow('open');

  expect(asked).toEqual(['Back', 'Back', 'Back', 'Later']);
});

it('syncNow after an incomplete read says that reading failed and logs it', async () => {
  const s = await setup();
  await s.pulled({ title: 'Call Sam' });
  s.later(MINUTE);
  s.notion.incomplete = true;

  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'read_failed' });

  expect(await s.state()).toEqual({ kind: 'read_failed' });
  expect(s.logger.lines).toContainEqual(
    expect.objectContaining({ event: 'sync.incomplete', data: { count: 1 } }),
  );
});

it('syncNow logs how many rows have no title', async () => {
  const s = await setup();
  s.notion.seed({ title: ' ' });

  await s.sync.syncNow('open');

  expect(s.logger.lines).toContainEqual(
    expect.objectContaining({ event: 'sync.blank_rows', data: { count: 1 } }),
  );
});

it('syncNow with taps that cannot be read keeps the last state', async () => {
  const s = await setup();
  s.native.readActions = async () => {
    throw new Error('bridge');
  };

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });
  expect(s.notion.calls).toEqual([]);
});

const damage = async (s: Synced, id: string) => {
  const driver = await s.connect();
  await driver.write((tx) => tx.run("UPDATE tasks SET base_json = '{' WHERE id = ?", [id]));
};
const raw = async (s: Synced, id: string) => {
  const driver = await s.connect();
  return driver.read('SELECT * FROM tasks WHERE id = ?', [id]);
};

/** A task with a `base_json` that cannot be read, beside a good one. */
async function damaged() {
  const s = await setup();
  const bad = await s.pulled({ title: 'Damaged' });
  const good = await s.pulled({ title: 'Good' });
  await damage(s, bad.id);
  s.later(MINUTE);
  return { s, bad, good, before: await raw(s, bad.id) };
}

it('syncNow leaves a task with an unreadable base and goes on with the others', async () => {
  const { s, bad, good } = await damaged();
  await s.edit(bad.id, { notes: 'unsent' });
  const before = await raw(s, bad.id);
  s.later(MINUTE);
  await s.inNotion(bad.notionPageId, { title: 'Changed' });
  await s.inNotion(good.notionPageId, { title: 'Good too' });

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });

  expect(await s.titles()).toEqual(['Damaged', 'Good too']);
  expect(await raw(s, bad.id)).toEqual(before);
  expect(await s.queued()).toHaveLength(1);
  expect(s.logger.lines).toContainEqual(
    expect.objectContaining({
      event: 'sync.record_unreadable',
      data: { id: bad.id, code: 'StoreDataError' },
    }),
  );
});

it('syncNow takes Notion row for an unreadable record with nothing unsent', async () => {
  const { s, bad } = await damaged();
  await s.inNotion(bad.notionPageId, { title: 'Changed' });

  await s.sync.syncNow('open');

  expect((await s.get(bad.id))?.title).toBe('Changed');
  expect(await s.record(bad.id)).toMatchObject({ base: { fields: { title: 'Changed' } } });
});

it.each([false, true])(
  'syncNow settles an unreadable record whose unsent change equals Notion (full %s)',
  async (full) => {
    const { s, bad } = await damaged();
    await s.edit(bad.id, {}, { full });

    await s.sync.syncNow('open');

    expect(await s.queued()).toEqual([]);
    expect(await s.record(bad.id)).not.toBeNull();
  },
);

it('syncNow does not remove it when its page is in the trash', async () => {
  const { s, bad, before } = await damaged();
  Object.assign(s.rowOf(bad.notionPageId), { inTrash: true });

  await s.sync.syncNow('open');

  expect(await raw(s, bad.id)).toEqual(before);
});

it('answerEmpty remove does not count or remove it', async () => {
  const { s, bad } = await damaged();
  s.notion.rows.forEach((row) => (row.inTrash = true));

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 1 });
  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.tasks()).toMatchObject([{ id: bad.id }]);
});

it('syncNow does not remove a task that turns unreadable while its page is checked', async () => {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const gone = await s.pulled({ title: 'Gone' });
  Object.assign(s.rowOf(gone.notionPageId), { inTrash: true });
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    await damage(s, gone.id);
    return real(id);
  };

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Gone', 'Stays']);
});
