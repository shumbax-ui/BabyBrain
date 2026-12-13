import test from "node:test";
import assert from "node:assert/strict";
import { initial, memory, validate } from "../src/memory.js";
import { analyze, answer } from "../src/analysis.js";
import { safe } from "../src/fetcher.js";
import { extractProduct } from "../src/extract.js";
const now = new Date("2026-12-13T10:00:00Z");
function sample() {
  const s = initial();
  for (let i = 5; i >= 0; i--)
    s.history.push({
      id: "seed0",
      name: "Test",
      price: i ? 100 : 75,
      at: new Date(+now - i * 86400000).toISOString(),
      shipping: 0,
      stock: true,
      declared: null,
    });
  return s;
}
test("SQLite și backup", () => {
  const db = memory(":memory:"),
    s = sample();
  db.save(s);
  assert.deepEqual(db.load(), s);
  db.close();
});
test("datele lipsă nu sunt gratuite", () => {
  const s = sample();
  s.history.at(-1).shipping = null;
  const x = analyze(s, now).offers[0];
  assert.equal(x.total, null);
  assert.equal(x.score, null);
  assert.equal(x.valid, false);
});
test("stoc și mărime", () => {
  const s = sample();
  s.settings.size = "1";
  assert(!analyze(s, now).offers.some((x) => x.live));
  s.settings.size = "0";
  s.history.at(-1).stock = null;
  assert(!analyze(s, now).offers.some((x) => x.live));
});
test("reducere, țintă și scor", () => {
  const s = sample();
  s.settings.target = 2.5;
  const x = analyze(s, now).offers[0];
  assert(x.hit && x.real && x.saving === 25 && x.score <= 100 && x.score > 0);
});
test("aceeași zi nu contează de cinci ori", () => {
  const s = sample();
  s.history.forEach((x) => (x.at = now.toISOString()));
  assert(!analyze(s, now).offers[0].real);
});
test("stoc estimat și plafon", () => {
  const s = initial();
  s.inventory.push({
    date: "2026-12-12",
    qty: 10,
    daily: 5,
    threshold: 2,
    days: 50,
    category: "Scutece",
  });
  const x = analyze(s, now).inventory[0];
  assert(x.low && x.buy === 30 && x.left === 5);
});
test("economiile potențiale sunt separate", () => {
  const s = sample();
  s.purchases.push({ cost: 12, reference: 15, date: "2026-12-12" });
  const a = analyze(s, now);
  assert.equal(a.saved, 3);
  assert.match(answer("Cât am economisit?", a), /3.00 RON/);
});
test("URL și duplicate", () => {
  for (const u of [
    "https://localhost",
    "https://127.0.0.1",
    "http://test.ro",
    "https://x@y.ro",
  ])
    assert.throws(() => safe(u));
  const s = initial();
  s.products.push(s.products[0]);
  assert.throws(() => validate(s));
});
test("precomanda nu este stoc", () =>
  assert.equal(
    extractProduct(
      '<script type="application/ld+json">{"@type":"Product","offers":{"availability":"PreOrder"}}</script>',
    ).inStock,
    null,
  ));
test("scanare nereușită invalidează oferta veche", () => {
  const s = sample();
  s.reports = [{ at: new Date(+now + 1000).toISOString() }];
  assert(!analyze(s, now).offers.some((x) => x.live));
});
