/** Reading one column of a row, checked before it gets a type. */
import { StoreDataError } from '../../domain/errors';

export type Row = Record<string, unknown>;

const bad = (column: string): never => {
  throw new StoreDataError(`Unexpected value in column ${column}.`);
};

export function text(row: Row, column: string): string {
  const value = row[column];
  return typeof value === 'string' ? value : bad(column);
}

export function int(row: Row, column: string): number {
  const value = row[column];
  return typeof value === 'number' ? value : bad(column);
}

export function optional<T>(
  row: Row,
  column: string,
  read: (row: Row, column: string) => T,
): T | null {
  return row[column] === null ? null : read(row, column);
}

export const parsed =
  <T>(parse: (value: string) => T | null) =>
  (row: Row, column: string): T =>
    parse(text(row, column)) ?? bad(column);
