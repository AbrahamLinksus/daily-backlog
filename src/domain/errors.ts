/** Domain errors (docs/CONVENTIONS.md section 5). */
import type { SoundProblem } from './character';

/** The database stayed locked too long; nothing was saved (LLD §3.5). */
export class StoreBusyError extends Error {
  override name: string = 'StoreBusyError';
}

/** A sync did not get to read: another one holds the lease, most likely. */
export class SyncRunningError extends StoreBusyError {
  override name = 'SyncRunningError';
}

/** The file is not a character pack, is damaged or is too large. Nothing was added. */
export class NotAPackError extends Error {
  override name = 'NotAPackError';
}

/** The picture cannot be read or is too large. Nothing was changed. */
export class PictureRejectedError extends Error {
  override name = 'PictureRejectedError';
}

/** Why a chosen sound was not added; the old one stays. */
export class SoundRejectedError extends Error {
  override name = 'SoundRejectedError';

  constructor(readonly problem: SoundProblem) {
    super(problem);
  }
}

/** The picture would take the pack over its size limit. Nothing was changed. */
export class PackFullError extends Error {
  override name = 'PackFullError';
}

/** The pack has no picture and no sound, so no file is made of it. */
export class NothingToSaveError extends Error {
  override name = 'NothingToSaveError';
}

/** The Crew, or a pack that is not there any more: nothing was changed. */
export class PackUnchangeableError extends Error {
  override name = 'PackUnchangeableError';

  constructor() {
    super('PackUnchangeableError');
  }
}

/** A stored row does not have the expected shape. */
export class StoreDataError extends Error {
  override name = 'StoreDataError';
}

/**
 * A request to Notion that did not work (LLD §5.3 D). It carries the status, Notion's error code and
 * the path; never headers, bodies or the key (LLD §5.5).
 */
export class NotionError extends Error {
  override name = 'NotionError';

  constructor(
    readonly path: string,
    readonly status: number | null = null,
    readonly code: string = '',
  ) {
    super([path, status, code].filter(Boolean).join(' '));
  }
}

/** No key, a wrong key, or the key may not see the database. */
export class NoAccessError extends NotionError {
  override name = 'NoAccessError';
}

/** Notion asked to wait; no request is sent before `until`. */
export class NotionBusyError extends NotionError {
  override name = 'NotionBusyError';

  constructor(
    path: string,
    readonly until: number,
    status: number | null = null,
    code = '',
  ) {
    super(path, status, code);
  }
}

/** Notion could not be reached. */
export class NotionOfflineError extends NotionError {
  override name = 'NotionOfflineError';
}

/** A time limit, 409 or 5xx, still there after the retries. */
export class NotionUnavailableError extends NotionError {
  override name = 'NotionUnavailableError';
}

/** Any other refusal, such as 400. */
export class NotionRequestError extends NotionError {
  override name = 'NotionRequestError';
}

/** An answer that does not have the expected shape. */
export class NotionDataError extends NotionError {
  override name = 'NotionDataError';
}

/** A column of the database is missing or has another type. */
export class MissingColumnError extends Error {
  override name = 'MissingColumnError';

  constructor(readonly column: string) {
    super(`missing or wrong column: ${column}`);
  }
}

/** Another database was chosen while changes wait for the one before. */
export class UnsentChangesError extends Error {
  override name = 'UnsentChangesError';

  constructor(
    readonly changes: number,
    readonly disconnected: boolean,
  ) {
    super('UnsentChangesError');
  }
}

/**
 * The database in use is gone, or the app may no longer see it. Nothing was changed; `choose` with
 * `keepAll` carries on. `deletions`: deleted tasks whose deletion is not sent yet.
 */
export class OldDatabaseGoneError extends Error {
  override name = 'OldDatabaseGoneError';

  constructor(readonly deletions: number) {
    super('OldDatabaseGoneError');
  }
}

/** `keepAll` was given, but the database in use can be read again. Nothing was changed. */
export class OldDatabaseBackError extends Error {
  override name = 'OldDatabaseBackError';
}

/** The stored key was refused for the database in use, which does not say that it is gone. */
export class OldDatabaseRefusedError extends NoAccessError {
  override name = 'OldDatabaseRefusedError';
}

/** A column of the database in use is missing or has another type. */
export class OldColumnError extends MissingColumnError {
  override name = 'OldColumnError';
}

/** The phone's secure storage failed. */
export class KeyVaultError extends Error {
  override name = 'KeyVaultError';
}

/** The backup just written does not read back whole. No older backup was removed. */
export class BackupNotSavedError extends Error {
  override name = 'BackupNotSavedError';
}

/** The app cannot save in the folder that was picked. Nothing was changed. */
export class FolderNotSupportedError extends Error {
  override name = 'FolderNotSupportedError';
}

/** The file is not a whole backup of this app. Nothing was changed. */
export class NotABackupError extends Error {
  override name = 'NotABackupError';
}

/** The file picker could not be used. It carries the library's code only, never its message. */
export class FilePickerError extends Error {
  override name = 'FilePickerError';

  constructor(readonly code: string = '') {
    super('The file picker could not be used.');
  }
}

/** The tasks could not be copied aside, so nothing was restored. */
export class SafetyCopyError extends Error {
  override name = 'SafetyCopyError';
}
