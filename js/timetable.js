/* Weekly timetable laid out like the printed one: days down the side, periods across. */
import { html, $ } from './utils.js';
import { api } from './api.js';
import { load } from './store.js';
import { PERIODS } from './periods.js';
import { todayISO, weekStart, addDays, fmtDayMonth, fmtWeekday } from './calendar.js';
import { icon, set, empty, pageHead, badge, skeleton } from './ui.js';

const state = { week: null };

export async function timetablePage({ el, alive }) {
  const catalog = await load('subjects');
  if (!alive()) return;
  const subject = id => catalog.items.find(s => s.id === id) || { name: id, code: '' };
  state.week ||= weekStart(todayISO());
  let token = 0;

  async function draw(focus) {
    const mine = ++token;
    const from = state.week, to = addDays(from, 6), today = todayISO(), now = new Date().toTimeString().slice(0, 5);
    if (!$('.tt', el)) set(el, skeleton());
    let res;
    try { res = await api.timetable(from, to); }
    catch (e) { if (mine === token && alive()) set(el, empty('wifi-off', 'Timetable unavailable', e.message, html`<button class="btn" id="tt-retry">Retry</button>`)), $('#tt-retry', el).onclick = () => draw(); return; }
    if (mine !== token || !alive()) return;
    const holidays = new Map((res.holidays || []).map(h => [h.date, h.name]));
    const all = [...res.items].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const next = all.find(s => !['cancelled', 'rescheduled'].includes(s.status) && (s.date > today || (s.date === today && s.end > now)));
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d, i) => i < 5 || all.some(s => s.date === d) || holidays.has(d));
    const activities = res.activities || {};
    const isBreak = p => p[2] !== undefined;
    const slot = s => {
      const sub = subject(s.subjectId);
      const off = ['cancelled', 'rescheduled'].includes(s.status);
      return html`<div class="lesson ${off ? 'off' : ''} ${s === next ? 'next-lesson' : ''}" title="${sub.name}">
        <strong>${sub.shortName || sub.name}</strong>${s.faculty ? html`<span>(${s.faculty})</span>` : ''}<span>${s.room}</span>
        ${s.status === 'cancelled' ? badge('low', 'Cancelled') : ''}${s.status === 'rescheduled' ? badge('warn', 'Moved') : ''}
        ${s.change === 'additional' ? badge('info', 'Extra') : ''}</div>`;
    };
    const row = (d, index) => {
      const list = all.filter(s => s.date === d);
      const holiday = holidays.get(d);
      const extras = holiday ? [] : (activities[new Date(`${d}T00:00`).getDay()] || []).map(([title, start, end]) => ({ title, start, end }));
      const items = [...list, ...extras];
      const out = [];
      let named = false;
      for (let i = 0; i < PERIODS.length;) {
        const p = PERIODS[i];
        if (isBreak(p)) {
          if (index === 0) out.push(html`<td class="tt-break" rowspan="${days.length}"><span>${p[2]}</span></td>`);
          i++;
          continue;
        }
        if (holiday && !list.length) { // one holiday cell for each stretch between breaks
          let span = 1;
          while (PERIODS[i + span] && !isBreak(PERIODS[i + span])) span++;
          out.push(html`<td class="tt-empty" colspan="${span}">${named ? '' : holiday}</td>`);
          named = true; i += span;
          continue;
        }
        const here = items.filter(s => s.start >= p[0] && s.start < p[1]);
        let span = 1;
        while (PERIODS[i + span] && !isBreak(PERIODS[i + span]) && here.some(s => s.end > PERIODS[i + span][0])) span++;
        out.push(html`<td colspan="${span}">${here.map(s => s.title ? html`<div class="lesson"><strong>${s.title}</strong></div>` : slot(s))}</td>`);
        i += span;
      }
      return out;
    };

    set(el, html`
      ${pageHead('My Timetable', `Week of ${fmtDayMonth(from)} – ${fmtDayMonth(to)}`, html`
        <button class="icon-btn bordered" data-week="-7" aria-label="Previous week">${icon('chevron-left')}</button>
        <button class="btn" data-week="0">This week</button>
        <button class="icon-btn bordered" data-week="7" aria-label="Next week">${icon('chevron-right')}</button>`)}
      ${!all.length ? empty('calendar-off', 'No timetable published', 'There is no schedule available for this week.') : html`
      <div class="tt-wrap" tabindex="0" role="region" aria-label="Weekly timetable"><table class="tt">
        <colgroup><col class="c-day">${PERIODS.map(p => html`<col class="${p[2] === '' ? 'c-gap' : isBreak(p) ? 'c-break' : ''}">`)}</colgroup>
        <thead><tr><th scope="col">Day / Time</th>${PERIODS.map(p => html`<th scope="col" class="${isBreak(p) ? 'narrow' : ''}">${p[2] === '' ? '' : html`${p[0]} to ${p[1]}`}</th>`)}</tr></thead>
        <tbody>${days.map((d, i) => html`<tr class="${d === today ? 'is-today' : ''}">
          <th scope="row" class="tt-day"><strong>${fmtWeekday(d)}</strong><span>${fmtDayMonth(d)}</span></th>${row(d, i)}</tr>`)}</tbody></table></div>`}`);
    if (focus) $(focus, el)?.focus();
  }

  el.addEventListener('click', e => {
    const w = e.target.closest('[data-week]');
    if (w) {
      const n = Number(w.dataset.week);
      state.week = n ? addDays(state.week, n) : weekStart(todayISO());
      draw(`[data-week="${n}"]`);
    }
  });
  await draw();
}
