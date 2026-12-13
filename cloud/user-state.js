import { defaults, validate } from "./memory.js";
import { loadMemory } from "./database.js";

import {
  loadUserMemory,
  initializeUserMemory
} from "./user-memory.js";

export async function getUserState(env, account) {
  if (
    !account?.id ||
    !["admin", "user"].includes(account.role)
  ) {
    throw new Error("Cont invalid");
  }

  const shared = await loadMemory(env);

  if (!shared) {
    throw new Error("Memorie globala indisponibila");
  }

  let personal = await loadUserMemory(
    env,
    account.id
  );

  if (!personal) {
    personal = await initializeUserMemory(
      env,
      account.id
    );
  }

  const global = shared.state;
  const local = personal.state;

  const state = validate({
    settings: {
      ...defaults,
      ...local.settings
    },

    shops: global.shops,

    products: global.products.map(product => ({
      ...product,
      target: null,
      shipping: null,
      status: "Urmărit"
    })),

    history: global.history.map(entry => ({
      ...entry,
      shipping: null
    })),

    needs: local.needs,
    inventory: local.inventory,
    purchases: local.purchases,

    reports: [],
    alerts: [],
    lastAuto: global.lastAuto || ""
  });

  return {
    state,
    revision: personal.revision,
    globalRevision: shared.revision,
    updatedAt: personal.updatedAt
  };
}
