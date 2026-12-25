/** The one composition root (docs/CONVENTIONS.md section 2). Adapters are created only here. */
import { ExpoSoundFiles } from '../adapters/files/soundFiles';
import { FileLogger } from '../adapters/files/fileLogger';
import { ExpoNativeBridge } from '../adapters/native/nativeBridge';
import { backlogNative } from '../adapters/native/nativeModule';
import { ExpoReminderSystem } from '../adapters/native/reminderSystem';
import { ExpoSoundTools } from '../adapters/native/soundTools';
import { openExpoSqlDriver } from '../adapters/sqlite/openExpoSqlDriver';
import { SqliteTaskStore } from '../adapters/sqlite/sqliteTaskStore';
import { ExpoIds } from '../adapters/system/expoIds';
import { SystemClock } from '../adapters/system/systemClock';
import type { ClockPort } from '../ports/clock';
import type { Logger } from '../ports/logger';
import { ActionDrain } from '../services/drain';
import { errorCode } from '../services/errorCode';
import { ProofSetup } from '../services/proofSetup';
import { Publisher } from '../services/publisher';
import { ReminderSetup } from '../services/reminders';

async function build(clock: ClockPort, logger: Logger) {
  const native = backlogNative();
  const store = await SqliteTaskStore.open({ driver: await openExpoSqlDriver(), clock });
  const bridge = new ExpoNativeBridge(native);
  const soundFiles = new ExpoSoundFiles();
  const soundTools = new ExpoSoundTools(native);
  const drain = new ActionDrain({ store, bridge, logger });
  const publisher = new Publisher({
    store,
    drain,
    bridge,
    clock,
    logger,
    sounds: soundFiles,
    // TODO(T-50): M1 has no Notion, so no setup to finish. With it: s.dataSourceId !== null.
    connected: () => true,
  });
  const ids = new ExpoIds();
  return {
    bridge,
    drain,
    publisher,
    reminders: new ReminderSetup(new ExpoReminderSystem(native)),
    proof: new ProofSetup({ store, publisher, clock, ids, logger, soundTools, soundFiles }),
  };
}

/** A failed start is logged here, for the headless task, the triggers and the screens alike. */
async function createContainer() {
  const clock = new SystemClock();
  const logger = new FileLogger(clock);
  try {
    return await build(clock, logger);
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
