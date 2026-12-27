/* Appearance, notification preferences, account, privacy, help. */
import { html, $$ } from './utils.js';
import { load } from './store.js';
import { icon, set, pageHead, badge } from './ui.js';
import { theme, applyTheme } from './auth.js';

const FAQ = [
  ['Why does a section say No data yet?', 'Its backend has not been connected.'],
  ['Can I change my name or PRN?', 'These are managed by the institution. Contact your department.']
];

export async function settingsPage({ el, params, alive }) {
  const me = await load('me');
  if (!alive()) return;
  set(el, html`
    ${pageHead('Settings', 'Preferences, security, privacy and help')}
    <section class="card" id="appearance"><header class="card-head"><h2>Appearance</h2></header>
      <fieldset class="radios"><legend class="sr-only">Theme</legend>${[['light', 'Light mode', 'sun'], ['dark', 'Dark mode', 'moon'], ['system', 'System default', 'monitor']].map(([v, l, i]) =>
        html`<label><input type="radio" name="theme" value="${v}" ${theme() === v ? 'checked' : ''}>${icon(i)}${l}</label>`)}</fieldset></section>

    <section class="card" id="security"><header class="card-head"><h2>Account and security</h2></header>
      <ul class="list"><li><div><strong>${me.email}</strong></div>${badge('good', 'Verified')}</li></ul></section>

    <section class="card" id="privacy"><header class="card-head"><h2>Privacy</h2></header>
      <p class="notice">${icon('info')}Draft wording. The institution must approve the final privacy notice before real student data is processed.</p>
      <dl class="details">
        <div><dt>How facial data is used</dt><dd>Your registration photographs are used to recognise you and record attendance.</dd></div>
        <div><dt>Purpose of collection</dt><dd>Academic attendance management. Use for any other purpose requires a separate notice and lawful basis.</dd></div>
        <div><dt>Retention</dt><dd>To be defined by the institution, including when photographs and templates are deleted after you leave.</dd></div>
        <div><dt>Who has access</dt><dd>Authorised administrators review datasets; assigned faculty see attendance for their classes. Exact roles are to be confirmed.</dd></div>
      </dl></section>

    <section class="card" id="support"><header class="card-head"><h2>Help and support</h2></header>
      ${FAQ.map(([q, a]) => html`<details class="faq"><summary>${q}</summary><p>${a}</p></details>`)}</section>`);

  $$('[name=theme]', el).forEach(r => r.addEventListener('change', () => applyTheme(r.value)));
  const section = params.get('section');
  if (section) document.getElementById(section)?.scrollIntoView();
}
