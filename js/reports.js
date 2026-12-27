/* Student-generated attendance reports: print, CSV and PDF. */
import { html, $, csvCell, download } from './utils.js';
import { load, attendance } from './store.js';
import { summarize, formatPercent } from './calc.js';
import { todayISO, monthKey, fmtMonth, fmtDate, fmtStamp, monthDates, fmtTime } from './calendar.js';
import { icon, set, pageHead, toast, empty, STATUS } from './ui.js';

const MARK = window.VISIONAUTH_CONFIG.demoMode ? 'DEMO DATA, NOT A REAL RECORD. ' : '';
/* Every printed or downloaded copy carries the VisionAuth name and the date and time it was taken. */
const watermarkText = () => `VisionAuth | ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'medium' }).replace(/\s+/g, ' ')}`;
addEventListener('beforeprint', () => {
  const mark = document.getElementById('watermark') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'watermark' }));
  const text = watermarkText();
  mark.setAttribute('aria-hidden', 'true');
  mark.replaceChildren(...Array.from({ length: 4 }, () => Object.assign(document.createElement('span'), { textContent: text })));
});
const DISCLAIMER = 'Student-generated report. This is NOT an officially certified institutional record.';
const HEAD = ['Code', 'Subject', 'Conducted', 'Attended', 'Missed', 'Attendance'];

export function buildReport(data, { type, month, subjectId, term, from, to }) {
  let lo, hi, title;
  if (type === 'monthly') { const days = monthDates(month); [lo, hi, title] = [days[0], days.at(-1), `Monthly report · ${fmtMonth(month)}`]; }
  else if (type === 'semester') [lo, hi, title] = [term.start, term.end, `Semester report · ${term.label}`];
  else if (type === 'custom') [lo, hi, title] = [from, to, 'Date-range report'];
  else [lo, hi, title] = ['0000-01-01', '9999-12-31', 'Subject-wise report'];
  const subjects = data.subjects.filter(s => type !== 'subject' || subjectId === 'all' || s.id === subjectId);
  const ids = new Set(subjects.map(s => s.id));
  const sessions = data.sessions.filter(s => ids.has(s.subjectId) && s.date >= lo && s.date <= hi && s.shown !== 'scheduled')
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const lp = data.policy.leavePolicy;
  const rows = subjects.map(s => { const x = summarize(sessions.filter(y => y.subjectId === s.id), lp); return [s.code, s.name, x.conducted, x.attended, x.missed, formatPercent(x.percent)]; });
  const period = sessions.length ? `${fmtDate(sessions[0].date)} to ${fmtDate(sessions.at(-1).date)}` : 'No sessions';
  return { title, period, rows, sessions, total: summarize(sessions, lp), subjects };
}

