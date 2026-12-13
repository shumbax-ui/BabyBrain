import { createToken } from "./auth.js";
import { verifyPassword } from "./password.js";

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 900;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function reserveAttempt(env, identifier) {
  const now = Math.floor(Date.now() / 1000);

  const row = await env.DB.prepare(`
    INSERT INTO login_attempts (
      identifier,
      attempts,
      window_started_at,
      blocked_until
    )
    VALUES (?, 1, ?, 0)

    ON CONFLICT(identifier) DO UPDATE SET

      attempts = CASE
        WHEN window_started_at <= ?
        THEN 1
        ELSE attempts + 1
      END,

      window_started_at = CASE
        WHEN window_started_at <= ?
        THEN ?
        ELSE window_started_at
      END,

      blocked_until = CASE
        WHEN window_started_at <= ?
        THEN 0
        WHEN attempts + 1 > ?
        THEN window_started_at + ?
        ELSE blocked_until
      END

    RETURNING attempts, blocked_until
  `)
    .bind(
      identifier,
      now,
      now - WINDOW_SECONDS,
      now - WINDOW_SECONDS,
      now,
      now - WINDOW_SECONDS,
      MAX_ATTEMPTS,
      WINDOW_SECONDS
    )
    .first();

  return (
    row &&
    row.attempts <= MAX_ATTEMPTS &&
    row.blocked_until <= now
  );
}

export async function login(request, env) {
  try {
    if (request.method !== "POST") {
      return json({
        error: "Metodă nepermisă",
      }, 405);
    }

    const ip = request.headers.get(
      "CF-Connecting-IP"
    );

    if (!ip) {
      return json({
        error: "Conexiune invalidă",
      }, 400);
    }

    const allowed = await reserveAttempt(
      env,
      "ip:" + ip
    );

    if (!allowed) {
      return json({
        error: "Prea multe încercări. Încearcă mai târziu.",
      }, 429);
    }

    const raw = await request.text();

    if (raw.length > 4096) {
      return json({
        error: "Cerere prea mare",
      }, 413);
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return json({
        error: "JSON invalid",
      }, 400);
    }

    const email =
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body?.password === "string"
        ? body.password
        : "";

    if (
      !email ||
      email.length > 254 ||
      !email.includes("@") ||
      password.length < 12 ||
      password.length > 128
    ) {
      return json({
        error: "Date de autentificare invalide",
      }, 400);
    }

    const user = await env.DB.prepare(`
      SELECT id, email, password_hash
      FROM users
      WHERE email = ?
      LIMIT 1
    `)
      .bind(email)
      .first();

    if (!user) {
      return json({
        error: "Email sau parolă incorectă",
      }, 401);
    }

    const valid = await verifyPassword(
      password,
      user.password_hash
    );

    if (!valid) {
      return json({
        error: "Email sau parolă incorectă",
      }, 401);
    }

    const token = await createToken(env, user);

    return json({
      success: true,
      token,
      expiresIn: 3600,
      user: {
        id: user.id,
        email: user.email,
      },
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return json({
      error: "Eroare internă",
    }, 500);
  }
}
