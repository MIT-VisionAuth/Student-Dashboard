# Security and privacy notes

## Done in the frontend
- All dynamic text is HTML-escaped by the `html` template helper; notification links are limited to in-app routes.
- CSV export neutralises formula injection.
- No tokens or student records in localStorage (only theme and sidebar state). API data is held in memory.
- All scripts and fonts are self-hosted; a Content-Security-Policy is provided for Vercel and Netlify.
- CSRF token from a readable cookie is echoed in a header on writes (names configurable).

## Required from the backend (the browser cannot enforce these)
- [ ] Authentication; HttpOnly, Secure, SameSite session cookies; idle and absolute expiry; server-side logout
- [ ] Object-level authorisation on every endpoint, scoped to the session's student
- [ ] Reject writes to official fields and attendance from student roles
- [ ] Input validation and attachment checks (type, size, malware scan, private storage)
- [ ] One open correction request per session, enforced in the database
- [ ] OTP: random, hashed, short expiry, attempt and resend limits; never returned in the response
- [ ] CSRF protection; CORS limited to the exact portal origin with credentials
- [ ] Rate limits on verification, requests and login
- [ ] Private, encrypted biometric storage; photo served only to its owner with `Cache-Control: no-store`
- [ ] Audit log for attendance changes, dataset review and data access

Cross-site cookies: host the portal and API under the same parent domain, otherwise browsers may
block the session cookie. A readable CSRF cookie is only visible if it is set for that shared domain.

## Data protection
Face data and student records fall under India's Digital Personal Data Protection Act, 2023 and the
DPDP Rules, 2025. Obligations phase in over time; have the institution's legal or data protection
contact confirm what applies and when. Decide before launch: lawful basis and notice, consent and
withdrawal, handling of students under 18 (verifiable parental consent), an alternative for students
who cannot use face recognition, retention and deletion, access roles, breach response, grievance contact,
and whether collecting parents' contact details is necessary.
The privacy text in Settings is a draft.
