const encoder = new TextEncoder();
const ITERATIONS = 100000;

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex) {
  if (
    typeof hex !== "string" ||
    hex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(hex)
  ) {
    throw new Error("Invalid hex");
  }

  return Uint8Array.from(
    hex.match(/.{2}/g),
    (b) => parseInt(b, 16)
  );
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    key,
    256
  );

  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  if (
    typeof password !== "string" ||
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error("Invalid password length");
  }

  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  const hash = await derive(
    password,
    salt,
    ITERATIONS
  );

  return [
    "pbkdf2-sha256",
    ITERATIONS,
    toHex(salt),
    toHex(hash),
  ].join("$");
}

export async function verifyPassword(password, stored) {
  try {
    if (
      typeof password !== "string" ||
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH ||
      typeof stored !== "string"
    ) {
      return false;
    }

    const parts = stored.split("$");

    if (parts.length !== 4) {
      return false;
    }

    const [
      algorithm,
      iterationText,
      saltHex,
      hashHex,
    ] = parts;

    const iterations = Number(iterationText);

    if (
      algorithm !== "pbkdf2-sha256" ||
      iterations !== ITERATIONS ||
      saltHex.length !== 32 ||
      hashHex.length !== 64
    ) {
      return false;
    }

    const expected = fromHex(hashHex);

    const actual = await derive(
      password,
      fromHex(saltHex),
      iterations
    );

    let difference = 0;

    for (let i = 0; i < expected.length; i++) {
      difference |= expected[i] ^ actual[i];
    }

    return difference === 0;

  } catch {
    return false;
  }
}
