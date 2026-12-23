/* Appearance, notification preferences, account, privacy, help – and demo controls. */
import { html, $, $$ } from './utils.js';
import { api, isDemo } from './api.js';
import { load, invalidate } from './store.js';
import { icon, set, pageHead, toast, badge } from './ui.js';
import { openSupportForm } from './requests.js';
import { openVerification } from './profile.js';
import { theme, applyTheme, logout } from './auth.js';

const PREFS = [['attendanceAlerts', 'Attendance alerts'], ['datasetUpdates', 'Dataset status updates'], ['announcements', 'Academic announcements'], ['email', 'Optional email communication']];
const FAQ = [
  ['Why is a class shown as Pending?', 'Attendance has not yet been finalised. Pending sessions are not counted as absences.'],
  ['I was present but marked absent. What now?', 'Open the session from My Attendance and choose Report Discrepancy. Authorised staff review it.'],
  ['How is overall attendance calculated?', 'Total sessions attended divided by total finalised, eligible sessions across subjects. It is not an average of subject percentages.'],
  ['Do cancelled classes affect my percentage?', 'No. Cancelled, rescheduled and future sessions are excluded.'],
  ['Can I change my name or PRN?', 'These are institution managed. Use Request Correction on My Profile.']
];

export async function settingsPage({ el, params, alive, rerender }) {
  const [me, preferences] = await Promise.all([load('me'), load('preferences')]);
  if (!alive()) return;
  const cfg = window.VISIONAUTH_CONFIG;
  const demoApi = isDemo ? (await import('./mock-server.js')).demo : null;
  const dataset = isDemo && demoApi.scenario === 'normal' ? await load('dataset') : null;

  const verifyRow = (key, label) => {
    const s = me.verification[key];
    return html`<li><div><strong>${label}</strong></div><div class="right">${badge(s === 'verified' ? 'good' : s === 'pending' ? 'warn' : 'low', s === 'verified' ? 'Verified' : s === 'pending' ? 'Verification Pending' : 'Not Verified')}
      ${s === 'verified' ? '' : html`<button class="btn btn-small" data-verify="${key}" data-label="${label.toLowerCase()}">Verify</button>`}</div></li>`;
  };

  set(el, html`
    ${pageHead('Settings', 'Preferences, security, privacy and help')}
    <section class="card" id="appearance"><header class="card-head"><h2>Appearance</h2></header>
      <fieldset class="radios"><legend class="sr-only">Theme</legend>${[['light', 'Light mode', 'sun'], ['dark', 'Dark mode', 'moon'], ['system', 'System default', 'monitor']].map(([v, l, i]) =>
        html`<label><input type="radio" name="theme" value="${v}" ${theme() === v ? 'checked' : ''}>${icon(i)}${l}</label>`)}</fieldset></section>

    <section class="card" id="notifications"><header class="card-head"><h2>Notification preferences</h2></header>
      ${PREFS.map(([k, l]) => html`<label class="switch"><span>${l}</span><input type="checkbox" role="switch" data-pref="${k}" ${preferences[k] ? 'checked' : ''}></label>`)}
      <p class="muted small">Mandatory institutional notices are sent regardless of these preferences, as set by institutional policy.</p></section>

    <section class="card" id="security"><header class="card-head"><h2>Account and security</h2></header>
      <ul class="list">${verifyRow('email', 'College email')}${verifyRow('mobile', 'Mobile number')}</ul>
      <p class="muted small">${cfg.passwordChangeUrl ? '' : 'Password and session management are handled by your institutional sign-in and are not offered in this portal.'}</p>
      <div class="actions">${cfg.passwordChangeUrl ? html`<a class="btn" href="${cfg.passwordChangeUrl}">${icon('key-round')}Change password</a>` : ''}<button class="btn" data-logout>${icon('log-out')}Secure logout</button></div></section>

    <section class="card" id="privacy"><header class="card-head"><h2>Privacy</h2></header>
      <p class="notice">${icon('info')}Draft wording. The institution must approve the final privacy notice before real student data is processed.</p>
      <dl class="details">
        <div><dt>How facial data is used</dt><dd>Your registration photographs are used to recognise you and record attendance.</dd></div>
        <div><dt>Purpose of collection</dt><dd>Academic attendance management. Use for any other purpose requires a separate notice and lawful basis.</dd></div>
        <div><dt>Retention</dt><dd>To be defined by the institution, including when photographs and templates are deleted after you leave.</dd></div>
        <div><dt>Who has access</dt><dd>Authorised administrators review datasets; assigned faculty see attendance for their classes. Exact roles are to be confirmed.</dd></div>
      </dl>
      <button class="btn" data-support="privacy">${icon('shield')}Raise a privacy request</button></section>

    <section class="card" id="support"><header class="card-head"><h2>Help and support</h2></header>
      ${FAQ.map(([q, a]) => html`<details class="faq"><summary>${q}</summary><p>${a}</p></details>`)}
      <div class="actions"><button class="btn" data-support="support">${icon('life-buoy')}Contact support</button><button class="btn" data-support="technical">${icon('bug')}Report a technical issue</button><a class="btn" href="#/requests">${icon('list-checks')}Track submitted requests</a></div></section>

    ${isDemo ? html`<section class="card demo-card" id="demo"><header class="card-head"><h2>Demo controls</h2>${badge('warn', 'Demo only', 'flask-conical')}</header>
      <p class="muted">Preview how the portal behaves in each situation. These controls do not exist in production.</p>
      <div class="form-grid">
        <div class="field"><label for="sc">Application state</label><select id="sc">${[['normal', 'Normal'], ['empty', 'No enrolled subjects'], ['noattendance', 'No attendance recorded'], ['offline', 'Network unavailable'], ['server', 'Server error'], ['unauthorized', 'Expired session'], ['forbidden', 'Unauthorised access'], ['maintenance', 'Maintenance']].map(([v, l]) => html`<option value="${v}" ${demoApi.scenario === v ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label for="ds">Facial dataset status</label><select id="ds">${[['approved', 'Approved'], ['under_review', 'Under Review'], ['needs_action', 'Needs Action'], ['not_submitted', 'Not Submitted']].map(([v, l]) => html`<option value="${v}" ${dataset?.status === v ? 'selected' : ''}>${l}</option>`)}</select></div>
      </div></section>` : ''}`);

  $$('[name=theme]', el).forEach(r => r.addEventListener('change', () => applyTheme(r.value)));
  $$('[data-pref]', el).forEach(c => c.addEventListener('change', async () => {
    c.disabled = true;
    try { await api.savePreferences({ [c.dataset.pref]: c.checked }); invalidate('preferences'); toast('Preference saved'); }
    catch (e) { c.checked = !c.checked; toast(e.message, 'error'); }
    c.disabled = false;
  }));
  el.addEventListener('click', e => {
    const s = e.target.closest('[data-support]');
    if (s) openSupportForm(s.dataset.support);
    const v = e.target.closest('[data-verify]');
    if (v) openVerification(v.dataset.verify, v.dataset.label, rerender);
    if (e.target.closest('[data-logout]')) logout();
  });
  if (isDemo) {
    $('#sc', el).addEventListener('change', ev => {
      demoApi.scenario = ev.target.value; invalidate();
      toast('Demo state changed. Open any page to see it.', 'info');
      if (demoApi.scenario !== 'normal') location.hash = '#/overview';
    });
    $('#ds', el).addEventListener('change', ev => { demoApi.setDataset(ev.target.value); invalidate('dataset'); toast('Dataset status changed', 'info'); });
  }
  const section = params.get('section');
  if (section) document.getElementById(section)?.scrollIntoView();
}
