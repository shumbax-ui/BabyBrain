import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Tags,
  Baby,
  Search,
  ListChecks,
  Boxes,
  ChartSpline,
  Wallet,
  MessagesSquare,
  Files,
  Store,
  Settings,
  Activity,
  RefreshCw,
  Moon,
  Sun,
  Plus,
  Menu,
  Leaf,
  ArrowUpRight,
  Trash2,
  Pencil,
  X,
  Check,
  ChevronRight,
} from "lucide-react";
import "./style.css";
const pages =
  "Panou principal|Oferte live|Centrul Pampers|Explorator produse|Lista de necesități|Stocuri|Istoric prețuri|Buget|Asistent AI|Rapoarte|Magazine monitorizate|Setări|Starea sistemului".split(
    "|",
  );
const icons = [
  LayoutDashboard,
  Tags,
  Baby,
  Search,
  ListChecks,
  Boxes,
  ChartSpline,
  Wallet,
  MessagesSquare,
  Files,
  Store,
  Settings,
  Activity,
];
const fields = {
  products:
    "name category url brand variant size weight min max qty unit shipping target status",
  needs: "name category preferred priority qty cost status",
  inventory: "name category qty date daily threshold days",
  purchases: "name category qty date cost reference",
  shops: "name host catalog trust enabled",
  settings:
    "country city language currency primary secondary stage size weight target budget priorities channel frequency hour levels dark",
};
const titles = {
  products: "Produs",
  needs: "Necesitate",
  inventory: "Stoc",
  purchases: "Achiziție",
  shops: "Magazin",
  settings: "Preferințele familiei",
};
const labels = {
  name: "Denumire",
  category: "Categorie",
  url: "Link direct HTTPS",
  brand: "Brand",
  variant: "Gamă / variantă exactă",
  size: "Mărime",
  weight: "Greutate indicată pe ambalaj",
  min: "Min. kg",
  max: "Max. kg",
  qty: "Cantitate",
  unit: "Unitate",
  shipping: "Transport RON • gol dacă nu se știe",
  target: "Țintă RON / unitate cu livrare",
  status: "Stare",
  preferred: "Produs preferat",
  priority: "Prioritate",
  cost: "Cost total RON",
  date: "Data",
  daily: "Consum pe zi",
  threshold: "Alertă la câte zile rămase",
  days: "Zile de acoperit",
  reference: "Total de referință documentat RON",
  host: "Domeniu exact .ro",
  catalog: "Adresă catalog permis (opțional)",
  trust: "Încredere personală (0–10)",
  enabled: "Activ",
  country: "Țară",
  city: "Oraș",
  language: "Limbă preferată",
  currency: "Monedă preferată",
  primary: "Brand principal",
  secondary: "Alternativă",
  stage: "Etapă",
  budget: "Buget lunar RON",
  priorities: "Priorități",
  channel: "Canal preferat",
  frequency: "Monitorizare",
  hour: "Ora României (0–23)",
  levels: "Praguri scor, în ordine crescătoare",
  dark: "Mod întunecat",
};
const ron = (x) =>
  x == null
    ? "—"
    : x.toLocaleString("ro-RO", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) + " RON";
