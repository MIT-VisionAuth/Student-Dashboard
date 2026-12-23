/* Attendance discrepancy and support requests. Students never edit attendance directly. */
import { html, $, $$ } from './utils.js';
import { api, isDemo } from './api.js';
import { load, invalidate, attendance } from './store.js';
import { fmtDate, fmtStamp, fmtTime } from './calendar.js';
import { icon, set, empty, dialog, pageHead, badge, toast, STATUS } from './ui.js';

export const OPEN_STATES = ['submitted', 'under_review', 'approved'];
export const REQUEST_STATUS = {
  submitted: ['info', 'Submitted'], under_review: ['warn', 'Under review'], approved: ['good', 'Approved'],
  rejected: ['low', 'Rejected'], resolved: ['good', 'Resolved']
};
const TYPES = { attendance: 'Attendance correction', profile: 'Profile correction', technical: 'Technical issue', support: 'General support', privacy: 'Privacy request', dataset: 'Facial dataset' };
const MAX_FILE = 2 * 1024 * 1024;

const field = (id, label, control, hint = '') => html`<div class="field"><label for="${id}">${label}</label>${control}${hint ? html`<small class="muted">${hint}</small>` : ''}<small class="error" data-error="${id}" role="alert"></small></div>`;

function wireSubmit(d, collect, done) {
  const form = $('form', d.el);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    $$('[data-error]', form).forEach(n => { n.textContent = ''; });
    $$('[aria-invalid]', form).forEach(n => n.removeAttribute('aria-invalid'));
    const { errors, payload, file } = collect(form);
    const keys = Object.keys(errors);
    if (keys.length) {
      keys.forEach(k => { $(`[data-error="${k}"]`, form).textContent = errors[k]; $(`#${k}`, form).setAttribute('aria-invalid', 'true'); });
      return $(`#${keys[0]}`, form).focus();
    }
    const btn = $('[type=submit]', d.el);
    btn.disabled = true; btn.classList.add('loading');
    try {
      const r = await api.createRequest(payload, file);
      invalidate('requests', 'notifications');
      d.close();
      toast(`Request ${r.id} submitted`);
      done?.(r);
      window.dispatchEvent(new Event('va:changed'));
    } catch (err) {
      btn.disabled = false; btn.classList.remove('loading');
      toast(err.message, 'error');
    }
  });
}

export async function openRequestForm(data, preset = {}) {
  let existing;
  try { existing = (await load('requests')).items; } catch (e) { return toast(e.message, 'error'); }
  const eligible = data.sessions.filter(s => ['present', 'absent', 'leave'].includes(s.shown)).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const start = eligible.find(s => s.id === preset.sessionId);
  const subjectId = start?.subjectId || preset.subjectId || '';
  const allowFile = window.VISIONAUTH_CONFIG.allowAttachments;

  const d = dialog({
    title: 'Report attendance discrepancy',
    body: html`<form id="rq" novalidate>
      ${field('subject', 'Subject', html`<select id="subject"><option value="">Select subject</option>${data.subjects.map(s => html`<option value="${s.id}" ${s.id === subjectId ? 'selected' : ''}>${s.name}</option>`)}</select>`)}
      ${field('date', 'Date', html`<select id="date"></select>`)}
      ${field('session', 'Lecture / session', html`<select id="session"></select>`)}
      <p class="notice" id="current"></p>
      ${field('requested', 'Requested correction', html`<select id="requested"></select>`)}
      ${field('reason', 'Reason', html`<select id="reason"><option value="">Select a reason</option>${['Present but not recognised', 'Arrived before marking closed', 'Marked in the wrong session', 'On approved institutional duty or leave', 'Other'].map(r => html`<option>${r}</option>`)}</select>`)}
      ${field('description', 'Description', html`<textarea id="description" rows="3" maxlength="500" placeholder="What happened?"></textarea>`, 'At least 10 characters, up to 500.')}
      ${allowFile ? field('file', 'Supporting attachment (optional)', html`<input type="file" id="file" accept=".pdf,.jpg,.jpeg,.png">`, isDemo ? 'PDF, JPG or PNG up to 2 MB. Demo mode records only the file name.' : 'PDF, JPG or PNG up to 2 MB.') : ''}
    </form>`,
    footer: html`<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="rq">Submit request</button>`
  });

  const sel = id => $(`#${id}`, d.el);
  const current = () => eligible.find(s => s.id === sel('session').value);
  const fillStatus = () => {
    const s = current();
    sel('current').textContent = s ? `Current status: ${STATUS[s.shown].label}` : 'Current status: select a session';
    const opts = s?.shown === 'present' ? [['absent', 'Mark as Absent']] : [['present', 'Mark as Present'], ...(s?.shown === 'absent' ? [['leave', 'Mark as Approved leave']] : [])];
    set(sel('requested'), html`${opts.map(([v, l]) => html`<option value="${v}">${l}</option>`)}`);
  };
  const fillSessions = chosen => {
    const list = eligible.filter(s => s.subjectId === sel('subject').value && s.date === sel('date').value);
    set(sel('session'), list.length ? html`${list.map(s => html`<option value="${s.id}" ${s.id === chosen ? 'selected' : ''}>${fmtTime(s.start)} – ${fmtTime(s.end)} · ${STATUS[s.shown].label}</option>`)}` : html`<option value="">Choose a date first</option>`);
    fillStatus();
  };
  const fillDates = (date, chosen) => {
    const dates = [...new Set(eligible.filter(s => s.subjectId === sel('subject').value).map(s => s.date))];
    set(sel('date'), html`<option value="">Select date</option>${dates.map(x => html`<option value="${x}" ${x === date ? 'selected' : ''}>${fmtDate(x)}</option>`)}`);
    fillSessions(chosen);
  };
  fillDates(start?.date, start?.id);
  sel('subject').addEventListener('change', () => fillDates());
  sel('date').addEventListener('change', () => fillSessions());
  sel('session').addEventListener('change', fillStatus);

  wireSubmit(d, () => {
    const errors = {}, s = current(), file = sel('file')?.files[0];
    if (!sel('subject').value) errors.subject = 'Select a subject.';
    if (!sel('date').value) errors.date = 'Select a date.';
    if (!s) errors.session = 'Select a session.';
    else if (existing.some(r => r.sessionId === s.id && OPEN_STATES.includes(r.status))) errors.session = 'An unresolved request already exists for this session.';
    if (!sel('reason').value) errors.reason = 'Select a reason.';
    const description = sel('description').value.trim();
    if (description.length < 10) errors.description = 'Please describe what happened (at least 10 characters).';
    if (file && (file.size > MAX_FILE || !/\.(pdf|jpe?g|png)$/i.test(file.name))) errors.file = 'Use a PDF, JPG or PNG no larger than 2 MB.';
    return { errors, file, payload: { type: 'attendance', sessionId: s?.id, requested: sel('requested').value, reason: sel('reason').value, description } };
  });
}

