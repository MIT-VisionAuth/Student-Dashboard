/* My Attendance: cumulative cards, subject detail panel, monthly matrix. */
import { html, $, $$, plural } from './utils.js';
import { attendance, invalidate } from './store.js';
import { summarize, groupBy, band, formatPercent, recovery, project } from './calc.js';
import { todayISO, monthKey, addMonths, clampMonth, monthDates, isWeekend, fmtWeekday, fmtLong, fmtDate, fmtMonth, fmtTime, fromISO } from './calendar.js';
import { icon, set, empty, dialog, pageHead, progress, bandBadge, statusBadge, badge, STATUS, BAND, paintIcons } from './ui.js';
import { attendanceChart, destroyCharts } from './charts.js';
import { openRequestForm, OPEN_STATES } from './requests.js';

const state = { view: 'cumulative', q: '', type: 'all', status: 'all', sort: 'lowest', month: null, hidden: new Set(), layout: null };
const COLORS = 9;

function rowsFor(data) {
  const by = groupBy(data.sessions, s => s.subjectId);
  return data.subjects.map((sub, i) => {
    const list = by.get(sub.id) || [];
    const sum = summarize(list, data.policy.leavePolicy);
    return { sub, list, color: i % COLORS, ...sum, band: band(sum.percent, data.policy.threshold, data.policy.warningMargin) };
  });
}

export async function attendancePage({ el, params, alive }) {
  invalidate('sessions');               // always refresh when the view is opened
  const data = await attendance();
  if (!alive()) return;
  if (params.get('view')) state.view = params.get('view') === 'monthly' ? 'monthly' : 'cumulative';
  const rows = rowsFor(data);
  set(el, html`
    ${pageHead('My Attendance', 'Finalised academic attendance records', html`<a class="btn" href="#/reports">${icon('file-down')}Reports</a>`)}
    <div class="segmented" role="tablist" aria-label="Attendance view">
      ${[['cumulative', 'Cumulative'], ['monthly', 'Subject-wise (Monthly)']].map(([v, l]) => html`<button role="tab" id="tab-${v}" aria-controls="att-view" data-view="${v}" aria-selected="${String(state.view === v)}" tabindex="${state.view === v ? 0 : -1}">${l}</button>`)}
    </div>
    <div id="att-view" role="tabpanel"></div>`);
  const view = $('#att-view', el);
  const draw = () => {
    view.setAttribute('aria-labelledby', `tab-${state.view}`);
    if (!data.subjects.length) return set(view, empty('book-x', 'No enrolled subjects', 'Subject allocation has not been published for you. Contact your department if this looks wrong.'));
    (state.view === 'monthly' ? monthly : cumulative)(view, data, rows);
  };
  const tabs = $$('[role=tab]', el);
  const select = v => {
    state.view = v;
    tabs.forEach(t => { const on = t.dataset.view === v; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    history.replaceState(null, '', `#/attendance?view=${v}`);
    draw();
  };
  tabs.forEach(t => {
    t.addEventListener('click', () => select(t.dataset.view));
    t.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const other = tabs.find(x => x !== t); other.focus(); select(other.dataset.view);
    });
  });
  draw();
  const wanted = params.get('subject');
  const row = wanted && rows.find(r => r.sub.id === wanted);
  if (row) openSubject(row, data);
}

