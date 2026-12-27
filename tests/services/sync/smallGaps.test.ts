/** The key after Disconnect and after a cut off connect, and the state after Keep (T-94). */
import { describe, expect, it, jest } from '@jest/globals';

import { KeyVaultError } from '../../../src/domain/errors';
import { FakeNotion } from '../../fakes/FakeNotion';
import { BACKLOG, connected, connectTo, fresh, trashAll } from './connectSetup';

describe('after Disconnect', () => {
  it('lets go of the client that holds the key', async () => {
    const s = await fresh();
    const withKey = new FakeNotion();
    s.deps.notionFor = () => withKey;
    await s.sync.connect('test-key');
    await s.sync.disconnect();
    const cancel = jest.spyOn(withKey, 'cancelWaits');

    await s.sync.disconnect();

    expect(cancel).not.toHaveBeenCalled();
  });
});

describe('a key left by a first connect that was cut off', () => {
  it.each(['open', 'background'] as const)('is removed by the %s sync', async (reason) => {
    const s = await fresh();
    s.vault.key = 'test-key';

    await s.sync.syncNow(reason);

    expect(s.vault.key).toBeNull();
    expect(s.notion.calls).toEqual([]);
  });

  it('stays while a database is in use', async () => {
    const { s } = await connected();

    await s.sync.syncNow('open');

    expect(s.vault.key).toBe('test-key');
  });
});

describe('the removal of a left key', () => {
  it('does not take it from a connect that is still saving', async () => {
    const s = await fresh();
    await s.sync.connect('test-key');
    const set = s.vault.set.bind(s.vault);
    let started: Promise<unknown> = Promise.resolve();
    s.vault.set = async (key) => {
      await set(key);
      started = s.sync.syncNow('open');
      await new Promise((done) => setTimeout(done, 20));
    };

    await s.sync.choose(BACKLOG);
    await started;

    expect(s.vault.key).toBe('test-key');
  });

  it('is logged when it cannot be removed, and the sync still answers', async () => {
    const s = await fresh();
    s.vault.clear = async () => {
      throw new KeyVaultError('secure storage: delete failed');
    };

    await expect(s.sync.syncNow('open')).resolves.toEqual({ kind: 'not_connected' });
    expect(s.logger.lines.map((line) => line.event)).toContain('notion.key_not_removed');
  });
});

/** Two tasks, Notion emptied, and the question open. */
async function emptied() {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  return s;
}

describe('Keep', () => {
  it('claims no sync while offline', async () => {
    const s = await emptied();
    s.notion.fail('offline', 'offline', 'offline');

    await s.sync.answerEmpty(false, 2);

    expect((await s.state()).kind).toBe('offline');
  });

  it('asks for a sync, which says how it stands', async () => {
    const s = await emptied();
    s.later(60_000);
    const before = s.notion.calls.length;

    await s.sync.answerEmpty(false, 2);

    expect(s.notion.calls.slice(before)).toContain('queryRange');
    expect(await s.state()).toEqual({ kind: 'ok', at: s.clock.now().ms });
  });

  it('leaves a state that replaced the question', async () => {
    const s = await emptied();
    s.notion.fail('offline');
    await s.sync.syncNow('open');
    const offline = await s.state();
    s.notion.fail('offline', 'offline', 'offline');
    s.later(60_000);

    await s.sync.answerEmpty(false, 2);

    expect(await s.state()).toEqual(offline);
  });
});

describe('a first connect', () => {
  it('keeps its key through the sync it starts', async () => {
    const s = await fresh();

    await connectTo(s);

    expect(s.vault.key).toBe('test-key');
  });
});
