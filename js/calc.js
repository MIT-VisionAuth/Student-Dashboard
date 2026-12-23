/* Pure attendance calculations. No DOM, no network – unit tested in tests/. */

export const COUNTED = ['present', 'absent', 'leave'];

/** Status used for display and counting: an unfinalised mark is always "pending". */
export function effectiveStatus(s) {
  if (COUNTED.includes(s.status) && !s.finalized) return 'pending';
  return s.status;
}

/** leavePolicy: 'exclude' (default) | 'present' | 'absent' – set by institutional policy. */
export function summarize(sessions, leavePolicy = 'exclude') {
  let attended = 0, missed = 0, pending = 0, leave = 0;
  for (const s of sessions) {
    const st = effectiveStatus(s);
    if (st === 'present') attended++;
    else if (st === 'absent') missed++;
    else if (st === 'pending') pending++;
    else if (st === 'leave') {
      leave++;
      if (leavePolicy === 'present') attended++;
      else if (leavePolicy === 'absent') missed++;
    }
  }
  const conducted = attended + missed;
  return { attended, missed, conducted, pending, leave, percent: conducted ? (attended / conducted) * 100 : null };
}

/** Truncates (never rounds up) so 74.96% is not shown as 75.0%. */
export function formatPercent(p) {
  if (p === null || p === undefined || Number.isNaN(p)) return '—';
  return `${Math.floor(p * 10 + 1e-9) / 10}%`;
}

/** 'good' | 'warn' (meets, but within margin) | 'low' | 'none' (no data) */
export function band(percent, threshold, margin = 5) {
  if (percent === null) return 'none';
  if (percent < threshold) return 'low';
  return percent < threshold + margin ? 'warn' : 'good';
}

/**
 * required: consecutive future sessions to attend to reach the threshold (null = impossible)
 * canMiss : further sessions that can be missed while staying at/above it (Infinity if threshold is 0)
 */
export function recovery(attended, conducted, threshold) {
  if (!conducted) return { state: 'nodata', required: null, canMiss: null };
  // Integer arithmetic (hundredths of a percent) avoids floating point edge errors.
  const t = Math.round(threshold * 100), full = 10000;
  const meets = attended * full >= t * conducted;
  if (meets) {
    const canMiss = t === 0 ? Infinity : Math.floor((attended * full - t * conducted) / t);
    return { state: 'meets', required: 0, canMiss };
  }
  if (t >= full) return { state: 'impossible', required: null, canMiss: 0 };
  return { state: 'below', required: Math.ceil((t * conducted - attended * full) / (full - t)), canMiss: 0 };
}

/** Projected percentage if `attend` of the next `upcoming` sessions are attended. */
export function project(attended, conducted, upcoming, attend) {
  const c = conducted + upcoming;
  return c ? ((attended + Math.min(attend, upcoming)) / c) * 100 : null;
}

export function groupBy(items, keyFn) {
  const m = new Map();
  for (const it of items) {
    const k = keyFn(it);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  }
  return m;
}
