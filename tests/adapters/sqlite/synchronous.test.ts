import { describe, expect, it } from '@jest/globals';

import { DRIVERS, useSandbox } from './fixtures';

const FULL = 2;

describe.each(DRIVERS)('%s', (_name, open) => {
  const box = useSandbox(open);

  it('every connection syncs each commit to disk', async () => {
    const driver = await box().driver();

    const read = await driver.read('PRAGMA synchronous');
    const written = await driver.write((tx) => tx.read('PRAGMA synchronous'));

    expect([read, written]).toEqual([[{ synchronous: FULL }], [{ synchronous: FULL }]]);
  });
});
