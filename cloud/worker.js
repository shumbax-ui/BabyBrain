import { initial, validate } from "./memory.js";
import {
  loadMemory,
  initializeMemory,
  databaseHealth,
} from "./database.js";

import { authenticate } from "./auth.js";
import { initializeAdmin } from "./admin.js";
import { login } from "./login.js";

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
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // Public health endpoint
      if (
        method === "GET" &&
        path === "/api/health"
      ) {
        await databaseHealth(env);

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: "3.0-dev",
          platform: "Cloudflare Workers",
          timestamp: new Date().toISOString(),
        });
      }

      // Public registration disabled
      if (path === "/api/auth/register") {
        return json({
          error: "Înregistrarea publică este dezactivată",
        }, 403);
      }

      // Login
      if (
        method === "POST" &&
        path === "/api/auth/login"
      ) {
        return await login(request, env);
      }

      // Private API authentication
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

      // Current user
      if (
        method === "GET" &&
        path === "/api/auth/me"
      ) {
        return json({
          authenticated: true,
          user: account,
        });
      }

      // Private memory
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

      // Private products
      if (
        method === "GET" &&
        path === "/api/products"
      ) {
        const { state } = await getMemory(env);
        return json(state.products);
      }

      // Private settings
      if (
        method === "GET" &&
        path === "/api/settings"
      ) {
        const { state } = await getMemory(env);
        return json(state.settings);
      }

      // Private price history
      if (
        method === "GET" &&
        path === "/api/history"
      ) {
        const { state } = await getMemory(env);
        return json(state.history);
      }

      // Private reports
      if (
        method === "GET" &&
        path === "/api/reports"
      ) {
        const { state } = await getMemory(env);
        return json(state.reports);
      }

      // Private inventory
      if (
        method === "GET" &&
        path === "/api/inventory"
      ) {
        const { state } = await getMemory(env);
        return json(state.inventory);
      }

      // Private needs
      if (
        method === "GET" &&
        path === "/api/needs"
      ) {
        const { state } = await getMemory(env);
        return json(state.needs);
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
      (async () => {
        try {
          await initializeAdmin(env);
          await getMemory(env);

          console.log(
            "BabyBrain initialization complete"
          );

        } catch (error) {
          console.error(
            "Initialization error:",
            error.message
          );

          throw error;
        }
      })()
    );
  },
};
