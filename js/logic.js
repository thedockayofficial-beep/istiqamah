// Habit logic: day status, "never miss twice" streaks, consistency, exercise weeks,
// medication doses, BP statistics, Qur'an khatm maths and personal observations.
import * as db from './db.js';
import {
  prayerTimes, nightOf, keyOf, addDays, parseKey, todayKey, daysBetween, atClock, hijri
} from './prayer.js';
import { MUSHAF_PAGES, HABIT_IDS } from './data.js';

export const S = () => db.get('settings', 'settings');

// ---------- small cache, cleared whenever data changes or the minute ticks ----------
let memo = new Map(), memoStamp = '';
function cached(key, fn) {
  const stamp = db.ver + '|' + Math.floor(Date.now() / 60000);
  if (stamp !== memoStamp) { memo = new Map(); memoStamp = stamp; }
  if (!memo.has(key)) memo.set(key, fn());
  return memo.get(key);
}
function byDate(store) {
  return cached('byDate:' + store, () => {
    const m = new Map();
    for (const r of db.all(store)) {
      if (!r.date) continue;
      if (!m.has(r.date)) m.set(r.date, []);
      m.get(r.date).push(r);
    }
    return m;
  });
}
export const rowsOn = (store, k) => byDate(store).get(k) || [];

// ---------- anchors ----------
export function anchorTime(anchor, k) {
  const s = S();
  let base;
  if (anchor.prayer === 'sleep') {
    base = atClock(k, s.sleep);
    if (base.getHours() < 12) base = atClock(addDays(k, 1), s.sleep); // after midnight
  } else if (anchor.prayer === 'lastThird') base = nightOf(k, s).lastThird;
  else base = prayerTimes(k, s)[anchor.prayer];
  const off = (anchor.offset || 0) * (anchor.rel === 'before' ? -1 : 1);
  return new Date(base.getTime() + off * 60000);
}

export function nextPrayer(now = new Date()) {
  const s = S(), k = keyOf(now), t = prayerTimes(k, s);
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) if (t[p] > now) return { p, at: t[p] };
  return { p: 'fajr', at: prayerTimes(addDays(k, 1), s).fajr };
}

// ---------- Ramaḍān and Sunnah fasts ----------
export function isRamadan(k) {
  const s = S();
  if (s.ramadan === 'on') return true;
  if (s.ramadan === 'off') return false;
  const h = hijri(k, s.hijriOffset);
  return !!h && h.month === 9;
}
export function sunnahFast(k) {
  const h = hijri(k, S().hijriOffset), wd = parseKey(k).getDay();
  const out = [];
  if (wd === 1) out.push('Monday');
  if (wd === 4) out.push('Thursday');
  if (h && h.day >= 13 && h.day <= 15 && h.month !== 9) out.push('White Day');
  if (h && h.month === 9) return [];
  if (h && h.month === 12 && h.day === 9) out.push('Day of ‘Arafah');
  if (h && h.month === 1 && (h.day === 9 || h.day === 10)) out.push('‘Āshūrā’');
  return out;
}
export function ramadanEnd(fromKey) {
  const s = S();
  let k = fromKey;
  for (let i = 0; i < 400; i++) {
    const h = hijri(k, s.hijriOffset);
    if (h && h.month === 9) {
      let e = k;
      while (hijri(addDays(e, 1), s.hijriOffset)?.month === 9) e = addDays(e, 1);
      return e;
    }
    k = addDays(k, 1);
  }
  return null;
}

// ---------- excused days ----------
export function isExcused(id, k) {
  const e = db.get('excused', k);
  if (!e) return false;
  return !e.habits || e.habits === 'all' || e.habits.includes(id);
}

