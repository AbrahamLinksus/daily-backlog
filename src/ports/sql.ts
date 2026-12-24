/** The smallest SQL surface the store needs (LLD §3.1). */
export type SqlValue = string | number | null;

export interface SqlTx {
  read<T>(sql: string, args?: SqlValue[]): Promise<T[]>;
  run(sql: string, args?: SqlValue[]): Promise<void>;
}

export interface SqlDriver {
  read<T>(sql: string, args?: SqlValue[]): Promise<T[]>;
  /** One exclusive transaction. `work` must not call `write` again on the same driver. */
  write<T>(work: (tx: SqlTx) => Promise<T>): Promise<T>;
}
