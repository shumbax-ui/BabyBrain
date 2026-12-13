// One research cycle: fetch -> extract -> record -> detect changes -> report.
import { totalCost, pricePerUnit, pricePer100g, priceStats, assessDiscount, rankOffers, VERIFICATION } from './calc.js';
import { buildReport } from './report.js';
import { extractProduct } from './extract.js';
import { fetchPage as defaultFetchPage } from './fetcher.js';

export function buildOffer(item, parsed, checkedAt) {
  const shippingKnown = typeof item.shippingRon === 'number';
  const shippingRon = shippingKnown ? item.shippingRon : 0;
  const totalRon = totalCost({ priceRon: parsed.priceRon, shippingRon });
  const stock = parsed.inStock !== false;
  // Verified = price read from the retailer page and shipping known. Otherwise partial.
  const verification = parsed.inStock === null || !shippingKnown ? VERIFICATION.PARTIAL : VERIFICATION.VERIFIED;
  let pricePerUnitRon;
  let unitPriceLabel;
  if (item.unitType === 'grams') {
    pricePerUnitRon = pricePer100g({ totalRon, grams: item.grams });
    unitPriceLabel = 'RON/100 g';
  } else {
    pricePerUnitRon = pricePerUnit({ totalRon, units: item.units });
    unitPriceLabel = `RON/${item.unitLabel ?? 'unitate'}`;
  }
  return {
    offerId: item.id, product: item.product, retailer: item.retailer, url: item.url,
    priceRon: parsed.priceRon, shippingRon, totalRon, stock, verification,
    pricePerUnitRon, unitPriceLabel, checkedAt
  };
}

function detectChanges({ offer, prev, assessment }) {
  const where = `${offer.product} la ${offer.retailer}`;
  if (!prev) return [`Ofertă nouă: ${where} – ${offer.totalRon.toFixed(2)} RON (cu livrare)`];
  const out = [];
  if (!prev.inStock && offer.stock) out.push(`Din nou în stoc: ${where}`);
  if (prev.inStock && !offer.stock) out.push(`Ieșit din stoc: ${where}`);
  if (assessment?.status === 'reducere_reala' && offer.totalRon < prev.totalRon) {
    out.push(`Reducere confirmată: ${where}: ${prev.totalRon.toFixed(2)} → ${offer.totalRon.toFixed(2)} RON`);
  }
  if (offer.shippingRon !== prev.shippingRon) {
    out.push(`Cost livrare schimbat: ${where}: ${prev.shippingRon} → ${offer.shippingRon} RON`);
  }
  return out;
}

export async function runCycle({ watchlist, store, outDir, deliver, fetchPageImpl = defaultFetchPage, now = new Date() }) {
  const checkedAt = now.toISOString();
  const date = checkedAt.slice(0, 10);
  const offers = [];
  const changes = [];
  const problems = [];

  for (const item of watchlist) {
    try {
      const page = await fetchPageImpl(item.url);
      if (!page.ok) { problems.push(`${item.product} (${item.retailer}): ${page.reason}`); continue; }
      const parsed = extractProduct(page.html);
      if (!parsed || parsed.priceRon == null || parsed.currency !== 'RON') {
        problems.push(`${item.product} (${item.retailer}): preț RON negăsit pe pagină`);
        continue;
      }
      const offer = buildOffer(item, parsed, checkedAt);
      const prev = store.lastObservation(item.id);
      const history = priceStats(store.observations(item.id).map((o) => ({ priceRon: o.totalRon, at: o.checkedAt })));
      const assessment = prev
        ? assessDiscount({
            currentRon: offer.totalRon,
            previousRon: prev.totalRon,
            previousVerified: prev.verification === VERIFICATION.VERIFIED,
            currentVerification: offer.verification,
            history
          })
        : null;

      store.addObservation({
        offerId: item.id, priceRon: offer.priceRon, shippingRon: offer.shippingRon,
        totalRon: offer.totalRon, inStock: offer.stock, verification: offer.verification, checkedAt
      });
      offers.push(offer);

      const itemChanges = detectChanges({ offer, prev, assessment });
      const key = `${item.id}|${offer.totalRon}|${offer.stock}`;
      if (itemChanges.length && !store.wasNotified(key)) {
        changes.push(...itemChanges);
        store.markNotified(key, checkedAt);
      }
    } catch (e) {
      problems.push(`${item.product} (${item.retailer}): ${e.message}`);
    }
  }

  const ranked = rankOffers(offers).ranked;
  const text = changes.length ? buildReport({ date, ranked, changes }) : null;
  store.logRun({ at: checkedAt, checked: offers.length, changes: changes.length, problems });
  store.save();
  const delivered = text ? await deliver(text, { outDir, date }) : null;
  return { checked: offers.length, changes, problems, delivered, text };
}