export function openSupportForm(type = 'support', text = '', done) {
  const d = dialog({
    title: type === 'attendance' ? 'Request' : TYPES[type],
    body: html`<form id="sf" novalidate>
      ${field('kind', 'Type', html`<select id="kind">${Object.entries(TYPES).filter(([k]) => k !== 'attendance').map(([k, l]) => html`<option value="${k}" ${k === type ? 'selected' : ''}>${l}</option>`)}</select>`)}
      ${field('description', 'Details', html`<textarea id="description" rows="5" maxlength="1000">${text}</textarea>`, 'Do not include passwords or one-time codes.')}
    </form>`,
    footer: html`<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="sf">Submit</button>`
  });
  wireSubmit(d, () => {
    const description = $('#description', d.el).value.trim(), errors = {};
    if (description.length < 10) errors.description = 'Please add at least 10 characters.';
    return { errors, payload: { type: $('#kind', d.el).value, description } };
  }, done);
}

export async function requestsPage({ el, alive }) {
  invalidate('requests');
  const [{ items }, data] = await Promise.all([load('requests'), attendance()]);
  if (!alive()) return;
  let filter = 'all';
  set(el, html`
    ${pageHead('Requests & Support', 'Track corrections and support queries', html`
      <button class="btn" data-support>${icon('life-buoy')}Contact support</button>
      <button class="btn btn-primary" data-new>${icon('flag')}Report discrepancy</button>`)}
    <div class="toolbar"><label>Status <select id="rf"><option value="all">All</option>${Object.entries(REQUEST_STATUS).map(([k, v]) => html`<option value="${k}">${v[1]}</option>`)}</select></label></div>
    <div id="rl"></div>
    <p class="muted small">Only authorised staff workflows can change attendance. Submitting a request does not alter any record.</p>`);

  const subject = id => data.subjects.find(s => s.id === id)?.name || '—';
  const draw = () => {
    const list = items.filter(r => filter === 'all' || r.status === filter);
    set($('#rl', el), list.length ? html`${list.map(r => html`<article class="card request">
      <header class="card-head"><div><span class="code">${r.id} · ${TYPES[r.type]}</span><h2>${r.type === 'attendance' ? subject(r.subjectId) : TYPES[r.type]}</h2></div>${badge(...REQUEST_STATUS[r.status])}</header>
      <dl class="details cols">
        <div><dt>Submitted</dt><dd>${fmtStamp(r.submittedOn)}</dd></div>
        ${r.type === 'attendance' ? html`<div><dt>Session date</dt><dd>${fmtDate(r.sessionDate)}</dd></div><div><dt>Requested correction</dt><dd>Mark as ${STATUS[r.requested]?.label}</dd></div>` : ''}
        <div><dt>Reviewing authority</dt><dd>${r.authority}</dd></div>
        <div><dt>Reviewer response</dt><dd>${r.response || 'Awaiting response'}</dd></div>
      </dl>
      <details><summary>Details and history</summary><p>${r.reason ? `${r.reason}. ` : ''}${r.description}</p>${r.attachmentName ? html`<p class="small muted">${icon('paperclip')} ${r.attachmentName}</p>` : ''}
        <ol class="timeline">${(r.history || []).map(h => html`<li><strong>${h.event}</strong><span class="muted small">${fmtStamp(h.at)}</span></li>`)}</ol></details>
    </article>`)}` : empty('inbox', 'No requests', filter === 'all' ? 'You have not raised any requests.' : 'No requests with this status.'));
  };
  $('#rf', el).addEventListener('change', e => { filter = e.target.value; draw(); });
  $('[data-new]', el).addEventListener('click', () => openRequestForm(data));
  $('[data-support]', el).addEventListener('click', () => openSupportForm());
  draw();
}
