import { norm } from "../src/analysis.js";
import { types } from "./memory.js";

import {
  identifyCategory,
  identifyBrand
} from "./discovery.js";

export function inferProduct(p, url, s) {
  const name = String(p.name || "").trim();
  const text = norm(name);

  if (!name) return null;

  const category = identifyCategory(name);

  if (!category) return null;

  const brand = String(
    p.brand || identifyBrand(name) || ""
  ).trim();

  if (!brand) return null;

  let qty = 1;
  let unit = "buc";
  let size = "";
  let weight = "";
  let variant = name;

  if (category === "Scutece") {
    const brands = [
      s.settings.primary,
      s.settings.secondary
    ];

    if (!brands.some(b => norm(b) === norm(brand))) {
      return null;
    }

    variant = [
      "Premium Care",
      "Harmonie",
      "Baby Dry",
      "Active Baby",
      "Pants",
      "Extra Care",
      "Elite Soft"
    ].find(v => text.includes(norm(v)));

    size = text.match(
      /(?:nr|marime[a]?|size|premium care|extra care|elite soft|baby dry|active baby|harmonie|pants) (\d+)\b/
    )?.[1] || "";

    qty = Number(
      text.match(/(\d+) (?:buc|scutece)/)?.[1]
    );

    if (
      !variant ||
      !size ||
      size !== s.settings.size ||
      !qty
    ) {
      return null;
    }
  }

  if (category === "Șervețele umede") {
    if (/\d+\s*x\s*\d+/.test(text)) {
      return null;
    }

    qty = Number(
      text.match(
        /(\d+)\s*(?:buc|servetele)/
      )?.[1]
    );

    if (!qty) return null;
  }

  if (category === "Lapte praf") {
    if (/\d+\s*x\s*\d+/.test(text)) {
      return null;
    }

    qty = Number(
      text.match(/(\d+)\s*g\b/)?.[1]
    );

    if (!qty) return null;

    unit = "g";
    weight = qty + " g";
  }

  const result = types.products.safeParse({
    name,
    url,
    brand,
    variant,
    category,
    size,
    weight,
    qty,
    unit,
    status: "Urmărit"
  });

  if (!result.success) return null;

  return {
    ...result.data,
    id: crypto.randomUUID()
  };
}
