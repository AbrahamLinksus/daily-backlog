import { describe, expect, it } from '@jest/globals';

import { APP_NAME } from '../../src/domain/text';

describe('APP_NAME', () => {
  it('APP_NAME when read is the product name', () => {
    expect(APP_NAME).toBe('Daily Backlog');
  });
});
