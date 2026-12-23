/* HTML templating with automatic escaping (XSS protection) and small helpers. */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => MAP[c]);
export const raw = s => new Safe(s);
const render = v => Array.isArray(v) ? v.map(render).join('') : v instanceof Safe ? v.s : (v === false || v == null) ? '' : esc(v);
/** Every interpolated value is escaped unless it is itself an html`` result. */
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const initials = name => name.split(/\s+/).filter(Boolean).map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();

export const prefs = {
  get(k, d) { try { return localStorage.getItem(`va.${k}`) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`va.${k}`, v); } catch { /* storage unavailable */ } }
};

/** CSV cell: quotes, and neutralises spreadsheet formula injection. */
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const validators = {
  email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
  mobile: v => /^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/.test(v),
  name: v => /^[\p{L}\p{M} .'-]{2,60}$/u.test(v)
};
