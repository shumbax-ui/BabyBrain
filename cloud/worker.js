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

    if (request.method === "GET" && url.pathname === "/api/health") {
      try {
        await env.DB.prepare("SELECT 1").first();

        return json({
          status: "online",
          service: "BabyBrain Cloud Edition",
          version: "3.0-dev",
          database: "connected",
          platform: "Cloudflare Workers",
          timestamp: new Date().toISOString()
        });

      } catch (error) {
        console.error("Database health check failed", error);

        return json({
          status: "error",
          database: "unavailable"
        }, 503);
      }
    }

    return json({
      error: "Not found"
    }, 404);
  }
};
