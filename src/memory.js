import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { safe } from "./fetcher.js";
import seeds from "../config/seeds.json" with { type: "json" };
export const categories =
  "Scutece|Șervețele umede|Igienă|Îngrijirea pielii|Biberoane|Încălzitoare|Sterilizatoare|Aparate formulă|Lapte praf|Haine|Accesorii|Cărucioare|Scaune auto|Pătuțuri|Saltele|Monitoare|Mobilier|Maternitate|NIPT".split(
    "|",
  );
const shops =
  "eMAG www.emag.ro|Bebe Tei comenzi.bebetei.ro|Farmacia Tei comenzi.farmaciatei.ro|Dr. Max www.drmax.ro|Help Net www.helpnet.ro|Carrefour carrefour.ro|Auchan www.auchan.ro|Kaufland www.kaufland.ro|Lidl www.lidl.ro|dm www.dm.ro|Noriel noriel.ro|Nichiduta www.nichiduta.ro|Altex altex.ro|Notino www.notino.ro|Ozone www.ozone.ro";
const t = z.string().trim().min(1).max(500),
  opt = z.string().trim().max(500).default(""),
  n = z.number().min(0).max(1e8),
  num = n.nullable().default(null),
  cat = z.enum(categories),
  url = t.transform((s) => safe(s).href),
  date = z.iso.date();
export const defaults = {
  country: "România",
  city: "Satu Mare",
  language: "Română",
  currency: "RON",
  primary: "Pampers",
  secondary: "Huggies",
  size: "0",
  stage: "Newborn",
  weight: null,
  target: null,
  budget: null,
  priorities: "Calitate, siguranță, comoditate, economii reale",
  channel: "ChatGPT",
  frequency: "Zilnic",
  hour: 8,
  levels: "40,60,75,90",
  dark: false,
};
const settings = z.object({
  ...Object.fromEntries(Object.keys(defaults).map((k) => [k, t])),
  weight: num,
  target: num,
  budget: num,
  hour: n.int().max(23),
  dark: z.boolean(),
  levels: t.refine((s) => {
    let a = s.split(",").map(Number);
    return (
      a.length === 4 &&
      a.every((x, i) => Number.isInteger(x) && x > (a[i - 1] || 0) && x <= 100)
    );
  }),
});
const common = { name: t, category: cat };
export const types = {
  shops: z.object({
    name: t,
    host: t.refine((h) => safe("https://" + h).host === h),
    catalog: opt,
    trust: n.max(10).default(5),
    enabled: z.boolean().default(true),
  }),
  products: z.object({
    ...common,
    url,
    brand: t,
    variant: t,
    size: opt,
    weight: opt,
    min: num,
    max: num,
    qty: n.positive(),
    unit: z.enum(["buc", "g", "ml"]),
    shipping: num,
    target: num,
    status: z
      .enum(["Urmărit", "Selectat", "Respins", "Cumpărat"])
      .default("Urmărit"),
  }),
  needs: z.object({
    ...common,
    preferred: opt,
    priority: t,
    qty: n.positive(),
    cost: num,
    status: t,
  }),
  inventory: z.object({
    ...common,
    qty: n,
    daily: n.positive(),
    date,
    threshold: n,
    days: n.positive(),
  }),
  purchases: z.object({
    ...common,
    date,
    cost: n,
    reference: num,
    qty: n.positive(),
  }),
};
const schema = z.object({
  settings,
  ...Object.fromEntries(
    Object.entries(types).map(([k, v]) => [
      k,
      z.array(v.extend({ id: t })).max(5000),
    ]),
  ),
  history: z.array(
    z.object({
      id: t,
      at: z.iso.datetime(),
      price: n.positive(),
      stock: z.boolean().nullable(),
      shipping: num,
      name: t,
      declared: num,
    }),
  ),
  reports: z.array(
    z.object({
      at: z.iso.datetime(),
      text: z.string(),
      errors: z.array(t),
      ok: z.array(t),
      checked: n,
    }),
  ),
  alerts: z.array(t),
  lastAuto: opt,
});
export function validate(data) {
  const s = schema.parse(data);
  for (const k in types)
    if (new Set(s[k].map((x) => x.id)).size !== s[k].length)
      throw Error("ID duplicat");
  for (const [k, f] of [
    ["shops", "host"],
    ["products", "url"],
  ])
    if (new Set(s[k].map((x) => x[f])).size !== s[k].length)
      throw Error("Înregistrare duplicată");
  for (const x of s.shops)
    if (x.catalog && safe(x.catalog).host !== x.host)
      throw Error("Catalog de pe alt domeniu");
  for (const x of s.products) {
    if (!s.shops.some((a) => a.host === safe(x.url).host))
      throw Error("Adaugă magazinul înaintea produsului");
    if (
      (x.unit === "buc" && !Number.isInteger(x.qty)) ||
      (x.category === "Scutece" && (!x.size || x.unit !== "buc"))
    )
      throw Error("Verifică mărimea și cantitatea");
  }
  return s;
}
export function initial() {
  return validate({
    settings: defaults,
    shops: shops.split("|").map((v) => {
      let a = v.split(" "),
        host = a.pop();
      return {
        id: host,
        host,
        name: a.join(" "),
        catalog:
          host === "www.ozone.ro"
            ? "https://www.ozone.ro/brand-pampers/"
            : host === "comenzi.bebetei.ro"
              ? "https://comenzi.bebetei.ro/gama/pampers-scutece-premium-care"
              : "",
      };
    }),
    products: seeds.map((url, i) => ({
      url,
      id: "seed" + i,
      name: i === 2 ? "Huggies Extra Care 0" : "Pampers Premium Care 0",
      brand: i === 2 ? "Huggies" : "Pampers",
      variant: i === 2 ? "Extra Care" : "Premium Care",
      size: "0",
      qty: i === 2 ? 25 : 30,
      unit: "buc",
      category: "Scutece",
    })),
    needs: [],
    inventory: [],
    purchases: [],
    history: [],
    reports: [],
    alerts: [],
  });
}
export function memory(path) {
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE IF NOT EXISTS memory(id INTEGER PRIMARY KEY, body TEXT NOT NULL)",
  );
  return {
    load: () => {
      const r = db.prepare("SELECT body FROM memory WHERE id=1").get();
      return r ? validate(JSON.parse(r.body)) : initial();
    },
    save: (s) =>
      db
        .prepare("INSERT OR REPLACE INTO memory VALUES(1,?)")
        .run(JSON.stringify(validate(s))),
    close: () => db.close(),
  };
}
