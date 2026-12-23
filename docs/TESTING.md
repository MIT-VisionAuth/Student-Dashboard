# Test results – 23 December 2026

## Automated unit tests: 15/15 passed (`node --test tests/*.test.mjs`)
Counting rules, pending/cancelled exclusion, leave policies, pooled overall, truncation, recovery
calculator against brute force, leap years and month lengths, date boundaries, CSV and HTML escaping,
demo-data consistency across different dates.

## Browser tests: 40/40 passed (headless Chromium, 1366 px and 360 px)
- [x] All routes load; no page-level horizontal overflow
- [x] Search and filters; subject panel; calculator; session details; Escape closes dialogs
- [x] Month navigation and limits; subject filter; daily list; multiple sessions per day; arrow keys
- [x] Discrepancy prefill, validation, submit, tracking, duplicate block
- [x] Profile validation, unsaved-changes warning, save
- [x] Verification: wrong code, resend countdown, correct code
- [x] Notifications dropdown, mark all read, filters
- [x] CSV and PDF download; invalid date range
- [x] Dataset needs action → simulated resubmission → under review
- [x] Offline, server error, expired session, forbidden, maintenance, no subjects, no attendance
- [x] Sidebar collapse persists, dark mode, logout, mobile drawer
- [x] No console errors

## Other checks
- [x] Production mode against a stand-in API: pages load, demo data never requested, markup in a name shown as text
- [x] Unconfigured and 503 production states show errors, not demo data
- [x] Demo runs under the deployment Content-Security-Policy
- [x] Text colour pairs meet 4.5:1 in light and dark (lowest 4.79:1)

## Not tested
- [ ] Real VisionAuth backend, authentication, or server-side authorisation
- [ ] Safari, Firefox, real Android or iPhone devices
- [ ] Screen readers and a full WCAG 2.2 AA audit
- [ ] Actual GitHub Pages, Vercel or Netlify deployment; VS Code Live Server (a plain local HTTP server was used)
- [ ] Verification code expiry and verification-link flow in the browser
- [ ] Print layout on paper; load and security testing