// ---------- amounts ----------
export function quranAmount(k, mode) {
  let pages = 0, minutes = 0;
  for (const r of rowsOn('quran', k)) {
    if (mode && r.mode !== mode) continue;
    pages += Number(r.pages) || 0; minutes += Number(r.minutes) || 0;
  }
  return { pages, minutes };
}
export function readingAmount(k) {
  let pages = 0, minutes = 0;
  for (const r of rowsOn('reading', k)) { pages += Number(r.pages) || 0; minutes += Number(r.minutes) || 0; }
  return { pages, minutes };
}
export function exerciseMinutes(k) {
  return rowsOn('workouts', k).reduce((a, r) => a + (Number(r.minutes) || 0), 0);
}
export function exerciseReps(k) {
  return rowsOn('workouts', k).reduce((a, r) => a + (Number(r.reps) || 0), 0);
}
// any exercise at all that day (minutes or reps): keeps the daily streak and counts as the minimum
export function exercisedOn(k) {
  return rowsOn('workouts', k).some(r => (Number(r.minutes) || 0) > 0 || (Number(r.reps) || 0) > 0);
}
export function bpPeriods(k) {
  return new Set(rowsOn('bp', k).map(r => r.period)).size;
}
function levelOf(amount, h) {
  const val = h.unit === 'minutes' ? amount.minutes : amount.pages;
  if (val >= h.full) return 'full';
  if (val >= h.min) return 'min';
  if (amount.pages > 0 || amount.minutes > 0) return 'min';
  return null;
}

// ---------- day status ----------
// 'full' | 'min' | 'miss' | 'pending' | 'excused' | 'off' | 'rest' (exercise only)
export function status(id, k) {
  return cached('st:' + id + k, () => {
    const s = S(), h = s.habits[id], today = todayKey();
    if (!h || !h.active || k < s.startDate || k > today) return 'off';
    if (isExcused(id, k)) return 'excused';
    if (id === 'meds') return medsStatus(k);
    if (h.days && !h.days.includes(parseKey(k).getDay())) return 'off';
    let st = null;
    if (id === 'quran') st = levelOf(quranAmount(k), h);
    else if (id === 'reading') st = levelOf(readingAmount(k), h);
    else if (id === 'exercise') { st = exerciseMinutes(k) >= h.full ? 'full' : exercisedOn(k) ? 'min' : null; }
    else if (id === 'tahajjud') { const t = db.get('tahajjud', k); st = t && (t.prayed || t.taraweeh) ? 'full' : t && t.witr ? 'min' : null; }
    else if (id === 'bp') { const n = bpPeriods(k); st = n >= h.full ? 'full' : n >= h.min ? 'min' : null; }
    if (st) return st;
    if (id === 'tahajjud') return new Date() < nightOf(k, s).fajr ? 'pending' : 'miss';
    if (id === 'exercise') return k === today ? 'pending' : 'rest';
    return k === today ? 'pending' : 'miss';
  });
}
export const isDone = st => st === 'full' || st === 'min';

// ---------- "never miss twice" streaks ----------
export function streak(id) {
  if (id === 'exercise') return exerciseStreak();
  return cached('streak:' + id, () => {
    const s = S(), today = todayKey();
    let cur = 0, prevMiss = false;
    for (let k = today; k >= s.startDate; k = addDays(k, -1)) {
      const st = status(id, k);
      if (isDone(st)) { cur++; prevMiss = false; }
      else if (st === 'miss') { if (prevMiss) break; prevMiss = true; }
    }
    let best = 0, run = 0, miss = false;
    for (let k = s.startDate; k <= today; k = addDays(k, 1)) {
      const st = status(id, k);
      if (isDone(st)) { run++; miss = false; best = Math.max(best, run); }
      else if (st === 'miss') { if (miss) { run = 0; } miss = true; }
    }
    const y = status(id, addDays(today, -1)), t = status(id, today);
    const atRisk = y === 'miss' && t === 'pending';
    return { cur, best: Math.max(best, cur), atRisk, unit: 'days' };
  });
}

export function consistency(id, n = 30) {
  if (id === 'exercise') return exerciseConsistency();
  return cached('cons:' + id + n, () => {
    const s = S(), today = todayKey();
    let done = 0, total = 0;
    for (let i = 0; i < n; i++) {
      const k = addDays(today, -i);
      if (k < s.startDate) break;
      const st = status(id, k);
      if (isDone(st)) { done++; total++; } else if (st === 'miss') total++;
    }
    return { pct: total ? Math.round(done / total * 100) : null, done, total };
  });
}

