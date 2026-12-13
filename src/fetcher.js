import https from "node:https";
import { lookup } from "node:dns/promises";
import ip from "ipaddr.js";
import robots from "robots-parser";
const bot = "BabyBrainBot",
  cache = new Map(),
  last = new Map();
const sleep = (n) => new Promise((r) => setTimeout(r, n));
export function safe(s) {
  const u = new URL(s);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !/^([a-z0-9-]+\.)+ro$/.test(u.hostname)
  )
    throw Error("Este necesar un domeniu HTTPS .ro");
  u.hash = "";
  return u;
}
async function read(u, delay = 3000) {
  await sleep(Math.max(0, (last.get(u.host) || 0) + delay - Date.now()));
  last.set(u.host, Date.now());
  const { address } = await lookup(u.hostname, { family: 4 });
  if (ip.parse(address).range() !== "unicast") throw Error("Adresă nepublică");
  return new Promise((resolve, reject) => {
    const req = https.get(
      u,
      {
        agent: false,
        family: 4,
        lookup: (_, opts, cb) => cb(null, address, 4),
        signal: AbortSignal.timeout(16000),
        headers: {
          "User-Agent": bot + "/2.0 " + (process.env.BABYBRAIN_CONTACT || ""),
          "Accept-Language": "ro-RO",
        },
      },
      (res) => {
        const chunks = [];
        let n = 0;
        res.on("error", reject).on("data", (c) => {
          if ((n += c.length) > 5000000) res.destroy(Error("Pagină prea mare"));
          else chunks.push(c);
        });
        res.on("end", () =>
          resolve({
            code: res.statusCode,
            html: Buffer.concat(chunks).toString(),
          }),
        );
      },
    );
    req.on("error", reject);
  });
}
export async function fetchPage(url) {
  try {
    const u = safe(url),
      path = u.origin + "/robots.txt";
    let entry = cache.get(path);
    if (!entry || Date.now() - entry.at > 3600000) {
      const r = await read(safe(path));
      if (
        ![200, 404, 410].includes(r.code) ||
        (r.code === 200 && /<html/i.test(r.html))
      )
        throw Error("robots.txt inaccesibil • " + r.code);
      entry = {
        at: Date.now(),
        rules: robots(path, r.code === 200 ? r.html : ""),
      };
      cache.set(path, entry);
    }
    if (entry.rules.isAllowed(u.href, bot) === false)
      throw Error("Acces interzis de robots.txt");
    const delay = Math.max(3000, (entry.rules.getCrawlDelay(bot) || 0) * 1000);
    if (delay > 60000) throw Error("Pauză obligatorie peste 60 s");
    for (let i = 0; i < 2; i++) {
      let r;
      try {
        r = await read(u, delay);
      } catch (e) {
        if (i) throw e;
        continue;
      }
      if (r.code >= 500 && !i) continue;
      if (r.code !== 200) throw Error("HTTP " + r.code);
      return { ok: true, html: r.html };
    }
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}
