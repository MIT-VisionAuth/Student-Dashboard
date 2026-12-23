/* Centralised API service. Demo and production share the same request and error handling. */
const cfg = window.VISIONAUTH_CONFIG;
export const isDemo = cfg.mode === 'demo';

export class ApiError extends Error {
  constructor(kind, message, status = 0, data = null) { super(message); this.kind = kind; this.status = status; this.data = data; }
}

const MESSAGES = {
  offline: 'You appear to be offline, or the server cannot be reached.',
  timeout: 'The server took too long to respond.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You do not have access to this record.',
  maintenance: 'VisionAuth is under scheduled maintenance.',
  ratelimit: 'Too many attempts. Please wait a moment and try again.',
  server: 'Something went wrong on the server.',
  client: 'The request could not be completed.',
  config: 'The portal is not configured correctly.'
};
const kindFor = s => s === 401 ? 'unauthorized' : s === 403 ? 'forbidden' : s === 503 ? 'maintenance' : s === 429 ? 'ratelimit' : s >= 500 ? 'server' : 'client';

const cookie = name => document.cookie.split('; ').find(c => c.startsWith(`${name}=`))?.split('=')[1];

async function transport(method, path, { query, body }) {
  if (cfg.mode === 'demo') {
    const { handle } = await import('./mock-server.js');
    return handle(method, path, query || {}, body);
  }
  if (cfg.mode !== 'production') throw new ApiError('config', 'config.js: mode must be "demo" or "production".');
  if (!cfg.apiBaseUrl) throw new ApiError('config', 'config.js: apiBaseUrl is not set.');

  const url = new URL(cfg.apiBaseUrl.replace(/\/$/, '') + path);
  Object.entries(query || {}).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const headers = { Accept: 'application/json' };
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && cfg.csrfCookieName) {
    const token = cookie(cfg.csrfCookieName);
    if (token) headers[cfg.csrfHeaderName] = decodeURIComponent(token);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  try {
    const res = await fetch(url, {
      method, headers, signal: ctrl.signal, cache: 'no-store',
      credentials: 'include', // HttpOnly session cookie; no tokens are stored by this app
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined
    });
    const data = res.status === 204 ? null : await res.json().catch(() => undefined);
    if (res.ok && data === undefined) throw new ApiError('server', MESSAGES.server, res.status);
    return { status: res.status, data };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw e.name === 'AbortError' ? new ApiError('timeout', MESSAGES.timeout) : new ApiError('offline', MESSAGES.offline);
  } finally { clearTimeout(timer); }
}

export async function request(method, path, opts = {}) {
  const attempts = method === 'GET' ? 3 : 1; // only safe requests are retried
  for (let i = 1; ; i++) {
    try {
      const { status, data } = await transport(method, path, opts);
      if (status >= 200 && status < 300) return data;
      const kind = kindFor(status);
      throw new ApiError(kind, (kind === 'client' && data?.message) || MESSAGES[kind], status, data);
    } catch (e) {
      const transient = e.kind === 'offline' || e.kind === 'timeout' || [502, 504].includes(e.status);
      if (i >= attempts || !transient) throw e;
      await new Promise(r => setTimeout(r, 400 * i));
    }
  }
}

const ep = cfg.endpoints;
export const api = {
  me: () => request('GET', ep.me),
  updateMe: patch => request('PATCH', ep.me, { body: patch }),
  preferences: () => request('GET', ep.preferences),
  savePreferences: p => request('PATCH', ep.preferences, { body: p }),
  subjects: () => request('GET', ep.subjects),
  /** Follows cursor pagination until all session records are retrieved. */
  async sessions() {
    const items = [];
    let cursor;
    for (let page = 0; page < 100; page++) {
      const r = await request('GET', ep.sessions, { query: { cursor } });
      items.push(...r.items);
      cursor = r.nextCursor;
      if (!cursor) return items;
    }
    throw new ApiError('server', 'Attendance history pagination did not terminate.');
  },
  dataset: () => request('GET', ep.dataset),
  timetable: (from, to) => request('GET', ep.timetable, { query: { from, to } }),
  notifications: () => request('GET', ep.notifications),
  markRead: id => request('PATCH', `${ep.notifications}/${encodeURIComponent(id)}`, { body: { read: true } }),
  requests: () => request('GET', ep.requests),
  createRequest(payload, file) {
    let body = payload;
    if (file && !isDemo) {
      body = new FormData();
      body.append('payload', JSON.stringify(payload));
      body.append('attachment', file);
    } else if (file) body = { ...payload, attachmentName: file.name };
    return request('POST', ep.requests, { body });
  },
  verifySend: field => request('POST', ep.verifySend, { body: { field } }),
  verifyConfirm: (challengeId, code) => request('POST', ep.verifyConfirm, { body: { challengeId, code } }),
  logout: () => request('POST', ep.logout),
  /** Protected image: fetched with the session cookie and held only in memory. */
  async photoUrl() {
    if (isDemo || !cfg.usePhotoEndpoint) return null;
    try {
      const res = await fetch(cfg.apiBaseUrl.replace(/\/$/, '') + ep.photo, { credentials: 'include', cache: 'no-store' });
      return res.ok && res.headers.get('content-type')?.startsWith('image/') ? URL.createObjectURL(await res.blob()) : null;
    } catch { return null; }
  }
};
