/* FICTIONAL demonstration data. Imported only when config.mode === "demo".
   Dates are generated relative to today so the demo stays current; output is deterministic. */
import { addDays, todayISO, weekStart, fromISO, fmtDayMonth } from '../js/calendar.js';
import { summarize, groupBy } from '../js/calc.js';

function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Semester V, batch A3. [id, code, name, short, type, faculty, demo attendance rate]
const SUBJECTS = [
  ['daa', 'DEMO-AI301', 'Design and Analysis of Algorithms', 'DAA', 'Theory', ['SS'], .84],
  ['toc', 'DEMO-AI302', 'Theory of Computation', 'TOC', 'Theory', ['DNB'], .66],
  ['gai', 'DEMO-AI303', 'Generative AI', 'GEN AI', 'Theory', ['ADS'], .90],
  ['es', 'DEMO-AI304', 'Embedded Systems', 'Embedded System', 'Theory', ['SP'], .82],
  ['mdm', 'DEMO-MDM', 'Multidisciplinary Minor', 'MDM-TH', 'Theory', [''], .78],
  ['daal', 'DEMO-AI311', 'DAA Laboratory', 'DAA Lab', 'Practical', ['SS'], .93],
  ['nlpl', 'DEMO-AI312', 'Natural Language Processing Laboratory', 'NLP Lab', 'Practical', ['DSG'], .86],
  ['gail', 'DEMO-AI313', 'Generative AI Laboratory', 'Gen AI Lab', 'Practical', ['ADS'], .73],
  ['esl', 'DEMO-AI314', 'Embedded Systems Laboratory', 'Embedded Lab', 'Practical', ['SP'], .91],
  ['mdml', 'DEMO-MDML', 'Multidisciplinary Minor Laboratory', 'MDM Lab', 'Practical', [''], .80],
  ['pd', 'DEMO-PD', 'Project Design', 'Project Design', 'Practical', [''], .95]
];

// Weekly template: weekday -> [subject, start, end, room]
const WEEK = {
  1: [['daa', '10:30', '11:25', 'E-522'], ['toc', '12:20', '13:15', 'E-522'], ['nlpl', '13:15', '15:05', 'H306D']],
  2: [['toc', '10:30', '11:25', 'E-222'], ['gai', '12:20', '13:15', 'E-222'], ['daal', '13:15', '15:05', 'E324']],
  3: [['mdm', '08:30', '09:25', ''], ['mdm', '09:25', '10:20', ''], ['gai', '12:20', '13:15', 'E-222']],
  4: [['mdml', '08:30', '10:20', ''], ['es', '10:30', '11:25', 'E-522'], ['es', '12:20', '13:15', 'E-522'], ['esl', '15:10', '16:50', 'E323']],
  5: [['gail', '08:30', '10:20', 'E325'], ['daa', '10:30', '11:25', 'E-522'], ['es', '12:20', '13:15', 'E-224'], ['pd', '13:15', '15:05', ''], ['pd', '15:10', '16:50', '']]
};

// Timetable entries that carry no attendance: weekday -> [title, start, end]
export const ACTIVITIES = {
  1: [['Sports Session', '16:55', '17:45']],
  3: [['Guest Session', '10:30', '11:25'], ['NLP (Asynchronous)', '13:15', '15:05'], ['Library Hour', '15:10', '16:50']]
};

