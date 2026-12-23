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

// [id, code, name, short, type, faculty, demo attendance rate]
const SUBJECTS = [
  ['ds', 'DEMO-AI201', 'Data Structures', 'Data Struct.', 'Theory', ['Dr. Meera Joshi'], .88],
  ['dm', 'DEMO-AI202', 'Discrete Mathematics', 'Discrete Math', 'Theory', ['Prof. Sameer Patil'], .66],
  ['coa', 'DEMO-AI203', 'Computer Organisation and Architecture', 'COA', 'Theory', ['Prof. Nikhil Rao'], .77],
  ['oop', 'DEMO-AI204', 'Object Oriented Programming', 'OOP', 'Theory', ['Dr. Farah Shaikh'], .91],
  ['dbms', 'DEMO-AI205', 'Database Management Systems', 'DBMS', 'Theory', ['Prof. Anita Deshpande'], .80],
  ['dsl', 'DEMO-AI211', 'Data Structures Laboratory', 'DS Lab', 'Practical', ['Dr. Meera Joshi', 'Prof. Rohan Kale'], .93],
  ['oopl', 'DEMO-AI212', 'Object Oriented Programming Laboratory', 'OOP Lab', 'Practical', ['Dr. Farah Shaikh'], .86],
  ['dbl', 'DEMO-AI213', 'Database Management Systems Laboratory', 'DBMS Lab', 'Practical', ['Prof. Anita Deshpande'], .73],
  ['dmt', 'DEMO-AI221', 'Discrete Mathematics Tutorial', 'DM Tut.', 'Tutorial', ['Prof. Sameer Patil'], .71]
];

// Weekly template for batch A4: weekday -> [subject, start, end, room]
const WEEK = {
  1: [['ds', '09:00', '10:00', 'A-204'], ['dm', '10:00', '11:00', 'A-204'], ['ds', '11:15', '12:15', 'A-204'], ['oopl', '13:00', '15:00', 'Lab B-3']],
  2: [['coa', '09:00', '10:00', 'A-204'], ['dbms', '10:00', '11:00', 'A-204'], ['oop', '11:15', '12:15', 'A-204'], ['dmt', '13:00', '14:00', 'T-12']],
  3: [['dm', '09:00', '10:00', 'A-206'], ['ds', '10:00', '11:00', 'A-206'], ['dsl', '13:00', '15:00', 'Lab B-1']],
  4: [['oop', '09:00', '10:00', 'A-204'], ['coa', '10:00', '11:00', 'A-204'], ['dbms', '11:15', '12:15', 'A-204'], ['dbl', '13:00', '15:00', 'Lab C-2']],
  5: [['dbms', '09:00', '10:00', 'A-206'], ['dm', '10:00', '11:00', 'A-206'], ['coa', '11:15', '12:15', 'A-206'], ['oop', '13:00', '14:00', 'A-206']]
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
      if (date === moveFrom && slot[0] === 'coa') {
        add(date, slot, { status: 'rescheduled', finalized: true, source: null, note: `Moved to ${fmtDayMonth(addDays(moveFrom, 4))}` });
      } else if (date === cancelOn && slot[0] === 'oop') {
        add(date, slot, { status: 'cancelled', finalized: true, source: null, note: 'Department meeting' });
      } else add(date, slot);
    }
    if (date === addDays(moveFrom, 4)) add(date, ['coa', '10:00', '11:00', 'A-204'], { change: 'rescheduled', note: `Moved from ${fmtDayMonth(moveFrom)}` });
    if (date === extraOn) add(date, ['dm', '15:15', '16:15', 'A-206'], { change: 'additional', note: 'Additional lecture' });
  }

  const me = {
    firstName: 'Aanya', fullName: 'Aanya Rajesh Kulkarni', prn: 'DEMO2025AI0042',
    department: 'Computer Science and Engineering (AI & ML)', departmentShort: 'CSE (AI & ML)',
    academicBatch: '2025–2029', yearOfStudy: 'Second Year', semester: 'III', academicYear: '2026–27',
    division: 'A', practicalBatch: 'A4',
    email: 'aanya.demo@college.example', mobile: '+91 90000 00042',
    verification: { email: 'verified', mobile: 'unverified', secondaryEmail: 'unverified' },
    personal: { dob: '2007-03-14', secondaryEmail: 'aanya.alt@mail.example', fatherName: 'Rajesh Kulkarni', fatherMobile: '+91 90000 00043', motherName: '', motherMobile: '', guardianName: '', guardianMobile: '' },
    updatedAt: `${addDays(today, -12)}T10:20:00`
  };

  // Angle names are placeholders: production renders whatever the registration module returns.
  const dataset = {
    status: 'approved', submittedOn: addDays(start, 6), reviewedOn: addDays(start, 9), feedback: '',
    requiredPhotos: 5,
    photos: [1, 2, 3, 4, 5].map(i => ({ id: `angle${i}`, label: `Angle ${i}`, state: 'accepted' }))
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
    { id: 'N-tt1', category: 'timetable', title: 'Lecture rescheduled', body: `COA on ${fmtDayMonth(moveFrom)} moved to ${fmtDayMonth(addDays(moveFrom, 4))}.`, at: at(2, '17:30'), read: false, link: '#/timetable' },
    { id: 'N-req', category: 'request', title: 'Request REQ-1042 is under review', body: 'Your attendance correction request has been picked up.', at: at(1, '11:00'), read: false, link: '#/requests' },
    { id: 'N-att', category: 'attendance', title: 'Attendance finalised', body: 'Records up to two days ago have been finalised.', at: at(2, '19:00'), read: true, link: '#/attendance' },
    { id: 'N-ac', category: 'announcement', title: 'Demo announcement: mini-project review', body: 'Review slots will be published by your department.', at: at(5, '10:00'), read: true, link: '#/notifications' },
    { id: 'N-ds', category: 'dataset', title: 'Facial dataset approved', body: 'Your photographs were reviewed and approved.', at: at(100, '14:00'), read: true, link: '#/dataset' },
    { id: 'N-ver', category: 'account', title: 'Verify your mobile number', body: 'Your mobile number is not verified yet.', at: at(6, '09:15'), read: false, link: '#/profile' }
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    me, dataset, sessions, requests, notifications,
    catalog: {
      items: subjects,
      policy: { threshold: 75, warningMargin: 5, leavePolicy: 'exclude' },
      terms: [{ id: 'sem3', label: 'Semester III · 2026–27', start, end }],
      holidays
    },
    preferences: { attendanceAlerts: true, datasetUpdates: true, announcements: true, email: false }
  };
}
