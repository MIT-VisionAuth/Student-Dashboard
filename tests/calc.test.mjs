// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, recovery, project, band, formatPercent, effectiveStatus } from '../js/calc.js';
import { daysInMonth, monthDates, addMonths, addDays, weekStart, clampMonth } from '../js/calendar.js';
import { csvCell, html } from '../js/utils.js';
import { buildDemo } from '../data/mock-data.js';

const s = (status, finalized = true) => ({ status, finalized });

test('only finalised, eligible sessions are counted', () => {
  const r = summarize([s('present'), s('absent'), s('pending', false), s('scheduled', false), s('cancelled'), s('rescheduled'), s('not_conducted'), s('leave')]);
  assert.deepEqual([r.attended, r.missed, r.conducted, r.pending, r.leave], [1, 1, 2, 1, 1]);
  assert.equal(r.percent, 50);
});
test('an unfinalised absent mark is pending, not absent', () => {
  assert.equal(effectiveStatus(s('absent', false)), 'pending');
  assert.equal(summarize([s('absent', false)]).percent, null);
});
test('leave policy is configurable', () => {
  const list = [s('present'), s('leave')];
  assert.equal(summarize(list, 'exclude').percent, 100);
  assert.equal(summarize(list, 'present').conducted, 2);
  assert.equal(summarize(list, 'absent').percent, 50);
});
test('no data is null, never zero', () => {
  assert.equal(summarize([]).percent, null);
  assert.equal(formatPercent(null), '—');
  assert.equal(band(null, 75), 'none');
});
test('overall is pooled, not an average of subject percentages', () => {
  const a = [s('present')], b = [s('present'), ...Array(3).fill(s('absent'))];
  assert.equal(summarize([...a, ...b]).percent, 40);
});
test('display never rounds up across the threshold', () => {
  assert.equal(formatPercent(74.96), '74.9%');
  assert.equal(formatPercent(75), '75%');
});
test('status bands', () => {
  assert.deepEqual([74.9, 75, 79.9, 80].map(p => band(p, 75, 5)), ['low', 'warn', 'warn', 'good']);
});
test('recovery examples', () => {
  assert.equal(recovery(35, 50, 75).required, 10);
  assert.equal(recovery(41, 50, 75).canMiss, 4);
  assert.equal(recovery(3, 4, 75).canMiss, 0);
  assert.equal(recovery(0, 0, 75).state, 'nodata');
  assert.equal(recovery(9, 10, 100).state, 'impossible');
  assert.equal(recovery(10, 10, 100).canMiss, 0);
  assert.equal(recovery(1, 10, 0).canMiss, Infinity);
});
test('recovery matches brute force for every small case', () => {
  for (const t of [50, 60, 75, 75.5, 80, 85, 99]) {
    for (let c = 1; c <= 60; c++) for (let a = 0; a <= c; a++) {
      const meets = (x, y) => x * 10000 >= Math.round(t * 100) * y;
      const r = recovery(a, c, t);
      if (meets(a, c)) { let m = 0; while (meets(a, c + m + 1)) m++; assert.equal(r.canMiss, m, `${a}/${c}@${t}`); }
      else { let n = 0; while (!meets(a + n, c + n)) n++; assert.equal(r.required, n, `${a}/${c}@${t}`); }
    }
  }
});
test('projection', () => {
  assert.equal(project(35, 50, 10, 10), 75);
  assert.equal(project(0, 0, 0, 0), null);
});
test('month lengths and leap years', () => {
  assert.deepEqual(['2024-02', '2026-02', '2028-02', '2100-02', '2000-02', '2026-04', '2026-12'].map(daysInMonth), [29, 28, 29, 28, 29, 30, 31]);
  assert.equal(monthDates('2028-02').at(-1), '2028-02-29');
});
test('date arithmetic crosses boundaries', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(weekStart('2027-01-03'), '2026-12-28');
  assert.equal(clampMonth('2030-01', '2026-08', '2027-01'), '2027-01');
});
test('CSV cells are escaped against formula injection', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
});
test('templates escape untrusted values', () => {
  assert.equal(String(html`<p>${'<img onerror=1>'}</p>`), '<p>&lt;img onerror=1&gt;</p>');
});
test('demo data is consistent on many different "today" dates', () => {
  for (let i = 0; i < 400; i += 13) {
    const today = addDays('2026-01-01', i);
    const d = buildDemo(today, new Date(`${today}T12:00:00`));
    assert.equal(new Set(d.sessions.map(x => x.id)).size, d.sessions.length);
    assert.ok(d.sessions.every(x => x.date <= today || x.status === 'scheduled' || ['cancelled', 'rescheduled'].includes(x.status)), today);
    const holidays = new Set(d.catalog.holidays.map(h => h.date));
    assert.ok(d.sessions.every(x => !holidays.has(x.date)), today);
    for (const r of d.requests) assert.ok(d.sessions.some(x => x.id === r.sessionId));
  }
});
