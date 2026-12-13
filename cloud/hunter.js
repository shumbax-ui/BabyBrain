import { load } from "cheerio";
import { safe, fetchPage } from "./fetcher.js";
import { extractProduct } from "../src/extract.js";
import { norm, analyze, money } from "../src/analysis.js";
import { identifyCategory } from "./discovery.js";
import { inferProduct } from "./product-engine.js";
import { discoverSitemap } from "./sitemap.js";
import { createResourceManager, LIMITS } from "./resources.js";

const MAX_NEW_PRODUCTS = LIMITS.MAX_NEW_PRODUCTS_PER_SHOP;
const SHOP_CONCURRENCY = LIMITS.MAX_CONCURRENT_SHOPS;

const patterns = {
  eMAG: "/pd/",
  "Bebe Tei": "-p[0-9]+",
  "Farmacia Tei": "-p[0-9]+",
  "Dr. Max": "/[^/]+$",
  "Help Net": "/[^/]+$",
  Carrefour: "/produse/",
  Auchan: "/p/?$",
  Kaufland: "/product/",
  Lidl: "/p/",
  dm: "-p[0-9]+",
  Noriel: "/[^/]+$",
  Nichiduta: "[0-9]+$",
  Altex: "/cpd/",
  Notino: "/[^/]+/$",
  Ozone: "/product/"
};

export function adapter(
  shop,
  resources = createResourceManager()
) {
  const pattern = new RegExp(
    patterns[shop.name] || "/[^/]+/?$"
  );

  return {
    async page(url) {
      if (safe(url).host !== shop.host) {
        throw new Error("Domeniu diferit");
      }

      const result = await fetchPage(
        url,
        resources
      );

      if (!result.ok) {
        throw new Error(result.reason);
      }

      return result.html;
    },

    async discover(s) {
      const urls = new Map();

      const add = (url, category) => {
        if (!category) return;

        if (
          s.products.some(x => x.url === url)
        ) {
          return;
        }

        if (!urls.has(category)) {
          urls.set(category, []);
        }

        if (!urls.get(category).includes(url)) {
          urls.get(category).push(url);
        }
      };

      // EXISTING CATALOG

      if (shop.catalog && resources.canContinue()) {
        try {
          const $ = load(
            await this.page(shop.catalog)
          );

          for (const a of $("a[href]").toArray()) {
            try {
              const u = safe(
                new URL(
                  a.attribs.href,
                  shop.catalog
                ).href
              );

              if (
                u.host !== shop.host ||
                u.search ||
                !pattern.test(u.pathname)
              ) {
                continue;
              }

              const text = norm(
                $(a).text() + " " + u.pathname
              );

              add(
                u.href,
                identifyCategory(text)
              );

            } catch {
              // Invalid URL
            }
          }
        } catch (error) {
          console.log(
            shop.name,
            "Catalog:",
            error.message
          );
        }
      }

      // AUTONOMOUS SITEMAP DISCOVERY

      const total = [...urls.values()]
        .reduce((sum, list) => sum + list.length, 0);

      if (
        total < MAX_NEW_PRODUCTS &&
        resources.canContinue() &&
        resources.remaining() > 5
      ) {
        try {
          const discovery = await discoverSitemap(
            shop,
            resources
          );

          for (const item of discovery.candidates) {
            add(item.url, item.category);
          }

          for (const error of discovery.errors) {
            console.log(shop.name, error);
          }

        } catch (error) {
          console.log(
            shop.name,
            "Sitemap:",
            error.message
          );
        }
      }

      // CATEGORY BALANCING

      const selected = new Set();

      while (selected.size < MAX_NEW_PRODUCTS) {
        let added = false;

        for (const links of urls.values()) {
          if (!links.length) continue;

          selected.add(links.shift());
          added = true;

          if (selected.size >= MAX_NEW_PRODUCTS) {
            break;
          }
        }

        if (!added) break;
      }

      return [...selected];
    }
  };
}

