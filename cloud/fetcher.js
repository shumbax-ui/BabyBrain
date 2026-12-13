import robots from "robots-parser";
import { ALLOWED_HOSTS } from "./retailers.js";

const BOT = "BabyBrainBot";
const MAX_BYTES = 5000000;
const TIMEOUT = 16000;
const CACHE_TTL = 3600000;
const MIN_DELAY = 3000;

const cache = new Map();
const last = new Map();

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

export function safe(s) {
  const u = new URL(s);

  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !ALLOWED_HOSTS.has(u.hostname)
  ) {
    throw new Error("Domeniu neautorizat");
  }

  u.hash = "";

  return u;
}

async function read(
  url,
  delay = MIN_DELAY,
  resources = null
) {
  const u = safe(url);

  if (resources && !resources.canContinue()) {
    throw new Error("Limita de scanare atinsa");
  }

  const now = Date.now();

  const start = Math.max(
    now,
    (last.get(u.host) || 0) + delay
  );

  last.set(u.host, start);

  await sleep(Math.max(0, start - now));

  resources?.reserveRequest();

  const response = await fetch(u.href, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT),

    headers: {
      "User-Agent": BOT + "/3.2",
      "Accept-Language": "ro-RO,ro;q=0.9",
      "Accept": "text/html,text/plain,application/xhtml+xml"
    }
  });

  if (
    response.status >= 300 &&
    response.status < 400
  ) {
    await response.body?.cancel();

    throw new Error(
      "Redirectionare neacceptata"
    );
  }

  const declaredLength = Number(
    response.headers.get("content-length") || 0
  );

  if (declaredLength > MAX_BYTES) {
    await response.body?.cancel();

    throw new Error("Pagina prea mare");
  }

  if (!response.body) {
    return {
      code: response.status,
      html: ""
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let size = 0;
  let html = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > MAX_BYTES) {
        await reader.cancel();

        throw new Error("Pagina prea mare");
      }

      html += decoder.decode(value, {
        stream: true
      });
    }

    html += decoder.decode();

  } finally {
    reader.releaseLock();
  }

  return {
    code: response.status,
    html
  };
}

async function getRobots(u, resources) {
  const path = u.origin + "/robots.txt";

  const entry = cache.get(path);

  if (
    entry &&
    Date.now() - entry.at < CACHE_TTL
  ) {
    return entry.rules;
  }

  const r = await read(
    path,
    MIN_DELAY,
    resources
  );

  if (![200, 404, 410].includes(r.code)) {
    throw new Error(
      "robots.txt inaccesibil - " + r.code
    );
  }

  if (
    r.code === 200 &&
    /<html/i.test(r.html)
  ) {
    throw new Error("robots.txt invalid");
  }

  const rules = robots(
    path,
    r.code === 200 ? r.html : ""
  );

  cache.set(path, {
    at: Date.now(),
    rules
  });

  return rules;
}

export async function fetchPage(
  url,
  resources = null
) {
  try {
    const u = safe(url);

    const rules = await getRobots(
      u,
      resources
    );

    if (
      rules.isAllowed(u.href, BOT) === false
    ) {
      throw new Error(
        "Acces interzis de robots.txt"
      );
    }

    const delay = Math.max(
      MIN_DELAY,
      (rules.getCrawlDelay(BOT) || 0) * 1000
    );

    if (delay > 60000) {
      throw new Error(
        "Pauza obligatorie peste 60 secunde"
      );
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      if (
        resources &&
        !resources.canContinue()
      ) {
        throw new Error(
          "Limita de scanare atinsa"
        );
      }

      let r;

      try {
        r = await read(
          u.href,
          delay,
          resources
        );

      } catch (error) {
        if (attempt === 1) throw error;

        continue;
      }

      if (
        r.code >= 500 &&
        attempt === 0
      ) {
        continue;
      }

      if (r.code !== 200) {
        throw new Error("HTTP " + r.code);
      }

      return {
        ok: true,
        html: r.html
      };
    }

    throw new Error(
      "Magazinul nu a raspuns"
    );

  } catch (error) {
    return {
      ok: false,
      reason: error.message
    };
  }
}
