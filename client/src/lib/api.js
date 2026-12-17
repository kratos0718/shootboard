// One place that talks to the Express API. Every page goes through api(),
// so the token, JSON handling and error shape are dealt with once.

const TOKEN_KEY = 'shootboard.token';

export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running.');
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    // A stored token that the server no longer accepts: sign the user out.
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('shootboard:signed-out'));
    }
    throw new ApiError(
      res.status,
      data?.error?.message ?? `Request failed (${res.status})`,
      data?.error?.details ?? [],
    );
  }
  return data;
}

// Turns the server's [{ field, message }] list into { field: message } for forms.
export function fieldErrors(error) {
  const result = {};
  for (const detail of error?.details ?? []) {
    if (detail.field && !result[detail.field]) result[detail.field] = detail.message;
  }
  return result;
}
