/** Text a person can type comes back as it was, through the store and the queue. */
import { describe, expect, it } from '@jest/globals';

import { DRIVERS, task, useSandbox } from './fixtures';

const TEXTS: [string, string][] = [
  ['emoji', '🌱👨‍👩‍👧 🇮🇳'],
  ['quotes and SQL', `'; DROP TABLE tasks; -- "x" \\ %_ ?`],
  ['lines and other scripts', 'a\r\nb\tc שלום नमस्ते é é'],
  ['a million characters', 'long 🌱 '.repeat(125_000)],
  ['nothing', ''],
];

describe.each(DRIVERS)('unusual text on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each(TEXTS)('%s round trips in a task, a setting and the queue', async (_kind, value) => {
    const store = await box().store();
    const saved = task({
      id: `id ${value.slice(0, 20)}`,
      title: value,
      notes: value,
      labels: { done: value, snooze: value, tomorrow: value, pick: value },
    });

    const error = await store.mutate(async (tx) => {
      await tx.put(saved);
      await tx.enqueue(saved.id, 'create', 1);
      await tx.setSetting('databaseName', value);
      const [entry] = await tx.outbox.all();
      if (entry) await tx.outbox.update({ ...entry, error: value });
      return (await tx.outbox.get(saved.id))?.error;
    });

    expect([await store.all(), await store.setting('databaseName'), error]).toEqual([
      [saved],
      value,
      value,
    ]);
  });
});
