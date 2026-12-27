/* Overview page. */
import { html, plural } from './utils.js';
import { load, attendance } from './store.js';
import { summarize, groupBy, band, formatPercent, recovery } from './calc.js';
import { todayISO, weekStart, monthKey, fmtDayMonth, fmtMonth, fmtTime, fmtLong } from './calendar.js';
import { icon, set, empty, badge, bandBadge, statusBadge, progress } from './ui.js';
import { attendanceChart } from './charts.js';

export const greeting = hour => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
export const DATASET = {
  approved: { label: 'Approved', tone: 'good', icon: 'shield-check', text: 'Your facial dataset is approved for attendance.' },
  pending: { label: 'Pending', tone: 'warn', icon: 'clock', text: 'Your photographs are waiting to be reviewed.' },
  under_review: { label: 'Under review', tone: 'warn', icon: 'clock', text: 'Your photographs are awaiting review.' },
  needs_action: { label: 'Needs action', tone: 'low', icon: 'alert-circle', text: 'Some photographs must be retaken.' },
  not_submitted: { label: 'Not submitted', tone: 'none', icon: 'camera-off', text: 'You have not completed face registration.' }
};

export function trends(sessions, leavePolicy) {
  const counted = sessions.filter(s => ['present', 'absent', 'leave'].includes(s.shown)).sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [...groupBy(counted, s => weekStart(s.date)).keys()];
  const cumulative = weeks.map(w => ({ week: w, percent: summarize(counted.filter(s => weekStart(s.date) <= w), leavePolicy).percent }));
  const months = [...groupBy(counted, s => monthKey(s.date))].map(([month, list]) => ({ month, percent: summarize(list, leavePolicy).percent }));
  return { cumulative, months };
}

