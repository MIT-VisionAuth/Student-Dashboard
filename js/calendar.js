/* Date handling on 'YYYY-MM-DD' strings in local time (avoids UTC off-by-one errors). */
const pad = n => String(n).padStart(2, '0');

export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
export const todayISO = () => toISO(new Date());
export const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const monthKey = iso => iso.slice(0, 7);
export const daysInMonth = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); return monthKey(toISO(new Date(y, m - 1 + n, 1))); };
export const monthDates = key => Array.from({ length: daysInMonth(key) }, (_, i) => `${key}-${pad(i + 1)}`);
export const weekStart = iso => { const d = fromISO(iso); return addDays(iso, -((d.getDay() + 6) % 7)); };
export const isWeekend = iso => [0, 6].includes(fromISO(iso).getDay());
export const clampMonth = (key, min, max) => (key < min ? min : key > max ? max : key);

const f = opts => new Intl.DateTimeFormat('en-IN', opts);
const long = f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = f({ day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = f({ day: 'numeric', month: 'short' });
const month = f({ month: 'long', year: 'numeric' });
const weekday = f({ weekday: 'short' });
const stamp = f({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const fmtLong = iso => long.format(fromISO(iso));
export const fmtDate = iso => (iso ? short.format(fromISO(iso.slice(0, 10))) : '—');
export const fmtDayMonth = iso => dayMonth.format(fromISO(iso));
export const fmtMonth = key => month.format(fromISO(`${key}-01`));
export const fmtWeekday = iso => weekday.format(fromISO(iso));
export const fmtStamp = ts => (ts ? stamp.format(new Date(ts)) : '—');
export const fmtTime = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };
