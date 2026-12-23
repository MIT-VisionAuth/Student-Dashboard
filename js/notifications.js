/* Notification dropdown and full page. */
import { html, $, plural } from './utils.js';
import { api } from './api.js';
import { load, invalidate } from './store.js';
import { fmtStamp } from './calendar.js';
import { icon, set, empty, pageHead, toast } from './ui.js';

export const CATEGORIES = {
  attendance: ['Attendance', 'calendar-check'], low: ['Low attendance', 'triangle-alert'], dataset: ['Facial dataset', 'scan-face'],
  request: ['Requests', 'flag'], timetable: ['Timetable', 'calendar-clock'], announcement: ['Announcements', 'megaphone'], account: ['Account', 'user-check']
};

export async function refreshBadge() {
  let unread = 0;
  try { unread = (await load('notifications')).items.filter(n => !n.read).length; } catch { /* shown by the page itself */ }
  document.querySelectorAll('[data-unread]').forEach(el => { el.textContent = unread > 9 ? '9+' : unread; el.hidden = !unread; });
  $('#bell')?.setAttribute('aria-label', unread ? `Notifications, ${unread} unread` : 'Notifications');
}

export async function markRead(ids) {
  try {
    await Promise.all(ids.map(id => api.markRead(id)));
  } catch (e) { toast(e.message, 'error'); }
  invalidate('notifications');
  await refreshBadge();
}

const item = n => {
  const [label, ic] = CATEGORIES[n.category] || ['General', 'bell'];
  const link = /^#\//.test(n.link || '') ? n.link : '#/notifications';
  return html`<li class="note ${n.read ? '' : 'unread'}">
    <span class="note-icon">${icon(ic)}</span>
    <div><a href="${link}" data-note="${n.id}" data-unread-item="${String(!n.read)}"><strong>${n.title}</strong></a><p>${n.body}</p><span class="muted small">${label} · ${fmtStamp(n.at)}${n.read ? '' : ' · Unread'}</span></div>
    ${n.read ? '' : html`<button class="icon-btn" data-read="${n.id}" aria-label="Mark “${n.title}” as read" title="Mark as read">${icon('check')}</button>`}</li>`;
};

export async function drawDropdown(box) {
  try {
    const { items } = await load('notifications');
    set(box, html`<div class="pop-head"><strong>Notifications</strong>${items.some(n => !n.read) ? html`<button class="btn btn-quiet btn-small" data-all>Mark all as read</button>` : ''}</div>
      ${items.length ? html`<ul class="notes compact">${items.slice(0, 5).map(item)}</ul>` : html`<p class="muted pad">You’re all caught up.</p>`}
      <a class="pop-foot" href="#/notifications">View all notifications</a>`);
  } catch (e) { set(box, html`<p class="muted pad">${e.message}</p>`); }
}

export async function handleNoteClick(e, redraw) {
  const one = e.target.closest('[data-read]');
  if (one) { e.stopPropagation(); await markRead([one.dataset.read]); return redraw(); }
  if (e.target.closest('[data-all]')) {
    e.stopPropagation();
    const { items } = await load('notifications');
    await markRead(items.filter(n => !n.read).map(n => n.id));
    return redraw();
  }
  const link = e.target.closest('[data-note]');
  if (link && link.dataset.unreadItem === 'true') markRead([link.dataset.note]);
}

export async function notificationsPage({ el, alive }) {
  invalidate('notifications');
  await load('notifications');
  if (!alive()) return;
  refreshBadge();
  let filter = 'all';
  const draw = async () => {
    const { items } = await load('notifications');
    const list = items.filter(n => filter === 'all' || (filter === 'unread' ? !n.read : n.category === filter));
    const unread = items.filter(n => !n.read).length;
    set(el, html`
      ${pageHead('Notifications', plural(unread, 'unread notification'), unread ? html`<button class="btn" data-all>${icon('check-check')}Mark all as read</button>` : '')}
      <div class="chips" role="group" aria-label="Filter by category">${[['all', 'All'], ['unread', 'Unread'], ...Object.entries(CATEGORIES).map(([k, v]) => [k, v[0]])].map(([k, l]) => html`<button data-cat="${k}" aria-pressed="${String(k === filter)}">${l}</button>`)}</div>
      ${list.length ? html`<ul class="notes card">${list.map(item)}</ul>` : empty('bell-off', 'Nothing here', 'There are no notifications in this category.')}`);
  };
  el.addEventListener('click', e => {
    const c = e.target.closest('[data-cat]');
    if (c) { filter = c.dataset.cat; draw().then(() => $(`[data-cat="${filter}"]`, el)?.focus()); return; }
    handleNoteClick(e, draw);
  });
  await draw();
}
