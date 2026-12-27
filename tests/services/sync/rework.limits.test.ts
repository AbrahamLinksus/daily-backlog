/** The findings m5 and m8 of the T-48 review. */
import { expect, it } from '@jest/globals';

import { NotionOfflineError } from '../../../src/domain/errors';
import { errorCode } from '../../../src/services/errorCode';
import { LEASE_MS } from '../../../src/services/sync/lease';

/** 7 tries of 15 s (3 answered 429, 4 retried), the waits of 9.1 s and 60 s, and the gaps. */
const LONGEST_REQUEST_MS = 7 * 15_000 + 9_100 + 60_000 + 7 * 350;

it('m5 the lease has over a minute to spare on the longest single request', () => {
  expect(LEASE_MS - LONGEST_REQUEST_MS).toBeGreaterThan(60_000);
});

it('m8 an error without a code is logged by its name', () => {
  expect(errorCode(new NotionOfflineError('/fake'))).toBe('NotionOfflineError');
});
