/* Runs before first paint to avoid a theme flash; also explains the file:// limitation. */
(function () {
  var t = 'system';
  try { t = localStorage.getItem('va.theme') || 'system'; } catch (e) { /* ignore */ }
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (location.protocol === 'file:') {
    addEventListener('DOMContentLoaded', function () {
      document.body.innerHTML = '<p style="font:16px system-ui;padding:32px;max-width:520px">This portal must be served over HTTP. In VS Code, right-click <b>index.html</b> and choose <b>Open with Live Server</b>, or run <code>python -m http.server</code> in this folder.</p>';
    });
  }
})();
