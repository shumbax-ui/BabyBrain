// Deterministic calculations. No LLM involved, no network access.

export const VERIFICATION = Object.freeze({
  VERIFIED: 'verified',            // confirmed on the retailer's product page
  PARTIAL: 'partial',              // some details unavailable
  UNVERIFIED: 'unverified',        // third-party source only
  OUT_OF_STOCK: 'out_of_stock',
  UNAVAILABLE_AREA: 'unavailable_area'
});

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Final cost of an offer, shipping included.
 * Free shipping is represented as shippingRon = 0.
 */
export function totalCost({ priceRon, shippingRon = 0, couponRon = 0 }) {
  assertNonNegative({ priceRon, shippingRon, couponRon });
  return round2(priceRon + shippingRon - couponRon);
}

/** Cost per unit (diaper, wipe, etc.). */
export function pricePerUnit({ totalRon, units }) {
  if (!Number.isInteger(units) || units <= 0) throw new Error('units must be a positive integer');
  return round2(totalRon / units);
}

/** Cost per 100 g (formula). */
export function pricePer100g({ totalRon, grams }) {
  if (!(grams > 0)) throw new Error('grams must be > 0');
  return round2((totalRon / grams) * 100);
}

/**
 * History statistics over price observations.
 * observations: [{ priceRon, at: ISO string }]
 * windowDays: optional, keeps observations within the last N days of `now`.
 */
export function priceStats(observations, { windowDays, now = new Date() } = {}) {
  let obs = observations.slice();
  if (windowDays) {
    const cutoff = now.getTime() - windowDays * 86_400_000;
    obs = obs.filter((o) => new Date(o.at).getTime() >= cutoff);
  }
  if (obs.length === 0) return null;
  const prices = obs.map((o) => o.priceRon);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const variance = prices.reduce((a, p) => a + (p - avg) ** 2, 0) / prices.length;
  return {
    count: obs.length,
    min: round2(min),
    max: round2(max),
    avg: round2(avg),
    volatility: avg === 0 ? 0 : round2((Math.sqrt(variance) / avg) * 100) // coefficient of variation, %
  };
}

/**
 * A discount is only called genuine when:
 *  - the previous price was verified on the retailer's page,
 *  - the current price is verified, and
 *  - the current price is below the historical average by a meaningful margin
 *    AND there are enough observations to trust the average.
 * Otherwise it is reported as "nu se poate confirma" (cannot be confirmed).
 */
export function assessDiscount({ currentRon, previousRon, previousVerified, currentVerification, history, minObservations = 5, minDropPct = 5 }) {
  if (currentVerification !== VERIFICATION.VERIFIED) {
    return { status: 'neconfirmat', reason: 'pret neverificat pe pagina magazinului' };
  }
  if (!previousRon || !previousVerified) {
    return { status: 'neconfirmat', reason: 'pretul anterior nu poate fi verificat' };
  }
  if (!history || history.count < minObservations) {
    return { status: 'neconfirmat', reason: `istoric insuficient (${history?.count ?? 0}/${minObservations} observatii)` };
  }
  const dropFromPrevPct = ((previousRon - currentRon) / previousRon) * 100;
  const vsAvgPct = ((history.avg - currentRon) / history.avg) * 100;
  if (dropFromPrevPct < minDropPct && vsAvgPct < minDropPct) {
    return { status: 'fluctuatie', reason: 'variatie obisnuita de pret' };
  }
  if (dropFromPrevPct >= minDropPct && vsAvgPct >= minDropPct) {
    return { status: 'reducere_reala', reason: `sub pretul anterior cu ${round2(dropFromPrevPct)}% si sub media cu ${round2(vsAvgPct)}%` };
  }
  return { status: 'neconfirmat', reason: 'semnale contradictorii intre pretul anterior si media istorica' };
}

/**
 * Ranks offers by final unit cost. Only verified or partially verified offers
 * that are in stock are ranked. Unverified offers are returned separately.
 */
export function rankOffers(offers, unitKey = 'pricePerUnitRon') {
  const usable = offers.filter((o) => o.stock !== false && (o.verification === VERIFICATION.VERIFIED || o.verification === VERIFICATION.PARTIAL));
  const excluded = offers.filter((o) => !usable.includes(o));
  usable.sort((a, b) => a[unitKey] - b[unitKey]);
  return { ranked: usable, excluded };
}

function assertNonNegative(values) {
  for (const [k, v] of Object.entries(values)) {
    if (typeof v !== 'number' || Number.isNaN(v) || v < 0) throw new Error(`${k} must be a non-negative number`);
  }
}
