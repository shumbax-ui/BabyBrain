import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, isAllowed } from '../src/robots.js';

test('uses * group and respects disallow', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /cos\nDisallow: /cont\n');
  assert.equal(isAllowed(rules, '/produs/pampers-0'), true);
  assert.equal(isAllowed(rules, '/cos'), false);
});

test('specific bot group overrides *', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: BabyBrainBot\nDisallow:\n');
  assert.equal(isAllowed(rules, '/produs/x'), true);
});

test('longest matching rule wins', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /p\nAllow: /produse\n');
  assert.equal(isAllowed(rules, '/produse/scutece'), true);
  assert.equal(isAllowed(rules, '/pagina'), false);
});
