import { scan } from "./hunter.js";
import { initial, validate } from "./memory.js";

import {
  loadMemory,
  initializeMemory,
  saveMemory,
} from "./database.js";

export async function runScan(env) {
  const startedAt = new Date().toISOString();
  const started = Date.now();

  let memory = await loadMemory(env);

  if (!memory) {
    memory = await initializeMemory(
      env,
      initial()
    );
  }

  const state = validate(memory.state);

  console.log("BabyBrain scan started", {
    startedAt,
    revision: memory.revision,
  });

  const result = await scan(state);

  const validatedState = validate(state);

  await saveMemory(
    env,
    validatedState,
    memory.revision
  );

  const durationMs = Date.now() - started;

  const summary = {
    status: "completed",
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs,
    checked: result.report.checked,
    successfulShops: result.report.ok,
    errors: result.report.errors,
    notificationRequired: result.notify,
  };

  console.log("BabyBrain scan completed", {
    durationMs,
    checked: summary.checked,
    successfulShops:
      summary.successfulShops.length,
    errors: summary.errors.length,
  });

  return summary;
}