export function weekdayPattern(id) {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const s = S(), today = todayKey(), d = Array.from({ length: 7 }, () => ({ done: 0, total: 0 }));
  for (let i = 1; i <= 84; i++) {
    const k = addDays(today, -i);
    if (k < s.startDate) break;
    const st = status(id, k), w = parseKey(k).getDay();
    if (isDone(st)) { d[w].done++; d[w].total++; } else if (st === 'miss') d[w].total++;
  }
  const rated = d.map((x, i) => ({ day: names[i], n: x.total, r: x.total ? x.done / x.total : 0 })).filter(x => x.n >= 2);
  if (rated.length < 3) return null;
  rated.sort((a, b) => b.r - a.r);
  if (rated[0].r === rated[rated.length - 1].r) return null;
  return { best: rated[0], worst: rated[rated.length - 1] };
}

// ---------- exercise weeks (strict weekly streak) ----------
export function weekStart(k) {
  const d = parseKey(k), ws = S().weekStart ?? 1;
  return addDays(k, -((d.getDay() - ws + 7) % 7));
}
export function exerciseWeek(wk) {
  return cached('exw:' + wk, () => {
    const s = S(), t = s.exerciseTarget;
    let eq = 0, raw = 0, excused = 0;
    const strength = new Set(), active = new Set();
    for (let i = 0; i < 7; i++) {
      const k = addDays(wk, i);
      if (isExcused('exercise', k)) excused++;
      for (const r of rowsOn('workouts', k)) {
        const m = Number(r.minutes) || 0;
        raw += m; eq += r.intensity === 'hard' ? m * 2 : m;
        if (m > 0 || (Number(r.reps) || 0) > 0) active.add(k);
        if (r.type === 'gym' || r.type === 'pushups' || r.type === 'circuit') strength.add(k);
      }
    }
    const scale = (7 - excused) / 7;
    const needMin = Math.round(t.minutes * scale), needStr = Math.round(t.strengthDays * scale);
    const met = eq >= needMin && strength.size >= needStr;
    return { wk, eq, raw, strength: strength.size, activeDays: active.size, needMin, needStr, met, excusedWeek: excused >= 7 };
  });
}
function exerciseStreak() {
  return cached('streak:exercise', () => {
    const s = S(), today = todayKey(), first = weekStart(s.startDate);
    let wk = weekStart(today), cur = 0;
    const thisWeek = exerciseWeek(wk);
    if (thisWeek.met) cur++;
    for (wk = addDays(wk, -7); wk >= first; wk = addDays(wk, -7)) {
      const w = exerciseWeek(wk);
      if (w.excusedWeek) continue;
      if (w.met) cur++; else break;
    }
    let best = 0, run = 0;
    for (let w = first; w <= weekStart(today); w = addDays(w, 7)) {
      const x = exerciseWeek(w);
      if (x.excusedWeek) continue;
      if (x.met) { run++; best = Math.max(best, run); } else if (w !== weekStart(today)) run = 0;
    }
    return { cur, best: Math.max(best, cur), atRisk: false, unit: 'weeks' };
  });
}
function exerciseConsistency() {
  const s = S(), today = todayKey(), first = weekStart(s.startDate);
  let done = 0, total = 0;
  for (let w = addDays(weekStart(today), -7), i = 0; w >= first && i < 8; w = addDays(w, -7), i++) {
    const x = exerciseWeek(w);
    if (x.excusedWeek) continue;
    total++; if (x.met) done++;
  }
  return { pct: total ? Math.round(done / total * 100) : null, done, total, unit: 'weeks' };
}

