import type { StorePreparation } from '../container';
import { errorCode } from '../../services/errorCode';
import { fillEmptyStore } from './fill';
import { LocalOnlyStore } from './localOnlyStore';
import { madeUpTasks } from './madeUpTasks';

/** Fills the store before the app reads it. A failed fill fails the start, which tries again. */
export const prepareSpeedTest: StorePreparation = async (store, clock, logger) => {
  const local = new LocalOnlyStore(store);
  try {
    const count = await fillEmptyStore(local, () => madeUpTasks(clock.now()));
    logger.log('speed_test.fill', { count });
  } catch (error) {
    logger.log('speed_test.fill_failed', { code: errorCode(error) });
    throw error;
  }
  return local;
};
