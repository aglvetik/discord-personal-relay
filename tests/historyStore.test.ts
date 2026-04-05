import test from 'node:test';
import assert from 'node:assert/strict';

import { HistoryStore } from '../src/services/historyStore.js';

test('HistoryStore trims to the configured message limit', () => {
  let now = 1_000;
  const store = new HistoryStore(5_000, 3, () => now);

  store.append('chan:user', 'user', 'one');
  store.append('chan:user', 'assistant', 'two');
  store.append('chan:user', 'user', 'three');
  store.append('chan:user', 'assistant', 'four');

  assert.deepEqual(store.get('chan:user'), [
    { role: 'assistant', content: 'two' },
    { role: 'user', content: 'three' },
    { role: 'assistant', content: 'four' },
  ]);

  now += 6_000;
  assert.deepEqual(store.get('chan:user'), []);
});
