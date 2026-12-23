/* Application shell: sidebar, top bar, menus. */
import { html, $, $$, prefs, initials } from './utils.js';
import { isDemo } from './api.js';
import { load, onSync, lastSync } from './store.js';
import * as store from './store.js';
import { paintIcons, set, icon } from './ui.js';
import { startRouter, refresh } from './router.js';
import { applyTheme, logout } from './auth.js';
import { overview } from './dashboard.js';
import { attendancePage } from './attendance.js';
import { timetablePage } from './timetable.js';
import { profilePage } from './profile.js';
import { datasetPage } from './dataset.js';
import { requestsPage } from './requests.js';
import { notificationsPage, refreshBadge, drawDropdown, handleNoteClick } from './notifications.js';
import { reportsPage } from './reports.js';
import { settingsPage } from './settings.js';
import { fmtStamp } from './calendar.js';

const NAV = [['overview', 'Overview', 'layout-dashboard'], ['attendance', 'My Attendance', 'calendar-check'], ['timetable', 'My Timetable', 'calendar-days'],
  ['profile', 'My Profile', 'user-round'], ['dataset', 'Face Dataset', 'scan-face'], ['requests', 'Requests & Support', 'life-buoy'],
  ['notifications', 'Notifications', 'bell'], ['settings', 'Settings', 'settings']];
const ROUTES = {
  overview: { title: 'Overview', render: overview }, attendance: { title: 'My Attendance', render: attendancePage },
  reports: { title: 'Reports', parent: 'attendance', render: reportsPage }, timetable: { title: 'My Timetable', render: timetablePage },
  profile: { title: 'My Profile', render: profilePage }, dataset: { title: 'Face Dataset', render: datasetPage },
  requests: { title: 'Requests & Support', render: requestsPage }, notifications: { title: 'Notifications', render: notificationsPage },
  settings: { title: 'Settings', render: settingsPage }
};

const shell = $('#shell');
const sidebar = $('#sidebar');
const mobile = matchMedia('(max-width: 900px)');

set($('#nav'), html`${NAV.map(([id, label, ic]) => html`<li><a href="#/${id}" data-nav="${id}" data-tooltip="${label}">${icon(ic)}<span class="label">${label}</span>${id === 'notifications' ? html`<span class="count" data-unread hidden></span>` : ''}</a></li>`)}`);

/* Sidebar collapse (desktop/tablet) and drawer (mobile) */
function setCollapsed(on, save = true) {
  shell.classList.toggle('collapsed', on);
  const b = $('#collapse-btn');
  b.setAttribute('aria-expanded', !on);
  b.setAttribute('aria-label', on ? 'Expand sidebar' : 'Collapse sidebar');
  set(b, html`${icon(on ? 'panel-left-open' : 'panel-left-close')}<span class="label">Collapse</span>`);
  if (save) prefs.set('sidebar', on ? 'collapsed' : 'open');
}
function setDrawer(open) {
  shell.classList.toggle('drawer-open', open);
  $('#menu-btn').setAttribute('aria-expanded', open);
  sidebar.inert = mobile.matches && !open;
  $('#content').inert = mobile.matches && open;
  if (open) $('#nav a').focus();
}
$('#collapse-btn').addEventListener('click', () => setCollapsed(!shell.classList.contains('collapsed')));
$('#menu-btn').addEventListener('click', () => setDrawer(true));
$('#scrim').addEventListener('click', () => { setDrawer(false); $('#menu-btn').focus(); });
$('#nav').addEventListener('click', () => { if (mobile.matches) setDrawer(false); });
mobile.addEventListener('change', () => setDrawer(false));
setCollapsed(prefs.get('sidebar', matchMedia('(max-width: 1100px)').matches ? 'collapsed' : 'open') === 'collapsed', false);
setDrawer(false);

/* Top bar menus */
const menus = [['#bell', '#bell-pop'], ['#avatar-btn', '#user-pop']];
function closeMenus(except) {
  menus.forEach(([b, p]) => { if (p !== except) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
}
menus.forEach(([b, p]) => $(b).addEventListener('click', async () => {
  const open = $(p).hidden;
  closeMenus(p);
  $(p).hidden = !open;
  $(b).setAttribute('aria-expanded', open);
  if (open && p === '#bell-pop') await drawDropdown($(p));
}));
$('#bell-pop').addEventListener('click', e => handleNoteClick(e, () => drawDropdown($('#bell-pop'))));
document.addEventListener('click', e => {
  if (!e.target.closest('.menu-wrap') && e.target.isConnected) closeMenus();
  if (e.target.closest('.popover a')) closeMenus();
  if (e.target.closest('[data-logout-shell]')) { closeMenus(); logout(); }
  document.querySelectorAll('details.filter[open]').forEach(d => { if (e.target.isConnected && !d.contains(e.target)) d.open = false; });
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  const open = menus.find(([, p]) => !$(p).hidden);
  if (open) { closeMenus(); $(open[0]).focus(); }
  if (shell.classList.contains('drawer-open')) { setDrawer(false); $('#menu-btn').focus(); }
});

$('#theme-btn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
$('#refresh-btn').addEventListener('click', () => refresh().then(refreshBadge));
$('#skip').addEventListener('click', e => { e.preventDefault(); $('#main').focus(); });
onSync(() => { $('#synced').textContent = `Synced ${fmtStamp(store.lastSync)}`; });
window.addEventListener('va:changed', () => { refreshBadge(); if (location.hash.startsWith('#/requests')) refresh(); });
window.addEventListener('va:theme', () => { if (/^#?\/?(overview)?$/.test(location.hash)) refresh(); });
window.addEventListener('offline', () => { $('#offline').hidden = false; });
window.addEventListener('online', () => { $('#offline').hidden = true; });

async function fillIdentity() {
  try {
    const me = await load('me');
    $('#term').textContent = `AY ${me.academicYear} · Semester ${me.semester}`;
    $('#avatar-btn .avatar').textContent = initials(me.fullName);
    $('#who').textContent = me.fullName;
  } catch { /* the page view reports the error */ }
}

$('#demo-flag').hidden = !isDemo;
$('#institution').textContent = window.VISIONAUTH_CONFIG.institution;
$('#version').textContent = `Version ${window.VISIONAUTH_CONFIG.appVersion}`;
applyTheme();

startRouter(ROUTES, (name, route) => {
  const active = route?.parent || name;
  $$('[data-nav]').forEach(a => a.dataset.nav === active ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const title = route?.title || 'Not found';
  $('#crumb').textContent = route?.parent ? `${ROUTES[route.parent].title} / ${title}` : title;
  document.title = `${title} · VisionAuth Student Portal`;
  closeMenus();
  fillIdentity();
  refreshBadge();
  paintIcons();
});