// ---------- medication ----------
export function medActiveOn(med, k) {
  if (med.active === false) return false;
  if (med.start && k < med.start) return false;
  if (med.end && k > med.end) return false;
  if (med.freq === 'asNeeded') return false;
  if (med.freq === 'alternate') return ((daysBetween(med.start || k, k) % 2) + 2) % 2 === 0;
  if (med.freq === 'days') return (med.days || []).includes(parseKey(k).getDay());
  return true;
}
export function doseTime(med, t, k) {
  const s = S();
  if (isRamadan(k) && med.ramadanShift !== false) {
    const p = prayerTimes(k, s);
    const h = Number(t.split(':')[0]);
    return h < 12 ? new Date(p.fajr.getTime() - 20 * 60000) : new Date(p.maghrib.getTime() + 10 * 60000);
  }
  return atClock(k, t);
}
export function dosesOn(k) {
  const out = [];
  for (const med of db.all('meds')) {
    if (!medActiveOn(med, k)) continue;
    for (const t of med.times || []) {
      const id = `${med.id}|${k}|${t}`;
      out.push({ id, med, t, key: k, at: doseTime(med, t, k), ev: db.get('doses', id) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
export function doseState(d, now = new Date()) {
  if (d.ev && d.ev.takenAt) {
    const late = new Date(d.ev.takenAt) - d.at > 60 * 60000;
    return late ? 'late' : 'taken';
  }
  if (d.ev && d.ev.skipped) return 'skipped';
  if (d.key < keyOf(now) || now - d.at > 3 * 3600000) return 'missed';
  if (now - d.at >= -60 * 60000) return 'due';
  return 'upcoming';
}
function medsStatus(k) {
  const doses = dosesOn(k);
  if (!doses.length) return 'off';
  const taken = doses.filter(d => d.ev && d.ev.takenAt).length;
  if (taken === doses.length) return 'full';
  return k === todayKey() ? 'pending' : 'miss';
}
export function adherence(days = 30, medId = null) {
  const today = todayKey(), start = S().startDate;
  let sched = 0, taken = 0, late = 0;
  for (let i = 0; i < days; i++) {
    const k = addDays(today, -i);
    if (k < start) break;
    for (const d of dosesOn(k)) {
      if (medId && d.med.id !== medId) continue;
      if (isExcused('meds', k)) continue;
      const st = doseState(d);
      if (k === today && (st === 'upcoming' || st === 'due')) continue;
      sched++;
      if (st === 'taken' || st === 'late') taken++;
      if (st === 'late') late++;
    }
  }
  return { sched, taken, late, pct: sched ? Math.round(taken / sched * 100) : null };
}
export function adherenceRange(fromKey, toKey, medId) {
  let sched = 0, taken = 0, late = 0;
  for (let k = fromKey; k <= toKey; k = addDays(k, 1)) {
    for (const d of dosesOn(k)) {
      if (medId && d.med.id !== medId) continue;
      const st = doseState(d);
      if (k === todayKey() && (st === 'upcoming' || st === 'due')) continue;
      sched++;
      if (st === 'taken' || st === 'late') taken++;
      if (st === 'late') late++;
    }
  }
  return { sched, taken, late, pct: sched ? Math.round(taken / sched * 100) : null };
}

// ---------- blood pressure ----------
export function bpReadings(fromKey, toKey) {
  return db.all('bp').filter(r => r.date >= fromKey && r.date <= toKey).sort((a, b) => new Date(a.at) - new Date(b.at));
}
export function bpAverage(rows) {
  if (!rows.length) return null;
  const n = rows.length, sum = rows.reduce((a, r) => ({ sys: a.sys + r.avg.sys, dia: a.dia + r.avg.dia, pulse: a.pulse + (r.avg.pulse || 0), pn: a.pn + (r.avg.pulse ? 1 : 0) }), { sys: 0, dia: 0, pulse: 0, pn: 0 });
  return { sys: Math.round(sum.sys / n), dia: Math.round(sum.dia / n), pulse: sum.pn ? Math.round(sum.pulse / sum.pn) : null, n };
}
export function bpStats(days) {
  const to = todayKey(), from = addDays(to, -(days - 1));
  const rows = bpReadings(from, to);
  return {
    all: bpAverage(rows),
    morning: bpAverage(rows.filter(r => r.period === 'morning')),
    evening: bpAverage(rows.filter(r => r.period === 'evening'))
  };
}
export function bpAlert(avg, symptoms = []) {
  if (!avg) return null;
  const sym = symptoms.filter(x => x !== 'none');
  if (avg.sys >= 180 || avg.dia >= 120) return sym.length ? 'urgentSymptoms' : 'urgent';
  if ((avg.sys < 90 || avg.dia < 60) && (symptoms.includes('dizzy') || symptoms.includes('faint'))) return 'lowSymptoms';
  if (avg.sys < 90 || avg.dia < 60) return 'low';
  return null;
}
export function bpZone(avg) {
  const t = S().bpTarget;
  if (!avg) return 'none';
  if (avg.sys >= 180 || avg.dia >= 120) return 'danger';
  if (avg.sys < 90 || avg.dia < 60) return 'low';
  if (avg.sys < t.sys && avg.dia < t.dia) return 'good';
  if (avg.sys < 140 && avg.dia < 90) return 'near';
  return 'high';
}

// ---------- Qur'an ----------
export function khatm() {
  const s = S(), today = todayKey();
  const page = s.quranBookmark.tilawah || 0;
  const remaining = Math.max(0, MUSHAF_PAGES - page);
  const windowDays = Math.max(1, Math.min(14, daysBetween(s.khatm.startedAt || s.startDate, today) + 1));
  let recent = 0;
  for (let i = 0; i < windowDays; i++) recent += quranAmount(addDays(today, -i), 'tilawah').pages;
  const pace = recent / windowDays;
  const eta = pace > 0 ? addDays(today, Math.ceil(remaining / pace)) : null;
  let plan = null;
  if (s.khatm.targetDate && s.khatm.targetDate >= today) {
    const left = daysBetween(today, s.khatm.targetDate) + 1;
    const readToday = quranAmount(today, 'tilawah').pages;
    plan = { left, perDay: Math.ceil((remaining + readToday) / left), readToday };
  }
  return { page, remaining, pct: Math.round(page / MUSHAF_PAGES * 1000) / 10, pace, eta, plan, completed: s.khatm.completed || [] };
}
export function hifzTotal() {
  return db.all('quran').filter(r => r.mode === 'hifz').reduce((a, r) => a + (Number(r.pages) || 0), 0);
}

// ---------- reading ----------
export function booksFinished(prefix) {
  return db.all('books').filter(b => b.status === 'finished' && b.finishedAt && b.finishedAt.startsWith(prefix));
}

// ---------- personal observations (correlations) ----------
export function observations() {
  const s = S(), today = todayKey();
  const rows = [];
  const first = weekStart(s.startDate);
  for (let w = addDays(weekStart(today), -7), i = 0; w >= first && i < 26; w = addDays(w, -7), i++) {
    const bp = bpAverage(bpReadings(w, addDays(w, 6)));
    if (!bp || bp.n < 2) continue;
    rows.push({ w, bp, ex: exerciseWeek(w).met, adh: adherenceRange(w, addDays(w, 6)).pct });
  }
  const out = [];
  const compare = (filterA, filterB, label, aName, bName) => {
    const A = rows.filter(filterA), B = rows.filter(filterB);
    if (A.length < 2 || B.length < 2) return out.push({ label, ready: false, need: Math.max(0, 2 - A.length) + Math.max(0, 2 - B.length) });
    const avg = arr => ({ sys: Math.round(arr.reduce((a, r) => a + r.bp.sys, 0) / arr.length), dia: Math.round(arr.reduce((a, r) => a + r.bp.dia, 0) / arr.length) });
    out.push({ label, ready: true, a: { name: aName, n: A.length, ...avg(A) }, b: { name: bName, n: B.length, ...avg(B) } });
  };
  compare(r => r.ex, r => !r.ex, 'Exercise target and your BP', 'Weeks you met the exercise target', 'Other weeks');
  compare(r => r.adh === 100, r => r.adh !== null && r.adh < 100, 'Taking every dose and your BP', 'Weeks with every dose taken', 'Weeks with missed doses');
  return out;
}

// ---------- reminders (for the calendar) ----------
export function reminderItems(k) {
  const s = S(), out = [];
  // reminders marked to ring get a ⏰ in the title, which the MacroDroid alarm macro listens for
  const rings = ringIds(s);
  const add = (id, title, at, recur = 'daily', startKey = k) => {
    const base = id.startsWith('med:') ? 'med' : id, ring = rings.includes(base);
    out.push({ id, base, ring, title: (ring ? '⏰ ' : '') + title, at, recur, startKey });
  };
  const H = s.habits;
  const label = a => `${a.rel === 'before' ? 'before' : 'after'} ${a.prayer === 'lastThird' ? 'last third begins' : a.prayer === 'sleep' ? 'bedtime' : a.prayer}`;
  if (H.quran.active) add('quran', `Qur’ān (${label(H.quran.anchor)})`, anchorTime(H.quran.anchor, k));
  if (H.bp.active) add('bp', 'BP check: sit 5 min, 2 readings', anchorTime(H.bp.anchor, k));
  if (H.exercise.active) add('exercise', 'Exercise / walk', anchorTime(H.exercise.anchor, k));
  if (H.reading.active) add('reading', 'Read a few pages', anchorTime(H.reading.anchor, k));
  if (H.tahajjud.active) {
    add('witr', 'Witr before sleep (if you may not wake)', anchorTime({ prayer: 'sleep', rel: 'before', offset: 15 }, k));
    add('tahajjud', 'Tahajjud: the last third of the night has begun', anchorTime({ prayer: 'lastThird', rel: 'after', offset: s.tahajjudAlarmOffset || 0 }, k));
  }
  for (const med of db.all('meds')) {
    if (med.active === false || med.freq === 'asNeeded') continue;
    for (const t of med.times || []) {
      let first = k;
      for (let i = 0; i < 7 && !medActiveOn(med, first); i++) first = addDays(first, 1);
      add('med:' + med.id + t, `${med.name}${med.dose ? ' ' + med.dose : ''}`, doseTime(med, t, first),
        med.freq === 'alternate' ? 'alternate' : med.freq === 'days' ? 'days:' + (med.days || []).join(',') : 'daily', first);
    }
  }
  return out.sort((a, b) => (a.at.getHours() * 60 + a.at.getMinutes()) - (b.at.getHours() * 60 + b.at.getMinutes()));
}

export { HABIT_IDS };
export const ringIds = (s = S()) => Array.isArray(s.ringIds) ? s.ringIds : ['tahajjud', 'med'];

// ---------- how far along today's target (0–1), for rings and bars; null = not applicable ----------
export function progressOf(id, k) {
  const h = S().habits[id], st = status(id, k);
  if (st === 'off' || st === 'excused') return null;
  if (st === 'full') return 1;
  if (id === 'quran' || id === 'reading') {
    const a = id === 'quran' ? quranAmount(k) : readingAmount(k);
    const v = h.unit === 'minutes' ? a.minutes : a.pages;
    return Math.min(1, v / Math.max(1, h.full));
  }
  if (id === 'exercise') return Math.min(1, Math.max(exercisedOn(k) ? 0.5 : 0, exerciseMinutes(k) / Math.max(1, h.full)));
  if (id === 'tahajjud') return st === 'min' ? 0.5 : 0;
  if (id === 'bp') return Math.min(1, bpPeriods(k) / Math.max(1, h.full));
  if (id === 'meds') {
    const ds = dosesOn(k);
    if (!ds.length) return null;
    return ds.filter(d => d.ev && d.ev.takenAt).length / ds.length;
  }
  return 0;
}

// ---------- daily exercise streak (strict: every day), including days carried over from before the app ----------
// settings.exerciseCarry = { days, through }: "my streak was <days> days, counted up to and including <through>"
export function exerciseDayStreak() {
  return cached('dstreak', () => {
    const s = S(), today = todayKey(), carry = s.exerciseCarry && s.exerciseCarry.days > 0 ? s.exerciseCarry : null;
    const trained = k => exercisedOn(k);
    const excused = k => isExcused('exercise', k);
    const floor = carry ? carry.through : null;
    const trainedToday = trained(today) || !!(floor && floor >= today); // carried days may already include today
    // current: walk back from today (today not done yet doesn't break the chain)
    let cur = 0, k = trained(today) || (floor && floor >= today) ? today : addDays(today, -1), reachedCarry = false;
    for (let guard = 0; guard < 40000; guard++) {
      if (floor && k <= floor) { cur += carry.days; reachedCarry = true; break; }
      if (!floor && k < s.startDate) break;
      if (trained(k)) cur++;
      else if (!excused(k)) break;
      k = addDays(k, -1);
    }
    // best: longest run inside the app's own data, or the carried streak, or the current one
    let best = carry ? carry.days : 0, run = reachedCarry ? carry.days : 0;
    const from = floor ? addDays(floor, 1) : s.startDate;
    run = floor ? carry.days : 0;
    for (let d = from; d <= today; d = addDays(d, 1)) {
      if (trained(d)) { run++; best = Math.max(best, run); }
      else if (excused(d) || d === today) continue;
      else run = 0;
    }
    best = Math.max(best, cur);
    const next = [100, 365].map(m => Math.floor(cur / m) * m + m).sort((a, b) => a - b)[0];
    return { cur, best, trainedToday, atRisk: !trainedToday && cur > 0, next, toNext: next - cur, carried: !!carry };
  });
}
