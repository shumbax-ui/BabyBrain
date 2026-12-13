import { hashPassword } from "./password.js";

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

export async function initializeAdmin(env) {
  const existing = await env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM users
  `).first();

  if (Number(existing.total) > 0) {
    return {
      status: "already_initialized",
      created: false,
    };
  }

  const email =
    typeof env.ADMIN_EMAIL === "string"
      ? env.ADMIN_EMAIL.trim().toLowerCase()
      : "";

  const password =
    typeof env.ADMIN_PASSWORD === "string"
      ? env.ADMIN_PASSWORD
      : "";

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("ADMIN_EMAIL invalid");
  }

  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error("ADMIN_PASSWORD invalid");
  }

  const passwordHash = await hashPassword(password);

  const id = crypto.randomUUID();

  const result = await env.DB.prepare(`
    INSERT INTO users (
      id,
      email,
      password_hash,
      created_at,
      updated_at
    )
    SELECT ?, ?, ?, CURRENT_TIMESTAMP,
           CURRENT_TIMESTAMP
    WHERE NOT EXISTS (
      SELECT 1 FROM users
    )
  `)
    .bind(id, email, passwordHash)
    .run();

  const created = result.meta.changes === 1;

  return {
    status: created
      ? "initialized"
      : "already_initialized",
    created,
  };
}
