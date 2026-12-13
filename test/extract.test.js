import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProduct } from '../src/extract.js';

const page = (offers, extra = {}) => `<html><head><script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Product', name: 'Pampers Premium Care Size 0',
  brand: { '@type': 'Brand', name: 'Pampers' }, offers, ...extra
})}</script></head><body></body></html>`;

test('reads price, currency and stock from JSON-LD', () => {
  const p = extractProduct(page({ '@type': 'Offer', price: '79.99', priceCurrency: 'RON', availability: 'https://schema.org/InStock' }));
  assert.equal(p.priceRon, 79.99);
  assert.equal(p.currency, 'RON');
  assert.equal(p.inStock, true);
  assert.equal(p.brand, 'Pampers');
});

test('out of stock is detected', () => {
  const p = extractProduct(page({ price: 50, priceCurrency: 'RON', availability: 'https://schema.org/OutOfStock' }));
  assert.equal(p.inStock, false);
});

test('reads lowPrice from AggregateOffer', () => {
  const p = extractProduct(page({ '@type': 'AggregateOffer', lowPrice: 40, priceCurrency: 'RON', availability: 'InStock' }));
  assert.equal(p.priceRon, 40);
});

test('returns null when no Product data exists', () => {
  assert.equal(extractProduct('<html><body>nimic</body></html>'), null);
});

test('ignores broken JSON-LD without crashing', () => {
  assert.equal(extractProduct('<script type="application/ld+json">{nu e json</script>'), null);
});
