# API contract (proposed – adapt to the existing VisionAuth backend)

Paths are set in `config.js`. JSON over HTTPS, cookie session (`credentials: include`).
The server derives the student from the session; the browser never sends a PRN or student ID.
Errors: status code plus `{ "message": "safe to show the student" }`.
401 expired session · 403 forbidden · 409 duplicate request · 410 expired code · 429 rate limit · 503 maintenance.

| Method | Path | Response / body |
|---|---|---|
| GET | /api/student/me | profile (below) |
| PATCH | /api/student/me | only `dob, secondaryEmail, fatherName, fatherMobile, motherName, motherMobile, guardianName, guardianMobile`; returns profile |
| GET | /api/student/me/photo | image bytes, or 404 (initials shown) |
| GET/PATCH | /api/student/preferences | `{attendanceAlerts, datasetUpdates, announcements, email}` (added endpoint) |
| GET | /api/student/subjects | `{items, policy, terms, holidays}` |
| GET | /api/student/attendance/sessions?cursor= | `{items, nextCursor}` |
| GET | /api/student/dataset/status | dataset (below) |
| GET | /api/student/timetable?from=&to= | `{items: session[], holidays}` |
| GET | /api/student/notifications | `{items:[{id,category,title,body,at,read,link}]}` |
| PATCH | /api/student/notifications/:id | `{read:true}` |
| GET | /api/student/requests | `{items:[request]}` |
| POST | /api/student/requests | JSON, or multipart `payload` + `attachment` |
| POST | /api/verification/send | `{field}` → `{challengeId, channel:"otp"|"link", maskedDestination, expiresIn, resendAfter}` |
| POST | /api/verification/confirm | `{challengeId, code}` |
| POST | /api/auth/logout | 204 |

`/attendance/summary` and `/attendance/monthly` from the brief are **not used**: both views are
derived from the session list so they cannot disagree. If the institution's policy is more complex
than the rules in the README, have the server compute totals and change `js/store.js`.

## Shapes
Profile:
`{firstName, fullName, prn, department, departmentShort, academicBatch, yearOfStudy, semester, academicYear, division, practicalBatch, email, mobile, verification:{email,mobile,secondaryEmail: "verified"|"unverified"|"pending"}, personal:{…editable fields}, updatedAt}`

Subjects:
`{items:[{id,code,name,shortName,type:"Theory"|"Practical"|"Tutorial",faculty:[name]}], policy:{threshold,warningMargin,leavePolicy}, terms:[{id,label,start,end}], holidays:[{date,name}]}`

Session (dates `YYYY-MM-DD`, times `HH:MM`, institution local time):
`{id,subjectId,date,start,end,type,faculty,room,status:"present"|"absent"|"leave"|"pending"|"scheduled"|"cancelled"|"rescheduled"|"not_conducted",finalized,source,change?:"rescheduled"|"additional",note?}`

Dataset:
`{status:"approved"|"under_review"|"needs_action"|"not_submitted", submittedOn, reviewedOn, feedback, requiredPhotos, photos:[{id,label,state:"accepted"|"submitted"|"rejected"|"missing",reason?}]}`
Never return embeddings, templates, scores or image URLs here.

Request:
body `{type:"attendance", sessionId, requested, reason, description}` or `{type:"profile"|"technical"|"support"|"privacy"|"dataset", description}`;
record adds `{id, subjectId, sessionDate, status:"submitted"|"under_review"|"approved"|"rejected"|"resolved", authority, response, submittedOn, history:[{at,event}]}`
