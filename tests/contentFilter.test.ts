import test from 'node:test';
import assert from 'node:assert/strict';

import { ContentFilter } from '../src/services/contentFilter.js';

test('ContentFilter matches dangerous words case-insensitively', () => {
  const filter = new ContentFilter(['refund', 'password reset']);

  assert.equal(filter.matches('Need a REFUND right now'), true);
  assert.equal(filter.matches('Can you do a password reset for me?'), true);
  assert.equal(filter.matches('Totally unrelated message'), false);
});

test('ContentFilter ignores empty word lists', () => {
  const filter = new ContentFilter([]);

  assert.equal(filter.matches('anything'), false);
});
