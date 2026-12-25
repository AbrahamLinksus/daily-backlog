import { describe, expect, test } from '@jest/globals';

import { clockOf, dayOf } from '../../../src/domain/dates';
import { COLUMNS, readFields, toFields, type Agreed } from '../../../src/domain/sync/mapping';
import { changedColumns, reconcile } from '../../../src/domain/sync/reconcile';
import { fields, remote, task, zoneAt } from './fixtures';

const DAY = dayOf(2026, 12, 26);
const HOME = zoneAt(60);
const AWAY = zoneAt(-300);
const AT_NINE = '2026-12-26T09:00:00.000+01:00';
const agreed: Agreed = { fields: fields({ day: AT_NINE }), day: DAY, time: clockOf(9, 0) };

describe('column mapping', () => {
  test('COLUMNS holds the twelve columns of SPEC §6', () => {
    expect(Object.values(COLUMNS).map((c) => c.name)).toEqual([
      'Name',
      'Day',
      'Deadline',
      'Done',
      'Done on',
      'Notes',
      'Source',
      'Plain labels',
      'Done label',
      'Snooze label',
      'Tomorrow label',
      'Pick label',
    ]);
  });

  test('readFields a full row gives the task values', () => {
    const row = fields({
      day: '2026-12-26T08:30:45.000Z',
      deadline: '2026-12-28',
      done: true,
      doneOn: '2026-12-25',
      notes: 'made up',
      source: '',
      doneLabel: 'Nailed it',
    });

    expect(readFields(row, null, HOME)).toMatchObject({
      day: DAY,
      time: '09:30',
      deadline: '2026-12-28',
      doneOn: '2026-12-25',
      source: 'Notion',
      labels: { done: 'Nailed it' },
    });
  });
});

describe('reading and writing Day', () => {
  test.each([
    ['2026-12-26', DAY, null],
    ['2026-12-26T14:15:00.000', DAY, '14:15'],
    [null, null, null],
    ['not a date', null, null],
  ])('readFields Day %s gives %s at %s', (raw, day, time) => {
    expect(readFields(fields({ day: raw }), null, HOME)).toMatchObject({ day, time });
  });

  test.each([
    [null, null, null],
    [DAY, null, '2026-12-26'],
    [DAY, clockOf(9, 0), '2026-12-26T09:00:00+01:00'],
  ])('toFields a new task on %s at %s writes %s', (day, time, expected) => {
    expect(toFields(task({ day, time }), null, HOME).day).toBe(expected);
  });

  test('toFields a zone behind UTC writes its offset', () => {
    const written = toFields(task({ day: DAY, time: clockOf(9, 0) }), null, zoneAt(-330));

    expect(written.day).toBe('2026-12-26T09:00:00-05:30');
  });
});

describe('what stays as Notion wrote it', () => {
  test('toFields a tick keeps Notion’s long title, long notes and date forms', () => {
    const row = fields({
      title: ` ${'t'.repeat(250)} `,
      notes: 'n'.repeat(2500),
      deadline: '2026-12-28T12:00:00.000+01:00',
      source: 'Somewhere else',
    });
    const before: Agreed = { fields: row, day: null, time: null };
    const ticked = task({ ...readFields(row, null, HOME), done: true });

    const written = toFields(ticked, before, HOME);

    expect(changedColumns(written, row)).toEqual(['done']);
    expect(written.source).toBe('Somewhere else');
  });

  test('toFields an edited title writes the phone’s', () => {
    const written = toFields(task({ title: 'New name' }), agreed, HOME);

    expect(written.title).toBe('New name');
  });
});

describe('travelling', () => {
  test('readFields an unchanged Day in another zone stays where it was', () => {
    expect(readFields(agreed.fields, agreed, AWAY)).toMatchObject({ day: DAY, time: '09:00' });
  });

  test('toFields a tick in another zone does not move the task in Notion', () => {
    const ticked = task({ day: DAY, time: clockOf(9, 0), done: true });

    const written = toFields(ticked, agreed, AWAY);

    expect(written.day).toBe(AT_NINE);
    expect(changedColumns(written, agreed.fields)).toEqual(['done']);
  });

  test('readFields a Day changed in Notion is converted to the phone’s zone', () => {
    const row = fields({ day: '2026-12-26T18:00:00.000+01:00' });

    expect(readFields(row, agreed, AWAY)).toMatchObject({ day: DAY, time: '12:00' });
  });

  test('toFields a time changed on the phone is written with the new zone’s offset', () => {
    const moved = task({ day: DAY, time: clockOf(10, 0) });

    expect(toFields(moved, agreed, AWAY).day).toBe('2026-12-26T10:00:00-05:00');
  });
});

describe('puns approved in Notion', () => {
  test('the phone’s change wins and the puns stay', () => {
    const row = remote(
      { day: AT_NINE, doneLabel: 'Nailed it', plainLabels: true, title: 'Renamed in Notion' },
      '2026-12-25T09:00:00.000Z',
    );
    const local = toFields(task({ day: DAY, time: clockOf(9, 0), done: true }), agreed, HOME);
    const changedAt = Date.parse('2026-12-25T09:05:00.000Z');

    const decision = reconcile(agreed.fields, { fields: local, changedAt }, row, 0);

    expect(decision).toBe('send_local');
    expect(changedColumns(local, row.fields)).toEqual(['title', 'done']);
    expect(readFields(row.fields, agreed, HOME)).toMatchObject({
      plainLabels: true,
      labels: { done: 'Nailed it' },
    });
  });
});