export async function overview({ el, alive }) {
  const me = await load('me');
  const data = await attendance().catch(e => { if (e.kind !== 'nobackend') throw e; return null; });
  if (!alive()) return;
  const hello = html`<div class="page-head"><div><h1>${greeting(new Date().getHours())}, ${me.firstName}</h1><p class="muted">Here’s your attendance at a glance.</p></div></div>`;
  const overallCard = (percent, policy, note) => html`<section class="card overall">
    <header class="card-head"><h2>Overall attendance</h2></header>
    ${progress(percent, policy, 'Overall attendance')}<p class="muted small">${note}</p></section>`;
  if (!data) return set(el, html`${hello}
    <div class="grid dash">
      <section class="card span-2"><header class="card-head"><h2>Monthly attendance</h2></header>
        ${empty('database', 'No attendance data yet', 'The attendance backend is not connected.')}</section>
      ${overallCard(null, undefined, 'No attendance data yet')}
    </div>`);
  const { subjects, sessions, policy } = data;
  const t = policy.threshold;
  const total = summarize(sessions, policy.leavePolicy);
  const bySubject = groupBy(sessions, s => s.subjectId);
  const rows = subjects.map(sub => ({ sub, ...summarize(bySubject.get(sub.id) || [], policy.leavePolicy) }));
  const below = rows.filter(r => band(r.percent, t) === 'low');
  const attention = rows.filter(r => ['low', 'warn'].includes(band(r.percent, t, policy.warningMargin))).sort((a, b) => a.percent - b.percent);
  const today = todayISO();
  const now = new Date().toTimeString().slice(0, 5);
  const todays = sessions.filter(s => s.date === today).sort((a, b) => a.start.localeCompare(b.start));
  const next = sessions.filter(s => s.shown === 'scheduled' && (s.date > today || (s.date === today && s.end > now)))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
  const name = id => subjects.find(s => s.id === id)?.name || id;
  const holiday = data.holidays.find(h => h.date === today);
  const { months } = trends(sessions, policy.leavePolicy);
  const count = st => todays.filter(s => s.shown === st).length;

  const stat = (ic, label, value, note, tone = '') => html`<div class="stat ${tone}"><span class="stat-label">${icon(ic)}${label}</span><strong>${value}</strong><small>${note}</small></div>`;

  set(el, html`
    ${hello}

    <section class="stats" aria-label="Academic summary">
      ${stat('percent', 'Overall attendance', formatPercent(total.percent), total.percent === null ? 'No attendance recorded yet' : `Requirement ${t}%`, `tone-${band(total.percent, t, policy.warningMargin)}`)}
      ${stat('calendar-check', 'Conducted', total.conducted || '—', total.pending ? `${total.pending} more pending` : 'Finalised sessions')}
      ${stat('user-check', 'Attended', total.conducted ? total.attended : '—', 'Marked present')}
      ${stat('user-x', 'Missed', total.conducted ? total.missed : '—', total.leave ? `${total.leave} more on approved leave` : 'Marked absent')}
      ${stat('triangle-alert', 'Below requirement', total.conducted ? below.length : '—', `of ${plural(subjects.length, 'subject')}`, below.length ? 'tone-low' : '')}
    </section>

    <div class="grid dash">
      <section class="card span-2">
        <header class="card-head"><h2>Monthly attendance</h2><span class="muted small">Sessions within each month</span></header>
        ${months.length ? html`<div class="chart short"><canvas id="months" role="img" aria-label="${months.map(m => `${fmtMonth(m.month)} ${formatPercent(m.percent)}`).join(', ')}"></canvas></div>` : empty('bar-chart-3', 'No monthly data', 'Nothing has been finalised yet.')}
      </section>

      ${overallCard(total.percent, policy, total.conducted ? `${total.attended} of ${total.conducted} sessions attended` : 'No attendance recorded yet')}

      <section class="card">
        <header class="card-head"><h2>Today</h2><span class="muted small">${fmtLong(today)}</span></header>
        ${holiday ? html`<p class="notice">${icon('party-popper')}Holiday: ${holiday.name}</p>` : ''}
        ${todays.length ? html`<p class="small muted">${count('present')} present · ${count('absent')} absent · ${count('pending')} pending · ${count('scheduled')} upcoming</p>
          <ul class="list">${todays.map(s => html`<li><div><strong>${name(s.subjectId)}</strong><span class="muted small">${fmtTime(s.start)} · ${s.room}</span></div>${statusBadge(s.shown)}</li>`)}</ul>`
          : !holiday ? empty('coffee', 'No sessions today', 'Nothing is scheduled for your batch.') : ''}
      </section>

      <section class="card span-2">
        <header class="card-head"><h2>Next lecture</h2></header>
        ${next ? html`<div class="next"><span class="badge badge-info">${next.date === today ? 'Today' : fmtDayMonth(next.date)} · ${fmtTime(next.start)}</span>
          <h3>${name(next.subjectId)}</h3><p class="muted">${next.type} · ${next.room} · ${next.faculty}</p></div>`
          : empty('calendar-off', 'Nothing upcoming', 'No further sessions have been published.')}
      </section>

      <section class="card full">
        <header class="card-head"><h2>Subjects requiring attention</h2></header>
        ${attention.length ? html`<ul class="list">${attention.map(r => { const rec = recovery(r.attended, r.conducted, t); return html`<li>
            <div><a class="strong" href="#/attendance?subject=${r.sub.id}">${r.sub.name}</a>
            <span class="muted small">${r.attended}/${r.conducted} attended · ${rec.state === 'below' ? `attend the next ${plural(rec.required, 'session')} to reach ${t}%` : rec.state === 'meets' ? `can miss ${plural(rec.canMiss, 'session')}` : 'requirement cannot be reached'}</span></div>
            <div class="right"><strong>${formatPercent(r.percent)}</strong>${bandBadge(band(r.percent, t, policy.warningMargin))}</div></li>`; })}</ul>`
          : total.conducted ? empty('check-circle-2', 'All subjects on track', `Every subject is comfortably above ${t}%.`) : empty('clipboard-list', 'No attendance recorded', 'Subjects appear here once attendance is finalised.')}
      </section>

    </div>`);

  if (months.length) attendanceChart(el.querySelector('#months'), { type: 'bar', labels: months.map(m => fmtMonth(m.month).replace(/ \d+/, '')), values: months.map(m => m.percent), threshold: t, label: 'Month' });
}