export async function scan(s) {
  const at = new Date().toISOString();
  const resources = createResourceManager();

  const errors = [];
  const ok = [];
  const changes = [];

  let checked = 0;

  const shops = s.shops.filter(x => x.enabled);

  // ROTATE RETAILERS BETWEEN SCANS

  const previous = s.reports.length
    ? new Date(s.reports[0].at).getTime()
    : 0;

  const offset = shops.length
    ? Math.floor(previous / 60000) % shops.length
    : 0;

  const ordered = [
    ...shops.slice(offset),
    ...shops.slice(0, offset)
  ];

  async function scanShop(shop) {
    if (!resources.canContinue()) return;

    const api = adapter(shop, resources);

    const fail = (error, url = "") => {
      errors.push(
        (
          shop.name +
          " • " +
          error.message +
          " " +
          url
        ).slice(0, 500)
      );
    };

    const items = s.products.filter(
      x => safe(x.url).host === shop.host
    );

    let links = [];

    try {
      links = await api.discover(s);
    } catch (error) {
      fail(error);
    }

    const targets = [
      ...new Set([
        ...items.map(x => x.url),
        ...links
      ])
    ];

    if (!targets.length) {
      fail(new Error(
        "Niciun produs identificat"
      ));

      return;
    }

    for (const url of targets) {
      if (!resources.canContinue()) break;

      try {
        const p = extractProduct(
          await api.page(url)
        );

        if (
          !p ||
          p.ambiguous ||
          p.currency !== "RON" ||
          !(p.priceRon > 0 && p.priceRon < 1e8) ||
          typeof p.name !== "string" ||
          p.name.length > 500
        ) {
          throw new Error(
            "Date RON absente sau ambigue"
          );
        }

        const name = load(p.name)
          .text()
          .trim()
          .slice(0, 500);

        if (!name) {
          throw new Error("Denumire lipsa");
        }

        let item = s.products.find(
          x => x.url === url
        );

        const isNew = !item;

        if (!item) {
          item = inferProduct(
            { ...p, name },
            url,
            s
          );
        }

        if (!item) continue;

        const words = norm(
          name + " " + (p.brand || "")
        ).split(" ");

        if (
          !norm(item.brand + " " + item.variant)
            .split(" ")
            .every(w => words.includes(w))
        ) {
          throw new Error(
            "Varianta nu corespunde"
          );
        }

        if (
          item.category === "Scutece" &&
          (
            !words.includes(item.size) ||
            !words.includes(String(item.qty))
          )
        ) {
          throw new Error(
            "Marimea sau cantitatea nu corespunde"
          );
        }

        if (
          item.category === "Lapte praf" &&
          (
            item.unit !== "g" ||
            !new RegExp(
              "(?:^| )" +
              item.qty +
              " *g(?: |$)"
            ).test(norm(name))
          )
        ) {
          throw new Error(
            "Gramajul formulei nu este confirmat"
          );
        }

        if (
          item.category === "Șervețele umede" &&
          (
            /\d+\s*x\s*\d+/.test(norm(name)) ||
            !new RegExp(
              "(?:^| )" +
              item.qty +
              " *(?:buc|servetele)"
            ).test(norm(name))
          )
        ) {
          throw new Error(
            "Cantitatea nu este confirmata"
          );
        }

        if (isNew) {
          if (s.products.length >= 5000) {
            throw new Error(
              "Limita produselor a fost atinsa"
            );
          }

          s.products.push(item);
        }

        const prev = s.history.findLast(
          x => x.id === item.id
        );

        if (
          !prev ||
          prev.price !== p.priceRon ||
          prev.stock !== p.inStock
        ) {
          changes.push(
            shop.name +
            " • " +
            name +
            " • " +
            (
              prev
                ? money(prev.price) + " → "
                : "Nou • "
            ) +
            money(p.priceRon)
          );
        }

        s.history.push({
          id: item.id,
          at: new Date().toISOString(),
          price: p.priceRon,
          stock: p.inStock,
          shipping: item.shipping,
          name,
          declared:
            p.declared > 0 &&
            p.declared <= 100
              ? p.declared
              : null
        });

        checked++;

        if (!ok.includes(shop.name)) {
          ok.push(shop.name);
        }

      } catch (error) {
        fail(error, url);
      }
    }
  }

  for (
    let i = 0;
    i < ordered.length;
    i += SHOP_CONCURRENCY
  ) {
    if (!resources.canContinue()) break;

    await Promise.all(
      ordered
        .slice(i, i + SHOP_CONCURRENCY)
        .map(scanShop)
    );
  }

  const stats = resources.stats();

  const report = {
    at,
    ok,
    errors,
    checked,
    text: ""
  };

  s.reports.unshift(report);

  s.reports.length = Math.min(
    180,
    s.reports.length
  );

  const a = analyze(s);

  const active = a.offers.filter(x => x.valid);

  const partial = a.offers.filter(
    x => x.live && !x.valid
  );

  const group = (title, rows) => [
    title,
    ...(rows.length ? rows : ["—"]),
    ""
  ];

  const line = x =>
    x.name +
    " • " +
    x.shop +
    " • " +
    money(x.delivered ?? x.each) +
    "/" +
    x.unit +
    " • " +
    (
      x.valid
        ? "total " + money(x.total)
        : "transport necunoscut"
    ) +
    (
      x.real
        ? " • reducere confirmata • economie " +
          money(x.saving)
        : ""
    ) +
    "\n" +
    x.url;

  report.text = [
    "BabyBrain Autonomous Hunter 3.4",

    new Date(at).toLocaleString("ro-RO", {
      timeZone: "Europe/Bucharest"
    }),

    "Magazine active: " + shops.length,
    "Magazine verificate: " + ok.length,
    "Produse verificate: " + checked,
    "Solicitari HTTP: " + stats.requests,
    "Durata: " + Math.round(stats.durationMs / 1000) + "s",

    stats.limitReached
      ? "Scanare partiala: limita de resurse atinsa"
      : "Scanare finalizata in bugetul disponibil",

    "",

    ...group(
      "Oferte cu livrare",
      active.map(line)
    ),

    ...group(
      "Oferte partiale",
      partial.map(line)
    ),

    ...group(
      "Reduceri confirmate",
      active.filter(x => x.real).map(line)
    ),

    ...group("Schimbari", changes),

    ...group("Alerte", a.alerts),

    ...group(
      "Magazine neverificate",
      shops
        .filter(x => !ok.includes(x.name))
        .map(x => x.name)
    ),

    ...errors

  ].join("\n");

  const notify =
    changes.length > 0 ||
    a.alerts.some(x => !s.alerts.includes(x));

  s.alerts = a.alerts;

  return {
    report,
    notify
  };
}
