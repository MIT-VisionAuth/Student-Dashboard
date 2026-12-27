/* FICTIONAL demo data for every section. Used only while demoMode is true in config.js.
   Nothing here is saved or sent. */
import { buildDemo, ACTIVITIES } from '../data/mock-data.js';

const db = buildDemo();
const copy = v => Promise.resolve(structuredClone(v));
let seq = 1043;

export const sample = {
  me: () => copy(db.me),
  updateMe(patch) {
    Object.assign(db.me.personal, patch);
    return copy(db.me);
  },
  dataset: () => copy(db.dataset),
  photoUrl: () => Promise.resolve(null),
  subjects: () => copy(db.catalog),
  sessions: () => copy(db.sessions),
  timetable: (from, to) => copy({
    items: db.sessions.filter(s => s.date >= from && s.date <= to),
    holidays: db.catalog.holidays.filter(h => h.date >= from && h.date <= to),
    activities: ACTIVITIES
  }),
  // Account notices are left out: there is nothing to verify in this dashboard.
  notifications: () => copy({ items: db.notifications.filter(n => n.category !== 'account') }),
  markRead(id) {
    const n = db.notifications.find(x => x.id === id);
    if (n) n.read = true;
    return copy(n);
  },
  requests: () => copy({ items: db.requests }),
  createRequest(body) {
    const at = new Date().toISOString();
    const s = db.sessions.find(x => x.id === body.sessionId);
    const r = { ...body, ...(s && { subjectId: s.subjectId, sessionDate: s.date }), authority: s?.faculty || 'Student support desk',
      id: `SAMPLE-${seq++}`, status: 'submitted', submittedOn: at, response: 'Sample only: this request was not sent to anyone.',
      history: [{ at, event: 'Saved in this browser tab only' }] };
    db.requests.unshift(r);
    return copy(r);
  }
};
