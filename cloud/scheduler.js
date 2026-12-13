import { initializeAdmin } from "./admin.js";
import { runScan } from "./scan.js";

export async function runScheduled(env) {
  const startedAt = new Date().toISOString();
  const started = Date.now();

  console.log("BabyBrain Scheduler started", {
    startedAt,
    mode: "autonomous",
  });

  try {
    const admin = await initializeAdmin(env);

    console.log("Administrator status", {
      status: admin.status,
    });

    const scan = await runScan(env);

    const result = {
      status: "completed",
      mode: "autonomous",
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      checked: scan.checked,
      successfulShops: scan.successfulShops,
      errors: scan.errors,
      notificationRequired:
        scan.notificationRequired,
    };

    console.log(
      "BabyBrain Scheduler completed",
      result
    );

    return result;

  } catch (error) {
    console.error("BabyBrain Scheduler failed", {
      startedAt,
      durationMs: Date.now() - started,
      error: error.message,
    });

    throw error;
  }
}
