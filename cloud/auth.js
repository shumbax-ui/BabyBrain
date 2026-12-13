const encoder = new TextEncoder();
const decoder = new TextDecoder();

const TOKEN_TTL = 3600;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decode64(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = normalized.padEnd(
    Math.ceil(normalized.length / 4) * 4,
    "="
  );

  return Uint8Array.from(
    atob(padded),
    (c) => c.charCodeAt(0)
  );
}

async function signingKey(secret) {
  if (
    typeof secret !== "string" ||
    encoder.encode(secret).length < 32
  ) {
    throw new Error("JWT_SECRET invalid");
  }

  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256",
    },
    false,
    ["sign", "verify"]
  );
}

export async function createToken(env, user) {
  const now = Math.floor(Date.now() / 1000);

  const header = base64url(
    encoder.encode(
      JSON.stringify({
        alg: "HS256",
        typ: "JWT",
      })
    )
  );

  const payload = base64url(
    encoder.encode(
      JSON.stringify({
        sub: String(user.id),
        email: user.email,
        iss: "babybrain-cloud",
        aud: "babybrain-api",
        iat: now,
        exp: now + TOKEN_TTL,
      })
    )
  );

  const data = header + "." + payload;

  const key = await signingKey(env.JWT_SECRET);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(data)
  );

  return data + "." +
    base64url(new Uint8Array(signature));
}

export async function verifyToken(env, token) {
  try {
    if (
      typeof token !== "string" ||
      token.length > 4096
    ) {
      return null;
    }

    const parts = token.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const [header, payload, signature] = parts;

    const meta = JSON.parse(
      decoder.decode(decode64(header))
    );

    if (
      meta.alg !== "HS256" ||
      meta.typ !== "JWT"
    ) {
      return null;
    }

    const key = await signingKey(env.JWT_SECRET);

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decode64(signature),
      encoder.encode(header + "." + payload)
    );

    if (!valid) {
      return null;
    }

    const claims = JSON.parse(
      decoder.decode(decode64(payload))
    );

    const now = Math.floor(Date.now() / 1000);

    if (
      claims.iss !== "babybrain-cloud" ||
      claims.aud !== "babybrain-api" ||
      typeof claims.sub !== "string" ||
      !claims.sub ||
      !Number.isInteger(claims.exp) ||
      !Number.isInteger(claims.iat) ||
      claims.exp <= now ||
      claims.iat > now + 30 ||
      claims.exp <= claims.iat ||
      claims.exp - claims.iat > TOKEN_TTL
    ) {
      return null;
    }

    return claims;

  } catch {
    return null;
  }
}

export async function authenticate(request, env) {
  const authorization =
    request.headers.get("Authorization") || "";

  const match = authorization.match(
    /^Bearer ([^\s]+)$/i
  );

  if (!match) {
    return null;
  }

  return verifyToken(env, match[1]);
}
