/* All Supabase access. Row Level Security limits every query to the signed-in student. */
import { sample } from './sample.js';
const cfg = window.VISIONAUTH_CONFIG;
// Supabase is skipped only for an open demo.
export const sb = cfg.demoMode && !cfg.requireSignIn ? null : window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);

export class ApiError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}
const missing = async () => { throw new ApiError('nobackend', 'No data yet. The backend for this section is not connected.'); };
const check = ({ data, error }, what = 'Your record') => {
  if (error) throw new ApiError('server', `${what}: ${error.message}${error.code ? ` (${error.code})` : ''}`);
  return data;
};

async function user() {
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new ApiError('unauthorized', 'Your session has expired. Please sign in again.');
  return data.session.user;
}

async function student() {
  const u = await user();
  const row = check(await sb.from('students').select('*').eq('prn', u.email.split('@')[0]).maybeSingle());
  if (!row) throw new ApiError('unregistered', 'Complete your registration to use the dashboard.');
  return row;
}

async function me() {
  const s = await student();
  if (check(await sb.rpc('is_email_verified')) !== true) throw new ApiError('unverified', 'Verify your college email on the registration page first.');
  const dept = check(await sb.from('departments').select('dept_name, dept_slug').eq('dept_code', s.dept_code).maybeSingle());
  const now = new Date(), start = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    prn: s.prn, fullName: s.full_name, firstName: s.full_name.split(' ')[0], email: s.college_email, mobile: s.mobile_no || '—',
    department: dept?.dept_name || s.dept_code, academicBatch: s.ay_batch, yearOfStudy: s.year_of_study,
    academicYear: `${start}–${String(start + 1).slice(2)}`, division: s.division, practicalBatch: s.batch,
    datasetStatus: s.dataset_status,
    personal: {
      dob: s.date_of_birth || '', secondaryEmail: s.secondary_email || '', fatherName: s.father_name || '',
      fatherMobile: s.father_mobile_no || '', motherName: s.mother_name || '', motherMobile: s.mother_mobile_no || ''
    }
  };
}

/** True only with a verified email, saved details and all 8 photos. */
export async function isRegistered() {
  const u = await user();
  const prn = u.email.split('@')[0];
  if (!check(await sb.from('students').select('prn').eq('prn', prn).maybeSingle(), 'Reading students')) return false;
  if (check(await sb.rpc('is_email_verified'), 'Checking email verification') !== true) return false;
  return check(await sb.from('student_photos').select('angle_no').eq('prn', prn), 'Reading student_photos').length >= 8;
}

const COLUMNS = {
  dob: 'date_of_birth', secondaryEmail: 'secondary_email', fatherName: 'father_name',
  fatherMobile: 'father_mobile_no', motherName: 'mother_name', motherMobile: 'mother_mobile_no'
};

async function updateMe(patch) {
  const s = await student();
  const row = Object.fromEntries(Object.entries(patch).map(([k, v]) => [COLUMNS[k], v || null]));
  const saved = check(await sb.from('students').update(row).eq('prn', s.prn).select());
  if (!saved.length) throw new ApiError('server', 'Your changes were not saved.');
  return me();
}

async function dataset() {
  const s = await student();
  const rows = check(await sb.from('student_photos').select('angle_no, uploaded_at').eq('prn', s.prn));
  const have = new Set(rows.map(r => r.angle_no));
  const label = String(s.dataset_status || '').toLowerCase().replace(/[^a-z]/g, '');
  const status = { approved: 'approved', pending: 'pending', underreview: 'under_review', needsaction: 'needs_action' }[label] || 'pending';
  return {
    status, requiredPhotos: 8, submittedOn: rows.map(r => r.uploaded_at.slice(0, 10)).sort().at(-1) || null,
    photos: Array.from({ length: 8 }, (_, i) => ({ label: `Angle ${i + 1}`, state: have.has(i + 1) ? 'submitted' : 'missing' }))
  };
}

const live = {
  me, updateMe, dataset,
  subjects: missing, sessions: missing, timetable: missing, notifications: missing, markRead: missing,
  requests: missing, createRequest: missing,
  async logout() {
    const { error } = await sb.auth.signOut({ scope: 'local' });
    if (error) throw new ApiError('server', error.message);
  },
  async photoUrl() {
    const s = await student();
    const { data } = await sb.storage.from(cfg.photoBucket).download(`${s.prn}/angle_1.jpg`);
    return data ? URL.createObjectURL(data) : null;
  }
};

/* config.js decides: fictional data for everything, or the real backend. */
export const api = cfg.demoMode ? { ...sample, logout: cfg.requireSignIn ? live.logout : async () => { } } : live;

/** Always uses the real signed-in account, also while the sections show demo data. */
api.requestPasswordLink = async (prn, mobile) => {
  if (!sb) throw new ApiError('nobackend', 'Sign-in is switched off in this demo.');
  const u = await user();
  if (prn !== u.email.split('@')[0]) throw new ApiError('server', 'That is not the PRN of this account.');
  if (!check(await sb.rpc('check_prn_mobile', { p_prn: prn, p_mobile: mobile }), 'Checking details')) {
    throw new ApiError('server', 'PRN and mobile number do not match our records.');
  }
  const redirectTo = new URL(`${cfg.loginUrl}reset.html`, location.href).href;
  const { error } = await sb.auth.resetPasswordForEmail(u.email, { redirectTo });
  if (error) throw new ApiError('server', error.message);
  return `Link sent to ${u.email}.`;
};

/* Email verification, always on the real signed-in account. */
api.verification = async () => check(await sb.rpc('verification_status'), 'Checking email verification');
api.sendVerification = async () => {
  const u = await user();
  const emailRedirectTo = new URL(`${cfg.datasetCaptureUrl}verify.html`, location.href).href;
  const { error } = await sb.auth.signInWithOtp({ email: u.email, options: { shouldCreateUser: false, emailRedirectTo } });
  if (error) throw new ApiError('server', error.message);
  return `Verification link sent to ${u.email}.`;
};
