/* YellCamp API client. All requests are same-origin and JSON based. */
const API_BASE = "/api";

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function redirectToLogin() {
  if (window.location.pathname === "/pages/login.html") {
    return;
  }
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.href = `/pages/login.html?next=${next}`;
}

/**
 * Performs a JSON request and returns the `data` field of the response.
 * Errors are normalised to ApiError with a user-facing Azerbaijani message.
 */
export async function request(path, { method = "GET", body, redirectOn401 = true } = {}) {
  const options = {
    method,
    credentials: "same-origin",
    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
  };

  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (networkError) {
    throw new ApiError("Serverlə əlaqə qurulmadı. İnternet bağlantınızı yoxlayın.", 0);
  }

  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch (parseError) {
      payload = null;
    }
  }

  if (response.status === 401 && redirectOn401) {
    redirectToLogin();
  }

  if (!response.ok || !payload || payload.success !== true) {
    throw new ApiError(
      (payload && payload.message) || "Xəta baş verdi. Yenidən cəhd edin.",
      response.status,
      payload ? payload.data : null
    );
  }

  return payload.data;
}

export const api = {
  get(path, options = {}) {
    return request(path, { ...options, method: "GET" });
  },
  post(path, body, options = {}) {
    return request(path, { ...options, method: "POST", body });
  },
  put(path, body, options = {}) {
    return request(path, { ...options, method: "PUT", body });
  },
  patch(path, body, options = {}) {
    return request(path, { ...options, method: "PATCH", body });
  },
  delete(path, options = {}) {
    return request(path, { ...options, method: "DELETE" });
  },
};
