export async function getAccount(env, userId) {
  if (!userId) return null;

  return env.DB.prepare(`
    SELECT id, email, role
    FROM users
    WHERE id = ?
  `).bind(userId).first();
}

export function isAdmin(account) {
  return account?.role === "admin";
}

export function hasPermission(account, permission) {
  if (!account?.id) return false;

  const personalPermissions = [
    "offers.read",
    "products.read",
    "history.read",
    "profile.read",
    "profile.write",
    "inventory.read",
    "inventory.write",
    "needs.read",
    "needs.write",
    "purchases.read",
    "purchases.write"
  ];

  const adminPermissions = [
    "shops.manage",
    "products.manage",
    "scan.execute",
    "users.manage",
    "system.manage"
  ];

  if (personalPermissions.includes(permission)) {
    return ["admin", "user"].includes(account.role);
  }

  if (adminPermissions.includes(permission)) {
    return isAdmin(account);
  }

  return false;
}

export function requirePermission(account, permission) {
  if (!hasPermission(account, permission)) {
    return Response.json({
      error: "Acces interzis."
    }, {
      status: account ? 403 : 401,
      headers: {
        "Cache-Control": "no-store"
      }
    });
  }

  return null;
}
