import { initial, validate } from "./memory.js";

import {
  loadMemory,
  initializeMemory,
  databaseHealth,
} from "./database.js";

import { authenticate } from "./auth.js";
import { login } from "./login.js";
import { runScan } from "./scan.js";
import { runScheduled } from "./scheduler.js";
import { legacyApi } from "./legacy-api.js";

const ASSET_ROUTES = {
  "/": "/index.html",
  "/index": "/index.html",
  "/index.html": "/index.html",
  "/login": "/login.html",
  "/login.html": "/login.html",
  "/auth.js": "/auth.js",
  "/app.js": "/app.js",
  "/app.css": "/app.css",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  });
}

async function serveAsset(request, env, assetPath) {
  if (!env.ASSETS) {
    return json({
      error: "ASSETS binding missing",
    }, 500);
  }

  const assetUrl = new URL(request.url);

  assetUrl.pathname = assetPath;
  assetUrl.search = "";

  const assetRequest = new Request(
    assetUrl.toString(),
    {
      method: request.method,
    }
  );

  const response = await env.ASSETS.fetch(
    assetRequest
  );

  if (response.status === 404) {
    return json({
      error: "Static asset not found",
      asset: assetPath,
    }, 404);
  }

  const headers = new Headers(response.headers);

  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Robots-Tag", "noindex, nofollow");

  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; " +
    "connect-src 'self'; " +
    "frame-ancestors 'none'; " +
    "base-uri 'none'; " +
    "form-action 'self'; " +
    "object-src 'none'"
  );

  return new Response(response.body, {
    status: response.status,
    headers,
  });
}

async function getMemory(env) {
  let memory = await loadMemory(env);

  if (!memory) {
    memory = await initializeMemory(
      env,
      initial()
    );
  }

  return {
    ...memory,
    state: validate(memory.state),
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {

      // STATIC ASSETS

      if (Object.hasOwn(ASSET_ROUTES, path)) {
        if (!["GET", "HEAD"].includes(method)) {
          return json({
            error: "Metodă nepermisă",
          }, 405);
        }

        return await serveAsset(
          request,
          env,
          ASSET_ROUTES[path]
        );
      }

      // PUBLIC HEALTH CHECK

      if (
        method === "GET" &&
        path === "/api/health"
      ) {
        await databaseHealth(env);

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: "3.0.1",
          platform: "Cloudflare Workers",
          assets: Boolean(env.ASSETS),
          timestamp: new Date().toISOString(),
        });
      }

      // PUBLIC REGISTRATION DISABLED

      if (path === "/api/auth/register") {
        return json({
          error: "Înregistrarea publică este dezactivată",
        }, 403);
      }

      // LOGIN

      if (
        method === "POST" &&
        path === "/api/auth/login"
      ) {
        return await login(request, env);
      }

      // PRIVATE ROUTES

      const user = await authenticate(
        request,
        env
      );

      if (!user) {
        return json({
          error: "Autentificare necesară",
        }, 401);
      }

      const account = await env.DB.prepare(`
        SELECT id, email
        FROM users
        WHERE id = ?
        LIMIT 1
      `)
        .bind(user.sub)
        .first();

      if (!account) {
        return json({
          error: "Cont invalid",
        }, 401);
      }

      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        return json({
          authenticated: true,
          user: account,
        });
      }

      // ORIGINAL DASHBOARD API

      const legacyResponse = await legacyApi(
        request,
        env
      );

      if (legacyResponse) {
        return legacyResponse;
      }

      // MANUAL SCAN

      if (
        method === "POST" &&
        path === "/api/scan"
      ) {
        return json(await runScan(env));
      }

      // PERSISTENT MEMORY

      if (
        method === "GET" &&
        path === "/api/memory"
      ) {
        const memory = await getMemory(env);

        return json({
          revision: memory.revision,
          updatedAt: memory.updatedAt,
          state: memory.state,
        });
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
        "/api/purchases": "purchases",
      };

      if (
        method === "GET" &&
        Object.hasOwn(endpoints, path)
      ) {
        const { state } = await getMemory(env);

        return json(
          state[endpoints[path]]
        );
      }

      return json({
        error: "Endpoint inexistent",
      }, 404);

    } catch (error) {
      console.error(
        "BabyBrain Worker:",
        error.message
      );

      return json({
        error: "Eroare internă",
      }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runScheduled(env)
    );
  },
};
