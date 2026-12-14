import { scan } from "./hunter.js";
import { initial, validate } from "./memory.js";

import {
  loadMemory,
  initializeMemory,
  saveMemory
} from "./database.js";

export async function runScan(env) {
  const started = Date.now();
  const startedAt = new Date().toISOString();

  let memory = await loadMemory(env);

  if (!memory) {
    memory = await initializeMemory(
      env,
      initial()
    );
  }

  const state = validate(memory.state);

  const allShops = state.shops;

  const enabledShops = allShops
    .filter(shop => shop.enabled)
    .sort((a, b) => a.host.localeCompare(b.host));

  if (!enabledShops.length) {
    return {
      status: "skipped",
      checked: 0,
      successfulShops: [],
      errors: ["Niciun magazin activ"],
      notificationRequired: false
    };
  }

  await env.DB.prepare(`
    INSERT INTO scan_cursor (id, next_shop)
    VALUES (1, 0)
    ON CONFLICT(id) DO NOTHING
  `).run();

  const cursor = await env.DB.prepare(`
    SELECT next_shop, completed_cycles
    FROM scan_cursor
    WHERE id = 1
  `).first();

  const index =
    cursor.next_shop % enabledShops.length;

  const selectedShop = enabledShops[index];

  const nextIndex =
    (index + 1) % enabledShops.length;

  const reservation = await env.DB.prepare(`
    UPDATE scan_cursor
    SET
      next_shop = ?,
      last_shop = ?,
      completed_cycles = completed_cycles + ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
      AND next_shop = ?
      AND completed_cycles = ?
  `).bind(
    nextIndex,
    selectedShop.name,
    nextIndex === 0 ? 1 : 0,
    cursor.next_shop,
    cursor.completed_cycles
  ).run();

  if (reservation.meta.changes !== 1) {
    return {
      status: "busy",
      checked: 0,
      successfulShops: [],
      errors: ["Cursor modificat de alta scanare"],
      notificationRequired: false
    };
  }

  console.log("BabyBrain Sequential Scan", {
    shop: selectedShop.name,
    position: index + 1,
    total: enabledShops.length
  });

  state.shops = allShops.map(shop => ({
    ...shop,
    enabled: shop.host === selectedShop.host
  }));

  try {
    const result = await scan(state);

    state.shops = allShops;

    const validatedState = validate(state);

    await saveMemory(
      env,
      validatedState,
      memory.revision
    );

    const summary = {
      status: "completed",
      shop: selectedShop.name,
      position: index + 1,
      totalShops: enabledShops.length,
      nextShop: enabledShops[nextIndex].name,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      checked: result.report.checked,
      successfulShops: result.report.ok,
      errors: result.report.errors,
      notificationRequired: result.notify
    };

    console.log(
      "BabyBrain Scan Completed",
      summary
    );

    return summary;

  } catch (error) {
    console.error(
      "BabyBrain Scan Failed",
      selectedShop.name,
      error.message
    );

    return {
      status: "failed",
      shop: selectedShop.name,
      checked: 0,
      successfulShops: [],
      errors: [String(error.message).slice(0, 500)],
      notificationRequired: false
    };
  }
}
