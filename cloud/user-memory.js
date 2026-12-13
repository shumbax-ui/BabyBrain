import { defaults, types } from "./memory.js";
import { z } from "zod";

const personalSchema = z.object({
  settings: z.object({
    primary: z.string().max(100),
    secondary: z.string().max(100),
    size: z.string().max(20),
    stage: z.string().max(100),
    budget: z.number().min(0).nullable(),
    weight: z.number().min(0).nullable(),
    target: z.number().min(0).nullable(),
    dark: z.boolean()
  }).strict(),

  needs: z.array(
    types.needs.extend({ id: z.string() })
  ).max(1000),

  inventory: z.array(
    types.inventory.extend({ id: z.string() })
  ).max(1000),

  purchases: z.array(
    types.purchases.extend({ id: z.string() })
  ).max(1000)
}).strict();

export function defaultUserMemory() {
  return personalSchema.parse({
    settings: {
      primary: defaults.primary,
      secondary: defaults.secondary,
      size: defaults.size,
      stage: defaults.stage,
      budget: null,
      weight: null,
      target: null,
      dark: false
    },

    needs: [],
    inventory: [],
    purchases: []
  });
}

export async function initializeUserMemory(env, userId) {
  const body = JSON.stringify(defaultUserMemory());

  await env.DB.prepare(`
    INSERT INTO user_memory (
      user_id,
      body,
      revision
    )
    VALUES (?, ?, 0)
    ON CONFLICT(user_id) DO NOTHING
  `).bind(
    userId,
    body
  ).run();

  return loadUserMemory(env, userId);
}

export async function loadUserMemory(env, userId) {
  const row = await env.DB.prepare(`
    SELECT body, revision, updated_at
    FROM user_memory
    WHERE user_id = ?
  `).bind(userId).first();

  if (!row) return null;

  return {
    state: personalSchema.parse(
      JSON.parse(row.body)
    ),
    revision: row.revision,
    updatedAt: row.updated_at
  };
}

export async function saveUserMemory(
  env,
  userId,
  state,
  revision
) {
  const validated = personalSchema.parse(state);

  const result = await env.DB.prepare(`
    UPDATE user_memory
    SET
      body = ?,
      revision = revision + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ?
      AND revision = ?
  `).bind(
    JSON.stringify(validated),
    userId,
    revision
  ).run();

  if (result.meta.changes !== 1) {
    throw new Error(
      "Conflict de salvare"
    );
  }

  return loadUserMemory(env, userId);
}
