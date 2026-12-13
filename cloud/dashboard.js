import { analyze } from "../src/analysis.js";
import { initial, validate, categories } from "./memory.js";

import {
  loadMemory,
  initializeMemory,
} from "./database.js";

export async function dashboardState(env) {
  let memory = await loadMemory(env);

  if (!memory) {
    memory = await initializeMemory(
      env,
      initial()
    );
  }

  const state = validate(memory.state);
  const analysis = analyze(state);

  const now = new Date();
  const next = new Date(now);

  next.setUTCHours(6, 0, 0, 0);

  if (next <= now) {
    next.setUTCDate(
      next.getUTCDate() + 1
    );
  }

  return {
    s: state,
    a: analysis,
    busy: false,
    next: next.toISOString(),
    rev: memory.revision,
    categories,
  };
}
