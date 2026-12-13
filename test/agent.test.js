import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../src/store.js';
import { runCycle } from '../src/agent.js';

const page = (price, availability = 'https://schema.org/InStock') => ({
  ok: true,
  html: `<script type="application/ld+json">${JSON.stringify({
    '@type': 'Product', name: 'Pampers Premium Care Size 0',
    offers: { '@type': 'Offer', price, priceCurrency: 'RON', availability }
  })}</script>`
});

const item = {
  id: 'pampers-s0-test', product: 'Pampers Premium Care Size 0', retailer: 'TestShop',
  url: 'https://shop.example.ro/p/1', unitType: 'units', units: 80, unitLabel: 'scutec', shippingRon: 0
};

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-agent-'));
  const store = new Store(path.join(dir, 'db.json'));
  const deliver = async () => 'fisier';
  return { dir, store, deliver };
}

test('first sighting is reported as a new offer', async () => {
  const { dir, store, deliver } = setup();
  const r = await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl: async () => page(100) });
  assert.equal(r.checked, 1);
  assert.match(r.changes[0], /Ofertă nouă/);
  assert.match(r.text, /RON\/scutec/);
});

test('unchanged price sends nothing', async () => {
  const { dir, store, deliver } = setup();
  const fetchPageImpl = async () => page(100);
  await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl });
  const r = await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl });
  assert.equal(r.changes.length, 0);
  assert.equal(r.delivered, null);
});

test('confirmed drop against verified history is reported', async () => {
  const { dir, store, deliver } = setup();
  for (let i = 0; i < 5; i++) {
    store.addObservation({ offerId: item.id, priceRon: 100, shippingRon: 0, totalRon: 100, inStock: true, verification: 'verified', checkedAt: new Date(Date.now() - i * 86400000).toISOString() });
  }
  const r = await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl: async () => page(80) });
  assert.ok(r.changes.some((c) => c.startsWith('Reducere confirmată')));
});

test('going out of stock is reported', async () => {
  const { dir, store, deliver } = setup();
  await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl: async () => page(100) });
  const r = await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl: async () => page(100, 'https://schema.org/OutOfStock') });
  assert.ok(r.changes.some((c) => c.startsWith('Ieșit din stoc')));
});

test('blocked or failed pages are logged as problems, not guessed', async () => {
  const { dir, store, deliver } = setup();
  const r = await runCycle({ watchlist: [item], store, outDir: dir, deliver, fetchPageImpl: async () => ({ ok: false, reason: 'interzis de robots.txt' }) });
  assert.equal(r.checked, 0);
  assert.equal(r.problems.length, 1);
  assert.equal(store.observations(item.id).length, 0);
});
