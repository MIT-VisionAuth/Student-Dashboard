/* Placeholder only: this portal never collects credentials. Point config.loginUrl at the central login. */
(function () {
  var cfg = window.VISIONAUTH_CONFIG, msg = document.getElementById('msg'), go = document.getElementById('go');
  if (cfg.mode === 'demo') {
    msg.textContent = 'You are signed out. Demo mode uses fictional data and needs no password.';
    go.textContent = 'Enter demo';
    go.hidden = false;
  } else if (cfg.loginUrl && !/(^|\/)login\.html$/.test(cfg.loginUrl)) {
    location.replace(cfg.loginUrl);
  } else {
    msg.textContent = 'Sign-in is not configured. Set loginUrl in config.js to the central VisionAuth login page.';
  }
})();
