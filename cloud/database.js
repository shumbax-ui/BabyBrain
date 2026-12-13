export async function loadMemory(env) {
  const row = await env.DB.prepare(`
    SELECT body, revision, updated_at
    FROM cloud_memory
    WHERE id = 1
  `).first();

  if (!row) return null;

  return {
    state: JSON.parse(row.body),
    revision: row.revision,
    updatedAt: row.updated_at
  };
}

export async function initializeMemory(env, state) {
  await env.DB.prepare(`
    INSERT INTO cloud_memory
      (id, body, revision, updated_at)
    VALUES (1, ?, 0, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO NOTHING
  `).bind(JSON.stringify(state)).run();

  return loadMemory(env);
}

export async function saveMemory(env, state, revision) {
  const result = await env.DB.prepare(`
    UPDATE cloud_memory
    SET body = ?,
        revision = revision + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = 1 AND revision = ?
  `).bind(JSON.stringify(state), revision).run();

  if (result.meta.changes !== 1) {
    throw new Error(
      "Memory conflict. Reload and retry."
    );
  }

  return revision + 1;
}

export async function databaseHealth(env) {
  await env.DB.prepare("SELECT 1").first();

  return {
    status: "connected",
    provider: "Cloudflare D1"
  };
}
