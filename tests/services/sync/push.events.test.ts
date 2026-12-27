/** The order of events around a send (LLD §5.3 D, §5.4). */
import { expect, it } from '@jest/globals';

import { NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, during, killedDuring, live, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const TITLE = 'Buy milk';

const added = async (patch = {}) => {
  const s = await setup();
  const id = await addTask(s, { title: TITLE, ...patch });
  return { s, id };
};

const trash = (s: Synced, id: string) => s.edit(id, {}, { op: 'trash' });

/** Everything is on both sides once and nothing waits. */
async function settled(s: Synced, titles: string[]) {
  expect(liveTitles(s)).toEqual(titles);
  expect(await s.titles()).toEqual(titles);
  expect(await s.queued()).toEqual([]);
}

// Killed around a create.
it.each([
  ['before the send', false],
  ['after Notion saved, before the answer', true],
])('a create killed %s makes one row', async (_name, saved) => {
  const { s } = await added();
  const next = await killedDuring(s, 'createPage', saved);

  await next.syncNow('open');

  await settled(s, [TITLE]);
});

it.each([
  ['before the send', false],
  ['after Notion saved, before the answer', true],
])('an update killed %s arrives', async (_name, saved) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  const next = await killedDuring(s, 'updatePage', saved);

  await next.syncNow('open');

  await settled(s, ['New']);
});

it.each([
  ['before the send', false],
  ['after Notion saved, before the answer', true],
])('a trash killed %s arrives', async (_name, saved) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await trash(s, task.id);
  const next = await killedDuring(s, 'updatePage', saved);

  await next.syncNow('open');

  await settled(s, []);
});

// A create that Notion saved and answered with 503.
it('a create answered 503 after saving is linked, not sent again', async () => {
  const { s } = await added();
  s.notion.loseNextCreate();

  await s.sync.syncNow('open');
  expect(await s.queued()).toMatchObject([{ op: 'create', state: 'uncertain', attempts: 1 }]);
  await s.sync.syncNow('open');

  expect(s.notion.calls.filter((call) => call === 'createPage')).toHaveLength(1);
  await settled(s, [TITLE]);
});

// An edit during the send.
it.each([
  ['before Notion saved', false],
  ['after Notion saved', true],
])('a rename %s the create is kept and sent', async (_name, saved) => {
  const { s, id } = await added();
  during(s, 'createPage', saved, () => s.edit(id, { title: 'Buy oat milk' }));

  await s.sync.syncNow('open');

  await settled(s, ['Buy oat milk']);
});

it.each([
  ['', 0],
  [', also when Notion stamps the send a minute later', MINUTE],
])('an edit during an update is kept and sent next%s', async (_name, pause) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'First' });
  during(s, 'updatePage', false, async () => {
    await s.edit(task.id, { title: 'Second' });
    s.later(pause);
  });

  await s.sync.syncNow('open');
  expect(await s.queued()).toMatchObject([{ op: 'update', state: 'ready' }]);
  await s.sync.syncNow('change');

  await settled(s, ['Second']);
});

it('an edit during an update whose answer is lost still wins', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'First' });
  during(s, 'updatePage', true, async () => {
    await s.edit(task.id, { title: 'Second' });
    s.later(MINUTE);
    throw new NotionUnavailableError('/fake');
  });
  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  await settled(s, ['Second']);
});

it('an edit during an update that Notion saves a minute later, with the answer lost, wins', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'First' });
  const real = s.notion.updatePage.bind(s.notion);
  s.notion.updatePage = async (...args) => {
    s.notion.updatePage = real;
    await s.edit(task.id, { title: 'Second' });
    s.later(MINUTE);
    await real(...args);
    throw new NotionUnavailableError('/fake');
  };

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  await settled(s, ['Second']);
});

it('a delete during a create that Notion refuses leaves nothing to send', async () => {
  const { s, id } = await added();
  during(s, 'createPage', false, async () => {
    await trash(s, id);
    s.notion.busy(30);
  });

  await s.sync.syncNow('change');

  expect(await s.queued()).toEqual([]);
});

it('a restored task edited during its send is not lost to the stamp of that send', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old', source: 'Chat' });
  await s.edit(task.id, { title: 'Restored' }, { full: true });
  during(s, 'updatePage', false, async () => {
    await s.edit(task.id, { title: 'Edited' });
    s.later(MINUTE);
  });

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  await settled(s, ['Edited']);
});

// A delete during the send.
it.each([
  ['before Notion saved', false],
  ['after Notion saved', true],
])('a delete %s the create leaves no page', async (_name, saved) => {
  const { s, id } = await added();
  during(s, 'createPage', saved, () => trash(s, id));

  await s.sync.syncNow('open');

  await settled(s, []);
});

it('a delete during a create answered 503 trashes the page it made', async () => {
  const { s, id } = await added();
  s.notion.loseNextCreate();
  during(s, 'createPage', false, () => trash(s, id));

  await s.sync.syncNow('open');
  expect(await s.queued()).toMatchObject([{ op: 'trash', pageId: null, state: 'uncertain' }]);
  await s.sync.syncNow('open');

  await settled(s, []);
});

it('a delete during a create that never arrived sends nothing more', async () => {
  const { s, id } = await added();
  during(s, 'createPage', false, async () => {
    await trash(s, id);
    throw new NotionUnavailableError('/fake');
  });

  await s.sync.syncNow('open');
  s.later(MINUTE + 1);
  await s.sync.syncNow('open');

  await settled(s, []);
  expect(live(s)).toEqual([]);
});

it('a rename during a create answered 503 makes no second page', async () => {
  const { s, id } = await added();
  s.notion.loseNextCreate();
  during(s, 'createPage', false, () => s.edit(id, { title: 'Buy oat milk' }));

  await s.sync.syncNow('open');
  await s.sync.syncNow('open');

  await settled(s, ['Buy oat milk']);
});

it('a delete during an update is sent after it', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  during(s, 'updatePage', false, () => trash(s, task.id));

  await s.sync.syncNow('open');
  await s.sync.syncNow('change');

  await settled(s, []);
});

it('after a restart a deleted task whose create was not answered stays deleted', async () => {
  const { s, id } = await added();
  s.notion.loseNextCreate();
  during(s, 'createPage', false, () => trash(s, id));
  await s.sync.syncNow('open');

  await new SyncService(s.deps).syncNow('change');

  await settled(s, []);
});
