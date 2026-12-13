import {
  loadUserMemory,
  initializeUserMemory,
  saveUserMemory
} from "./user-memory.js";

const PERSONAL_SECTIONS = [
  "needs",
  "inventory",
  "purchases"
];

export async function savePersonalData(
  env,
  account,
  body
) {
  if (
    !account?.id ||
    !["admin", "user"].includes(account.role)
  ) {
    throw new Error("Acces interzis");
  }

  if (!body || typeof body !== "object") {
    throw new Error("Date invalide");
  }

  let memory = await loadUserMemory(
    env,
    account.id
  );

  if (!memory) {
    memory = await initializeUserMemory(
      env,
      account.id
    );
  }

  if (body.rev !== memory.revision) {
    throw new Error(
      "Date modificate. Reincarca pagina."
    );
  }

  if (body.action === "restore") {
    throw new Error(
      "Restaurarea globala nu este permisa"
    );
  }

  const state = structuredClone(memory.state);

  const key = body.key;

  if (key === "settings") {
    if (
      !body.value ||
      typeof body.value !== "object"
    ) {
      throw new Error("Setari invalide");
    }

    for (const field of Object.keys(state.settings)) {
      if (Object.hasOwn(body.value, field)) {
        state.settings[field] = body.value[field];
      }
    }

  } else if (PERSONAL_SECTIONS.includes(key)) {

    const list = state[key];

    const index = list.findIndex(
      item => item.id === body.id
    );

    if (body.id && index < 0) {
      throw new Error("Element inexistent");
    }

    if (!body.value) {
      if (index < 0) {
        throw new Error("Element inexistent");
      }

      list.splice(index, 1);

    } else {
      const item = {
        ...body.value,
        id: body.id || crypto.randomUUID()
      };

      if (index >= 0) {
        list[index] = item;
      } else {
        list.push(item);
      }
    }

  } else {
    throw new Error(
      "Sectiunea nu poate fi modificata"
    );
  }

  return saveUserMemory(
    env,
    account.id,
    state,
    memory.revision
  );
}