/* ---------- Cumulative ---------- */
function cumulative(view, data, rows) {
  const opt = (v, l, cur) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  set(view, html`
    <div class="toolbar">
      <label class="search">${icon('search')}<span class="sr-only">Search subjects</span><input type="search" id="q" placeholder="Search name, code or faculty" value="${state.q}"></label>
      <label><span class="sr-only">Course type</span><select id="type">${[['all', 'All types'], ...[...new Set(data.subjects.map(s => s.type))].map(t => [t, t])].map(([v, l]) => opt(v, l, state.type))}</select></label>
      <label><span class="sr-only">Attendance status</span><select id="status">${[['all', 'All statuses'], ...Object.entries(BAND).map(([k, b]) => [k, b.label])].map(([v, l]) => opt(v, l, state.status))}</select></label>
      <label><span class="sr-only">Sort</span><select id="sort">${[['lowest', 'Lowest attendance first'], ['highest', 'Highest attendance first'], ['name', 'Subject name A–Z']].map(([v, l]) => opt(v, l, state.sort))}</select></label>
    </div>
    <p class="muted small" id="count" role="status"></p>
    <div class="grid courses" id="courses"></div>`);

  const list = () => {
    const q = state.q.trim().toLowerCase();
    const shown = rows.filter(r => (state.type === 'all' || r.sub.type === state.type) && (state.status === 'all' || r.band === state.status)
      && (!q || `${r.sub.name} ${r.sub.code} ${r.sub.faculty.join(' ')}`.toLowerCase().includes(q)))
      .sort((a, b) => state.sort === 'name' ? a.sub.name.localeCompare(b.sub.name)
        : state.sort === 'highest' ? (b.percent ?? -1) - (a.percent ?? -1) : (a.percent ?? 101) - (b.percent ?? 101));
    $('#count', view).textContent = `${shown.length} of ${plural(rows.length, 'subject')}`;
    set($('#courses', view), shown.length ? html`${shown.map(r => html`
      <article class="course c${r.color}" data-id="${r.sub.id}">
        <header><div><span class="code">${r.sub.code} · ${r.sub.type}</span><h3>${r.sub.name}</h3><p class="muted small">${r.sub.faculty.join(', ')}</p></div></header>
        <div class="course-pct"><strong>${formatPercent(r.percent)}</strong>${bandBadge(r.band)}</div>
        ${progress(r.percent, data.policy, r.sub.name)}
        <dl class="counts"><div><dt>Conducted</dt><dd>${r.conducted}</dd></div><div><dt>Attended</dt><dd>${r.attended}</dd></div><div><dt>Missed</dt><dd>${r.missed}</dd></div></dl>
        <button class="btn btn-block" data-open="${r.sub.id}">View Details<span class="sr-only"> for ${r.sub.name}</span></button>
      </article>`)}` : empty('search-x', 'No matching subjects', 'Try a different search or filter.', html`<button class="btn" data-reset>Clear filters</button>`));
  };
  $('#q', view).addEventListener('input', e => { state.q = e.target.value; list(); });
  ['type', 'status', 'sort'].forEach(k => $(`#${k}`, view).addEventListener('change', e => { state[k] = e.target.value; list(); }));
  $('#courses', view).addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) { Object.assign(state, { q: '', type: 'all', status: 'all' }); cumulative(view, data, rows); return; }
    const card = e.target.closest('.course');
    if (card) openSubject(rows.find(r => r.sub.id === card.dataset.id), data);
  });
  list();
}

