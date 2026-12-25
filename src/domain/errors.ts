/** Domain errors (docs/CONVENTIONS.md section 5). */

/** The database stayed locked too long; nothing was saved (LLD §3.5). */
export class StoreBusyError extends Error {
  override name = 'StoreBusyError';
}

/** The file is not a character pack, is damaged or is too large. Nothing was added. */
export class NotAPackError extends Error {
  override name = 'NotAPackError';
}

/** The picture cannot be read or is too large. Nothing was changed. */
export class PictureRejectedError extends Error {
  override name = 'PictureRejectedError';
}

/** A stored row does not have the expected shape. */
export class StoreDataError extends Error {
  override name = 'StoreDataError';
}
