/** The one composition root (docs/CONVENTIONS.md section 2). Adapters are created only here. */
import { fetch } from 'expo/fetch';
import { AppState } from 'react-native';

import { FileLogger } from '../adapters/files/fileLogger';
import { GuardedFolderAccess } from '../adapters/files/guardedFolderAccess';
import { ExpoPackFiles } from '../adapters/files/packFiles';
import { PickerGuard } from '../adapters/files/pickerGuard';
import { ExpoPackPickers } from '../adapters/files/pickers';
import { ExpoPickedFiles, ExpoSafetyCopies } from '../adapters/files/restoreFiles';
import { ExpoNativeBridge } from '../adapters/native/nativeBridge';
import { backlogNative, type NativeModuleApi } from '../adapters/native/nativeModule';
import { ExpoPictureTools } from '../adapters/native/pictureTools';
import { ExpoReminderSystem } from '../adapters/native/reminderSystem';
import { ExpoSoundTools } from '../adapters/native/soundTools';
import { ExpoSystemDialogs } from '../adapters/native/systemDialogs';
import { ExpoWidgetHost } from '../adapters/native/widgetHost';
import { NotionClient } from '../adapters/notion/notionClient';
import { SecureKeyVault } from '../adapters/secure/secureKeyVault';
import { openExpoSqlDriver } from '../adapters/sqlite/openExpoSqlDriver';
import { SqlitePackStore } from '../adapters/sqlite/sqlitePackStore';
import { SqliteTaskStore } from '../adapters/sqlite/sqliteTaskStore';
import { ExpoIds } from '../adapters/system/expoIds';
import { SystemClock } from '../adapters/system/systemClock';
import type { ClockPort } from '../ports/clock';
import type { Logger } from '../ports/logger';
import type { TaskStore } from '../ports/store';
import { Backup } from '../services/backup';
import { Characters } from '../services/characters';
import { ActionDrain } from '../services/drain';
import { errorCode } from '../services/errorCode';
import { PackReader } from '../services/packReader';
import { Publisher } from '../services/publisher';
import { ReminderSetup } from '../services/reminders';
import type { RestoreDeps } from '../services/restore';
import { SyncBeforeRestore } from '../services/sync/restoreSync';
import { SyncService, type SyncDeps } from '../services/sync/syncService';
import { TaskActions } from '../services/taskActions';
import { ChangeSync } from './syncRequests';

/** What a test build does with the store before anything reads it. */
export type StorePreparation = (
  store: TaskStore,
  clock: ClockPort,
  logger: Logger,
) => Promise<TaskStore>;

let prepare: StorePreparation = async (store) => store;

/** Only the speed test's entry calls this (src/app/speedTest), before the first `getContainer`. */
export function setStorePreparation(preparation: StorePreparation): void {
  prepare = preparation;
}

/** The database, then the packs' rows. Pack files are not waited for. */
async function openStores(clock: ClockPort, logger: Logger) {
  const driver = await openExpoSqlDriver();
  const store = await prepare(await SqliteTaskStore.open({ driver, clock }), clock, logger);
  const packs = new SqlitePackStore(driver);
  const files = new ExpoPackFiles();
  const reader = new PackReader({ packs, files, logger });
  await reader.tryLoad();
  return { store, packs, files, reader };
}

type Stores = Awaited<ReturnType<typeof openStores>>;

/** Backup, and the pickers: they share one guard. */
function files(
  native: NativeModuleApi,
  d: Pick<RestoreDeps, 'store' | 'clock' | 'logger' | 'drain' | 'publisher' | 'sync' | 'sender'>,
) {
  const guard = new PickerGuard();
  AppState.addEventListener('change', (state) => guard.appStateChanged(state));
  const backup = new Backup({
    ...d,
    folder: new GuardedFolderAccess(native, guard),
    picked: new ExpoPickedFiles(guard),
    copies: new ExpoSafetyCopies(),
  });
  return { backup, pickers: new ExpoPackPickers(guard) };
}

