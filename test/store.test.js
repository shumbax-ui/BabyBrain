import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../src/store.js';

test('store persists observations and notification keys', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bb-')), 'db.json');
  const s1 = new Store(file);
  s1.addObservation({ offerId: 'a', totalRon: 10, checkedAt: '2026-11-08T00:00:00Z' });
  s1.markNotified('a|10|true', '2026-11-08T00:00:00Z');
  s1.save();
  const s2 = new Store(file);
  assert.equal(s2.lastObservation('a').totalRon, 10);
  assert.equal(s2.wasNotified('a|10|true'), true);
});
