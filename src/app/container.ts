/** The one composition root (docs/CONVENTIONS.md section 2). Adapters are created only here. */
import { FileLogger } from '../adapters/files/fileLogger';
import { ExpoPackFiles } from '../adapters/files/packFiles';
import { ExpoPackPickers } from '../adapters/files/pickers';
import { ExpoNativeBridge } from '../adapters/native/nativeBridge';
import { backlogNative, type NativeModuleApi } from '../adapters/native/nativeModule';
import { ExpoPictureTools } from '../adapters/native/pictureTools';
import { ExpoReminderSystem } from '../adapters/native/reminderSystem';
import { ExpoSoundTools } from '../adapters/native/soundTools';
import { ExpoSystemDialogs } from '../adapters/native/systemDialogs';
import { ExpoWidgetHost } from '../adapters/native/widgetHost';
import { openExpoSqlDriver } from '../adapters/sqlite/openExpoSqlDriver';
import { SqlitePackStore } from '../adapters/sqlite/sqlitePackStore';
import { SqliteTaskStore } from '../adapters/sqlite/sqliteTaskStore';
import { ExpoIds } from '../adapters/system/expoIds';
import { SystemClock } from '../adapters/system/systemClock';
import type { ClockPort } from '../ports/clock';
import type { Logger } from '../ports/logger';
import type { TaskStore } from '../ports/store';
import { Characters } from '../services/characters';
import { ActionDrain } from '../services/drain';
import { errorCode } from '../services/errorCode';
import { PackReader } from '../services/packReader';
import { Publisher } from '../services/publisher';
import { ReminderSetup } from '../services/reminders';
import { TaskActions, type SyncRequester } from '../services/taskActions';

/** TODO(T-50): there is no Notion to send to before M3. */
const noSync: SyncRequester = { afterChange: () => undefined };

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

function services(native: NativeModuleApi, stores: Stores, clock: ClockPort, logger: Logger) {
  const { store, packs, files, reader } = stores;
  const bridge = new ExpoNativeBridge(native);
  const ids = new ExpoIds();
  const drain = new ActionDrain({ store, bridge, logger, clock });
  const publisher = new Publisher({
    store,
    drain,
    bridge,
    clock,
    logger,
    packs: reader,
    // TODO(T-50): no Notion, so no setup to finish. With it: s.dataSourceId !== null.
    connected: () => true,
  });
  const actions = new TaskActions({ store, drain, publisher, sync: noSync, clock, ids });
  const pictures = new ExpoPictureTools(native);
  const characters = new Characters({
    ...{ reader, packs, files, pictures, sounds: new ExpoSoundTools(native) },
    ...{ store, publisher, ids, logger },
  });
  const system = new ExpoReminderSystem(native);
  const reminders = new ReminderSetup({ system, store, drain, publisher, clock });
  const dialogs = new ExpoSystemDialogs(native);
  const widget = new ExpoWidgetHost(native);
  const pickers = new ExpoPackPickers();
  return {
    store,
    clock,
    bridge,
    drain,
    publisher,
    actions,
    characters,
    pickers,
    reminders,
    dialogs,
    widget,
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
