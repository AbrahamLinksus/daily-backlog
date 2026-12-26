import { expect, it } from '@jest/globals';

import { wallClock } from '../../../src/domain/dates';
import { toFields, toFullFields } from '../../../src/domain/sync/mapping';
import { task } from '../../adapters/sqlite/fixtures';

const restored = task({
  source: 'Chat',
  plainLabels: true,
  labels: { done: 'D', snooze: 'S', tomorrow: 'T', pick: 'P' },
});
const agreed = {
  fields: toFields(task(), null, wallClock),
  day: task().day,
  time: task().time,
};

it('takes every column from the task, also those an update never sends', () => {
  expect(toFullFields(restored, agreed, wallClock)).toMatchObject({
    source: 'Chat',
    plainLabels: true,
    doneLabel: 'D',
    snoozeLabel: 'S',
    tomorrowLabel: 'T',
    pickLabel: 'P',
  });
});

it('writes a task typed in Notion with an empty source', () => {
  expect(toFullFields(task({ source: 'Notion' }), agreed, wallClock).source).toBe('');
});
