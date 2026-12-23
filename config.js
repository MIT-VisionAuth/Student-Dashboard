/* VisionAuth Student Portal – deployment configuration.
   This file is public. Never put secrets, API keys or database credentials here. */
window.VISIONAUTH_CONFIG = Object.freeze({
  /* "demo"       – fictional data generated in the browser; no network calls.
     "production" – real backend only. Demo data is never loaded or substituted. */
  mode: 'demo',

  apiBaseUrl: '',                 // e.g. 'https://api.example.edu'
  timeoutMs: 12000,
  csrfCookieName: 'csrftoken',    // match your backend; '' to disable
  csrfHeaderName: 'X-CSRF-Token',

  loginUrl: './login.html',       // your central VisionAuth login page
  datasetCaptureUrl: '',          // existing registration / capture module
  passwordChangeUrl: '',          // blank = not offered by the portal
  usePhotoEndpoint: true,         // only if the institution's privacy policy authorises it
  allowAttachments: true,         // discrepancy-request attachments

  institution: 'MIT Academy of Engineering, Alandi, Pune',
  appVersion: '1.0.0',

  endpoints: {
    me: '/api/student/me',
    photo: '/api/student/me/photo',
    preferences: '/api/student/preferences',
    subjects: '/api/student/subjects',
    sessions: '/api/student/attendance/sessions',
    dataset: '/api/student/dataset/status',
    timetable: '/api/student/timetable',
    notifications: '/api/student/notifications',
    requests: '/api/student/requests',
    verifySend: '/api/verification/send',
    verifyConfirm: '/api/verification/confirm',
    logout: '/api/auth/logout'
  }
});
