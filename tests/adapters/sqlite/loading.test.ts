/** The startup query loads every row once (LLD §3.5). */
import { describe, expect, it } from '@jest/globals';

import { DRIVERS, task, useSandbox } from './fixtures';

const COUNT = 5000;
/** The target in LLD §3.5. */
const LIMIT_MS = 200;
/** Other work on the PC only adds time, while a slower query slows every read. */
const READS = 5;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe.each(DRIVERS)('loading on %s', (_name, open) => {
  const box = useSandbox(open);

  it(`all with ${COUNT} tasks takes under ${LIMIT_MS} ms`, async () => {
    const store = await box().store();
    await store.mutate(async (tx) => {
      for (let n = 0; n < COUNT; n += 1) {
        await tx.put(task({ id: id(n), notes: 'A line of notes. '.repeat(10) }));
      }
    });
    const reopened = await box().store();

    const took: number[] = [];
    for (let read = 0; read < READS; read += 1) {
      const started = performance.now();
      const loaded = await reopened.all();
      took.push(performance.now() - started);
      expect(loaded).toHaveLength(COUNT);
    }

    expect(Math.min(...took)).toBeLessThan(LIMIT_MS);
  }, 60_000);
});
