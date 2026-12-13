import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalCost, pricePerUnit, pricePer100g, priceStats, assessDiscount, rankOffers, VERIFICATION } from '../src/calc.js';
import { buildReport } from '../src/report.js';

test('total cost includes shipping and coupon', () => {
  assert.equal(totalCost({ priceRon: 100, shippingRon: 15, couponRon: 10 }), 105);
  assert.equal(totalCost({ priceRon: 100 }), 100);
});

test('rejects negative or NaN inputs', () => {
  assert.throws(() => totalCost({ priceRon: -1 }));
  assert.throws(() => totalCost({ priceRon: NaN }));
});

test('price per diaper uses total cost, not sticker price', () => {
  // 120 RON + 20 RON shipping over 80 diapers
  assert.equal(pricePerUnit({ totalRon: totalCost({ priceRon: 120, shippingRon: 20 }), units: 80 }), 1.75);
});

test('price per unit requires a positive integer count', () => {
  assert.throws(() => pricePerUnit({ totalRon: 10, units: 0 }));
  assert.throws(() => pricePerUnit({ totalRon: 10, units: 2.5 }));
});

test('price per 100 g', () => {
  assert.equal(pricePer100g({ totalRon: 90, grams: 900 }), 10);
});

test('history stats over a window', () => {
  const now = new Date('2026-11-08T00:00:00Z');
  const obs = [
    { priceRon: 100, at: '2026-11-07T00:00:00Z' },
    { priceRon: 80, at: '2026-11-06T00:00:00Z' },
    { priceRon: 999, at: '2026-01-01T00:00:00Z' } // outside 7-day window
  ];
  const s = priceStats(obs, { windowDays: 7, now });
  assert.equal(s.count, 2);
  assert.equal(s.min, 80);
  assert.equal(s.avg, 90);
});

test('no discount is called genuine without verified previous price and enough history', () => {
  const history = { count: 2, avg: 100 };
  const r = assessDiscount({ currentRon: 70, previousRon: 100, previousVerified: true, currentVerification: VERIFICATION.VERIFIED, history });
  assert.equal(r.status, 'neconfirmat');
});

test('genuine discount when verified and below previous and average', () => {
  const history = { count: 10, avg: 100 };
  const r = assessDiscount({ currentRon: 80, previousRon: 100, previousVerified: true, currentVerification: VERIFICATION.VERIFIED, history });
  assert.equal(r.status, 'reducere_reala');
});

test('inflated previous price (not verified) is not a discount', () => {
  const history = { count: 10, avg: 100 };
  const r = assessDiscount({ currentRon: 80, previousRon: 150, previousVerified: false, currentVerification: VERIFICATION.VERIFIED, history });
  assert.equal(r.status, 'neconfirmat');
});

test('ranking excludes unverified and out-of-stock offers', () => {
  const offers = [
    { id: 'a', pricePerUnitRon: 1.0, verification: VERIFICATION.VERIFIED, stock: true },
    { id: 'b', pricePerUnitRon: 0.5, verification: VERIFICATION.UNVERIFIED, stock: true },
    { id: 'c', pricePerUnitRon: 0.6, verification: VERIFICATION.VERIFIED, stock: false },
    { id: 'd', pricePerUnitRon: 1.2, verification: VERIFICATION.PARTIAL, stock: true }
  ];
  const { ranked, excluded } = rankOffers(offers);
  assert.deepEqual(ranked.map((o) => o.id), ['a', 'd']);
  assert.equal(excluded.length, 2);
});

test('report is empty when nothing changed', () => {
  assert.equal(buildReport({ date: '2026-11-08', ranked: [], changes: [] }), null);
});

test('report is in Romanian and lists changes', () => {
  const text = buildReport({ date: '2026-11-08', ranked: [], changes: ['Scădere de preț la scutece'] });
  assert.match(text, /Schimbări relevante/);
  assert.match(text, /Scădere de preț/);
});
