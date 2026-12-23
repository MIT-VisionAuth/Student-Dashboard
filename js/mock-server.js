/* In-memory stand-in for the VisionAuth backend (demo mode only). Reloading resets it. */
import { buildDemo } from '../data/mock-data.js';
import { todayISO } from './calendar.js';

const db = buildDemo();
const ep = window.VISIONAUTH_CONFIG.endpoints;
const EDITABLE = ['dob', 'secondaryEmail', 'fatherName', 'fatherMobile', 'motherName', 'motherMobile', 'guardianName', 'guardianMobile'];
const challenges = new Map();
let seq = 1043;

/** Demo-only switches, exposed in Settings so every application state can be reviewed. */
export const demo = {
  scenario: 'normal', // normal | offline | server | unauthorized | forbidden | maintenance | empty | noattendance
  setDataset(status) {
    const d = db.dataset;
    d.status = status;
    d.photos.forEach(p => { p.state = status === 'not_submitted' ? 'missing' : 'accepted'; p.reason = ''; });
    d.feedback = '';
    if (status === 'needs_action') {
      d.photos[1].state = 'rejected'; d.photos[1].reason = 'Face is partly covered';
      d.photos[3].state = 'rejected'; d.photos[3].reason = 'Image is blurred';
      d.feedback = 'Please retake Angle 2 and Angle 4 in even lighting, without anything covering your face.';
    }
    d.submittedOn = status === 'not_submitted' ? null : d.submittedOn || todayISO();
    d.reviewedOn = ['approved', 'needs_action'].includes(status) ? todayISO() : null;
  },
  resubmit() {
    db.dataset.photos.forEach(p => { p.state = 'submitted'; p.reason = ''; });
    Object.assign(db.dataset, { status: 'under_review', submittedOn: todayISO(), reviewedOn: null, feedback: '' });
  }
};

const ok = (data, status = 200) => ({ status, data: structuredClone(data) });
const fail = (status, message, extra) => ({ status, data: { message, ...extra } });
const mask = v => v.includes('@') ? v.replace(/^(.{2})[^@]*/, '$1•••••') : `•••••• ${v.slice(-4)}`;

export async function handle(method, path, query, body) {
  await new Promise(r => setTimeout(r, 180));
  const sc = demo.scenario;
  if (path !== ep.logout) {
    if (sc === 'offline') { const e = new Error('You appear to be offline, or the server cannot be reached.'); e.kind = 'offline'; throw e; }
    const code = { server: 500, unauthorized: 401, forbidden: 403, maintenance: 503 }[sc];
    if (code) return fail(code, 'Simulated');
  }

  if (path === ep.me && method === 'GET') return ok(db.me);
  if (path === ep.me && method === 'PATCH') {
    const bad = Object.keys(body).filter(k => !EDITABLE.includes(k));
    if (bad.length) return fail(403, 'Institution-managed fields cannot be changed.');
    if ('secondaryEmail' in body && body.secondaryEmail !== db.me.personal.secondaryEmail) db.me.verification.secondaryEmail = 'unverified';
    Object.assign(db.me.personal, body);
    db.me.updatedAt = new Date().toISOString();
    return ok(db.me);
  }
  if (path === ep.preferences) {
    if (method === 'PATCH') Object.assign(db.preferences, body);
    return ok(db.preferences);
  }
  if (path === ep.subjects) return ok(sc === 'empty' ? { ...db.catalog, items: [] } : db.catalog);
  if (path === ep.sessions) {
    const all = sc === 'empty' || sc === 'noattendance' ? [] : db.sessions;
    const from = Number(query.cursor || 0), size = 200;
    return ok({ items: all.slice(from, from + size), nextCursor: from + size < all.length ? String(from + size) : null });
  }
  if (path === ep.timetable) {
    return ok({
      items: sc === 'empty' ? [] : db.sessions.filter(s => s.date >= query.from && s.date <= query.to),
      holidays: db.catalog.holidays.filter(h => h.date >= query.from && h.date <= query.to)
    });
  }
  if (path === ep.dataset) return ok(db.dataset);
  if (path === ep.notifications) return ok({ items: db.notifications });
  if (path.startsWith(`${ep.notifications}/`) && method === 'PATCH') {
    const n = db.notifications.find(x => x.id === decodeURIComponent(path.split('/').pop()));
    if (!n) return fail(404, 'Notification not found.');
    n.read = Boolean(body.read);
    return ok(n);
  }
  if (path === ep.requests && method === 'GET') return ok({ items: db.requests });
  if (path === ep.requests && method === 'POST') {
    const at = new Date().toISOString();
    let extra = { authority: 'Student support desk' };
    if (body.type === 'attendance') {
      const s = db.sessions.find(x => x.id === body.sessionId);
      if (!s || !s.finalized || !['present', 'absent', 'leave'].includes(s.status)) return fail(400, 'This session is not open for correction.');
      if (db.requests.some(r => r.sessionId === s.id && ['submitted', 'under_review', 'approved'].includes(r.status))) return fail(409, 'An unresolved request already exists for this session.');
      extra = { subjectId: s.subjectId, sessionDate: s.date, authority: s.faculty };
    }
    const r = { ...body, ...extra, id: `REQ-${seq++}`, status: 'submitted', submittedOn: at, response: '', history: [{ at, event: 'Submitted by student' }] };
    db.requests.unshift(r);
    db.notifications.unshift({ id: `N-${r.id}`, category: 'request', title: `Request ${r.id} submitted`, body: `Sent to ${r.authority}.`, at, read: false, link: '#/requests' });
    return ok(r, 201);
  }
  if (path === ep.verifySend) {
    const value = { email: db.me.email, mobile: db.me.mobile, secondaryEmail: db.me.personal.secondaryEmail }[body.field];
    if (!value) return fail(400, 'Add a value before verifying.');
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    challenges.set(id, { field: body.field, code, expires: Date.now() + 120000, attempts: 0 });
    db.me.verification[body.field] = 'pending';
    return ok({ challengeId: id, channel: 'otp', maskedDestination: mask(value), expiresIn: 120, resendAfter: 30, demoCode: code });
  }
  if (path === ep.verifyConfirm) {
    const c = challenges.get(body.challengeId);
    if (!c || Date.now() > c.expires) return fail(410, 'This code has expired. Request a new one.');
    if (c.attempts >= 5) return fail(429, 'Too many attempts.');
    if (body.code !== c.code) { c.attempts++; return fail(400, `Incorrect code. ${5 - c.attempts} attempts left.`); }
    db.me.verification[c.field] = 'verified';
    challenges.delete(body.challengeId);
    return ok({ verified: true });
  }
  if (path === ep.logout) return { status: 204, data: null };
  return fail(404, 'Not found.');
}
