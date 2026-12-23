/* Short-lived in-memory cache. Student records are never persisted in the browser. */
import { api } from './api.js';
import { effectiveStatus } from './calc.js';

const cache = new Map();
export let lastSync = null;
const listeners = new Set();
export const onSync = fn => listeners.add(fn);

export function load(key) {
  if (!cache.has(key)) {
    const p = api[key]().then(v => { lastSync = Date.now(); listeners.forEach(fn => fn()); return v; });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key);
}
export function invalidate(...keys) { keys.length ? keys.forEach(k => cache.delete(k)) : cache.clear(); }

/** The single attendance source used by every view. */
export async function attendance() {
  const [catalog, sessions] = await Promise.all([load('subjects'), load('sessions')]);
  const policy = catalog.policy;
  if (!policy || typeof policy.threshold !== 'number') throw Object.assign(new Error('The attendance requirement was not provided by the server.'), { kind: 'config' });
  return {
    subjects: catalog.items, policy, terms: catalog.terms || [], holidays: catalog.holidays || [],
    sessions: sessions.map(s => ({ ...s, shown: effectiveStatus(s) }))
  };
}