export async function reportsPage({ el, alive }) {
  const [me, data] = await Promise.all([load('me'), attendance()]);
  if (!alive()) return;
  if (!data.subjects.length) return set(el, html`${pageHead('Attendance Reports')}${empty('file-x', 'Nothing to report', 'No subjects are enrolled.')}`);
  const today = todayISO();
  const months = [...new Set(data.sessions.filter(s => s.date <= today).map(s => monthKey(s.date)))].sort().reverse();
  const terms = data.terms.length ? data.terms : [{ label: me.academicYear, start: '0000-01-01', end: '9999-12-31' }];
  const firstDate = data.sessions.map(s => s.date).sort()[0] || today;
  let report;

  set(el, html`
    ${pageHead('Attendance Reports', 'Generate a copy of your own records', html`<a class="btn" href="#/attendance">${icon('arrow-left')}My Attendance</a>`)}
    <form class="card no-print" id="rf"><div class="form-grid">
      <div class="field"><label for="type">Report type</label><select id="type"><option value="monthly">Monthly</option><option value="subject">Subject-wise</option><option value="semester">Semester-wise</option><option value="custom">Custom date range</option></select></div>
      <div class="field" data-for="monthly"><label for="month">Month</label><select id="month">${(months.length ? months : [monthKey(today)]).map(m => html`<option value="${m}">${fmtMonth(m)}</option>`)}</select></div>
      <div class="field" data-for="subject"><label for="subjectId">Subject</label><select id="subjectId"><option value="all">All subjects</option>${data.subjects.map(s => html`<option value="${s.id}">${s.name}</option>`)}</select></div>
      <div class="field" data-for="semester"><label for="term">Semester</label><select id="term">${terms.map((t, i) => html`<option value="${i}">${t.label}</option>`)}</select></div>
      <div class="field" data-for="custom"><label for="from">From</label><input type="date" id="from" value="${firstDate}"></div>
      <div class="field" data-for="custom"><label for="to">To</label><input type="date" id="to" value="${today}"></div>
    </div><p class="error" id="err" role="alert"></p>
    <div class="actions"><button type="button" class="btn" id="print">${icon('printer')}Print</button><button type="button" class="btn" id="csv">${icon('file-spreadsheet')}Export CSV</button><button type="button" class="btn btn-primary" id="pdf">${icon('file-down')}Download PDF</button></div></form>
    <section class="card report" id="preview" aria-live="polite"></section>`);

  const val = id => $(`#${id}`, el).value;
  const details = () => [['Student', me.fullName], ['PRN', me.prn], ['Department', me.department], ['Class', `${me.yearOfStudy}, Division ${me.division}, Batch ${me.practicalBatch}`]];

  function draw() {
    const type = val('type');
    el.querySelectorAll('[data-for]').forEach(f => { f.hidden = f.dataset.for !== type; });
    const bad = type === 'custom' && (!val('from') || !val('to') || val('from') > val('to'));
    $('#err', el).textContent = bad ? 'Choose a start date that is on or before the end date.' : '';
    ['print', 'csv', 'pdf'].forEach(id => { $(`#${id}`, el).disabled = bad; });
    if (bad) { report = null; return set($('#preview', el), html`<p class="muted">No preview.</p>`); }
    report = buildReport(data, { type, month: val('month'), subjectId: val('subjectId'), term: terms[Number(val('term'))], from: val('from'), to: val('to') });
    report.generated = fmtStamp(Date.now());
    set($('#preview', el), html`
      <p class="disclaimer">${MARK}${DISCLAIMER}</p>
      <h2>${report.title}</h2><p class="muted">VisionAuth · ${window.VISIONAUTH_CONFIG.institution}</p>
      <dl class="details cols">${details().map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}<div><dt>Period</dt><dd>${report.period}</dd></div><div><dt>Generated</dt><dd>${report.generated}</dd></div></dl>
      <p><strong>Summary:</strong> ${report.total.attended} of ${report.total.conducted} sessions attended (${formatPercent(report.total.percent)}); ${report.total.missed} missed; ${report.total.pending} pending.</p>
      <div class="table-wrap"><table class="table"><thead><tr>${HEAD.map(h => html`<th scope="col">${h}</th>`)}</tr></thead><tbody>${report.rows.map(r => html`<tr>${r.map(c => html`<td>${c}</td>`)}</tr>`)}</tbody></table></div>`);
  }
  $('#rf', el).addEventListener('change', draw);
  $('#rf', el).addEventListener('submit', e => e.preventDefault());
  $('#print', el).addEventListener('click', () => window.print());
  const fileName = () => `VisionAuth attendance ${val('type')} ${today}`;

  $('#csv', el).addEventListener('click', () => {
    const names = Object.fromEntries(report.subjects.map(s => [s.id, s.name]));
    const lines = [[watermarkText()], [MARK + DISCLAIMER], [report.title], ...details(), ['Period', report.period], ['Generated', report.generated], [],
      HEAD, ...report.rows, ['', 'Overall', report.total.conducted, report.total.attended, report.total.missed, formatPercent(report.total.percent)], [],
      ['Date', 'Start', 'Subject', 'Session type', 'Status'], ...report.sessions.map(s => [s.date, fmtTime(s.start), names[s.subjectId], s.type, STATUS[s.shown].label])];
    download(`${fileName()}.csv`, `\ufeff${lines.map(l => l.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
    toast('CSV downloaded');
  });

  const script = src => new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = Object.assign(document.createElement('script'), { src, onload: res, onerror: () => { s.remove(); rej(new Error('Could not load the PDF library.')); } });
    document.head.append(s);
  });
  $('#pdf', el).addEventListener('click', async () => {
    try {
      await script('./assets/vendor/jspdf.umd.min.js');
      await script('./assets/vendor/jspdf.plugin.autotable.min.js');
      const doc = new window.jspdf.jsPDF();
      const ascii = t => String(t).replace(/[–—]/g, '-').replace(/·/g, '|'); // built-in PDF fonts are Latin-1
      doc.setFontSize(15).text(ascii(`VisionAuth - ${report.title}`), 14, 18);
      doc.setFontSize(9).setTextColor(180, 30, 30).text(MARK + DISCLAIMER, 14, 25);
      doc.setTextColor(30, 41, 59).setFontSize(10);
      const info = [['Institution', window.VISIONAUTH_CONFIG.institution], ...details(), ['Period', report.period], ['Generated', report.generated],
        ['Summary', `${report.total.attended}/${report.total.conducted} attended (${formatPercent(report.total.percent)})`]];
      doc.autoTable({ startY: 30, body: info.map(r => r.map(ascii)), theme: 'plain', styles: { fontSize: 9, cellPadding: 1 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 30 } } });
      doc.autoTable({ startY: doc.lastAutoTable.finalY + 5, head: [HEAD], body: report.rows.map(r => r.map(c => ascii(c === '—' ? '-' : c))), styles: { fontSize: 8 }, headStyles: { fillColor: [91, 33, 182] } });
      const stampText = watermarkText();
      for (let page = 1; page <= doc.getNumberOfPages(); page++) {
        doc.setPage(page);
        doc.saveGraphicsState();
        doc.setGState(new doc.GState({ opacity: 0.13 }));
        doc.setFontSize(26).setTextColor(91, 33, 182);
        [95, 180, 265].forEach(y => doc.text(stampText, 38, y, { angle: 30 }));
        doc.restoreGraphicsState();
      }
      doc.save(`${fileName()}.pdf`);
      toast('PDF downloaded');
    } catch (e) { toast(e.message, 'error'); }
  });
  draw();
}
