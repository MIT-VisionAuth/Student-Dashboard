# Production integration checklist
Record: frontend URL ______ · backend API URL ______ · allowed origins ______

- [ ] Compare docs/API.md with the real backend and database models; adjust `config.js` / adapters
- [ ] Connect the central login (`loginUrl`) and test expiry and logout
- [ ] Database access only through the backend, never from the browser
- [ ] Set `datasetCaptureUrl`; confirm photo angles and count come from the registration module
- [ ] Get approval to use Angle 1 as profile photo, or set `usePhotoEndpoint: false`
- [ ] Confirm threshold, warning margin, leave policy and overall-attendance rule
- [ ] Decide on attachments and guardian contact verification
- [ ] Set `mode: 'production'`; remove `data/` and `js/mock-server.js`
- [ ] Narrow CSP `connect-src` to the API origin
- [ ] Approve privacy notice and consent flow (docs/SECURITY.md)
- [ ] Independent security test, including changing IDs to reach other students' data
- [ ] Screen reader and real-device testing (Android, iPhone)
- [ ] Obtain institutional approval before presenting this as an official MITAOE system
