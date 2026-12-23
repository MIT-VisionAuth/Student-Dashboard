/* My Profile: institution-managed details (read only), editable personal details, verification. */
import { html, $, $$, initials, validators } from './utils.js';
import { api, isDemo } from './api.js';
import { load, invalidate } from './store.js';
import { fmtStamp, todayISO, fmtDate } from './calendar.js';
import { icon, set, dialog, badge, toast, confirmDialog, paintIcons } from './ui.js';
import { setGuard } from './router.js';
import { openSupportForm } from './requests.js';
import { DATASET } from './dashboard.js';

const V = { verified: ['good', 'Verified', 'check-circle-2'], unverified: ['low', 'Not Verified', 'circle-alert'], pending: ['warn', 'Verification Pending', 'clock'] };
const PERSONAL = [
  ['dob', 'Date of birth', 'date'], ['secondaryEmail', 'Secondary email', 'email'],
  ['fatherName', 'Father’s name', 'text'], ['fatherMobile', 'Father’s mobile', 'tel'],
  ['motherName', 'Mother’s name', 'text'], ['motherMobile', 'Mother’s mobile', 'tel'],
  ['guardianName', 'Guardian’s name', 'text'], ['guardianMobile', 'Guardian’s mobile', 'tel']
];

export function validatePersonal(values, primaryEmail, today = todayISO()) {
  const errors = {};
  const { dob, secondaryEmail } = values;
  if (dob) {
    const age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0);
    if (dob > today) errors.dob = 'Date of birth cannot be in the future.';
    else if (age < 15 || age > 80) errors.dob = 'Check the year of birth.';
  }
  if (secondaryEmail) {
    if (!validators.email(secondaryEmail)) errors.secondaryEmail = 'Enter a valid email address.';
    else if (secondaryEmail.toLowerCase() === primaryEmail.toLowerCase()) errors.secondaryEmail = 'Must differ from your college email.';
  }
  for (const [k, , type] of PERSONAL) {
    const v = values[k];
    if (!v) continue;
    if (type === 'tel' && !validators.mobile(v)) errors[k] = 'Enter a 10-digit Indian mobile number.';
    if (type === 'text' && !validators.name(v)) errors[k] = 'Use letters, spaces, dots or hyphens.';
  }
  return errors;
}

export function openVerification(fieldName, label, onDone) {
  let timer, challenge;
  const d = dialog({ title: `Verify ${label}`, body: html`<div id="vb"></div>`, onClose: () => { clearInterval(timer); onDone?.(); } });
  const body = $('#vb', d.el);
  const loading = text => set(body, html`<p class="loading-line" role="status"><span class="spinner"></span>${text}</p>`);

  async function send() {
    clearInterval(timer);
    loading('Sending…');
    try { challenge = await api.verifySend(fieldName); }
    catch (e) { return set(body, html`<p class="notice notice-error" role="alert">${e.message}</p><button class="btn" id="retry">Try again</button>`), $('#retry', body).addEventListener('click', send); }
    invalidate('me');
    const link = challenge.channel === 'link';
    let expires = challenge.expiresIn, resend = challenge.resendAfter;
    set(body, html`
      <p>${link ? 'A verification link' : 'A 6-digit code'} was sent to <strong>${challenge.maskedDestination}</strong>.</p>
      ${isDemo && challenge.demoCode ? html`<p class="notice">${icon('flask-conical')}Demo mode: nothing is sent. Your one-time demo code is <strong id="demo-code">${challenge.demoCode}</strong>.</p>` : ''}
      ${link ? html`<button class="btn btn-primary" id="checked">I have opened the link</button>` : html`
      <form id="vf" novalidate><div class="field"><label for="code">Verification code</label>
        <input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="otp">
        <small class="error" id="verr" role="alert"></small></div>
        <button class="btn btn-primary" type="submit" id="vsubmit">Verify</button></form>`}
      <div class="verify-meta"><span class="muted small" id="exp"></span><button class="btn btn-quiet" id="resend" disabled></button></div>`);
    const tick = () => {
      $('#exp', body).textContent = expires > 0 ? `Expires in ${Math.floor(expires / 60)}:${String(expires % 60).padStart(2, '0')}` : 'Expired. Request a new one.';
      const r = $('#resend', body);
      r.disabled = resend > 0; r.textContent = resend > 0 ? `Resend in ${resend}s` : 'Resend';
      if (expires <= 0 && $('#vsubmit', body)) $('#vsubmit', body).disabled = true;
      expires--; resend--;
    };
    tick(); timer = setInterval(tick, 1000);
    $('#resend', body).addEventListener('click', send);
    $('#checked', body)?.addEventListener('click', async () => {
      invalidate('me');
      const me = await load('me');
      me.verification[fieldName] === 'verified' ? success() : toast('Not verified yet. Open the link, then try again.', 'info');
    });
    $('#vf', body)?.addEventListener('submit', async e => {
      e.preventDefault();
      const code = $('#code', body).value.trim(), err = $('#verr', body), btn = $('#vsubmit', body);
      if (!/^\d{6}$/.test(code)) { err.textContent = 'Enter the 6-digit code.'; return; }
      btn.disabled = true; btn.classList.add('loading'); err.textContent = '';
      try { await api.verifyConfirm(challenge.challengeId, code); success(); }
      catch (x) { btn.disabled = false; btn.classList.remove('loading'); err.textContent = x.message; $('#code', body).select(); }
    });
    $('#code', body)?.focus();
  }
  function success() {
    clearInterval(timer); invalidate('me');
    set(body, html`<div class="state">${icon('check-circle-2')}<h3>Verified</h3><p>Your ${label} has been verified.</p><button class="btn btn-primary" data-close>Done</button></div>`);
  }
  send();
}

