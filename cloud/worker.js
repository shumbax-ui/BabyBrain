import { databaseHealth } from "./database.js";
import { authenticate } from "./auth.js";
import { login } from "./login.js";
import { register } from "./register.js";
import { runScheduled } from "./scheduler.js";
import { getAccount } from "./permissions.js";
import { multiUserApi } from "./multi-user-api.js";

const VERSION = "3.3.1";

const ASSET_ROUTES = {
  "/": "/index.html",
  "/index": "/index.html",
  "/index.html": "/index.html",
  "/login": "/login.html",
  "/login.html": "/login.html",
  "/register": "/register.html",
  "/register.html": "/register.html",
  "/auth.js": "/auth.js",
  "/app.js": "/app.js",
  "/app.css": "/app.css"
};

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer"
    }
  });
}

async function serveAsset(request, env, assetPath) {
  if (!env.ASSETS) {
    return json({
      error: "ASSETS binding missing"
    }, 500);
  }

  const url = new URL(request.url);

  url.pathname = assetPath;
  url.search = "";

  const response = await env.ASSETS.fetch(
    new Request(url.toString(), {
      method: request.method
    })
  );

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
    headers
  });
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
            error: "Metoda nepermisa"
          }, 405);
        }

        return await serveAsset(
          request,
          env,
          ASSET_ROUTES[path]
        );
      }

      // HEALTH CHECK

      if (
        path === "/api/health" &&
        method === "GET"
      ) {
        await databaseHealth(env);

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: VERSION,
          platform: "Cloudflare Workers",
          multiUser: true,
          registration: true,
          assets: Boolean(env.ASSETS),
          timestamp: new Date().toISOString()
        });
      }

      // PUBLIC REGISTRATION

      if (path === "/api/auth/register") {
        if (method !== "POST") {
          return json({
            error: "Metoda nepermisa"
          }, 405);
        }

        if (
          request.headers.get("Origin") !== url.origin
        ) {
          return json({
            error: "Acces interzis"
          }, 403);
        }

        return await register(request, env);
      }

      // LOGIN

      if (
        path === "/api/auth/login" &&
        method === "POST"
      ) {
        return await login(request, env);
      }

      // AUTHENTICATION

      const identity = await authenticate(
        request,
        env
      );

      if (!identity) {
        return json({
          error: "Autentificare necesara"
        }, 401);
      }

      const account = await getAccount(
        env,
        identity.sub
      );

      if (
        !account ||
        !["admin", "user"].includes(account.role)
      ) {
        return json({
          error: "Cont invalid"
        }, 401);
      }

      // CURRENT ACCOUNT

      if (
        path === "/api/auth/me" &&
        method === "GET"
      ) {
        return json({
          authenticated: true,
          user: account
        });
      }

      // MULTI-USER API

      return await multiUserApi(
        request,
        env,
        account
      );

    } catch (error) {
      console.error(
        "BabyBrain Worker:",
        error.message
      );

      return json({
        error: "Eroare interna"
      }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runScheduled(env)
    );
  }
};
