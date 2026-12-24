/** Domain errors (docs/CONVENTIONS.md section 5). */

/** The database stayed locked too long; nothing was saved (LLD §3.5). */
export class StoreBusyError extends Error {
  override name = 'StoreBusyError';
}

/** A stored row does not have the expected shape. */
export class StoreDataError extends Error {
  override name = 'StoreDataError';
}
