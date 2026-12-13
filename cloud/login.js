import { createToken } from "./auth.js";
import { verifyPassword } from "./password.js";
import { initializeAdmin } from "./admin.js";

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 900;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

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

async function secureEqual(a, b) {
  const encoder = new TextEncoder();

  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);

  const x = new Uint8Array(hashA);
  const y = new Uint8Array(hashB);

  let difference = 0;

  for (let i = 0; i < x.length; i++) {
    difference |= x[i] ^ y[i];
  }

  return difference === 0;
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

async function findUser(env, email) {
  return await env.DB.prepare(`
    SELECT id, email, password_hash
    FROM users
    WHERE email = ?
    LIMIT 1
  `)
    .bind(email)
    .first();
}

async function readBody(request) {
  if (!request.body) {
    throw new Error("INVALID_BODY");
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();

  let size = 0;
  let raw = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > 4096) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }

      raw += decoder.decode(value, { stream: true });
    }

    raw += decoder.decode();

    return JSON.parse(raw);

  } finally {
    reader.releaseLock();
  }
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

    let body;

    try {
      body = await readBody(request);
    } catch (error) {
      if (error.message === "BODY_TOO_LARGE") {
        return json({
          error: "Cerere prea mare",
        }, 413);
      }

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
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return json({
        error: "Date de autentificare invalide",
      }, 400);
    }

    let user = await findUser(env, email);

    // INITIAL ADMIN BOOTSTRAP

    if (!user) {
      const existing = await env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM users
      `).first();

      if (Number(existing.total) === 0) {
        const adminEmail =
          typeof env.ADMIN_EMAIL === "string"
            ? env.ADMIN_EMAIL.trim().toLowerCase()
            : "";

        const adminPassword =
          typeof env.ADMIN_PASSWORD === "string"
            ? env.ADMIN_PASSWORD
            : "";

        if (
          adminEmail &&
          adminPassword.length >= MIN_PASSWORD_LENGTH &&
          adminPassword.length <= MAX_PASSWORD_LENGTH
        ) {
          const [emailValid, passwordValid] =
            await Promise.all([
              secureEqual(email, adminEmail),
              secureEqual(password, adminPassword),
            ]);

          if (emailValid && passwordValid) {
            await initializeAdmin(env);

            user = await findUser(env, email);

            console.log(
              "BabyBrain administrator bootstrap completed"
            );
          }
        }
      }
    }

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
