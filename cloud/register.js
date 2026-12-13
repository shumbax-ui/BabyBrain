import { hashPassword } from "./password.js";
import { defaultUserMemory } from "./user-memory.js";

const MAX_ATTEMPTS = 5;
const WINDOW = 3600000;

function response(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

async function checkRateLimit(env, ip) {
  const now = Date.now();

  const row = await env.DB.prepare(`
    INSERT INTO registration_attempts (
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
      END

    RETURNING attempts
  `).bind(
    ip,
    now,
    now - WINDOW,
    now - WINDOW,
    now
  ).first();

  return row.attempts <= MAX_ATTEMPTS;
}

export async function register(request, env) {
  try {
    const ip = request.headers.get(
      "CF-Connecting-IP"
    ) || "unknown";

    if (!(await checkRateLimit(env, ip))) {
      return response({
        error: "Prea multe incercari. Revino mai tarziu."
      }, 429);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return response({
        error: "Date invalide."
      }, 400);
    }

    const email = String(
      data?.email || ""
    ).trim().toLowerCase();

    const password = data?.password;

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return response({
        error: "Adresa de email invalida."
      }, 400);
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return response({
        error: "Parola trebuie sa aiba intre 8 si 128 de caractere."
      }, 400);
    }

    const id = crypto.randomUUID();

    const passwordHash = await hashPassword(
      password
    );

    const memory = JSON.stringify(
      defaultUserMemory()
    );

    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO users (
            id,
            email,
            password_hash,
            role
          )
          VALUES (?, ?, ?, 'user')
        `).bind(
          id,
          email,
          passwordHash
        ),

        env.DB.prepare(`
          INSERT INTO user_memory (
            user_id,
            body,
            revision
          )
          VALUES (?, ?, 0)
        `).bind(
          id,
          memory
        )
      ]);

    } catch (error) {
      console.error("Registration database error");

      return response({
        error: "Contul nu a putut fi creat."
      }, 400);
    }

    return response({
      success: true,
      message: "Cont creat cu succes. Te poti autentifica."
    }, 201);

  } catch (error) {
    console.error("Registration service error");

    return response({
      error: "Serviciu temporar indisponibil."
    }, 500);
  }
}
