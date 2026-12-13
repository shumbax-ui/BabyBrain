import { dashboardState } from "./dashboard.js";
import { runScan } from "./scan.js";
import { validate, defaults } from "./memory.js";
import { analyze, answer } from "../src/analysis.js";

import {
  loadMemory,
  saveMemory,
} from "./database.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function change(env, b) {
  const memory = await loadMemory(env);

  if (!memory) {
    throw new Error("Memorie neinițializată");
  }

  if (b.rev !== memory.revision) {
    throw new Error(
      "Date modificate. Reîncarcă pagina."
    );
  }

  if (b.action === "restore") {
    await saveMemory(
      env,
      validate(b.value),
      memory.revision
    );

    return;
  }

  const v = structuredClone(memory.state);
  const k = b.key;

  if (k === "settings") {
    if (
      b.value.city !== v.settings.city ||
      b.value.country !== v.settings.country
    ) {
      for (const p of v.products) {
        p.shipping = null;
      }

      for (const x of v.history) {
        x.shipping = null;
      }
    }

    v.settings = b.value;

  } else if (k === "clear") {
    v.history = [];
    v.reports = [];
    v.alerts = [];

  } else {
    const allowed = [
      "needs",
      "inventory",
      "products",
      "shops",
      "purchases",
    ];

    if (!allowed.includes(k)) {
      throw new Error("Secțiune invalidă");
    }

    const list = v[k];

    const index = list.findIndex(
      (x) => x.id === b.id
    );

    if (b.id && index < 0) {
      throw new Error("Element lipsă");
    }

    if (k === "products" && index >= 0) {
      const old = list[index];

      if (
        b.value &&
        old.shipping !== b.value.shipping
      ) {
        const last = v.history.findLast(
          (z) => z.id === b.id
        );

        if (last) {
          last.shipping = null;
        }
      }

      if (
        !b.value ||
        [
          "url",
          "variant",
          "qty",
          "unit",
          "size",
          "brand",
        ].some(
          (key) => old[key] !== b.value[key]
        )
      ) {
        v.history = v.history.filter(
          (x) => x.id !== b.id
        );
      }
    }

    if (!b.value) {
      if (index < 0) {
        throw new Error("Element lipsă");
      }

      list.splice(index, 1);

    } else {
      list.splice(
        index < 0 ? list.length : index,
        index < 0 ? 0 : 1,
        {
          ...b.value,
          id: b.id || crypto.randomUUID(),
        }
      );
    }
  }

  await saveMemory(
    env,
    validate(v),
    memory.revision
  );
}

export async function legacyApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  try {
    if (
      path === "/state" &&
      request.method === "GET"
    ) {
      const data = await dashboardState(env);

      return json({
        ...data,
        defaults,
        telegram: false,
        email: false,
      });
    }

    if (
      !["/save", "/scan", "/ask"].includes(path)
    ) {
      return null;
    }

    if (request.method !== "POST") {
      return json({
        error: "Metodă nepermisă",
      }, 405);
    }

    if (
      request.headers.get("Origin") !== url.origin
    ) {
      return json({
        error: "Acces refuzat",
      }, 403);
    }

    if (path === "/scan") {
      await runScan(env);
      return json(true);
    }

    const body = await request.json();

    if (path === "/save") {
      await change(env, body);
      return json(true);
    }

    if (path === "/ask") {
      const memory = await loadMemory(env);

      if (!memory) {
        throw new Error("Memorie neinițializată");
      }

      if (
        typeof body.q !== "string" ||
        body.q.length > 2000
      ) {
        throw new Error("Întrebare invalidă");
      }

      return json(
        answer(
          body.q,
          analyze(memory.state)
        )
      );
    }

    return null;

  } catch (error) {
    return json({
      error: error.issues
        ? "Verifică valorile introduse"
        : "Operațiunea nu a putut fi finalizată",
    }, 400);
  }
}
