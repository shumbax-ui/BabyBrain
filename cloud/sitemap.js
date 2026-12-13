import { safe, fetchPage } from "./fetcher.js";
import { identifyCategory } from "./discovery.js";
import { createResourceManager } from "./resources.js";

const MAX_SITEMAPS = 3;
const MAX_CANDIDATES = 40;
const MAX_DEPTH = 2;

function decodeXML(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extractLocations(xml) {
  return Array.from(
    xml.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi),
    match => decodeXML(
      match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    )
  );
}

function normalizeURL(url) {
  try {
    return safe(url).href;
  } catch {
    return null;
  }
}

function sameHost(url, host) {
  try {
    return safe(url).hostname === host;
  } catch {
    return false;
  }
}

function categoryFromURL(url) {
  try {
    const path = decodeURIComponent(
      new URL(url).pathname
    )
      .replace(/[-_/]+/g, " ")
      .toLowerCase();

    return identifyCategory(path);
  } catch {
    return null;
  }
}

function sitemapPriority(url) {
  const value = url.toLowerCase();

  if (
    /product|produse|baby|bebe|copii|scutec/.test(value)
  ) {
    return 100;
  }

  if (/categor|catalog/.test(value)) {
    return 50;
  }

  if (/blog|news|article|brand/.test(value)) {
    return -100;
  }

  return 10;
}

export async function discoverSitemap(
  shop,
  resources = createResourceManager()
) {
  const result = {
    shop: shop.name,
    host: shop.host,
    sitemaps: [],
    candidates: [],
    errors: [],
    checked: 0
  };

  const visited = new Set();
  const candidates = new Map();

  let origin;

  try {
    origin = safe(
      "https://" + shop.host
    ).origin;
  } catch {
    result.errors.push("Domeniu invalid");
    return result;
  }

  const queue = [];

  const robots = await fetchPage(
    origin + "/robots.txt",
    resources
  );

  if (robots.ok) {
    for (
      const match of robots.html.matchAll(
        /^\s*Sitemap:\s*(\S+)/gim
      )
    ) {
      const url = normalizeURL(match[1]);

      if (url && sameHost(url, shop.host)) {
        queue.push({
          url,
          depth: 0
        });
      }
    }
  }

  if (!queue.length) {
    queue.push({
      url: origin + "/sitemap.xml",
      depth: 0
    });

    queue.push({
      url: origin + "/sitemap_index.xml",
      depth: 0
    });
  }

  while (
    queue.length &&
    visited.size < MAX_SITEMAPS &&
    candidates.size < MAX_CANDIDATES &&
    resources.canContinue()
  ) {
    queue.sort(
      (a, b) =>
        sitemapPriority(b.url) -
        sitemapPriority(a.url)
    );

    const current = queue.shift();

    if (
      visited.has(current.url) ||
      current.depth > MAX_DEPTH ||
      !sameHost(current.url, shop.host)
    ) {
      continue;
    }

    visited.add(current.url);

    const response = await fetchPage(
      current.url,
      resources
    );

    result.checked++;

    if (!response.ok) {
      result.errors.push(
        current.url + ": " + response.reason
      );

      continue;
    }

    const xml = response.html;

    const isIndex = /<sitemapindex\b/i.test(xml);
    const isUrlset = /<urlset\b/i.test(xml);

    if (!isIndex && !isUrlset) {
      result.errors.push(
        "Sitemap XML invalid: " + current.url
      );

      continue;
    }

    result.sitemaps.push(current.url);

    const locations = extractLocations(xml);

    for (const location of locations) {
      const url = normalizeURL(location);

      if (!url || !sameHost(url, shop.host)) {
        continue;
      }

      if (isIndex) {
        if (
          current.depth < MAX_DEPTH &&
          !visited.has(url)
        ) {
          queue.push({
            url,
            depth: current.depth + 1
          });
        }

        continue;
      }

      const category = categoryFromURL(url);

      if (!category) {
        continue;
      }

      candidates.set(url, {
        url,
        category,
        source: "sitemap",
        retailer: shop.name
      });

      if (candidates.size >= MAX_CANDIDATES) {
        break;
      }
    }
  }

  result.candidates = [
    ...candidates.values()
  ];

  return result;
}
