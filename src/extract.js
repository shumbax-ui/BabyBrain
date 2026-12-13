// Reads schema.org Product data (JSON-LD) from a product page. No guessing from raw HTML.
import * as cheerio from 'cheerio';

export function extractProduct(html) {
  const $ = cheerio.load(html);
  const found = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    let json;
    try { json = JSON.parse($(el).contents().text()); } catch { return; }
    collectProducts(json, found);
  });
  const p = found.find((x) => x.offers) ?? found[0];
  if (!p) return null;
  const offer = (Array.isArray(p.offers) ? p.offers[0] : p.offers) ?? {};
  const price = Number(offer.price ?? offer.lowPrice);
  const avail = String(offer.availability ?? '');
  let inStock = null;
  if (/InStock|LimitedAvailability/i.test(avail)) inStock = true;
  else if (/OutOfStock|SoldOut|Discontinued/i.test(avail)) inStock = false;
  return {
    ambiguous: found.length>1 || Array.isArray(p.offers)&&p.offers.length!==1 || offer.price==null, declared:Number(offer.discountPercent)||null, name: p.name ?? null,
    brand: typeof p.brand === 'string' ? p.brand : p.brand?.name ?? null,
    sku: p.sku ?? null,
    gtin: p.gtin13 ?? p.gtin ?? null,
    priceRon: Number.isFinite(price) ? price : null,
    currency: offer.priceCurrency ?? null,
    inStock
  };
}

function collectProducts(node, out) {
  if (Array.isArray(node)) return node.forEach((n) => collectProducts(n, out));
  if (!node || typeof node !== 'object') return;
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.includes('Product')) out.push(node);
  if (node['@graph']) collectProducts(node['@graph'], out);
}
