/* Reusable UI components. */
import { html, $, raw } from './utils.js';
import { band, formatPercent } from './calc.js';

export const icon = name => html`<i data-lucide="${name}" aria-hidden="true"></i>`;
export const paintIcons = () => window.lucide?.createIcons();

export const BAND = {
  good: { label: 'On track', icon: 'check-circle-2' },
  warn: { label: 'Close to minimum', icon: 'alert-triangle' },
  low: { label: 'Below minimum', icon: 'alert-circle' },
  none: { label: 'No records yet', icon: 'minus-circle' }
};
export const STATUS = {
  present: { label: 'Present', mark: '1' }, absent: { label: 'Absent', mark: '0' },
  leave: { label: 'Approved leave', mark: 'L' }, pending: { label: 'Pending', mark: '•' },
  scheduled: { label: 'Scheduled', mark: '' }, cancelled: { label: 'Cancelled', mark: '–' },
  rescheduled: { label: 'Rescheduled', mark: '–' }, not_conducted: { label: 'Not conducted', mark: '–' }
};

export const badge = (tone, text, ic) => html`<span class="badge badge-${tone}">${ic ? icon(ic) : ''}${text}</span>`;
export const bandBadge = b => badge(b, BAND[b].label, BAND[b].icon);
export const statusBadge = s => badge(`s-${s}`, STATUS[s]?.label || s);

export function progress(percent, policy = {}, label) {
  const known = policy.threshold !== undefined;
  const b = known ? band(percent, policy.threshold, policy.warningMargin) : 'nodata';
  const angle = Math.PI * (1 - policy.threshold / 100);
  const at = r => [(60 + r * Math.cos(angle)).toFixed(1), (62 - r * Math.sin(angle)).toFixed(1)];
  const [x1, y1] = at(42), [x2, y2] = at(58);
  return html`<svg class="gauge" viewBox="0 0 120 68" role="img" aria-label="${label}: ${percent === null ? 'no data yet' : formatPercent(percent)}">
    <path class="gauge-track" d="M10 62 A50 50 0 0 1 110 62"/>
    ${percent ? html`<path class="gauge-fill stroke-${b}" d="M10 62 A50 50 0 0 1 110 62" pathLength="100" stroke-dasharray="${percent} 100"/>` : ''}
    ${known ? html`<line class="gauge-mark" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>` : ''}
    <text x="60" y="60">${formatPercent(percent)}</text></svg>`;
}

/* Numbers rise from zero over 1.2 s. The last frame restores the exact original text. */
const FIGURES = '.stat strong, .gauge text, .counts dd, .list .right strong, .matrix .total strong, .matrix .total small, .matrix tfoot td:not(.total), .table td, #c-out strong';
export function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll(FIGURES).forEach(el => {
    const end = el.textContent;
    if (!/^[\d./% ]*\d[\d./% ]*$/.test(end)) return; // figures only, never dates or names
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - start) / 1200));
      el.textContent = t === 1 ? end : end.replace(/\d+(\.\d+)?/g, (n, d) => (n * (1 - (1 - t) ** 3)).toFixed(d ? d.length - 1 : 0));
      if (t < 1) requestAnimationFrame(step);
    };
    step(start);
  });
}

export const empty = (ic, title, text, action = '') => html`<div class="state">${icon(ic)}<h3>${title}</h3><p>${text}</p>${action}</div>`;

export const skeleton = () => html`<div aria-busy="true" aria-label="Loading">
  <div class="sk sk-title"></div><div class="sk sk-line"></div>
  <div class="grid cols-3">${[1, 2, 3].map(() => html`<div class="sk sk-card"></div>`)}</div>
  <div class="sk sk-block"></div></div>`;

export function toast(message, tone = 'success') {
  const el = document.createElement('div');
  el.className = `toast toast-${tone}`;
  el.innerHTML = String(html`${icon(tone === 'error' ? 'alert-circle' : tone === 'info' ? 'info' : 'check-circle-2')}<span>${message}</span>`);
  $('#toasts').append(el);
  paintIcons();
  setTimeout(() => el.remove(), 4500);
}

/** Native <dialog>: focus trapping, Escape and focus restoration come from the browser. */
export function dialog({ title, body, footer = '', side = false, onClose, guard }) {
  const opener = document.activeElement;
  const d = document.createElement('dialog');
  d.className = side ? 'dialog panel' : 'dialog';
  d.setAttribute('aria-labelledby', 'dlg-title');
  d.innerHTML = String(html`<div class="dialog-box">
    <header class="dialog-head"><h2 id="dlg-title">${title}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
    <div class="dialog-body">${body}</div>${footer ? html`<footer class="dialog-foot">${footer}</footer>` : ''}</div>`);
  document.body.append(d);
  const close = () => d.open && d.close();
  const attempt = async () => { if (!guard || await guard()) close(); };
  d.addEventListener('close', () => { d.remove(); onClose?.(); if (opener?.isConnected) opener.focus(); });
  d.addEventListener('cancel', e => { e.preventDefault(); attempt(); });
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) attempt(); });
  d.showModal();
  paintIcons();
  countUp(d);
  return { el: d, close };
}

export function confirmDialog(title, text, okLabel = 'Confirm') {
  return new Promise(resolve => {
    let answer = false;
    const d = dialog({
      title, body: html`<p>${text}</p>`,
      footer: html`<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${okLabel}</button>`,
      onClose: () => resolve(answer)
    });
    $('[data-ok]', d.el).addEventListener('click', () => { answer = true; d.close(); });
  });
}

export const pageHead = (title, sub, actions = '') => html`<div class="page-head"><div><h1>${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : ''}</div>${actions ? html`<div class="page-actions">${actions}</div>` : ''}</div>`;
export const set = (el, content) => { el.innerHTML = String(content); paintIcons(); countUp(el); };
export { raw };
