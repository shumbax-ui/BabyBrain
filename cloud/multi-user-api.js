import { getUserState } from "./user-state.js";
import { savePersonalData } from "./user-save.js";
import { isAdmin } from "./permissions.js";
import { runScan } from "./scan.js";
import { defaults, categories } from "./memory.js";
import { analyze, answer } from "../src/analysis.js";

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function multiUserApi(
  request,
  env,
  account
) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (
    !account?.id ||
    !["admin", "user"].includes(account.role)
  ) {
    return json({
      error: "Acces interzis"
    }, 403);
  }

  try {
    if (
      method === "POST" &&
      request.headers.get("Origin") !== url.origin
    ) {
      return json({
        error: "Origine neautorizata"
      }, 403);
    }

    if (path === "/state" && method === "GET") {
      const memory = await getUserState(
        env,
        account
      );

      const next = new Date();
      next.setUTCHours(6, 0, 0, 0);

      if (next <= new Date()) {
        next.setUTCDate(next.getUTCDate() + 1);
      }

      return json({
        s: memory.state,
        a: analyze(memory.state),
        rev: memory.revision,
        globalRevision: memory.globalRevision,
        categories,
        defaults,
        busy: false,
        next: next.toISOString(),
        telegram: false,
        email: false,
        role: account.role,
        admin: isAdmin(account)
      });
    }

    if (path === "/save" && method === "POST") {
      const body = await request.json();

      await savePersonalData(
        env,
        account,
        body
      );

      return json(true);
    }

    if (
      ["/scan", "/api/scan"].includes(path) &&
      method === "POST"
    ) {
      if (!isAdmin(account)) {
        return json({
          error: "Scanarea este rezervata administratorului"
        }, 403);
      }

      const result = await runScan(env);

      return json(
        path === "/scan" ? true : result
      );
    }

    if (path === "/ask" && method === "POST") {
      const body = await request.json();

      if (
        typeof body.q !== "string" ||
        body.q.length > 2000
      ) {
        return json({
          error: "Intrebare invalida"
        }, 400);
      }

      const memory = await getUserState(
        env,
        account
      );

      return json(
        answer(
          body.q,
          analyze(memory.state)
        )
      );
    }

    if (
      path === "/api/memory" &&
      method === "GET"
    ) {
      const memory = await getUserState(
        env,
        account
      );

      return json(memory);
    }

    const endpoints = {
      "/api/products": "products",
      "/api/settings": "settings",
      "/api/history": "history",
      "/api/reports": "reports",
      "/api/inventory": "inventory",
      "/api/needs": "needs",
      "/api/alerts": "alerts",
      "/api/shops": "shops",
      "/api/purchases": "purchases"
    };

    if (
      method === "GET" &&
      Object.hasOwn(endpoints, path)
    ) {
      const memory = await getUserState(
        env,
        account
      );

      return json(
        memory.state[endpoints[path]]
      );
    }

    return json({
      error: "Endpoint inexistent"
    }, 404);

  } catch (error) {
    console.error(
      "Multi-user API:",
      error.message
    );

    return json({
      error: "Operatiunea nu a putut fi finalizata"
    }, 400);
  }
}