/* ---------- Subject detail panel ---------- */
function openSubject(row, data) {
  const { sub, list } = row;
  const t = data.policy.threshold, lp = data.policy.leavePolicy;
  const past = list.filter(s => s.shown !== 'scheduled').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const months = [...groupBy([...past].reverse(), s => monthKey(s.date))].map(([m, l]) => ({ m, ...summarize(l, lp) }));
  const rec = recovery(row.attended, row.conducted, t);
  const recText = {
    nodata: 'No sessions have been finalised yet, so there is nothing to calculate.',
    meets: rec.canMiss === Infinity ? 'There is no minimum requirement.' : `You can miss ${plural(rec.canMiss, 'more session')} and stay at or above ${t}%.`,
    below: `Attend the next ${plural(rec.required, 'session')} in a row to reach ${t}%.`,
    impossible: `A ${t}% target can no longer be reached because sessions have already been missed.`
  }[rec.state];
  let shownCount = 12;

  const sessionRows = () => html`${past.slice(0, shownCount).map(s => html`<li><button class="row-btn" data-session="${s.id}">
    <span><strong>${fmtDate(s.date)}</strong><span class="muted small">${fmtTime(s.start)} · ${s.type}</span></span>${statusBadge(s.shown)}</button></li>`)}`;

  const d = dialog({
    side: true, title: sub.name,
    body: html`
      <p class="muted">${sub.code} · ${sub.type}<br>Faculty: ${sub.faculty.join(', ')}</p>
      <div class="course-pct"><strong>${formatPercent(row.percent)}</strong>${bandBadge(row.band)}</div>
      ${progress(row.percent, data.policy, sub.name)}
      <dl class="counts"><div><dt>Conducted</dt><dd>${row.conducted}</dd></div><div><dt>Present</dt><dd>${row.attended}</dd></div><div><dt>Absent</dt><dd>${row.missed}</dd></div><div><dt>Pending</dt><dd>${row.pending}</dd></div></dl>

      <section class="box"><h3>${icon('calculator')}Attendance recovery calculator</h3>
        <p><strong>${recText}</strong></p>
        ${row.conducted ? html`<div class="calc">
          <label>Required %<input type="number" id="c-t" min="0" max="100" value="${t}"></label>
          <label>Future sessions<input type="number" id="c-n" min="0" max="200" value="10"></label>
          <label>Of those, I attend<input type="number" id="c-a" min="0" max="200" value="10"></label></div>
          <p id="c-out" role="status"></p>` : ''}
        <p class="muted small">An estimate that assumes these future sessions are actually conducted. It does not change any record. Changing “Required %” here affects only this calculation.</p>
      </section>

      <h3>Attendance trend</h3>
      ${months.length ? html`<div class="chart short"><canvas id="sub-chart" role="img" aria-label="${months.map(m => `${fmtMonth(m.m)} ${formatPercent(m.percent)}`).join(', ')}"></canvas></div>
        <table class="table"><caption class="sr-only">Monthly breakdown</caption><thead><tr><th>Month</th><th>Present</th><th>Absent</th><th>%</th></tr></thead>
        <tbody>${months.map(m => html`<tr><td>${fmtMonth(m.m)}</td><td>${m.attended}</td><td>${m.missed}</td><td>${formatPercent(m.percent)}</td></tr>`)}</tbody></table>`
        : html`<p class="muted">No history yet.</p>`}

      <h3>Session history</h3>
      <ul class="list" id="hist">${sessionRows()}</ul>
      ${past.length > shownCount ? html`<button class="btn btn-block" id="more">Show more</button>` : ''}`,
    footer: html`<button class="btn" data-discrepancy>${icon('flag')}Report Discrepancy</button>`,
    onClose: () => destroyCharts(d.el)
  });

  if (months.length) attendanceChart($('#sub-chart', d.el), { type: 'bar', labels: months.map(m => fmtMonth(m.m).replace(/ \d+/, '')), values: months.map(m => m.percent), threshold: t });

  const calc = () => {
    const num = (id, max) => Math.min(max, Math.max(0, Number($(id, d.el).value) || 0));
    const target = num('#c-t', 100), n = Math.floor(num('#c-n', 200)), a = Math.min(n, Math.floor(num('#c-a', 200)));
    if ($('#c-a', d.el).value !== '' && Number($('#c-a', d.el).value) > n) $('#c-a', d.el).value = n;
    const p = project(row.attended, row.conducted, n, a), r = recovery(row.attended, row.conducted, target);
    const need = r.state === 'impossible' ? `${target}% cannot be reached.` : r.state === 'below' ? `To reach ${target}%: ${plural(r.required, 'consecutive session')}.` : r.canMiss === Infinity ? '' : `At ${target}% you can miss ${r.canMiss}.`;
    set($('#c-out', d.el), html`Projected: <strong>${formatPercent(p)}</strong> (${row.attended + a}/${row.conducted + n}). ${need}`);
  };
  if (row.conducted) { $$('.calc input', d.el).forEach(i => i.addEventListener('input', calc)); calc(); }

  d.el.addEventListener('click', e => {
    const s = e.target.closest('[data-session]');
    if (s) return openSessions([list.find(x => x.id === s.dataset.session)], data);
    if (e.target.closest('#more')) {
      shownCount += 20; set($('#hist', d.el), sessionRows());
      if (shownCount >= past.length) $('#more', d.el).remove();
    }
    if (e.target.closest('[data-discrepancy]')) { d.close(); openRequestForm(data, { subjectId: sub.id }); }
  });
}

