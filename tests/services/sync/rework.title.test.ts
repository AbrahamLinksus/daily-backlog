/** D-89: the title a create was sent with is kept until the create is confirmed or dropped. */
import { expect, it } from '@jest/globals';

import { NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { FakeFolder, FOLDER } from '../../fakes/fakeFolder';
import { backupOf } from '../backupSetup';
import { addTask, during, liveTitles } from './pushSetup';
import { MINUTE, syncFixture } from './syncSetup';

const setup = syncFixture();
const SENT = 'Secret sent title';

async function unconfirmed(lost: 'saved' | 'not saved' = 'saved') {
  const s = await setup();
  const id = await addTask(s, { title: SENT });
  if (lost === 'saved') s.notion.loseNextCreate();
  else during(s, 'createPage', false, async () => s.notion.fail('timeout'));
  await s.sync.syncNow('change');
  const restart = () => new SyncService(s.deps);
  return { s, id, restart };
}

const sentTitles = async (s: Awaited<ReturnType<typeof setup>>) =>
  (await s.queued()).map((entry) => entry.sentTitle);

it('is stored with the create that was not confirmed', async () => {
  const { s } = await unconfirmed();

  expect(await sentTitles(s)).toEqual([SENT]);
});

it('a rename and a restart make no second page', async () => {
  const { s, id, restart } = await unconfirmed();
  await s.edit(id, { title: 'Renamed' });
  s.later(2 * MINUTE);

  await restart().syncNow('open');

  expect(liveTitles(s)).toEqual(['Renamed']);
  expect(await s.titles()).toEqual(['Renamed']);
  expect(await s.queued()).toEqual([]);
});

it('a delete and a restart bring no task back and leave no page', async () => {
  const { s, id, restart } = await unconfirmed();
  await s.edit(id, {}, { op: 'trash' });

  await restart().syncNow('open');

  expect(await s.titles()).toEqual([]);
  expect(liveTitles(s)).toEqual([]);
  expect(await s.queued()).toEqual([]);
});

it('a create with its kill before the answer keeps the title', async () => {
  const s = await setup();
  const id = await addTask(s, { title: SENT });
  let reached = (): void => {};
  const hung = new Promise<void>((resolve) => (reached = resolve));
  const real = s.notion.createPage.bind(s.notion);
  s.notion.createPage = async (...args) => {
    s.notion.createPage = real;
    await real(...args);
    reached();
    return new Promise<never>(() => {});
  };
  void s.sync.syncNow('change');
  await hung;
  await s.edit(id, { title: 'Renamed' });
  s.later(5 * MINUTE);

  await new SyncService(s.deps).syncNow('open');

  expect(liveTitles(s)).toEqual(['Renamed']);
  expect(await s.titles()).toEqual(['Renamed']);
});

it('is cleared once a refused create was certainly not saved', async () => {
  const s = await setup();
  await addTask(s, { title: SENT });
  during(s, 'createPage', false, async () => s.notion.fail('wrong_key'));

  await s.sync.syncNow('change');

  expect(await sentTitles(s)).toEqual([null]);
});

it('is cleared once the page is found', async () => {
  const s = await setup();
  const id = await addTask(s, { title: SENT, source: 'Chat' });
  await s.store.mutate((tx) => tx.enqueue(id, 'create', s.clock.value.ms, true));
  s.notion.loseNextCreate();
  await s.sync.syncNow('change');
  // The update that gives the source is not reached: nothing but the link clears the title.
  s.notion.getPage = async () => {
    throw new NotionUnavailableError('/fake');
  };

  await s.sync.syncNow('change');

  expect(await s.queued()).toMatchObject([{ op: 'update', sentTitle: null }]);
});

it('is never logged', async () => {
  const { s, id, restart } = await unconfirmed();
  await s.edit(id, {}, { op: 'trash' });
  s.notion.fail('server_error', 'server_error');

  await restart().syncNow('open');
  await restart().syncNow('open');

  expect(JSON.stringify(s.logger.lines)).not.toContain(SENT);
});

it('is not in a backup file', async () => {
  const { s, id } = await unconfirmed();
  // Deleted: the title is now only in the queue.
  await s.edit(id, {}, { op: 'trash' });
  const folder = new FakeFolder();
  await s.store.mutate((tx) => tx.setSetting('backupFolderUri', FOLDER));

  await backupOf({ store: s.store, folder, clock: s.clock, logger: s.logger }).runDaily();

  expect(await sentTitles(s)).toEqual([SENT]);
  expect([...folder.disk.values()]).toHaveLength(1);
  expect([...folder.disk.values()].join()).not.toContain(SENT);
});
