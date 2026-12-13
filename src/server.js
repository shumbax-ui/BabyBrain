import {expand} from "./newborn.js";
import http from "node:http";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { memory, validate, categories, defaults } from "./memory.js";
import { analyze, answer, day } from "./analysis.js";
import { bucharestParts } from "./scheduler.js";
import { scan } from "./hunter.js";
import { deliver } from "./notifier.js";
fs.mkdirSync("data", { recursive: true });
const db = memory("data/babybrain.sqlite");
let s = db.load(),
  busy = false,
  rev = 0;
const env = process.env,
  host = "127.0.0.1:4290";
function commit(v) {
  const next = validate(v);
  db.save(next);
  s = next;
  rev++;
}
if(!fs.existsSync('data/newborn-v1.done')){
 fs.writeFileSync('data/before-newborn.json',JSON.stringify(s),{flag:'wx'})
 commit(expand(s))
 fs.writeFileSync('data/newborn-v1.done','1')
}
function nextRun() {
  if (s.settings.frequency === "Oprit") return null;
  const date = new Date();
  date.setSeconds(0, 0);
  date.setMinutes(0);
  for (let i = 0; i < 200; i++, date.setHours(date.getHours() + 1)) {
    const p = bucharestParts(date);
    if (
      p.hour === s.settings.hour &&
      p.minute === 0 &&
      date > Date.now() &&
      due(p.dateKey)
    )
      return date;
  }
}
function due(d) {
  return (
    !s.lastAuto ||
    Date.parse(d) - Date.parse(s.lastAuto) >=
      (s.settings.frequency === "Săptămânal" ? 7 : 1) * 86400000
  );
}
async function run() {
  if (busy) return;
  busy = true;
  try {
    const v = structuredClone(s),
      { report, notify } = await scan(v);
    v.lastAuto = day();
    commit(v);
    const channel = v.settings.channel;
    try {
      if (
        notify &&
        channel === "Telegram" &&
        env.TELEGRAM_BOT_TOKEN &&
        env.TELEGRAM_CHAT_ID
      )
        await deliver(report.text, { outDir: "outbox", date: day() });
      if (
        notify &&
        channel === "Email" &&
        env.SMTP_URL &&
        env.MAIL_TO &&
        env.MAIL_FROM
      )
        await nodemailer
          .createTransport(env.SMTP_URL)
          .sendMail({
            to: env.MAIL_TO,
            from: env.MAIL_FROM,
            subject: "BabyBrain • " + day(),
            text: report.text,
          });
    } catch {
      const w = structuredClone(s);
      w.reports[0].errors.push("Livrarea externă a eșuat");
      commit(w);
    }
  } finally {
    busy = false;
  }
}
function tick() {
  const p = bucharestParts(new Date());
  if (
    s.settings.frequency !== "Oprit" &&
    p.hour >= s.settings.hour &&
    due(p.dateKey)
  )
    run().catch((e) => console.error(e.message));
}
function change(b) {
  if (b.rev !== rev || busy)
    throw Error("Date modificate sau scanare activă. Reîncarcă pagina.");
  if (b.action === "restore") return commit(b.value);
  const v = structuredClone(s),
    k = b.key;
  if (k === "settings") {
    if (
      b.value.city !== v.settings.city ||
      b.value.country !== v.settings.country
    ) {
      for (const p of v.products) p.shipping = null;
      for (const x of v.history) x.shipping = null;
    }
    v.settings = b.value;
  } else if (k === "clear") {
    v.history = [];
    v.reports = [];
    v.alerts = [];
  } else {
    if (!["needs", "inventory", "products", "shops", "purchases"].includes(k))
      throw Error("Secțiune invalidă");
    const list = v[k],
      index = list.findIndex((x) => x.id === b.id);
    if (b.id && index < 0) throw Error("Element lipsă");
    if (k === "products" && index >= 0) {
      const old = list[index];
      if (b.value && old.shipping !== b.value.shipping) {
        const last = v.history.findLast((z) => z.id === b.id);
        if (last) last.shipping = null;
      }
      if (
        !b.value ||
        ["url", "variant", "qty", "unit", "size", "brand"].some(
          (key) => old[key] !== b.value[key],
        )
      )
        v.history = v.history.filter((x) => x.id !== b.id);
    }
    if (!b.value && index >= 0) list.splice(index, 1);
    else
      list.splice(index < 0 ? list.length : index, index < 0 ? 0 : 1, {
        ...b.value,
        id: b.id || randomUUID(),
      });
  }
  commit(v);
}
const files = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/app.css": ["app.css", "text/css"],
};
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    );
    function send(data, status = 200) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    }
    try {
      if (
        req.headers.host !== host ||
        req.headers["sec-fetch-site"] === "cross-site"
      )
        throw Error("Acces refuzat");
      if (Object.hasOwn(files, req.url)) {
        const [path, type] = files[req.url];
        res.setHeader("Content-Type", type + "; charset=utf-8");
        return res.end(fs.readFileSync("public/" + path));
      }
      if (req.url === "/state")
        return send({
          s,
          a: analyze(s),
          busy,
          rev,
          categories,
          next: nextRun(),
          defaults,
          telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
          email: !!(env.SMTP_URL && env.MAIL_TO && env.MAIL_FROM),
        });
      if (
        req.method !== "POST" ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        throw Error("Acces refuzat");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 25000000) throw Error("Fișier prea mare");
      }
      const b = JSON.parse(raw);
      if (req.url === "/ask") return send(answer(b.q, analyze(s)));
      if (req.url === "/scan") await run();
      else if (req.url === "/save") change(b);
      else throw Error("Rută necunoscută");
      send(true);
    } catch (e) {
      send(
        {
          error: e.issues
            ? "Verifică valorile • " + e.issues[0].path.join(" / ")
            : e.message,
        },
        400,
      );
    }
  })
  .listen(4290, "127.0.0.1", () => {
    console.log("http://" + host);
    setInterval(tick, 30000);
    tick();
  });
