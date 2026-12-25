/* Hash router (works on any static host) with loading, error and unsaved-change handling. */
import { html, $ } from './utils.js';
import { set, skeleton, empty, toast } from './ui.js';
import { destroyCharts } from './charts.js';
import { invalidate } from './store.js';

let routes = {}, onRoute, token = 0, guard = null, isDirty = null, current = '', reverting = false;

export function setGuard(fn, dirtyFn) { guard = fn; isDirty = dirtyFn; }
window.addEventListener('beforeunload', e => { if (isDirty?.()) e.preventDefault(); });

const parse = hash => {
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  return { name: path || 'overview', params: new URLSearchParams(query) };
};

const ERRORS = {
  offline: ['wifi-off', 'Network unavailable', 'retry'], timeout: ['timer-off', 'Request timed out', 'retry'],
  unauthorized: ['lock', 'Session expired', 'signin'], forbidden: ['shield-x', 'Access denied', 'home'],
  maintenance: ['wrench', 'Under maintenance', 'retry'], server: ['server-crash', 'Server error', 'retry'],
  ratelimit: ['hourglass', 'Please slow down', 'retry'], config: ['settings', 'Configuration problem', 'retry'],
  nobackend: ['database', 'No data yet', 'home'], unregistered: ['user-plus', 'Registration incomplete', 'register'],
  unverified: ['mail', 'Email not verified', 'register']
};

async function show(moveFocus) {
  const mine = ++token;
  const { name, params } = parse(location.hash);
  const route = routes[name];
  guard = isDirty = null;
  current = location.hash;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const main = $('#main');
  destroyCharts(main);
  const el = document.createElement('div'); // fresh node per page, so listeners never pile up
  el.className = 'page';
  main.replaceChildren(el);
  onRoute(name, route);
  if (!route) return set(el, empty('map-pin-off', 'Page not found', 'That page does not exist.', html`<a class="btn btn-primary" href="#/overview">Go to Home</a>`));
  set(el, skeleton());
  const alive = () => mine === token;
  try {
    await route.render({ el, params, alive, rerender: () => alive() && show(false) });
    if (alive() && moveFocus) main.focus({ preventScroll: true });
  } catch (e) {
    if (!alive()) return;
    console.warn('Page failed to load:', e.message);
    const [ic, title, action] = ERRORS[e.kind] || ['alert-octagon', 'Something went wrong', 'retry'];
    const button = action === 'signin' ? html`<button class="btn btn-primary" data-act="signin">Sign in again</button>`
      : action === 'register' ? html`<a class="btn btn-primary" href="${window.VISIONAUTH_CONFIG.datasetCaptureUrl}">Go to registration</a>`
      : action === 'home' ? html`<a class="btn" href="#/overview">Go to Home</a>`
      : html`<button class="btn btn-primary" data-act="retry">Try again</button>`;
    set(el, empty(ic, title, e.kind ? e.message : 'The page could not be displayed.', button));
    el.addEventListener('click', async ev => {
      const act = ev.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      invalidate();
      if (act === 'signin') location.assign(window.VISIONAUTH_CONFIG.loginUrl);
      else { show(true); toast('Retrying…', 'info'); }
    });
  }
  window.scrollTo(0, 0);
  if (alive() && params.get('section')) document.getElementById(params.get('section'))?.scrollIntoView();
}

export const refresh = async () => { if (!onRoute) return; invalidate(); await show(false); };

export function startRouter(map, hook) {
  routes = map; onRoute = hook;
  window.addEventListener('hashchange', async () => {
    if (reverting) { reverting = false; return; }
    if (location.hash === '#main') { history.replaceState(null, '', current); $('#main').focus(); return; }
    if (guard && isDirty?.()) {
      const target = location.hash;
      reverting = true; location.hash = current;
      if (await guard()) { guard = isDirty = null; location.hash = target; }
      return;
    }
    show(true);
  });
  show(false);
}