export function buildDemo(today = todayISO(), now = new Date()) {
  const rand = rng(2029);
  const start = weekStart(addDays(today, -126));
  const end = addDays(weekStart(addDays(today, 35)), 4);
  const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const holidays = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const name = { '08-15': 'Independence Day', '10-02': 'Gandhi Jayanti', '12-25': 'Christmas', '01-26': 'Republic Day' }[d.slice(5)];
    if (name) holidays.push({ date: d, name });
  }
  const extraHoliday = addDays(weekStart(today), -38); // a Friday, ~5 weeks ago
  if (!holidays.some(h => h.date === extraHoliday)) holidays.push({ date: extraHoliday, name: 'Institute holiday (demo)' });
  const holidaySet = new Set(holidays.map(h => h.date));

  const subjects = SUBJECTS.map(([id, code, name, shortName, type, faculty]) => ({ id, code, name, shortName, type, faculty }));
  const info = Object.fromEntries(SUBJECTS.map(s => [s[0], s]));
  const sessions = [];
  let n = 0;
  const yesterday = addDays(today, -1);

  const statusFor = (date, from, to, subjectId) => {
    if (date > today || (date === today && to > nowHM)) return { status: 'scheduled', finalized: false, source: null };
    const roll = rand(), attendRoll = rand();
    if ((date === today && from >= '10:00') || (date === yesterday && roll < .5)) return { status: 'pending', finalized: false, source: null };
    if (roll < .035) return { status: 'cancelled', finalized: true, source: null, note: 'Faculty unavailable' };
    if (roll < .045) return { status: 'leave', finalized: true, source: 'Approved leave record' };
    const present = attendRoll < info[subjectId][6];
    return { status: present ? 'present' : 'absent', finalized: true, source: present && rand() < .92 ? 'Face recognition' : 'Faculty entry' };
  };

  const add = (date, [subjectId, from, to, room], extra = {}) => {
    const s = info[subjectId];
    sessions.push({ id: `S${String(++n).padStart(4, '0')}`, subjectId, date, start: from, end: to, room, type: s[4], faculty: s[5][0], ...statusFor(date, from, to, subjectId), ...extra });
  };

  const moveFrom = addDays(weekStart(today), 1);   // this week's Tuesday COA moves to Saturday
  const cancelOn = addDays(weekStart(today), 3);   // this week's Thursday OOP is cancelled
  const extraOn = addDays(weekStart(today), 7 + 2); // extra DM class next Wednesday

  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (holidaySet.has(date)) continue;
    const slots = WEEK[fromISO(date).getDay()] || [];
    for (const slot of slots) {
      if (date === moveFrom && slot[0] === 'toc') {
        add(date, slot, { status: 'rescheduled', finalized: true, source: null, note: `Moved to ${fmtDayMonth(addDays(moveFrom, 4))}` });
      } else if (date === cancelOn && slot[0] === 'es') {
        add(date, slot, { status: 'cancelled', finalized: true, source: null, note: 'Department meeting' });
      } else add(date, slot);
    }
    if (date === addDays(moveFrom, 4)) add(date, ['toc', '10:30', '11:25', 'E-222'], { change: 'rescheduled', note: `Moved from ${fmtDayMonth(moveFrom)}` });
    if (date === extraOn) add(date, ['daa', '16:55', '17:45', 'E-522'], { change: 'additional', note: 'Additional lecture' });
  }

  const me = {
    firstName: 'Gayatri', fullName: 'Gayatri', prn: 'DEMO2024AI0042',
    department: 'Computer Science and Engineering (AI & ML)', departmentShort: 'CSE (AI & ML)',
    academicBatch: '2024–2028', yearOfStudy: 'Third Year', semester: 'V', academicYear: '2026–27',
    division: 'A', practicalBatch: 'A3',
    email: 'gayatri.demo@college.example', mobile: '+91 90000 00042',
    verification: { email: 'verified' },
    personal: { dob: '', secondaryEmail: '', fatherName: '', fatherMobile: '', motherName: '', motherMobile: '' }
  };

  // Angle names are placeholders: production renders whatever the registration module returns.
  const dataset = {
    status: 'approved', submittedOn: addDays(start, 6), reviewedOn: addDays(start, 9), feedback: '',
    requiredPhotos: 8,
    photos: [1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ id: `angle${i}`, label: `Angle ${i}`, state: 'accepted' }))
  };

  // Requests reference real demo sessions so everything stays consistent.
  const absents = sessions.filter(s => s.status === 'absent' && s.date < addDays(today, -3)).reverse();
  const resolvedFor = sessions.filter(s => s.status === 'present' && s.source === 'Faculty entry').reverse()[0];
  const mkReq = (id, session, status, ago, extra) => ({
    id, type: 'attendance', sessionId: session.id, subjectId: session.subjectId, sessionDate: session.date,
    requested: 'present', reason: 'Present but not recognised', description: 'I attended the full session.',
    submittedOn: `${addDays(today, -ago)}T16:05:00`, status, authority: session.faculty, response: '',
    history: [{ at: `${addDays(today, -ago)}T16:05:00`, event: 'Submitted by student' }], ...extra
  });
  const requests = [];
  if (absents[0]) {
    const r = mkReq('REQ-1042', absents[0], 'under_review', 2);
    r.history.push({ at: `${addDays(today, -1)}T11:00:00`, event: `Under review by ${r.authority}` });
    requests.push(r);
  }
  if (resolvedFor) {
    const r = mkReq('REQ-0987', resolvedFor, 'resolved', 30, { response: 'Verified with the class register. Attendance updated.' });
    r.history.push({ at: `${addDays(today, -28)}T12:30:00`, event: 'Approved by faculty' }, { at: `${addDays(today, -28)}T12:31:00`, event: 'Attendance record updated' });
    requests.push(r);
  }

  const lows = [...groupBy(sessions, s => s.subjectId)].map(([id, list]) => ({ id, ...summarize(list) })).filter(x => x.percent !== null && x.percent < 75);
  const at = (ago, time) => `${addDays(today, -ago)}T${time}:00`;
  const notifications = [
    ...lows.map((l, i) => ({ id: `N-low-${l.id}`, category: 'low', title: `Low attendance: ${info[l.id][2]}`, body: `${l.attended} of ${l.conducted} sessions attended, below the 75% requirement.`, at: at(1 + i, '08:00'), read: i > 1, link: `#/attendance?subject=${l.id}` })),
    { id: 'N-tt1', category: 'timetable', title: 'Lecture rescheduled', body: `TOC on ${fmtDayMonth(moveFrom)} moved to ${fmtDayMonth(addDays(moveFrom, 4))}.`, at: at(2, '17:30'), read: false, link: '#/timetable' },
    { id: 'N-req', category: 'request', title: 'Request REQ-1042 is under review', body: 'Your attendance correction request has been picked up.', at: at(1, '11:00'), read: false, link: '#/requests' },
    { id: 'N-att', category: 'attendance', title: 'Attendance finalised', body: 'Records up to two days ago have been finalised.', at: at(2, '19:00'), read: true, link: '#/attendance' },
    { id: 'N-ac', category: 'announcement', title: 'Demo announcement: mini-project review', body: 'Review slots will be published by your department.', at: at(5, '10:00'), read: true, link: '#/notifications' },
    { id: 'N-ds', category: 'dataset', title: 'Facial dataset approved', body: 'Your photographs were reviewed and approved.', at: at(100, '14:00'), read: true, link: '#/profile' },
    { id: 'N-ver', category: 'account', title: 'Verify your mobile number', body: 'Your mobile number is not verified yet.', at: at(6, '09:15'), read: false, link: '#/profile' }
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    me, dataset, sessions, requests, notifications,
    catalog: {
      items: subjects,
      policy: { threshold: 75, warningMargin: 5, leavePolicy: 'exclude' },
      terms: [{ id: 'sem5', label: 'Semester V · 2026–27', start, end }],
      holidays
    },
    preferences: { attendanceAlerts: true, datasetUpdates: true, announcements: true, email: false }
  };
}
