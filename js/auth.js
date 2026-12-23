/* Sign-out and theme. Authentication itself belongs to the central VisionAuth login. */
import { api } from './api.js';
import { invalidate } from './store.js';
import { confirmDialog, toast, paintIcons } from './ui.js';
import { prefs, $ } from './utils.js';

export const signIn = () => location.assign(window.VISIONAUTH_CONFIG.loginUrl);

export async function logout() {
  if (!await confirmDialog('Log out?', 'You will need to sign in again to view your records.', 'Log out')) return;
  try { await api.logout(); }
  catch (e) {
    if (e.kind !== 'unauthorized') return toast('Logout failed, so your session may still be active. Please retry.', 'error');
  }
  invalidate();
  signIn();
}

export const theme = () => prefs.get('theme', 'system');
const media = matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(choice = theme()) {
  prefs.set('theme', choice);
  const dark = choice === 'dark' || (choice === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const btn = $('#theme-btn');
  if (btn) {
    btn.innerHTML = `<i data-lucide="${dark ? 'sun' : 'moon'}" aria-hidden="true"></i>`;
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    paintIcons();
  }
  window.dispatchEvent(new Event('va:theme'));
}
media.addEventListener('change', () => theme() === 'system' && applyTheme('system'));
