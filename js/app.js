/* Application shell: sidebar, top bar, menus. */
import { html, $, $$, prefs, initials } from './utils.js';
import { api, sb, isRegistered } from './api.js';
import { load, onSync, lastSync } from './store.js';
import * as store from './store.js';
import { paintIcons, set, icon } from './ui.js';
import { startRouter, refresh } from './router.js';
import { applyTheme, logout, signIn } from './auth.js';
import { overview } from './dashboard.js';
import { attendancePage } from './attendance.js';
import { timetablePage } from './timetable.js';
import { profilePage } from './profile.js';
import { requestsPage } from './requests.js';
import { notificationsPage, refreshBadge } from './notifications.js';
import { reportsPage } from './reports.js';
import { settingsPage } from './settings.js';
import { fmtStamp } from './calendar.js';

const NAV = [['overview', 'Home', 'house'], ['attendance', 'My Attendance', 'calendar-check'], ['timetable', 'My Timetable', 'calendar-days'],
  ['requests', 'Requests & Support', 'life-buoy']];
const ROUTES = {
  overview: { title: 'Home', render: overview }, attendance: { title: 'My Attendance', render: attendancePage },
  reports: { title: 'Reports', parent: 'attendance', render: reportsPage }, timetable: { title: 'My Timetable', render: timetablePage },
  profile: { title: 'My Profile', render: profilePage }, dataset: { title: 'My Profile', render: profilePage },
  requests: { title: 'Requests & Support', render: requestsPage }, notifications: { title: 'Notifications', render: notificationsPage },
  settings: { title: 'Settings', render: settingsPage }
};

const shell = $('#shell');
const sidebar = $('#sidebar');
const mobile = matchMedia('(max-width: 900px)');

set($('#nav'), html`${NAV.map(([id, label, ic]) => html`<li><a href="#/${id}" data-nav="${id}" data-tooltip="${label}">${icon(ic)}<span class="label">${label}</span></a></li>`)}`);

/* Desktop: icons only, opening on hover or keyboard focus, unless pinned. Mobile: drawer. */
let pinned = prefs.get('pinned', 'false') === 'true';
let peek = false;
set($('#pin-btn'), html`${icon('pin')}<span class="label"></span>`);
function drawSidebar() {
  shell.classList.toggle('pinned', pinned);
  shell.classList.toggle('collapsed', !pinned && !peek);
}
function setPinned(on) {
  pinned = on;
  const b = $('#pin-btn'), label = on ? 'Unpin sidebar' : 'Pin sidebar';
  b.setAttribute('aria-pressed', on);
  b.querySelector('.label').textContent = label; // only the text changes, so hover tracking is not lost
  drawSidebar();
}
const setPeek = on => { peek = on; drawSidebar(); };
function setDrawer(open) {
  shell.classList.toggle('drawer-open', open);
  $('#menu-btn').setAttribute('aria-expanded', open);
  sidebar.inert = mobile.matches && !open;
  $('#content').inert = mobile.matches && open;
  if (open) $('#nav a').focus();
}
$('#pin-btn').addEventListener('click', () => { setPinned(!pinned); prefs.set('pinned', pinned); });
sidebar.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setPeek(true); });
sidebar.addEventListener('pointerleave', () => setPeek(false));
sidebar.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) setPeek(true); });
sidebar.addEventListener('focusout', e => { if (!sidebar.contains(e.relatedTarget)) setPeek(false); });
$('#menu-btn').addEventListener('click', () => setDrawer(true));
$('#scrim').addEventListener('click', () => { setDrawer(false); $('#menu-btn').focus(); });
$('#nav').addEventListener('click', () => { if (mobile.matches) setDrawer(false); });
mobile.addEventListener('change', () => setDrawer(false));
setPinned(pinned);
setDrawer(false);

