/* Face Dataset status. Capture is handled by the existing VisionAuth registration module;
   this page never requests camera access and never receives embeddings or scores. */
import { html, $ } from './utils.js';
import { isDemo } from './api.js';
import { load, invalidate } from './store.js';
import { fmtDate } from './calendar.js';
import { icon, set, dialog, pageHead, badge, toast } from './ui.js';
import { DATASET } from './dashboard.js';
import { openSupportForm } from './requests.js';

const PHOTO = { accepted: ['good', 'Accepted'], submitted: ['info', 'Submitted'], rejected: ['low', 'Retake needed'], missing: ['none', 'Not submitted'] };

export async function datasetPage({ el, alive, rerender }) {
  invalidate('dataset');
  const d = await load('dataset');
  if (!alive()) return;
  const meta = DATASET[d.status];
  const done = d.photos.filter(p => ['accepted', 'submitted'].includes(p.state)).length;
  const redo = d.photos.filter(p => p.state === 'rejected');
  const canCapture = ['needs_action', 'not_submitted'].includes(d.status);
  const step = { not_submitted: 0, needs_action: 1, under_review: 2, approved: 3 }[d.status];

  set(el, html`
    ${pageHead('Face Dataset', 'Photographs used to recognise you for attendance')}
    <section class="card dataset-hero tone-${meta.tone}">
      <span class="hero-icon">${icon(meta.icon)}</span>
      <div><h2>${meta.label}</h2><p>${meta.text}</p></div>
      ${canCapture ? html`<button class="btn btn-primary" data-capture>${icon('camera')}${d.status === 'not_submitted' ? 'Start registration' : 'Retake Photos'}</button>` : ''}
    </section>
    <ol class="steps" aria-label="Registration progress">${['Capture photographs', 'Submit', 'Administrator review', 'Approved'].map((s, i) =>
      html`<li class="${i < step || d.status === 'approved' ? 'done' : i === step ? 'current' : ''}" ${i === step ? html`aria-current="step"` : ''}><span>${i + 1}</span>${s}</li>`)}</ol>
    ${d.feedback ? html`<p class="notice notice-error">${icon('message-square-warning')}<span><strong>Reviewer feedback:</strong> ${d.feedback}</span></p>` : ''}
    <div class="grid cols-2">
      <section class="card"><header class="card-head"><h2>Submission</h2></header>
        <dl class="details cols">
          <div><dt>Status</dt><dd>${badge(meta.tone, meta.label, meta.icon)}</dd></div>
          <div><dt>Photographs submitted</dt><dd>${done} of ${d.requiredPhotos} required</dd></div>
          <div><dt>Submission date</dt><dd>${fmtDate(d.submittedOn)}</dd></div>
          <div><dt>Last reviewed</dt><dd>${fmtDate(d.reviewedOn)}</dd></div>
        </dl></section>
      <section class="card"><header class="card-head"><h2>Required photographs</h2></header>
        <ul class="list">${d.photos.map(p => html`<li><div><strong>${p.label}</strong>${p.reason ? html`<span class="small muted">${p.reason}</span>` : ''}</div>${badge(...PHOTO[p.state])}</li>`)}</ul></section>
    </div>
    <section class="card"><header class="card-head"><h2>${canCapture ? 'How to take your photographs' : 'About your data'}</h2></header>
      ${canCapture ? html`<ul class="bullets"><li>Face the light source; avoid strong backlight.</li><li>Remove masks, sunglasses and caps.</li><li>Keep only your face in frame and follow each angle prompt.</li></ul>`
        : html`<p class="muted">Your photographs are used only as described in the privacy notice. Facial templates and recognition scores are never shown or downloadable here.</p>`}
      <div class="actions"><a class="btn" href="#/settings?section=privacy">${icon('shield')}Privacy information</a><button class="btn" data-help>${icon('life-buoy')}Ask about my dataset</button></div>
    </section>`);

  el.addEventListener('click', e => {
    if (e.target.closest('[data-help]')) openSupportForm('dataset');
    if (!e.target.closest('[data-capture]')) return;
    if (!isDemo) {
      const url = window.VISIONAUTH_CONFIG.datasetCaptureUrl;
      return url ? location.assign(url) : toast('The capture module has not been configured. Please contact support.', 'error');
    }
    const names = (redo.length ? redo : d.photos).map(p => p.label).join(', ');
    let timer;
    const dlg = dialog({
      title: 'Capture module (simulated)',
      body: html`<p>In production this opens the existing VisionAuth capture module for: <strong>${names}</strong>. The camera is requested only there.</p>
        <p class="notice">${icon('flask-conical')}Demo mode: no camera is used and no image is captured.</p>
        <progress id="up" max="100" value="0" hidden aria-label="Resubmission progress"></progress><p id="upt" role="status"></p>`,
      footer: html`<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-sim>Simulate resubmission</button>`,
      onClose: () => clearInterval(timer)
    });
    $('[data-sim]', dlg.el).addEventListener('click', ev => {
      ev.currentTarget.disabled = true;
      const bar = $('#up', dlg.el); bar.hidden = false;
      timer = setInterval(async () => {
        bar.value += 10; $('#upt', dlg.el).textContent = `Uploading… ${bar.value}%`;
        if (bar.value < 100) return;
        clearInterval(timer);
        const { demo } = await import('./mock-server.js'); // demo mode only
        demo.resubmit(); dlg.close(); toast('Submitted. Awaiting review.'); rerender();
      }, 120);
    });
  });
}