const stamp = (x) =>
  x
    ? new Date(x).toLocaleString("ro-RO", {
        timeZone: "Europe/Bucharest",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
async function api(path, body?) {
  const r = await fetch(
    "/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const v = await r.json();
  if (!r.ok) throw Error(v.error);
  return v;
}
function Chart({ data }) {
  const [i, select] = useState(-1);
  if (!data.length) return <p>Nu sunt înregistrări.</p>;
  const max = Math.max(1, ...data.map((x) => x[1]));
  return (
    <>
      <b>
        {data[i]
          ? data[i][0] + " • " + ron(data[i][1])
          : "Selectează o coloană pentru detalii"}
      </b>
      <div className="chart">
        {data.map(([k, x], j) => (
          <button
            key={j}
            onMouseEnter={() => select(j)}
            onClick={() => select(j)}
            title={k + " • " + ron(x)}
            style={{ height: Math.max(4, (x / max) * 100) + "%" }}
            aria-label={k}
          />
        ))}
      </div>
      <small>
        {data[0][0]} — {data.at(-1)[0]}
      </small>
    </>
  );
}
function App() {
  const [d, set] = useState<any>(),
    [page, go] = useState(0),
    [open, toggle] = useState(false),
    [modal, edit] = useState<any>(),
    [offline, off] = useState(false),
    [q, query] = useState(""),
    [chat, say] = useState([]),
    [loading, wait] = useState(false);
  async function refresh() {
    try {
      set(await api("state"));
      off(false);
    } catch {
      off(true);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 6000);
    return () => clearInterval(id);
  }, []);
  if (!d)
    return (
      <main>{offline ? "Serviciu indisponibil" : "Se încarcă BabyBrain…"}</main>
    );
  const { s, a, busy, next, rev } = d,
    c = s.settings,
    r = s.reports[0],
    active = a.offers.filter((x) => x.live),
    count = s.products.filter(
      (x) =>
        !["Cumpărat", "Respins"].includes(x.status) &&
        s.shops.some((y) => y.enabled && new URL(x.url).host === y.host),
    ).length;
  const state = offline
    ? "Deconectat"
    : busy || loading
      ? "Scanare în curs"
      : c.frequency === "Oprit"
        ? "Program oprit"
        : "Serviciu activ";
  function nav(i) {
    go(i);
    toggle(false);
    query("");
    window.scrollTo(0, 0);
  }
  async function save(key, value, id?, action?, version = rev) {
    try {
      await api("save", { key, value, id, action, rev: version });
      edit(null);
      await refresh();
    } catch (e) {
      alert(e.message);
    }
  }
  const show = (key, x = {}) => edit({ key, x, version: rev });
  const add = (k) => (
    <button className="primary" onClick={() => show(k)}>
      <Plus /> Adaugă
    </button>
  );
  const actions = (k, x) => (
    <div className="actions">
      <button aria-label="Editează" onClick={() => show(k, x)}>
        <Pencil />
      </button>
      <button
        aria-label="Șterge"
        onClick={() =>
          confirm("Ștergi această înregistrare și istoricul asociat?") &&
          save(k, null, x.id)
        }
      >
        <Trash2 />
      </button>
    </div>
  );
  function form() {
    if (!modal) return null;
    const { key: k, x, version } = modal;
    const options = {
      category: d.categories,
      unit: ["buc", "g", "ml"],
      status:
        k === "needs"
          ? ["Necumpărat", "Selectat", "Cumpărat"]
          : ["Urmărit", "Selectat", "Respins", "Cumpărat"],
      priority: ["Normală", "Ridicată", "Urgentă"],
      channel: ["ChatGPT", "În aplicație", "Telegram", "Email"],
      frequency: ["Zilnic", "Săptămânal", "Oprit"],
    };
    const init = {
      qty: 1,
      date: a.today,
      days: 7,
      threshold: 3,
      trust: 5,
      enabled: true,
      ...x,
    };
    const names = fields[k].split(" ");
    const numeric = (f) =>
      "min max qty shipping target cost daily threshold days reference trust budget hour"
        .split(" ")
        .includes(f) ||
      (f === "weight" && k === "settings");
    return (
      <div className="overlay">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              value = {};
            for (const n of names) {
              const v = f.get(n);
              value[n] = ["enabled", "dark"].includes(n)
                ? !!v
                : numeric(n)
                  ? v === ""
                    ? null
                    : Number(v)
                  : v;
            }
            save(k, value, x.id, null, version);
          }}
        >
          <header>
            <h2>{titles[k]}</h2>
            <button type="button" onClick={() => edit(null)}>
              <X />
            </button>
          </header>
          <div className="inputs">
            {names.map((n) => (
              <label key={n}>
                {n === "weight" && k === "settings"
                  ? "Greutate actuală kg"
                  : n === "target" && k === "settings"
                    ? "Țintă RON / scutec cu livrare"
                    : labels[n]}
                {options[n] ? (
                  <select name={n} defaultValue={init[n]}>
                    {options[n].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : ["enabled", "dark"].includes(n) ? (
                  <input type="checkbox" name={n} defaultChecked={init[n]} />
                ) : (
                  <input
                    name={n}
                    defaultValue={init[n] ?? ""}
                    type={
                      numeric(n)
                        ? "number"
                        : n === "date"
                          ? "date"
                          : ["url", "catalog"].includes(n)
                            ? "url"
                            : "text"
                    }
                    min="0"
                    step="any"
                    required={
                      ![
                        "catalog",
                        "preferred",
                        "shipping",
                        "reference",
                        "min",
                        "max",
                        "target",
                        "budget",
                        "weight",
                      ].includes(n) &&
                      !(k === "products" && n === "size") &&
                      !(k === "needs" && n === "cost")
                    }
                  />
                )}
              </label>
            ))}
          </div>
          <button className="primary">
            <Check /> Salvează
          </button>
        </form>
      </div>
    );
  }
  function offer(x, full = true) {
    return (
      <article key={x.id}>
        <header>
          <div>
            <small>
              {x.shop} · {x.qty} {x.unit} · {x.status}
            </small>
            <h3>
              <a href={x.url} target="_blank" rel="noreferrer">
                {x.name} <ArrowUpRight />
              </a>
            </h3>
          </div>
          <b>{ron(x.o?.price)}</b>
        </header>
        <div className="row">
          <em>
            {!x.compatible
              ? "Compatibilitate neconfirmată"
              : !x.o
                ? "Neverificat"
                : x.o.stock === false
                  ? "Fără stoc"
                  : x.o.stock === null
                    ? "Stoc necunoscut"
                    : x.live
                      ? "În stoc"
                      : "Inactiv / expirat"}
          </em>
          {x.o && (
            <span>
              {ron(x.each)} / {x.unit} fără transport
            </span>
          )}
          <small>{stamp(x.o?.at)}</small>
        </div>
        {full && (
          <>
            <p>
              {x.weight || x.o?.name || x.variant} · Transport{" "}
              {ron(x.o?.shipping)} · Total {ron(x.total)} · Cu livrare{" "}
              {ron(x.delivered)} / {x.unit}
            </p>
            <p>
              Anterior {ron(x.prev?.price)} · Minim {ron(x.all?.min)} · Medie{" "}
              {ron(x.all?.avg)} · Declarat{" "}
              {x.o?.declared ? x.o.declared + "%" : "—"}
            </p>
            <p>
              {x.real
                ? "Reducere observată • economie posibilă " + ron(x.saving)
                : x.suspicious
                  ? "Promoție peste sau la media istorică"
                  : "Reducere neconfirmată"}
            </p>
            <header>
              <details>
                <summary>
                  {x.score != null ? x.score + "/100 · " : ""}
                  {x.label}
                </summary>
                {x.score == null
                  ? "Necesită 5 zile de istoric, stoc, compatibilitate, date recente și transport cunoscut."
                  : x.reason}
              </details>
              {actions("products", x)}
            </header>
          </>
        )}
      </article>
    );
  }
  const list = (items, render) =>
    items.length ? (
      items.map((x) => render(x))
    ) : (
      <p>Nu există înregistrări pentru această selecție.</p>
    );
  const stats = (pairs) => (
    <div className="stats">
      {pairs.map(([label, value]) => (
        <section key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </section>
      ))}
    </div>
  );
  const alerts = a.alerts.map((x) => (
    <p className="alert" key={x}>
      {x}
    </p>
  ));
  const budget = stats([
    ["Cheltuit luna aceasta", ron(a.spent)],
    ["Economii realizate", ron(a.saved)],
    ["Achiziții planificate", ron(a.planned)],
    ["Disponibil", ron(c.budget == null ? null : c.budget - a.spent)],
  ]);
  const key = {
    3: "products",
    4: "needs",
    5: "inventory",
    7: "purchases",
    10: "shops",
  }[page];
  async function ask(question) {
    if (!question.trim()) return;
    query("");
    try {
      const reply = await api("ask", { q: question });
      say((v) => [[question, reply], ...v]);
    } catch {
      off(true);
    }
  }
  return (
    <div className={c.dark ? "dark app" : "app"}>
      <aside className={open ? "show" : ""}>
        <h2>
          <Leaf /> BabyBrain
        </h2>
        {pages.map((p, i) => {
          const Icon = icons[i];
          return (
            <button
              key={i}
              className={page === i ? "current" : ""}
              onClick={() => nav(i)}
            >
              <Icon />
              {p}
            </button>
          );
        })}
      </aside>
      <main>
        <header>
          <button className="mobile" onClick={() => toggle(!open)}>
            <Menu />
          </button>
          <div>
            <small>
              {c.city} · {c.stage} · Mărimea {c.size}
            </small>
            <h1>{pages[page]}</h1>
          </div>
          <div className="actions">
            <button
              aria-label="Schimbă tema"
              onClick={() => save("settings", { ...c, dark: !c.dark })}
            >
              {c.dark ? <Sun /> : <Moon />}
            </button>
            <button
              disabled={busy || loading || offline}
              className="primary"
              onClick={async () => {
                wait(true);
                try {
                  await api("scan", {});
                  await refresh();
                } catch (e) {
                  alert(e.message);
                } finally {
                  wait(false);
                }
              }}
            >
              <RefreshCw /> Scanează
            </button>
          </div>
        </header>
        <button className="status" onClick={() => nav(12)}>
          <b>● {state}</b> Ultima {stamp(r?.at)} · Următoarea{" "}
          {offline ? "—" : stamp(next)} · {r?.ok.length || 0}/{s.shops.length}{" "}
          surse · {count} linkuri · {r?.errors.length || 0} erori{" "}
          <ChevronRight />
        </button>
        {page === 0 && (
          <>
            <section className="hero">
              <small>MONITORIZARE · {c.frequency.toUpperCase()}</small>
              <h2>
                {active.length
                  ? active.length === 1
                    ? "O ofertă în stoc"
                    : active.length + " oferte în stoc"
                  : "Așteptăm oferte disponibile"}
              </h2>
              <p>
                {active.filter((x) => x.valid).length} cu livrare cunoscută în{" "}
                {c.city} ·{" "}
                {a.needs.filter((x) => x.status !== "Cumpărat").length}{" "}
                necesități deschise
              </p>
              <button onClick={() => nav(1)}>
                Vezi ofertele <ChevronRight />
              </button>
              <Leaf className="art" />
            </section>
            {budget}
            {alerts}
            <div className="columns">
              <section>
                <header>
                  <h2>În stoc</h2>
                  <button onClick={() => nav(3)}>
                    Explorator <ChevronRight />
                  </button>
                </header>
                {list(active.slice(0, 4), (x) => offer(x, false))}
              </section>
              <section>
                <h2>Rezerva de acasă</h2>
                {list(a.inventory, (x) => (
                  <p key={x.id}>
                    {x.name} · {x.remaining.toFixed(1)} zile
                  </p>
                ))}
                {add("inventory")}
                <hr />
                <h2>Lista familiei</h2>
                {list(a.needs, (x) => (
                  <p key={x.id}>
                    {x.name} · {x.status}
                  </p>
                ))}
                {add("needs")}
              </section>
            </div>
          </>
        )}
        {page === 7 && (
          <>
            {budget}
            {alerts}
            <section>
              <h2>Cheltuieli pe categorii</h2>
              <Chart data={a.byCat} />
            </section>
          </>
        )}
        {page===4&&<section><h2>Listă orientativă pentru nou-născut</h2><p>Alege doar ce îți trebuie. Apasă pentru a personaliza cantitatea și bugetul înainte de salvare.</p><div className="row">{Object.entries({'Scutece':['Scutece'],'Șervețele umede':['Șervețele umede'],'Haine':['Body','Salopetă','Șosete'],'Igienă':['Cădiță','Prosop','Termometru'],'Îngrijirea pielii':['Cremă de scutec'],'Pătuțuri':['Pătuț'],'Saltele':['Saltea'],'Accesorii':['Cearșaf','Sac de dormit','Museline'],'Cărucioare':['Cărucior'],'Scaune auto':['Scoică auto'],'Biberoane':['Biberon'],'Lapte praf':['Lapte praf']}).flatMap(([category,names])=>names.map(name=><button key={name} disabled={s.needs.some(x=>x.name===name)} onClick={()=>show('needs',{name,category})}>{name}</button>))}</div></section>}
        {key && (
          <header>
            <h2>
              {titles[key]} · {s[key].length}
            </h2>
            {add(key)}
          </header>
        )}
        {page === 2 && (
          <section>
            <h2>
              {c.primary} și {c.secondary} · {c.size}
            </h2>
            <p>
              Țintă {ron(c.target)} / scutec cu livrare. Verifică intervalul de
              greutate al producătorului înainte de cumpărare. Estimarea
              stocului este limitată la șapte zile pentru scutece.
            </p>
            <button onClick={() => show("settings", c)}>Modifică ținta</button>
          </section>
        )}
        {page===3&&<section><h2>Nou-născut · căutări urmărite</h2><p>Produse pentru comparație de preț. Pentru formula de lapte urmează recomandarea medicului. Verifică varianta și gramajul.</p><div className="row">{['',...new Set(s.products.map(x=>x.category))].map(cat=><button key={cat} className={q===cat?'primary':''} onClick={()=>query(cat)}>{cat||'Toate'} · {s.products.filter(x=>!cat||x.category===cat).length}</button>)}</div></section>}
        {page === 3 && (
          <input
            placeholder="Caută după brand, produs sau magazin"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        )}
        {[1, 2, 3].includes(page) && (
          <section>
            {list(
              page === 1
                ? active
                : page === 2
                  ? a.offers.filter(
                      (x) => x.category === "Scutece" && x.compatible,
                    )
                  : a.offers.filter((x) =>
                      (x.name + x.shop + x.brand + x.category)
                        .toLowerCase()
                        .includes(q.toLowerCase()),
                    ),
              offer,
            )}
          </section>
        )}
        {[4, 5, 7, 10].includes(page) && (
          <section>
            {list(a[key] || s[key], (x) => (
              <article key={x.id}>
                <header>
                  <h3>{x.name}</h3>
                  {actions(key, x)}
                </header>
                {page === 4 && (
                  <>
                    <p>
                      {x.category} · {x.priority} · ×{x.qty} · {ron(x.cost)} ·{" "}
                      {x.status} · {x.preferred}
                    </p>
                    {x.best
                      ? offer(x.best, true)
                      : "Fără ofertă cu total verificat"}
                  </>
                )}
                {page === 5 && (
                  <p>
                    {x.left.toFixed(1)} unități · {x.daily}/zi ·{" "}
                    {x.remaining.toFixed(1)} zile · epuizare {x.until} · comandă
                    până la {x.buyBy} · necesar estimat {x.buy}
                  </p>
                )}
                {page === 7 && (
                  <p>
                    {x.date} · {x.category} ×{x.qty} · {ron(x.cost)} ·
                    economisit{" "}
                    {ron(Math.max(0, (x.reference ?? x.cost) - x.cost))}
                  </p>
                )}
                {page === 10 && (
                  <p>
                    {x.host} ·{" "}
                    {!x.enabled
                      ? "Oprit"
                      : r?.ok.includes(x.name)
                        ? "Citire reușită"
                        : r?.errors.some((e) => e.startsWith(x.name + " •"))
                          ? "Eroare"
                          : "Neverificat"}{" "}
                    · {x.catalog ? "Catalog configurat" : "Fără catalog"} ·{" "}
                    {
                      s.products.filter((p) => new URL(p.url).host === x.host)
                        .length
                    }{" "}
                    linkuri
                  </p>
                )}
              </article>
            ))}
          </section>
        )}
        {page === 6 &&
          list(a.offers, (x) => (
            <section key={x.id}>
              <h2>
                {x.name} · {x.shop}
              </h2>
              <Chart
                data={s.history
                  .filter((y) => y.id === x.id)
                  .map((y) => [stamp(y.at), y.price])}
              />
            </section>
          ))}
        {page === 8 && (
          <section>
            <h2>Întreabă BabyBrain</h2>
            <p>
              Asistent local bazat pe reguli și pe datele salvate. Pentru
              alimentație și teste medicale, consultă medicul.
            </p>
            <div className="row">
              {[
                "Compară Pampers cu Huggies","Lapte praf în stoc","Șervețele umede",
                "Cât am economisit?",
                "Când refac stocul?",
                "Ce am pe listă?",
              ].map((x) => (
                <button key={x} onClick={() => ask(x)}>
                  {x}
                </button>
              ))}
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                ask(q);
              }}
            >
              <input
                placeholder="Scrie o întrebare…"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
              <button className="primary">Întreabă</button>
            </form>
            {chat.map(([x, y], i) => (
              <article key={i}>
                <b>{x}</b>
                <pre>{y}</pre>
              </article>
            ))}
          </section>
        )}
        {page === 9 &&
          list(s.reports, (x) => (
            <section key={x.at}>
              <details open={x === r}>
                <summary>
                  {stamp(x.at)} · {x.checked} citiri
                </summary>
                <pre>
                  {x.text.split(/(https:\/\/[^\s]+)/g).map((part, i) =>
                    part.startsWith("https://") ? (
                      <a key={i} href={part} target="_blank" rel="noreferrer">
                        {part} ↗
                      </a>
                    ) : (
                      part
                    ),
                  )}
                </pre>
              </details>
            </section>
          ))}
        {page === 11 && (
          <>
            <section>
              <h2>
                {c.city}, {c.country}
              </h2>
              <p>
                {c.primary} · {c.secondary} · {c.priorities}
              </p>
              <p>
                {c.frequency} · ora {c.hour} · buget {ron(c.budget)} ·{" "}
                {c.channel}
              </p>
              <p>
                Interfață în română, prețuri în RON. Preferințele de limbă și
                monedă nu activează traducerea sau conversia. ChatGPT
                neconectat. Telegram{" "}
                {d.telegram ? "configurat" : "neconfigurat"} · Email{" "}
                {d.email ? "configurat" : "neconfigurat"}. Alertele locale rămân
                active.
              </p>
              <button className="primary" onClick={() => show("settings", c)}>
                Editează preferințele
              </button>
            </section>
            <section>
              <h2>Memorie locală</h2>
              <div className="row">
                <button
                  onClick={() => {
                    const l = document.createElement("a");
                    l.href = URL.createObjectURL(
                      new Blob([JSON.stringify(s)], {
                        type: "application/json",
                      }),
                    );
                    l.download = "BabyBrain-" + a.today + ".json";
                    l.click();
                    setTimeout(() => URL.revokeObjectURL(l.href), 1000);
                  }}
                >
                  Exportă backup
                </button>
                <button
                  onClick={() =>
                    confirm("Ștergi istoricul prețurilor și rapoartele?") &&
                    save("clear", null)
                  }
                >
                  Șterge istoricul
                </button>
              </div>
              <label>
                Restaurează copia JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files[0];
                    if (
                      f &&
                      confirm("Înlocuiești datele curente cu această copie?")
                    )
                      try {
                        await save(
                          "",
                          JSON.parse(await f.text()),
                          null,
                          "restore",
                        );
                      } catch {
                        alert("Copie invalidă");
                      }
                  }}
                />
              </label>
            </section>
          </>
        )}
        {page === 12 && (
          <section>
            <h2>{state}</h2>
            <p>
              Proces local · scanările se opresc odată cu serverul. Ultima
              scanare a citit {r?.checked || 0} produse. Surse cu date{" "}
              {r?.ok.join(", ") || "—"}.
            </p>
            {alerts}
            <h3>Jurnal</h3>
            {s.reports.slice(0, 10).map((x) => (
              <details key={x.at} open={x === r}>
                <summary>
                  {stamp(x.at)} · {x.errors.length} erori
                </summary>
                <pre>{x.errors.join("\n")}</pre>
              </details>
            ))}
          </section>
        )}
      </main>
      {form()}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
