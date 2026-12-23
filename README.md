# VisionAuth – Student Portal

Static HTML, CSS and JavaScript (ES modules). No build step. Demo mode by default.

**Status:** frontend complete and tested in demo mode. **Not production-ready** until backend
integration, authentication, privacy controls and security testing are done (see docs/PRODUCTION.md).

## Run locally
- VS Code: open this folder, right-click `index.html` → **Open with Live Server**.
- Or: `python -m http.server 5500`, then open http://localhost:5500

Opening `index.html` directly from disk does not work (browsers block ES modules on `file://`).

Tests (Node 18+): `node --test tests/*.test.mjs`

## Demo mode
All names, IDs, subjects and records are fictional and generated relative to today's date.
Reloading the page resets every change. **Settings → Demo controls** previews the error, empty and
dataset states. Verification codes are random and shown on screen, only in demo mode.
The five dataset "angles" are placeholders; production shows what the registration module returns.

## Switch to production
In `config.js` set `mode: 'production'`, `apiBaseUrl`, `loginUrl`, `datasetCaptureUrl`.
Production never loads or falls back to demo data. You may also delete `data/` and
`js/mock-server.js` from the production deployment.

## Deploy
### GitHub Pages
1. Create a repository and push the contents of this folder to `main`.
2. Settings → Pages → Deploy from a branch → `main` / root.
3. Paths are relative and routing is hash-based (`#/attendance`), so project sub-paths and refresh work.
4. For production, set an **https** `apiBaseUrl`; HTTPS pages cannot call HTTP APIs. Enable *Enforce HTTPS*.
5. GitHub Pages cannot send custom security headers. Prefer Vercel, Netlify or an institutional server for real data.

### Vercel
Add New → Project → import the repository. Framework preset **Other**, no build command, output
directory `.`. `vercel.json` supplies security headers. No rewrites are needed.

### Netlify
Import the repository (or drag the folder onto the Netlify dashboard). `netlify.toml` supplies headers.

After deploying, add the site's exact origin to the backend CORS allow-list, and narrow
`connect-src https:` in the header file to your API origin.

## Structure
| Path | Contents |
|---|---|
| `config.js` | Mode, API URL, endpoint paths |
| `js/api.js` | Fetch layer: timeout, retries, errors, CSRF, pagination |
| `js/calc.js`, `js/calendar.js` | Attendance and date logic (unit tested) |
| `js/ui.js` | Reusable components |
| `js/*.js` | One module per page |
| `data/`, `js/mock-server.js` | Demo data and in-memory backend |
| `css/` | Tokens, themes, layout, components, pages, responsive |
| `assets/` | Self-hosted Inter, Lucide, Chart.js, jsPDF (licences included) |
| `docs/` | API contract, security, production and test notes |

## Calculation rules
- Percentage = attended ÷ (present + absent) finalised sessions. Cancelled, rescheduled, pending and future are excluded.
- Overall = pooled totals, not an average of subject percentages.
- Approved leave follows `leavePolicy`: `exclude` (default), `present` or `absent`.
- Percentages are truncated to one decimal, so 74.96% never appears as 75%.
- Threshold and warning margin come from the backend; 75% and 5 points are demo values.

## Not included
- Sign-in screen with credentials (use the central VisionAuth login).
- Camera capture (the existing registration module handles it).
- Live updates over WebSocket/SSE (the backend's support is unknown). Use the refresh button.
- Password and session management (belongs to the authentication system).
- Optional profile-photo change.
