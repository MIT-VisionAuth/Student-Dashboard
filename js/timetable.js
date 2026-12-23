/* Weekly timetable with a single-day view on small screens. */
import { html, $ } from './utils.js';
import { api } from './api.js';
import { load } from './store.js';
import { todayISO, weekStart, addDays, fmtDayMonth, fmtWeekday, fmtTime, fmtLong } from './calendar.js';
import { icon, set, empty, pageHead, badge, skeleton } from './ui.js';

const state = { week: null, day: null };

export async function timetablePage({ el, alive }) {
  const catalog = await load('subjects');
  if (!alive()) return;
  const subject = id => catalog.items.find(s => s.id === id) || { name: id, code: '' };
  state.week ||= weekStart(todayISO());
  state.day ||= todayISO();
  let token = 0;

  async function draw(focus) {
    const mine = ++token;
    const from = state.week, to = addDays(from, 6), today = todayISO(), now = new Date().toTimeString().slice(0, 5);
    if (!$('.week', el)) set(el, skeleton());
    let res;
    try { res = await api.timetable(from, to); }
    catch (e) { if (mine === token && alive()) set(el, empty('wifi-off', 'Timetable unavailable', e.message, html`<button class="btn" id="tt-retry">Retry</button>`)), $('#tt-retry', el).onclick = () => draw(); return; }
    if (mine !== token || !alive()) return;
    const holidays = new Map((res.holidays || []).map(h => [h.date, h.name]));
    const all = [...res.items].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const next = all.find(s => !['cancelled', 'rescheduled'].includes(s.status) && (s.date > today || (s.date === today && s.end > now)));
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d, i) => i < 5 || all.some(s => s.date === d) || holidays.has(d));
    if (!days.includes(state.day)) state.day = days.includes(today) ? today : days[0];

    const card = s => {
      const sub = subject(s.subjectId);
      const off = ['cancelled', 'rescheduled'].includes(s.status);
      return html`<article class="slot ${off ? 'off' : ''} ${s === next ? 'next-slot' : ''}">
        <span class="time">${fmtTime(s.start)} – ${fmtTime(s.end)}</span>
        <h3>${sub.name}</h3>
        <p class="small muted">${sub.code} · ${s.type}<br>${s.room} · ${s.faculty}</p>
        ${s === next ? badge('info', 'Up next', 'arrow-right') : ''}
        ${s.status === 'cancelled' ? badge('low', 'Cancelled', 'x-circle') : ''}
        ${s.status === 'rescheduled' ? badge('warn', 'Rescheduled', 'calendar-clock') : ''}
        ${s.change === 'rescheduled' ? badge('warn', 'Rescheduled slot', 'calendar-clock') : ''}
        ${s.change === 'additional' ? badge('info', 'Additional', 'plus-circle') : ''}
        ${s.note ? html`<p class="small muted">${s.note}</p>` : ''}</article>`;
    };

    set(el, html`
      ${pageHead('My Timetable', `Week of ${fmtDayMonth(from)} – ${fmtDayMonth(to)}`, html`
        <button class="icon-btn bordered" data-week="-7" aria-label="Previous week">${icon('chevron-left')}</button>
        <button class="btn" data-week="0">This week</button>
        <button class="icon-btn bordered" data-week="7" aria-label="Next week">${icon('chevron-right')}</button>`)}
      <div class="day-tabs" role="group" aria-label="Choose day">${days.map(d => html`<button data-day="${d}" aria-pressed="${String(d === state.day)}" class="${d === today ? 'is-today' : ''}"><span>${fmtWeekday(d)}</span><b>${Number(d.slice(8))}</b></button>`)}</div>
      ${!all.length && !holidays.size ? empty('calendar-off', 'No timetable published', 'There is no schedule available for this week.') : html`
      <div class="week">${days.map(d => {
        const list = all.filter(s => s.date === d);
        return html`<section class="day-col ${d === today ? 'is-today' : ''} ${d === state.day ? 'selected' : ''}" aria-label="${fmtLong(d)}">
          <header><strong>${fmtWeekday(d)}</strong><span>${fmtDayMonth(d)}</span>${d === today ? badge('info', 'Today') : ''}</header>
          ${holidays.has(d) ? html`<p class="notice">${icon('party-popper')}${holidays.get(d)}</p>` : ''}
          ${list.map(card)}
          ${!list.length && !holidays.has(d) ? html`<p class="muted small">No sessions</p>` : ''}</section>`;
      })}</div>`}`);
    if (focus) $(focus, el)?.focus();
  }

  el.addEventListener('click', e => {
    const w = e.target.closest('[data-week]');
    if (w) {
      const n = Number(w.dataset.week);
      state.week = n ? addDays(state.week, n) : weekStart(todayISO());
      state.day = n ? addDays(state.day, n) : todayISO();
      draw(`[data-week="${n}"]`);
    }
    const d = e.target.closest('[data-day]');
    if (d) { state.day = d.dataset.day; draw(`[data-day="${state.day}"]`); }
  });
  await draw();
}
