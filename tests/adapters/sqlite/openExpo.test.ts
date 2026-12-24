import { describe, expect, it, jest } from '@jest/globals';

import { openExpoSqlDriver } from '../../../src/adapters/sqlite/openExpoSqlDriver';

const mockOpen = jest.fn(async (_name: string) => ({ execAsync: async () => undefined }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: (name: string) => mockOpen(name) }));

describe('openExpoSqlDriver', () => {
  it('openExpoSqlDriver without a name opens backlog.db', async () => {
    await openExpoSqlDriver();

    expect(mockOpen).toHaveBeenCalledWith('backlog.db');
  });
});