type CharacterParts = Pick<
  ConstructorParameters<typeof Characters>[0],
  'publisher' | 'ids' | 'logger'
>;

function charactersOf(native: NativeModuleApi, stores: Stores, others: CharacterParts) {
  const { store, packs, files: packFiles, reader } = stores;
  const pictures = new ExpoPictureTools(native);
  const sounds = new ExpoSoundTools(native);
  return new Characters({
    ...{ reader, packs, files: packFiles, pictures, sounds, store },
    ...others,
  });
}

/** Reminders, and Android's own dialogs and widget prompt. */
function phoneOf(
  native: NativeModuleApi,
  d: Omit<ConstructorParameters<typeof ReminderSetup>[0], 'system'>,
) {
  const system = new ExpoReminderSystem(native);
  return {
    reminders: new ReminderSetup({ system, ...d }),
    dialogs: new ExpoSystemDialogs(native),
    widget: new ExpoWidgetHost(native),
  };
}

/**
 * The one sync of the process, the sync a restore starts with, and the one asked for after a
 * change. No request goes out, and no key is read, until the owner connects.
 */
function syncOf(d: Omit<SyncDeps, 'notion' | 'notionFor' | 'vault'>) {
  const { store, clock, logger } = d;
  const vault = new SecureKeyVault();
  const notion = new NotionClient({ fetch, clock, vault });
  const notionFor = (key: string) =>
    new NotionClient({ fetch, clock, vault: { get: async () => key } });
  const sync = new SyncService({ ...d, notion, notionFor, vault });
  const restore = new SyncBeforeRestore({ store, notion, sync, clock });
  return { sync, restore, changes: new ChangeSync(sync, logger) };
}

function publisherOf(d: Omit<ConstructorParameters<typeof Publisher>[0], 'connected'>) {
  // Sent as true also without Notion: false would put "Open the app to finish setup" on the
  // widget in place of the tasks (SPEC F-10). The owner wants the tasks to stay (D-93).
  return new Publisher({ ...d, connected: () => true });
}

function services(native: NativeModuleApi, stores: Stores, clock: ClockPort, logger: Logger) {
  const { store, reader } = stores;
  const bridge = new ExpoNativeBridge(native);
  const ids = new ExpoIds();
  // A tap that changed a task is sent like any other change. `changes` is made below.
  const onChanged = (): void => changes.afterChange();
  const drain = new ActionDrain({ store, bridge, logger, clock, onChanged });
  const publisher = publisherOf({ store, drain, bridge, clock, logger, packs: reader });
  const { sync, restore, changes } = syncOf({ store, clock, logger, ids, drain, publisher });
  const actions = new TaskActions({
    store,
    drain,
    publisher,
    sync: changes,
    clock,
    ids,
  });
  const characters = charactersOf(native, stores, { publisher, ids, logger });
  return {
    store,
    clock,
    bridge,
    drain,
    publisher,
    actions,
    sync,
    changes,
    characters,
    ...files(native, { store, clock, logger, drain, publisher, sync: restore, sender: changes }),
    logger,
    ...phoneOf(native, { store, drain, publisher, clock }),
  };
}

/** A failed start is logged here, for the headless task, the triggers and the screens alike. */
async function createContainer() {
  const clock = new SystemClock();
  const logger = new FileLogger(clock);
  clock.logTo(logger);
  try {
    const native = backlogNative();
    const container = services(native, await openStores(clock, logger), clock, logger);
    // Not awaited: a slow pack file holds up no start. It logs its own failures.
    void container.characters.addIncluded();
    return container;
  } catch (error) {
    logger.log('start.failed', { code: errorCode(error) });
    throw error;
  }
}

export type Container = Awaited<ReturnType<typeof createContainer>>;

let shared: Promise<Container> | null = null;

/** Built once, so the task store is opened once. A failed start is tried again next time. */
export function getContainer(): Promise<Container> {
  shared ??= createContainer().catch((error: unknown) => {
    shared = null;
    throw error;
  });
  return shared;
}
