import { api, request } from "./api.js";

let cachedUser = null;
let inflight = null;

export function clearAuthCache() {
  cachedUser = null;
  inflight = null;
}

/**
 * Returns the signed-in user or null. The result is cached for the page
 * lifetime; pass { force: true } to re-check the server.
 */
export async function getCurrentUser({ force = false } = {}) {
  if (cachedUser && !force) {
    return cachedUser;
  }
  if (!force && inflight) {
    return inflight;
  }

  inflight = request("/auth/me")
    .then((data) => {
      cachedUser = data ? data.user : null;
      return cachedUser;
    })
    .catch(() => {
      cachedUser = null;
      return null;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/** Redirects guests to the login page and returns the signed-in user. */
export async function requireLogin() {
  const user = await getCurrentUser();
  if (!user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`/pages/login.html?next=${next}`);
    return null;
  }
  return user;
}

export function isAdmin(user) {
  return Boolean(user && user.role === "admin");
}

export async function logout() {
  try {
    await api.post("/auth/logout", undefined, { redirectOn401: false });
  } finally {
    clearAuthCache();
    window.location.href = "/index.html";
  }
}
