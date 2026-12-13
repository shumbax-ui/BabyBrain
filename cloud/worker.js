import { initial, validate } from "./memory.js";
import {
  loadMemory,
  initializeMemory,
  databaseHealth
} from "./database.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (
        request.method === "GET" &&
        url.pathname === "/api/health"
      ) {
        const database = await databaseHealth(env);

        let memory = await loadMemory(env);

        if (!memory) {
          memory = await initializeMemory(
            env,
            initial()
          );
        }

        const state = validate(memory.state);

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: "3.0-dev",
          platform: "Cloudflare Workers",
          database: database.status,
          memory: "connected",
          timestamp: new Date().toISOString()
        });
      }

      return json({ error: "Not found" }, 404);

    } catch (error) {
      console.error("BabyBrain error:", error);

      return json({
        status: "error",
        error: "Internal server error"
      }, 500);
    }
  }
};
