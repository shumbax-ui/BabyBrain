import { load } from "cheerio";
import { safe, fetchPage } from "./fetcher.js";
import { extractProduct } from "../src/extract.js";
import { norm, analyze, money } from "../src/analysis.js";
import { types } from "./memory.js";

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
  Ozone: "/product/",
};

export function adapter(shop) {
  const pattern = new RegExp(patterns[shop.name] || ".");

  return {
    async page(url) {
      if (safe(url).host !== shop.host) {
        throw new Error("Domeniu diferit");
      }

      const r = await fetchPage(url);

      if (!r.ok) {
        throw new Error(r.reason);
      }

      return r.html;
    },

    async discover(s) {
      if (!shop.catalog) return [];

      const $ = load(await this.page(shop.catalog));
      const urls = new Set();

      const terms = [
        ...s.needs
          .filter((x) => x.status !== "Cumpărat")
          .map((x) => x.preferred || x.name),
        s.settings.primary,
        s.settings.secondary,
      ];

      for (const a of $("a[href]").toArray()) {
        try {
          const u = safe(
            new URL(a.attribs.href, shop.catalog).href
          );

          const explicitSize = norm(u.pathname).match(
            /(?:marimea|nr|size) (\d+)\b/
          )?.[1];

          if (
            explicitSize &&
            explicitSize !== s.settings.size &&
            u.pathname.includes("scutec")
          ) {
            continue;
          }

          if (
            u.host === shop.host &&
            !u.search &&
            pattern.test(u.pathname) &&
            terms.some((t) =>
              norm(u.pathname).includes(norm(t))
            ) &&
            !s.products.some((x) => x.url === u.href)
          ) {
            urls.add(u.href);
          }
        } catch {
          // Ignoră linkurile invalide.
        }
      }

      return [...urls].slice(0, 4);
    },
  };
}

function infer(p, url, s) {
  const name = p.name;
  const b = norm(name);

  const brand = [
    s.settings.primary,
    s.settings.secondary,
  ].find((x) => b.includes(norm(x)));

  const variant = [
    "Premium Care",
    "Harmonie",
    "Baby Dry",
    "Active Baby",
    "Pants",
    "Extra Care",
    "Elite Soft",
  ].find((x) => b.includes(norm(x)));

  const size = b.match(
    /(?:nr|marime[a]?|size|premium care|extra care|elite soft|baby dry|active baby|harmonie|pants) (\d+)\b/
  )?.[1];

  const qty = Number(
    b.match(/(\d+) (?:buc|scutece)/)?.[1]
  );

  if (
    brand &&
    variant &&
    !b.includes("servetel") &&
    size === s.settings.size &&
    qty &&
    b.includes("scutec")
  ) {
    return {
      ...types.products.parse({
        name,
        url,
        brand,
        variant,
        size,
        qty,
        category: "Scutece",
        unit: "buc",
      }),
      id: crypto.randomUUID(),
    };
  }

  const need = s.needs.find(
    (x) =>
      x.category !== "Scutece" &&
      b.includes(norm(x.preferred || x.name))
  );

  if (
    need &&
    ["Lapte praf", "Șervețele umede"].includes(
      need.category
    )
  ) {
    return;
  }

  if (need && p.brand) {
    return {
      ...types.products.parse({
        name,
        url,
        brand: p.brand,
        variant: name,
        qty: 1,
        category: need.category,
        unit: "buc",
      }),
      id: crypto.randomUUID(),
    };
  }
}

export async function scan(s) {
  const at = new Date().toISOString();
  const errors = [];
  const ok = [];
  const changes = [];

  let checked = 0;

  await Promise.all(
    s.shops
      .filter((x) => x.enabled)
      .map(async (shop) => {
        const api = adapter(shop);

        const fail = (e, u) =>
          errors.push(
            (
              shop.name +
              " • " +
              e.message +
              " " +
              u
            ).slice(0, 500)
          );

        let links = [];

        try {
          links = await api.discover(s);
        } catch (e) {
          fail(e, shop.catalog);
        }

        const items = s.products.filter(
          (x) =>
            safe(x.url).host === shop.host &&
            !["Respins", "Cumpărat"].includes(x.status)
        );

        for (const url of [
          ...new Set([
            ...items.map((x) => x.url),
            ...links,
          ]),
        ]) {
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

            const words = norm(
              name + " " + (p.brand || "")
            ).split(" ");

            if (!name) {
              throw new Error("Denumire lipsă");
            }

            let item = items.find(
              (x) => x.url === url
            );

            const isNew = !item;

            if (!item) {
              item = infer(
                { ...p, name },
                url,
                s
              );
            }

            if (!item) continue;

            if (
              !norm(item.brand + " " + item.variant)
                .split(" ")
                .every((w) => words.includes(w)) ||
              (
                item.category === "Scutece" &&
                (
                  !words.includes(item.size) ||
                  !words.includes(String(item.qty))
                )
              )
            ) {
              throw new Error(
                "Varianta nu corespunde"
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

            if (isNew) {
              s.products.push(item);
            }

            const id = item.id;

            const prev = s.history.findLast(
              (x) => x.id === id
            );

            if (
              !prev ||
              prev.stock !== p.inStock ||
              prev.price !== p.priceRon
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
                money(p.priceRon) +
                " • " +
                (
                  p.inStock === null
                    ? "stoc necunoscut"
                    : p.inStock
                      ? "în stoc"
                      : "indisponibil"
                )
              );
            }

            s.history.push({
              id,
              at: new Date().toISOString(),
              price: p.priceRon,
              stock: p.inStock,
              shipping: item.shipping,
              name,
              declared:
                p.declared > 0 &&
                p.declared <= 100
                  ? p.declared
                  : null,
            });

            checked++;

            if (!ok.includes(shop.name)) {
              ok.push(shop.name);
            }

          } catch (e) {
            fail(e, url);
          }
        }
      })
  );

  const report = {
    at,
    ok,
    errors,
    checked,
    text: "",
  };

  s.reports.unshift(report);

  s.reports.length = Math.min(
    180,
    s.reports.length
  );

  const a = analyze(s);

  const active = a.offers.filter(
    (x) => x.valid
  );

  const partial = a.offers.filter(
    (x) => x.live && !x.valid
  );

  const group = (title, rows) => [
    title,
    ...(rows.length ? rows : ["—"]),
    "",
  ];

  const line = (x) =>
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
        ? " • reducere confirmată • economie posibilă " +
          money(x.saving)
        : ""
    ) +
    "\n" +
    x.url;

  report.text = [
    "BabyBrain • " +
      new Date(at).toLocaleString("ro-RO", {
        timeZone: "Europe/Bucharest",
      }),

    ...group(
      "Oferte cu livrare • compară doar unități echivalente",
      active.map(line)
    ),

    ...group(
      "Oferte parțiale",
      partial.map(line)
    ),

    ...group(
      "Reduceri din listă",
      active
        .filter((x) => x.real && x.need)
        .map(line)
    ),

    ...group("Schimbări", changes),

    ...group("Alerte", a.alerts),

    ...group(
      "Surse neverificate",
      s.shops
        .filter((x) => !ok.includes(x.name))
        .map((x) => x.name)
    ),

    ...errors,
  ].join("\n");

  const notify =
    changes.length > 0 ||
    a.alerts.some(
      (x) => !s.alerts.includes(x)
    );

  s.alerts = a.alerts;

  return {
    report,
    notify,
  };
}