/* ---------- Session details ---------- */
export async function openSessions(sessions, data) {
  const { load } = await import('./store.js');
  const requests = (await load('requests').catch(() => ({ items: [] }))).items;
  const sub = data.subjects.find(s => s.id === sessions[0].subjectId);
  const d = dialog({
    title: `${sub.name} · ${fmtDate(sessions[0].date)}`,
    body: html`${sessions.map((s, i) => {
      const open = requests.find(r => r.sessionId === s.id && OPEN_STATES.includes(r.status));
      return html`<section class="box">
        ${sessions.length > 1 ? html`<h3>Session ${i + 1} of ${sessions.length}</h3>` : ''}
        <dl class="details">
          <div><dt>Date</dt><dd>${fmtLong(s.date)}</dd></div><div><dt>Subject</dt><dd>${sub.name}</dd></div>
          <div><dt>Session type</dt><dd>${s.type}</dd></div><div><dt>Scheduled time</dt><dd>${fmtTime(s.start)} – ${fmtTime(s.end)} · ${s.room}</dd></div>
          <div><dt>Faculty</dt><dd>${s.faculty}</dd></div><div><dt>Status</dt><dd>${statusBadge(s.shown)}</dd></div>
          <div><dt>Marking source</dt><dd>${s.source || 'Not available'}</dd></div>
          <div><dt>Record</dt><dd>${s.shown === 'scheduled' ? 'Not yet held' : s.finalized ? 'Finalised' : 'Not finalised'}</dd></div>
          ${s.note ? html`<div><dt>Note</dt><dd>${s.note}</dd></div>` : ''}
        </dl>
        ${open ? html`<p class="notice">${icon('clock')}Request ${open.id} is already open for this session.</p>`
          : ['present', 'absent', 'leave'].includes(s.shown) ? html`<button class="btn" data-report="${s.id}">${icon('flag')}Report Discrepancy</button>`
          : html`<p class="muted small">Corrections can be requested once a mark is finalised.</p>`}
      </section>`; })}`
  });
  d.el.addEventListener('click', e => {
    const b = e.target.closest('[data-report]');
    if (b) { d.close(); document.querySelectorAll('dialog.panel').forEach(p => p.close()); openRequestForm(data, { subjectId: sub.id, sessionId: b.dataset.report }); }
  });
}

