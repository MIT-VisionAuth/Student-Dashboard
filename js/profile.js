/* My Profile: institution-managed details (read only), editable personal details, verification. */
import { html, $, $$, initials, validators } from './utils.js';
import { api } from './api.js';
import { load, invalidate } from './store.js';
import { todayISO, fmtDate } from './calendar.js';
import { icon, set, badge, toast, confirmDialog, paintIcons } from './ui.js';
import { setGuard } from './router.js';
import { DATASET } from './dashboard.js';

const PERSONAL = [
  ['dob', 'Date of birth', 'date'], ['secondaryEmail', 'Secondary email', 'email'],
  ['fatherName', 'Father’s name', 'text'], ['fatherMobile', 'Father’s mobile', 'tel'],
  ['motherName', 'Mother’s name', 'text'], ['motherMobile', 'Mother’s mobile', 'tel']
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

export async function profilePage(ctx) {
  const { el, alive } = ctx;
  const [me, dataset, photo] = await Promise.all([load('me'), load('dataset'), api.photoUrl()]);
  if (!alive()) return;
  let editing = false;
  const p = me.personal || {};
  const ds = DATASET[dataset.status];
  const photos = dataset.photos.filter(x => ['accepted', 'submitted'].includes(x.state)).length;

  const official = [['Full name', me.fullName], ['PRN', me.prn], ['College email (primary)', me.email], ['Mobile number', me.mobile],
    ['Department', me.department], ['Academic batch', me.academicBatch], ['Current year', me.yearOfStudy], ['Division', me.division], ['Practical batch', me.practicalBatch]];

  /* The button opens up again 45 days after the last verification. */
  async function showVerification() {
    const text = el.querySelector('#ver-text'), button = el.querySelector('#ver-btn');
    try {
      const v = await api.verification();
      text.textContent = v.last ? `Last verified on ${fmtDate(v.last.slice(0, 10))}.${v.due ? '' : ' You can verify again 45 days after that date.'}` : 'Not verified yet.';
      button.disabled = !v.due;
    } catch {
      text.textContent = 'Verification status is not available in this demo.';
    }
  }

  function draw() {
    queueMicrotask(showVerification);
    set(el, html`
      <section class="card profile-head">
        ${photo ? html`<img class="avatar xl" src="${photo}" alt="Photograph of ${me.fullName}">` : html`<span class="avatar xl" aria-hidden="true">${initials(me.fullName)}</span>`}
        <div><h1>${me.fullName}</h1><p class="muted">${me.prn} · ${me.department}</p></div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Official academic information</h2><span class="badge badge-none">${icon('lock')}Institution managed</span></header>
        <dl class="details cols">${official.map(([l, v]) => html`<div><dt>${l}</dt><dd>${v}</dd></div>`)}</dl>
      </section>

      <section class="card">
        <header class="card-head"><h2>Additional information</h2>${editing ? '' : html`<button class="btn" data-edit>${icon('pencil')}Edit Profile</button>`}</header>
        <dl class="details cols">
          <div><dt>Academic year</dt><dd>${me.academicYear}</dd></div>
          <div><dt>Face dataset</dt><dd>${badge(ds.tone, ds.label, ds.icon)}</dd></div>
          <div><dt>Photographs submitted</dt><dd>${photos} of ${dataset.requiredPhotos}</dd></div>
          <div><dt>Submission date</dt><dd>${fmtDate(dataset.submittedOn)}</dd></div>
          <div><dt>Last reviewed</dt><dd>${dataset.reviewedOn ? fmtDate(dataset.reviewedOn) : '—'}</dd></div>
        </dl>
        <p class="muted small">${ds.text}</p>
        ${['needs_action', 'not_submitted'].includes(dataset.status) ? html`<div class="actions"><a class="btn" href="${window.VISIONAUTH_CONFIG.datasetCaptureUrl}">Open registration portal</a></div>` : ''}
        <h3>Personal details</h3>
        ${editing ? html`<form id="pf" novalidate><div class="form-grid">${PERSONAL.map(([k, l, type]) => html`<div class="field"><label for="${k}">${l}</label>
            <input id="${k}" name="${k}" type="${type}" value="${p[k] || ''}" maxlength="80" ${k === 'dob' ? html`max="${todayISO()}"` : ''}><small class="error" data-error="${k}" role="alert"></small></div>`)}</div>
            <p class="muted small">All fields are optional.</p>
            <div class="actions"><button class="btn btn-primary" type="submit">Save Changes</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>`
          : html`<dl class="details cols">${PERSONAL.map(([k, l]) => html`<div><dt>${l}</dt><dd>${k === 'dob' && p[k] ? fmtDate(p[k]) : p[k] || html`<span class="muted">Not added</span>`}</dd></div>`)}</dl>`}
      </section>

      <section class="card">
        <header class="card-head"><h2>Email verification</h2></header>
        <p class="muted small" id="ver-text">Checking…</p>
        <div class="actions"><button type="button" class="btn" id="ver-btn" disabled>Verify email</button></div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Change password</h2></header>
        <p class="muted small">Confirm your PRN and registered mobile number. We will email you a link to set a new password.</p>
        <form id="cpw" class="actions">
          <input name="prn" inputmode="numeric" maxlength="12" required placeholder="PRN" aria-label="PRN">
          <input name="mobile" type="tel" required placeholder="Mobile number" aria-label="Registered mobile number">
          <button class="btn">Email me the link</button>
        </form>
        <p class="small" id="cpw-msg" role="status"></p>
      </section>`);
  }

  const dirty = () => editing && $$('#pf input', el).some(i => i.value.trim() !== (p[i.name] || ''));
  const leave = async () => !dirty() || confirmDialog('Discard unsaved changes?', 'Your edits to personal information have not been saved.', 'Discard');
  setGuard(leave, dirty);

  el.addEventListener('click', async e => {
    if (e.target.closest('[data-edit]')) { editing = true; draw(); $('#pf input', el).focus(); }
    if (e.target.closest('[data-cancel]') && await leave()) { editing = false; draw(); }
  });
  el.addEventListener('click', async e => {
    if (e.target.closest('#ver-btn')) {
      const button = e.target.closest('#ver-btn');
      button.disabled = true;
      try { el.querySelector('#ver-text').textContent = await api.sendVerification(); }
      catch (err) { el.querySelector('#ver-text').textContent = err.message; button.disabled = false; }
    }
  });
  el.addEventListener('submit', async e => {
    if (e.target.id === 'cpw') {
      e.preventDefault();
      const say = text => { el.querySelector('#cpw-msg').textContent = text; };
      const button = e.target.querySelector('button');
      button.disabled = true;
      say('Please wait…');
      try { say(await api.requestPasswordLink(e.target.prn.value.trim(), e.target.mobile.value)); }
      catch (err) { say(err.message); }
      button.disabled = false;
      return;
    }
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
