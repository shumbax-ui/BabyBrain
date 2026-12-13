import { priceStats, assessDiscount, totalCost } from "./calc.js";
import { bucharestParts } from "./scheduler.js";
export const day = (d = new Date()) => bucharestParts(d).dateKey;
export const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const sum = (a, f) => Math.round(a.reduce((v, x) => v + f(x), 0) * 100) / 100;
export const money = (x) => (x == null ? "—" : x.toFixed(2) + " RON");
const labels = [
  "OFERTĂ NEAVANTAJOASĂ",
  "PREȚ NORMAL",
  "OFERTĂ BUNĂ",
  "OFERTĂ FOARTE BUNĂ",
  "OFERTĂ EXCEPȚIONALĂ",
];
function assess(p, s, now) {
  const cfg = s.settings,
    shop = s.shops.find((x) => x.host === new URL(p.url).host);
  const h = s.history.filter((x) => x.id === p.id),
    o = h.at(-1),
    prev = h.at(-2);
  const stats = (a) => priceStats(a.map((x) => ({ priceRon: x.price })));
  const days = [
    ...new Map(
      h
        .filter((x) => day(new Date(x.at)) !== day(now) && x.stock === true)
        .map((x) => [day(new Date(x.at)), x]),
    ).values(),
  ];
  const prior = stats(days),
    all = stats(h),
    diaper = p.category === "Scutece";
  const compatible =
    !diaper ||
    (p.size === cfg.size &&
      (cfg.weight == null ||
        ((p.min != null || p.max != null) &&
          (p.min == null || cfg.weight >= p.min) &&
          (p.max == null || cfg.weight <= p.max))));
  const factor = (p.unit === "g" ? 1000 : p.unit === "ml" ? 100 : 1) / p.qty;
  const unit = p.unit === "g" ? "kg" : p.unit === "ml" ? "100 ml" : "buc";
  const total =
    o && o.shipping != null
      ? totalCost({ priceRon: o.price, shippingRon: o.shipping })
      : null;
  const age = o ? (now - Date.parse(o.at)) / 36e5 : Infinity;
  const fresh =
    age >= 0 && age < 24 && (!s.reports.length || o.at >= s.reports[0].at);
  const live = !!(
    shop.enabled &&
    fresh &&
    o.stock === true &&
    compatible &&
    !["Respins", "Cumpărat"].includes(p.status)
  );
  const valid = live && total != null;
  const target = p.target ?? (diaper ? cfg.target : null);
  const real = !!(
    live &&
    assessDiscount({
      currentRon: o.price,
      previousRon: days.at(-1)?.price,
      previousVerified: true,
      currentVerification: "verified",
      history: prior,
    }).status === "reducere_reala"
  );
  const need = s.needs.find((x) => matches(x, p));
  const hit = valid && target != null && total * factor <= target;
  const saving =
    real && valid && days.at(-1).shipping != null
      ? Math.max(0, days.at(-1).price + days.at(-1).shipping - total)
      : 0;
  let score = null,
    reason = "Date insuficiente",
    label = reason;
  if (valid && days.length >= 5) {
    const parts = {
      "Preț vs. medie": Math.max(
        0,
        Math.min(25, Math.round(15 + 100 * (1 - o.price / prior.avg))),
      ),
      "Minim anterior": o.price <= prior.min ? 10 : 0,
      "Cost unitar": hit ? 15 : total * factor <= prior.avg * factor ? 8 : 0,
      Livrare: o.shipping === 0 ? 10 : o.shipping / o.price <= 0.1 ? 5 : 0,
      Stoc: 10,
      Brand: p.brand === cfg.primary ? 5 : p.brand === cfg.secondary ? 3 : 0,
      Necesitate: need ? 10 : 0,
      "Încredere magazin": Math.round(shop.trust),
      Actualitate: age < 12 ? 5 : 2,
    };
    score = Object.values(parts).reduce((a, b) => a + b, 0);
    reason = Object.entries(parts)
      .map(([k, v]) => k + " +" + v)
      .join(" · ");
    label =
      labels[cfg.levels.split(",").filter((x) => score >= Number(x)).length];
  }
  return {
    ...p,
    shop: shop.name,
    o,
    prev,
    all,
    prior,
    compatible,
    live,
    valid,
    total,
    unit,
    each: o ? o.price * factor : null,
    delivered: total == null ? null : total * factor,
    hit,
    real,
    saving,
    score,
    reason,
    label,
    need: need?.name,
    suspicious: !!(o?.declared && days.length >= 5 && o.price >= prior.avg),
  };
}
function matches(x, p) {
  const words = norm(x.preferred || x.name).split(" ");
  return (
    x.status !== "Cumpărat" &&
    x.category === p.category &&
    words.every((w) =>
      norm([p.name, p.brand, p.variant, p.category, p.size].join(" "))
        .split(" ")
        .includes(w),
    )
  );
}
export function analyze(s, now = new Date()) {
  const today = day(now),
    month = today.slice(0, 7);
  const inventory = s.inventory.map((x) => {
    const left = Math.max(
      0,
      x.qty -
        Math.max(0, (Date.parse(today) - Date.parse(x.date)) / 86400000) *
          x.daily,
    );
    const days = left / x.daily;
    const date = (d) =>
      new Date(Date.parse(today) + Math.min(36500, Math.floor(d)) * 86400000)
        .toISOString()
        .slice(0, 10);
    return {
      ...x,
      left,
      remaining: days,
      until: date(days),
      buyBy: date(Math.max(0, days - x.threshold)),
      low: days <= x.threshold,
      buy: Math.max(
        0,
        Math.ceil(
          Math.min(x.days, x.category === "Scutece" ? 7 : 365) * x.daily - left,
        ),
      ),
    };
  });
  const offers = s.products
    .map((p) => assess(p, s, now))
    .sort((a, b) => (a.delivered ?? Infinity) - (b.delivered ?? Infinity));
  const needs = s.needs.map((x) => {
    const found = offers
      .filter((p) => p.valid && matches(x, p))
      .sort(
        (a, b) =>
          Number(/premium|extended/i.test(b.name)) -
            Number(/premium|extended/i.test(a.name)) || a.total - b.total,
      );
    return { ...x, best: found[0] };
  });
  const purchases = s.purchases.filter(
    (x) => x.date.startsWith(month) && x.date <= today,
  );
  const spent = sum(purchases, (x) => x.cost),
    saved = sum(purchases, (x) =>
      Math.max(0, (x.reference ?? x.cost) - x.cost),
    );
  const planned = sum(
    needs.filter((x) => x.status !== "Cumpărat"),
    (x) => (x.best ? x.best.total * x.qty : x.cost || 0),
  );
  const alerts = [
    ...inventory
      .filter((x) => x.low)
      .map((x) => "Reaprovizionare • " + x.name + " până la " + x.buyBy),
    ...offers
      .filter((x) => x.hit)
      .map(
        (x) =>
          "Țintă atinsă • " +
          x.name +
          " • " +
          x.shop +
          " " +
          money(x.delivered),
      ),
    ...(s.settings.budget != null && spent > s.settings.budget
      ? ["Buget lunar depășit"]
      : []),
  ];
  return {
    today,
    offers,
    inventory,
    needs,
    spent,
    saved,
    planned,
    alerts,
    byCat: [...new Set(purchases.map((x) => x.category))].map((c) => [
      c,
      sum(
        purchases.filter((x) => x.category === c),
        (x) => x.cost,
      ),
    ]),
  };
}
export function answer(q, a) {
  const k = norm(q);
  if (/econom|buget|chelt/.test(k))
    return (
      "Luna curentă • cheltuieli " +
      money(a.spent) +
      " • economii realizate " +
      money(a.saved) +
      " • estimare suplimentară " +
      money(a.planned)
    );
  if (/cand|stocul meu|termin|refac stoc/.test(k))
    return (
      a.inventory
        .map(
          (x) =>
            x.name +
            " • reaprovizionare până la " +
            x.buyBy +
            " • estimare " +
            x.buy +
            " unități",
        )
        .join("\n") || "Adaugă stocul și consumul zilnic."
    );
  if (/mai trebuie|necesit|lista/.test(k) && !k.includes("reduc"))
    return (
      a.needs
        .filter((x) => x.status !== "Cumpărat")
        .map((x) => x.name + " × " + x.qty)
        .join("\n") || "Lista este goală."
    );
  const category=[['lapte|formula|optipro|nan ','Lapte praf'],['servetel','Șervețele umede'],['biber','Biberoane'],['carucior','Cărucioare'],['patut','Pătuțuri'],['body|hain','Haine'],['termometru','Igienă']].find(([key])=>new RegExp(key).test(k))?.[1]
const rows = a.offers.filter(
    (x) =>
      x.live && (!category||x.category===category)&&
      (!k.includes("lista") || x.need) &&
      (category||!/scutec|pampers|huggies/.test(k) || x.category === "Scutece") &&
      (!/pampers|huggies/.test(k) || k.includes(norm(x.brand))) &&
      (!k.includes("astazi") || day(new Date(x.o.at)) === a.today),
  );
  return (
    rows
      .map(
        (x) =>
          x.name +
          " • " +
          x.shop + " • "+money(x.o.price)+" / pachet"+
          " • " +
          money(x.delivered ?? x.each) +
          "/" +
          x.unit +
          (x.valid ? " cu livrare" : " fără transport, total necunoscut") +
          " • " +
          (x.real ? "scădere confirmată" : "reducere neconfirmată") +
          " • " +
          x.label +
          "\n" +
          x.url,
      )
      .join("\n") || "Date insuficiente pentru această comparație."
  );
}
