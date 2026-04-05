import test from 'node:test';
import assert from 'node:assert/strict';

import { RecentMessageGuard } from '../src/services/recentMessageGuard.js';

test('RecentMessageGuard rejects duplicates inside the TTL window', () => {
  let now = 1_000;
  const guard = new RecentMessageGuard(2_000, () => now);

  assert.equal(guard.markIfNew('channel:message'), true);
  assert.equal(guard.markIfNew('channel:message'), false);

  now += 2_500;
  assert.equal(guard.markIfNew('channel:message'), true);
});
