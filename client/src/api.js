let csrfToken = null;

async function parse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed.');
    error.status = response.status;
    error.fields = data.fields || {};
    throw error;
  }
  return data;
}

export async function ensureCsrf() {
  if (csrfToken) return csrfToken;
  const data = await parse(
    await fetch('/api/auth/csrf', {
      credentials: 'include',
    }),
  );
  csrfToken = data.csrfToken;
  return csrfToken;
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-Token'] = await ensureCsrf();
  }
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (response.status === 403) {
    csrfToken = null;
  }
  return parse(response);
}

export function resetCsrfCache() {
  csrfToken = null;
}