function toggleMenu(open) {
  $('#profile-menu').hidden = !open;
  $('#profile-btn').setAttribute('aria-expanded', open);
}
document.addEventListener('click', e => {
  if (e.target.closest('#profile-btn')) toggleMenu($('#profile-menu').hidden);
  else if (!e.target.closest('#profile-menu') || e.target.closest('a, button')) toggleMenu(false);
  if (e.target.closest('[data-logout-shell]')) logout();
  document.querySelectorAll('details.filter[open]').forEach(d => { if (e.target.isConnected && !d.contains(e.target)) d.open = false; });
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (!$('#profile-menu').hidden) { toggleMenu(false); $('#profile-btn').focus(); }
  if (peek) setPeek(false);
  if (shell.classList.contains('drawer-open')) { setDrawer(false); $('#menu-btn').focus(); }
});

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
    $('#avatar').textContent = initials(me.fullName);
    $('#who').textContent = me.fullName;
    set($('#context'), html`${[me.yearOfStudy, me.department, `Division ${me.division}`, `Batch ${me.practicalBatch}`].map(v => html`<li>${v}</li>`)}`);
  } catch { /* the page view reports the error */ }
}

$('#institution').textContent = window.VISIONAUTH_CONFIG.institution;
applyTheme();

function verifyScreen(email) {
  const box = document.createElement('div');
  box.style.padding = '24px';
  box.innerHTML = `<h2>Verify your college email</h2><p></p>
    <button class="btn btn-primary" data-send>Send verification link</button> <button class="btn" data-done>I have verified</button> <button class="btn" data-out>Sign out</button>
    <p role="status"></p>`;
  const [intro, status] = box.querySelectorAll('p');
  intro.textContent = `The dashboard opens after you open the link sent to ${email}.`;
  box.querySelector('[data-send]').onclick = async e => {
    e.target.disabled = true;
    try { status.textContent = await api.sendVerification(); } catch (err) { status.textContent = err.message; }
    setTimeout(() => { e.target.disabled = false; }, 60000);
  };
  box.querySelector('[data-done]').onclick = () => location.reload();
  box.querySelector('[data-out]').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); signIn(); };
  document.body.append(box);
}

/* Nothing is shown until the visitor is a signed-in, fully registered student. */
async function allowed() {
  const cfg = window.VISIONAUTH_CONFIG;
  if (cfg.demoMode && !cfg.requireSignIn) return true;
  const { data } = await sb.auth.getUser(); // checked with the server
  if (!data.user) return signIn();
  if (data.user.app_metadata?.role === 'faculty') return location.replace(cfg.facultyDashboardUrl);
  if (data.user.app_metadata?.must_change_password) return location.replace(`${cfg.loginUrl}reset.html?first=1`);
  const mail = await api.verification();
  if (!mail.verified && mail.registered) return verifyScreen(data.user.email);
  if (!await isRegistered()) return location.replace(cfg.datasetCaptureUrl);
  return true;
}
sb?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') signIn(); });
try {
  if (await allowed()) {
    shell.hidden = false;
    $('#sample-flag').hidden = !window.VISIONAUTH_CONFIG.demoMode;
    startRouter(ROUTES, (name, route) => {
      const active = route?.parent || name;
      $$('[data-nav]').forEach(a => a.dataset.nav === active ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
      const title = route?.title || 'Not found';
      $('#crumb').textContent = title;
      document.title = `${title} · VisionAuth Student Portal`;
      fillIdentity();
      refreshBadge();
      paintIcons();
    });
  }
} catch (error) {
  console.error(error);
  const box = document.createElement('div');
  box.style.padding = '24px';
  box.innerHTML = `<h2>Could not check your account</h2><p></p>
    <button class="btn btn-primary" data-retry>Try again</button> <button class="btn" data-out>Sign out</button>`;
  box.querySelector('p').textContent = error.message;
  box.querySelector('[data-retry]').onclick = () => location.reload();
  box.querySelector('[data-out]').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); signIn(); };
  shell.hidden = true;
  document.body.append(box);
}
