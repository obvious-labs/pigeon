import { describe, expect, it } from 'vitest';

import { DAY_MS } from './time';

describe('DAY_MS', () => {
  it('is exactly one day in milliseconds', () => {
    expect(DAY_MS).toBe(86_400_000);
  });
});
