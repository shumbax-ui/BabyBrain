export async function createScanJob(env, totalShops) {
  const id = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO scan_jobs (
      id,
      status,
      total_shops,
      next_shop
    )
    VALUES (?, 'pending', ?, 0)
  `).bind(
    id,
    totalShops
  ).run();

  return getScanJob(env, id);
}

export async function getScanJob(env, id) {
  return env.DB.prepare(`
    SELECT *
    FROM scan_jobs
    WHERE id = ?
  `).bind(id).first();
}

export async function getActiveJob(env) {
  return env.DB.prepare(`
    SELECT *
    FROM scan_jobs
    WHERE status IN ('pending', 'running')
    ORDER BY created_at ASC
    LIMIT 1
  `).first();
}

export async function startJob(env, id) {
  const result = await env.DB.prepare(`
    UPDATE scan_jobs
    SET
      status = 'running',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND status = 'pending'
  `).bind(id).run();

  return result.meta.changes === 1;
}

export async function updateProgress(
  env,
  id,
  progress
) {
  const job = await getScanJob(env, id);

  if (!job || job.status !== "running") {
    throw new Error("Scanare inactiva");
  }

  const errors = [
    ...JSON.parse(job.errors || "[]"),
    ...(progress.errors || [])
  ].slice(-500);

  const nextShop = Math.min(
    job.total_shops,
    job.next_shop + (progress.processedShops || 0)
  );

  const completed = nextShop >= job.total_shops;

  const result = await env.DB.prepare(`
    UPDATE scan_jobs
    SET
      next_shop = ?,
      checked_products = checked_products + ?,
      successful_shops = successful_shops + ?,
      failed_shops = failed_shops + ?,
      requests = requests + ?,
      errors = ?,
      status = ?,
      updated_at = CURRENT_TIMESTAMP,
      completed_at = CASE
        WHEN ? = 1 THEN CURRENT_TIMESTAMP
        ELSE NULL
      END
    WHERE id = ?
      AND status = 'running'
      AND next_shop = ?
  `).bind(
    nextShop,
    progress.checkedProducts || 0,
    progress.successfulShops || 0,
    progress.failedShops || 0,
    progress.requests || 0,
    JSON.stringify(errors),
    completed ? "completed" : "pending",
    completed ? 1 : 0,
    id,
    job.next_shop
  ).run();

  if (result.meta.changes !== 1) {
    throw new Error("Conflict de progres");
  }

  return getScanJob(env, id);
}

export async function failJob(env, id, reason) {
  const job = await getScanJob(env, id);

  if (!job) return null;

  const errors = [
    ...JSON.parse(job.errors || "[]"),
    String(reason).slice(0, 500)
  ].slice(-500);

  await env.DB.prepare(`
    UPDATE scan_jobs
    SET
      status = 'failed',
      errors = ?,
      updated_at = CURRENT_TIMESTAMP,
      completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND status IN ('pending', 'running')
  `).bind(
    JSON.stringify(errors),
    id
  ).run();

  return getScanJob(env, id);
}

export async function getLatestJob(env) {
  return env.DB.prepare(`
    SELECT *
    FROM scan_jobs
    ORDER BY created_at DESC
    LIMIT 1
  `).first();
}
