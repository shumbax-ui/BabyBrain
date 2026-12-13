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

const staticPaths = new Set([
  "/",
  "/index.html",
  "/login.html",
  "/auth.js",
  "/app.js",
  "/app.css",
]);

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

async function serveAsset(request, env) {
  const response = await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);

  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "no-store");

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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {

      // Dashboard static assets

      if (staticPaths.has(path)) {
        if (!["GET", "HEAD"].includes(method)) {
          return json({
            error: "Metodă nepermisă",
          }, 405);
        }

        return await serveAsset(request, env);
      }

      // Public health check

      if (
        method === "GET" &&
        path === "/api/health"
      ) {
        await databaseHealth(env);

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: "3.0",
          platform: "Cloudflare Workers",
          timestamp: new Date().toISOString(),
        });
      }

      // Disable public registration

      if (path === "/api/auth/register") {
        return json({
          error: "Înregistrarea publică este dezactivată",
        }, 403);
      }

      // Public login

      if (
        method === "POST" &&
        path === "/api/auth/login"
      ) {
        return await login(request, env);
      }

      // Private authentication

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

      // Current authenticated user

      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        return json({
          authenticated: true,
          user: account,
        });
      }

      // Original dashboard API compatibility

      const legacyResponse = await legacyApi(
        request,
        env
      );

      if (legacyResponse) {
        return legacyResponse;
      }

      // Manual Cloud scan

      if (
        method === "POST" &&
        path === "/api/scan"
      ) {
        return json(
          await runScan(env)
        );
      }

      // Persistent memory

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

      // Private data endpoints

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

  // Autonomous daily execution

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runScheduled(env)
    );
  },
};
