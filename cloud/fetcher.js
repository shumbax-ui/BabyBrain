export function safe(s) {
  const u = new URL(s);

  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !/^([a-z0-9-]+\.)+ro$/.test(u.hostname)
  ) {
    throw new Error(
      "Este necesar un domeniu HTTPS .ro"
    );
  }

  u.hash = "";

  return u;
}
