/** The app dying, or failing, at each step of a restore. */
import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { BEFORE, restoreFixture, RESTORED } from './restoreSetup';

const setup = restoreFixture();
type Services = Awaited<ReturnType<typeof setup>>;

async function ready(s: Services) {
  await s.seed();
  return s.pick(s.FILE_TEXT);
}

/** A step that is reached and never returns, as when Android kills the app there. */
function dies() {
  let reach = () => {};
  const reached = new Promise<void>((resolve) => (reach = resolve));
  const here = (): Promise<never> => {
    reach();
    return new Promise<never>(() => {});
  };
  return { here, reached };
}

const DEATHS: [string, (s: Services, die: () => Promise<never>) => void][] = [
  ['in the sync before it', (s, die) => (s.sync.during = die)],
  ['before the private copy is made', (s, die) => (s.copies.create = die)],
  [
    'with the private copy half written',
    (s, die) => {
      const create = s.copies.create.bind(s.copies);
      s.copies.create = async (name) => {
        const file = await create(name);
        const write = (text: string) => file.write(text.slice(0, 20)).then(die);
        return { ...file, write };
      };
    },
  ],
  ['before the copy in the folder', (s, die) => (s.folder.create = die)],
  [
    'with both copies saved, before the transaction',
    (s, die) => Object.assign(s.store, { mutate: die }),
  ],
];

it.each(DEATHS)('%s: nothing changed, and it works the next time', async (_at, arm) => {
  const s = await setup();
  const { file, shown } = await ready(s);
  const before = await s.state();
  const step = dies();
  arm(s, step.here);
  void s.backup.restore(file, shown);
  await step.reached;

  const next = await setup({ folder: s.folder, copies: s.copies });
  delete (s.copies as { create?: unknown }).create;
  delete (s.folder as { create?: unknown }).create;

  expect(await next.state()).toEqual(before);
  const again = await next.pick(s.FILE_TEXT);
  await expect(next.backup.restore(again.file, again.shown)).resolves.toEqual({ kind: 'done' });
  expect(await next.titles()).toEqual(RESTORED);
  const whole = [...s.copies.inner.disk.values()].filter((text) => parseBackup(text));
  expect(
    parseBackup(whole.at(-1) ?? '')
      ?.tasks.map((t) => t.title)
      .sort(),
  ).toEqual(BEFORE);
});

it('after the transaction: the next start publishes the restored tasks and keeps the queue', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  s.native.beforePublish = () => {
    throw new Error('killed');
  };
  await s.backup.restore(file, shown);

  const next = await setup(s.phone);
  await next.publisher.publishChecked({ quietPast: true });

  expect(await next.titles()).toEqual(RESTORED);
  expect(await next.queued()).toHaveLength(2);
  expect(next.native.published[0]?.snapshot.hideNames).toBe(true);
});

it('changes nothing, whichever statement fails, and the commit too', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  const before = await s.state();
  let statement = 1;
  for (; statement < 200; statement += 1) {
    s.arm(statement);
    const outcome = await s.backup.restore(file, shown).catch(() => null);
    if (!s.fault.hit) {
      expect(outcome).toEqual({ kind: 'done' });
      break;
    }
    expect(outcome).toBeNull();
    expect(await s.state()).toEqual(before);
    expect(s.native.published).toEqual([]);
  }
  expect(statement).toBeGreaterThan(20);
  expect(await s.titles()).toEqual(RESTORED);
});