export async function profilePage(ctx) {
  const { el, alive } = ctx;
  const [me, dataset, photo] = await Promise.all([load('me'), load('dataset'), api.photoUrl()]);
  if (!alive()) return;
  let editing = false;
  const p = me.personal || {};
  const ds = DATASET[dataset.status];

  const official = [['Full name', me.fullName], ['PRN', me.prn], ['College email (primary)', me.email, 'email'], ['Mobile number', me.mobile, 'mobile'],
    ['Department', me.department], ['Academic batch', me.academicBatch], ['Current year', me.yearOfStudy], ['Current semester', me.semester], ['Division', me.division], ['Practical batch', me.practicalBatch]];
  const verify = (key, label, value) => {
    const [tone, text, ic] = V[me.verification[key]] || V.unverified;
    return html`<span class="verify">${badge(tone, text, ic)}${me.verification[key] !== 'verified' && value ? html`<button class="btn btn-small" data-verify="${key}" data-label="${label}">Verify</button>` : ''}</span>`;
  };

  function draw() {
    set(el, html`
      <section class="card profile-head">
        ${photo ? html`<img class="avatar xl" src="${photo}" alt="Photograph of ${me.fullName}">` : html`<span class="avatar xl" aria-hidden="true">${initials(me.fullName)}</span>`}
        <div><h1>${me.fullName}</h1><p class="muted">${me.prn} · ${me.department}</p><p class="muted">${me.yearOfStudy} · ${me.academicYear}</p></div>
        <a class="status-link" href="#/dataset">${badge(ds.tone, `Dataset: ${ds.label}`, ds.icon)}</a>
      </section>

      <section class="card">
        <header class="card-head"><h2>Official academic information</h2><span class="badge badge-none">${icon('lock')}Institution managed</span></header>
        <dl class="details cols">${official.map(([l, v, key]) => html`<div><dt>${l}</dt><dd>${v}${key ? verify(key, l.toLowerCase().replace(' (primary)', ''), v) : ''}</dd></div>`)}</dl>
        <button class="btn" data-correct>${icon('pencil-line')}Request Correction</button>
      </section>

      <section class="card">
        <header class="card-head"><h2>Additional personal information</h2>${editing ? '' : html`<button class="btn" data-edit>${icon('pencil')}Edit Profile</button>`}</header>
        ${editing ? html`<form id="pf" novalidate><div class="form-grid">${PERSONAL.map(([k, l, type]) => html`<div class="field"><label for="${k}">${l}${k.startsWith('guardian') ? ' (optional)' : ''}</label>
            <input id="${k}" name="${k}" type="${type}" value="${p[k] || ''}" maxlength="80" ${k === 'dob' ? html`max="${todayISO()}"` : ''}><small class="error" data-error="${k}" role="alert"></small></div>`)}</div>
            <p class="muted small">All fields are optional. A secondary email is used only after you verify it.</p>
            <div class="actions"><button class="btn btn-primary" type="submit">Save Changes</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>`
          : html`<dl class="details cols">${PERSONAL.map(([k, l]) => html`<div><dt>${l}</dt><dd>${k === 'dob' && p[k] ? fmtDate(p[k]) : p[k] || html`<span class="muted">Not added</span>`}${k === 'secondaryEmail' && p[k] ? verify('secondaryEmail', 'secondary email', p[k]) : ''}</dd></div>`)}</dl>`}
        <p class="muted small">Last updated ${fmtStamp(me.updatedAt)}</p>
      </section>`);
  }

  const dirty = () => editing && $$('#pf input', el).some(i => i.value.trim() !== (p[i.name] || ''));
  const leave = async () => !dirty() || confirmDialog('Discard unsaved changes?', 'Your edits to personal information have not been saved.', 'Discard');
  setGuard(leave, dirty);

  el.addEventListener('click', async e => {
    if (e.target.closest('[data-edit]')) { editing = true; draw(); $('#pf input', el).focus(); }
    if (e.target.closest('[data-cancel]') && await leave()) { editing = false; draw(); }
    if (e.target.closest('[data-correct]')) openSupportForm('profile', 'Incorrect field: \nCorrect value: ');
    const v = e.target.closest('[data-verify]');
    if (v) openVerification(v.dataset.verify, v.dataset.label, async () => {
      const fresh = await load('me');
      Object.assign(me.verification, fresh.verification);
      if (!editing) draw();
    });
  });
  el.addEventListener('submit', async e => {
    e.preventDefault();
    const values = Object.fromEntries($$('#pf input', el).map(i => [i.name, i.value.trim()]));
    const errors = validatePersonal(values, me.email);
    $$('[data-error]', el).forEach(n => { n.textContent = errors[n.dataset.error] || ''; $(`#${n.dataset.error}`, el).toggleAttribute('aria-invalid', Boolean(errors[n.dataset.error])); });
    if (Object.keys(errors).length) return $(`#${Object.keys(errors)[0]}`, el).focus();
    const changed = Object.fromEntries(Object.entries(values).filter(([k, val]) => val !== (p[k] || '')));
    if (!Object.keys(changed).length) { editing = false; draw(); return toast('No changes to save', 'info'); }
    const btn = $('#pf [type=submit]', el);
    btn.disabled = true; btn.classList.add('loading');
    try {
      const updated = await api.updateMe(changed);
      invalidate('me');
      Object.assign(me, updated); Object.assign(p, updated.personal);
      editing = false; draw(); toast('Profile updated');
    } catch (x) { btn.disabled = false; btn.classList.remove('loading'); toast(x.message, 'error'); }
  });
  draw();
  paintIcons();
}