/* ---------- Monthly matrix ---------- */
function monthly(view, data, rows) {
  const today = todayISO();
  const term = data.terms[0];
  const dates = data.sessions.map(s => s.date).sort();
  const min = monthKey(data.terms.map(t => t.start).sort()[0] || dates[0] || today);
  const max = monthKey(data.terms.map(t => t.end).sort().at(-1) || dates.at(-1) || today);
  state.month = clampMonth(state.month || monthKey(today), min, max);
  state.layout ||= matchMedia('(max-width: 640px)').matches ? 'list' : 'grid';
  const month = state.month;
  const days = monthDates(month);
  const holidays = new Map(data.holidays.map(h => [h.date, h.name]));
  const inMonth = data.sessions.filter(s => monthKey(s.date) === month);
  const shownRows = rows.filter(r => !state.hidden.has(r.sub.id));
  const visible = new Set(shownRows.map(r => r.sub.id));
  const monthSum = summarize(inMonth.filter(s => visible.has(s.subjectId)), data.policy.leavePolicy);
  const cellMap = groupBy(inMonth, s => `${s.subjectId}|${s.date}`);
  const termText = data.terms.find(t => monthKey(t.start) <= month && monthKey(t.end) >= month)?.label || term?.label || '';
  const dayClass = d => `${isWeekend(d) ? ' weekend' : ''}${holidays.has(d) ? ' holiday' : ''}${d === today ? ' today' : ''}`;
  const describe = s => `${fmtTime(s.start)} ${STATUS[s.shown].label}`;

  const grid = () => html`
    <div class="matrix-wrap" tabindex="-1"><table class="matrix">
      <caption class="sr-only">Attendance for ${fmtMonth(month)}. Use arrow keys to move between sessions.</caption>
      <thead><tr><th scope="col" class="subj">Subject</th>
        ${days.map(d => html`<th scope="col" class="day${dayClass(d)}" data-date="${d}" title="${holidays.get(d) || fmtLong(d)}"><span>${fmtWeekday(d).slice(0, 2)}</span><b>${fromISO(d).getDate()}</b>${holidays.has(d) ? html`<em aria-label="Holiday">H</em>` : ''}</th>`)}
        <th scope="col" class="total">Month</th></tr></thead>
      <tbody>${shownRows.map(r => {
        const sum = summarize(inMonth.filter(s => s.subjectId === r.sub.id), data.policy.leavePolicy);
        return html`<tr class="c${r.color}"><th scope="row" class="subj"><span>${r.sub.shortName || r.sub.name}</span><small>${r.sub.code}</small></th>
          ${days.map(d => {
            const list = (cellMap.get(`${r.sub.id}|${d}`) || []).sort((a, b) => a.start.localeCompare(b.start));
            if (!list.length) return html`<td class="${dayClass(d)}"></td>`;
            const label = `${r.sub.name}, ${fmtDate(d)}: ${list.map(describe).join('; ')}`;
            return html`<td class="${dayClass(d)}"><button class="cell" tabindex="-1" data-key="${r.sub.id}|${d}" data-tip="${label}" aria-label="${label}">${list.map(s => html`<span class="mark m-${s.shown}">${STATUS[s.shown].mark}</span>`)}</button></td>`;
          })}
          <td class="total"><strong>${formatPercent(sum.percent)}</strong><small>${sum.attended}/${sum.conducted}</small></td></tr>`; })}
      </tbody>
      <tfoot><tr><th scope="row" class="subj">Present / held</th>
        ${days.map(d => { const s = summarize(inMonth.filter(x => x.date === d && visible.has(x.subjectId)), data.policy.leavePolicy); return html`<td class="${dayClass(d)}">${s.conducted ? `${s.attended}/${s.conducted}` : ''}</td>`; })}
        <td class="total"><strong>${formatPercent(monthSum.percent)}</strong><small>${monthSum.attended}/${monthSum.conducted}</small></td></tr></tfoot>
    </table></div>`;

  const dayList = () => {
    const groups = [...groupBy(inMonth.filter(s => visible.has(s.subjectId) && s.shown !== 'scheduled').sort((a, b) => (b.date + a.start).localeCompare(a.date + b.start)), s => s.date)];
    for (const [d] of holidays) if (monthKey(d) === month && !groups.some(g => g[0] === d)) groups.push([d, []]);
    groups.sort((a, b) => b[0].localeCompare(a[0]));
    return groups.length ? html`${groups.map(([d, list]) => html`<section class="day-group"><h3>${fmtLong(d)}${holidays.has(d) ? html` ${badge('info', holidays.get(d))}` : ''}</h3>
      <ul class="list">${list.map(s => { const sub = data.subjects.find(x => x.id === s.subjectId); return html`<li><button class="row-btn" data-key="${s.subjectId}|${s.date}"><span><strong>${sub.name}</strong><span class="muted small">${fmtTime(s.start)} · ${s.type}</span></span>${statusBadge(s.shown)}</button></li>`; })}</ul></section>`)}`
      : empty('calendar-x', 'No records this month', 'No sessions have been held for the selected subjects.');
  };

  set(view, html`
    <div class="toolbar">
      <div class="month-nav">
        <button class="icon-btn bordered" data-step="-1" aria-label="Previous month" ${month <= min ? 'disabled' : ''}>${icon('chevron-left')}</button>
        <div class="month-pick"><button class="btn" data-picker aria-haspopup="true" aria-expanded="false">${fmtMonth(month)}${icon('chevron-down')}</button><div class="popover month-popover" hidden></div></div>
        <button class="icon-btn bordered" data-step="1" aria-label="Next month" ${month >= max ? 'disabled' : ''}>${icon('chevron-right')}</button>
        <button class="btn" data-current>Current month</button>
      </div>
      <div class="toolbar-end">
        <details class="filter"><summary class="btn">${icon('filter')}Subjects (${shownRows.length}/${rows.length})</summary>
          <div class="popover">${rows.map(r => html`<label class="check"><input type="checkbox" value="${r.sub.id}" ${state.hidden.has(r.sub.id) ? '' : 'checked'}>${r.sub.name}</label>`)}</div></details>
        <div class="segmented small" role="group" aria-label="Layout">
          <button data-layout="grid" aria-pressed="${String(state.layout === 'grid')}">Grid</button><button data-layout="list" aria-pressed="${String(state.layout === 'list')}">Daily list</button></div>
      </div>
    </div>
    <p class="muted small">${termText} · Month total: <strong>${formatPercent(monthSum.percent)}</strong> (${monthSum.attended} of ${monthSum.conducted} held sessions)${monthSum.pending ? ` · ${monthSum.pending} pending` : ''}</p>
    <ul class="legend" aria-label="Legend">
      ${[['present', 'Present'], ['absent', 'Absent'], ['cancelled', 'Cancelled / rescheduled'], ['pending', 'Pending'], ['scheduled', 'Upcoming'], ['leave', 'Leave']].map(([k, l]) => html`<li><span class="mark m-${k}">${STATUS[k].mark}</span>${l}</li>`)}
      <li><span class="mark m-holiday">H</span>Holiday</li>
    </ul>
    ${!shownRows.length ? empty('filter-x', 'No subjects selected', 'Choose at least one subject in the filter.') : state.layout === 'grid' ? grid() : dayList()}
    <div class="tooltip" id="tip" hidden></div>`);

  const redraw = focus => { monthly(view, data, rows); if (focus) $(focus, view)?.focus(); };
  view.onclick = e => {
    const step = e.target.closest('[data-step]');
    if (step) { state.month = addMonths(month, Number(step.dataset.step)); return redraw(`[data-step="${step.dataset.step}"]:not([disabled])`); }
    if (e.target.closest('[data-current]')) { state.month = monthKey(today); return redraw('[data-current]'); }
    const layout = e.target.closest('[data-layout]');
    if (layout) { state.layout = layout.dataset.layout; return redraw(`[data-layout="${state.layout}"]`); }
    const pick = e.target.closest('[data-pick]');
    if (pick) { state.month = pick.dataset.pick; return redraw('[data-picker]'); }
    const picker = e.target.closest('[data-picker]');
    const pop = $('.month-popover', view);
    if (picker) { pop.hidden = !pop.hidden; picker.setAttribute('aria-expanded', !pop.hidden); if (!pop.hidden) drawPicker(pop, Number(month.slice(0, 4))); return; }
    const year = e.target.closest('[data-year]');
    if (year) return drawPicker(pop, Number(year.dataset.year));
    if (!e.target.closest('.month-popover')) pop.hidden = true;
    const cell = e.target.closest('[data-key]');
    if (cell) openSessions(cellMap.get(cell.dataset.key).slice().sort((a, b) => a.start.localeCompare(b.start)), data);
  };
  function drawPicker(pop, year) {
    set(pop, html`<div class="pop-head"><button class="icon-btn" data-year="${year - 1}" aria-label="Previous year" ${`${year - 1}-12` < min ? 'disabled' : ''}>${icon('chevron-left')}</button><strong>${year}</strong>
      <button class="icon-btn" data-year="${year + 1}" aria-label="Next year" ${`${year + 1}-01` > max ? 'disabled' : ''}>${icon('chevron-right')}</button></div>
      <div class="months">${Array.from({ length: 12 }, (_, i) => { const k = `${year}-${String(i + 1).padStart(2, '0')}`; return html`<button data-pick="${k}" ${k < min || k > max ? 'disabled' : ''} aria-current="${String(k === month)}">${fmtMonth(k).slice(0, 3)}</button>`; })}</div>`);
  }
  view.onkeydown = e => {
    if (e.key === 'Escape') { $$('.popover', view).forEach(p => { if (p.classList.contains('month-popover')) p.hidden = true; }); $('.filter', view)?.removeAttribute('open'); return; }
    const cell = e.target.closest('.cell');
    const delta = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!cell || !delta) return;
    e.preventDefault();
    const trs = $$('tbody tr', view), tr = cell.closest('tr');
    let r = trs.indexOf(tr), c = [...tr.children].indexOf(cell.closest('td'));
    for (;;) {
      r += delta[0]; c += delta[1];
      const td = trs[r]?.children[c];
      if (!td) return;
      const next = $('.cell', td);
      if (next) { cell.tabIndex = -1; next.tabIndex = 0; next.focus(); return; }
    }
  };
  view.onchange = e => {
    if (e.target.type !== 'checkbox') return;
    e.target.checked ? state.hidden.delete(e.target.value) : state.hidden.add(e.target.value);
    redraw(); const f = $('.filter', view); f.open = true; $(`input[value="${e.target.value}"]`, f).focus();
  };

  const tip = $('#tip', view);
  const showTip = e => {
    const c = e.target.closest?.('[data-tip]');
    if (!c) { tip.hidden = true; return; }
    tip.textContent = c.dataset.tip; tip.hidden = false;
    const r = c.getBoundingClientRect();
    tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2))}px`;
    tip.style.top = `${r.top - tip.offsetHeight - 8}px`;
  };
  view.onmouseover = showTip; view.onfocusin = showTip; view.onfocusout = () => { tip.hidden = true; };

  const wrap = $('.matrix-wrap', view);
  if (wrap) {
    const cells = $$('.cell', wrap);
    const first = cells.find(c => c.dataset.key.endsWith(today)) || cells[0];
    if (first) first.tabIndex = 0;
    const th = $(`th[data-date="${today}"]`, wrap);
    if (th) wrap.scrollLeft = Math.max(0, th.offsetLeft - wrap.clientWidth / 2);
    wrap.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  }
  paintIcons();
}
