// Romanian daily report. Only meaningful changes produce a report.
import { VERIFICATION } from './calc.js';

const VERIF_RO = {
  [VERIFICATION.VERIFIED]: 'verificat pe site-ul magazinului',
  [VERIFICATION.PARTIAL]: 'parțial verificat',
  [VERIFICATION.UNVERIFIED]: 'neverificat (doar sursă terță)'
};

export function buildReport({ date, ranked, changes = [] }) {
  if (changes.length === 0 && ranked.length === 0) return null; // nothing to say, send nothing
  const lines = [`BabyBrain – raport ${date}`, ''];
  if (changes.length) {
    lines.push('Schimbări relevante:');
    for (const c of changes) lines.push(`• ${c}`);
    lines.push('');
  }
  if (ranked.length) {
    lines.push('Cele mai bune oferte (cost per unitate, cu livrare):');
    ranked.slice(0, 5).forEach((o, i) => {
      lines.push(
        `${i + 1}. ${o.product} – ${o.unitPriceLabel}: ${o.pricePerUnitRon.toFixed(2)} RON | total ${o.totalRon.toFixed(2)} RON | ${o.retailer}`,
        `   ${VERIF_RO[o.verification] ?? o.verification}, verificat la ${o.checkedAt}`,
        `   ${o.url}`
      );
    });
  }
  return lines.join('\n');
}
