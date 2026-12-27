import { describe, expect, test } from '@jest/globals';

import { changedColumns, reconcile } from '../../../src/domain/sync/reconcile';
import { fields, remote } from './fixtures';

const base = fields();
const EARLY = '2026-12-25T09:00:00.000Z';
const phone = (changedAt: string | null, over = {}) => ({
  fields: fields(over),
  changedAt: changedAt === null ? null : Date.parse(changedAt),
});

describe('the table of LLD §5.3 A', () => {
  test('reconcile neither side changed does nothing', () => {
    expect(reconcile(base, phone(null), remote({}, EARLY), 0)).toBe('nothing');
  });

  test('reconcile only Notion changed takes Notion', () => {
    expect(reconcile(base, phone(null), remote({ done: true }, EARLY), 0)).toBe('take_remote');
  });

  test('reconcile only Notion puns changed takes Notion', () => {
    expect(reconcile(base, phone(null), remote({ doneLabel: 'Nailed it' }, EARLY), 0)).toBe(
      'take_remote',
    );
  });

  test('reconcile only the phone changed sends the phone’s', () => {
    expect(reconcile(base, phone(EARLY, { done: true }), remote({}, EARLY), 0)).toBe('send_local');
  });

  test('reconcile both changed to the same values settles', () => {
    const local = phone(EARLY, { day: '2026-12-26T09:00:00+01:00' });
    const row = remote({ day: '2026-12-26T08:00:00.000+00:00' }, EARLY);

    expect(reconcile(base, local, row, 0)).toBe('settle');
  });
});

describe('the table of LLD §5.3 A, both changed differently', () => {
  test.each([
    ['the phone’s minute is later', '2026-12-25T09:01:00.000Z', 'send_local'],
    ['Notion’s minute is later', '2026-12-25T08:59:59.999Z', 'take_remote'],
    ['both are in the same minute', '2026-12-25T09:00:00.000Z', 'send_local'],
    ['the phone is later only by seconds', '2026-12-25T09:00:59.999Z', 'send_local'],
  ])('reconcile both changed differently and %s gives %s', (_name, at, expected) => {
    const row = remote({ title: 'Renamed in Notion' }, EARLY);

    expect(reconcile(base, phone(at, { done: true }), row, 0)).toBe(expected);
  });

  test('reconcile a slow phone clock is corrected by the skew', () => {
    const row = remote({ title: 'Renamed in Notion' }, EARLY);
    const local = phone('2026-12-25T08:58:00.000Z', { done: true });

    expect(reconcile(base, local, row, 2 * 60_000)).toBe('send_local');
  });
});

describe('beyond the table', () => {
  test('reconcile a later pun approval does not undo an unsent tick', () => {
    const row = remote({ doneLabel: 'Nailed it' }, '2026-12-25T10:00:00.000Z');

    expect(reconcile(base, phone(EARLY, { done: true }), row, 0)).toBe('send_local');
  });

  test('reconcile a delete on the phone and an older edit in Notion sends the delete', () => {
    const local = { fields: null, changedAt: Date.parse(EARLY) };

    expect(reconcile(base, local, remote({ notes: 'x' }, EARLY), 0)).toBe('send_local');
  });

  test('reconcile with no base and nothing unsent takes Notion', () => {
    expect(reconcile(null, phone(null), remote({}, EARLY), 0)).toBe('take_remote');
  });

  test('changedColumns leaves out the source and the puns', () => {
    const row = fields({ source: 'Chat', pickLabel: 'Ink it in', notes: 'x' });

    expect(changedColumns(base, row)).toEqual(['notes']);
  });
});

describe('a restored task, whose change is full (LLD §5.3 A, D-85)', () => {
  const full = (changedAt: string, over = {}) => ({ ...phone(changedAt, over), full: true });
  const LATE = '2026-12-25T10:00:00.000Z';

  test.each([
    { source: 'Chat' },
    { plainLabels: true },
    { doneLabel: 'x' },
    { snoozeLabel: 'x' },
    { tomorrowLabel: 'x' },
    { pickLabel: 'x' },
  ])('reconcile does not settle while %o differs', (over) => {
    expect(reconcile(base, full(LATE), remote(over, EARLY), 0)).toBe('send_local');
  });

  test('reconcile settles when all 12 columns are the same', () => {
    expect(reconcile(base, full(LATE), remote({}, EARLY), 0)).toBe('settle');
  });

  test('reconcile does not rely on the base', () => {
    const row = remote({ title: 'Changed later' }, LATE);

    expect(reconcile(row.fields, full(EARLY), row, 0)).toBe('take_remote');
  });

  test('reconcile of one since deleted compares the minutes', () => {
    const trashed = { fields: null, changedAt: Date.parse(LATE), full: true };

    expect(reconcile(null, trashed, remote({}, EARLY), 0)).toBe('send_local');
  });
});
