// Prayer times, calculated on the device (standard astronomical method, as in PrayTimes / adhan).
// Plus date helpers and the Hijri calendar.
import { METHODS, HIJRI_MONTHS } from './data.js';

const R = Math.PI / 180;
const sin = d => Math.sin(d * R), cos = d => Math.cos(d * R), tan = d => Math.tan(d * R);
const asin = x => Math.asin(x) / R, acos = x => Math.acos(x) / R;
const atan2 = (y, x) => Math.atan2(y, x) / R, acot = x => Math.atan(1 / x) / R;
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPos(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fix(RA, 24) };
}

// ---------- date keys (local device time) ----------
export const pad = n => String(n).padStart(2, '0');
export function keyOf(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function parseKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
export function todayKey() { return keyOf(new Date()); }
export function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }
export function hhmm(d) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
export function fmtTime(d) {
  if (!d) return '—';
  let h = d.getHours(); const m = pad(d.getMinutes());
  const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
export function atClock(k, hm) { const d = parseKey(k); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; }

// ---------- prayer times ----------
const cache = new Map();

export function prayerTimes(k, s) {
  const ck = k + JSON.stringify([s.location, s.method, s.asr, s.adjust]);
  if (cache.has(ck)) return cache.get(ck);
  const [y, mo, d] = k.split('-').map(Number);
  const { lat, lng, tz } = s.location;
  const m = METHODS[s.method] || METHODS.MWL;
  const jd = julian(y, mo, d) - lng / (15 * 24);

  const midDay = t => fix(12 - sunPos(jd + t).eqt, 24);
  const angleTime = (angle, t, ccw) => {
    const { decl } = sunPos(jd + t);
    const v = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
    const T = acos(Math.max(-1, Math.min(1, v))) / 15;
    return midDay(t) + (ccw ? -T : T);
  };
  const asrTime = (f, t) => {
    const { decl } = sunPos(jd + t);
    return angleTime(-acot(f + tan(Math.abs(lat - decl))), t);
  };

  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) {
    const n = {};
    n.fajr = angleTime(m.fajr, t.fajr / 24, true);
    n.sunrise = angleTime(0.833, t.sunrise / 24, true);
    n.dhuhr = midDay(t.dhuhr / 24);
    n.asr = asrTime(s.asr || 1, t.asr / 24);
    n.maghrib = angleTime(0.833, t.maghrib / 24);
    n.isha = m.ishaMin ? n.maghrib + m.ishaMin / 60 : angleTime(m.isha, t.isha / 24);
    t = n;
  }
  const base = Date.UTC(y, mo - 1, d);
  const out = {};
  for (const p of Object.keys(t)) {
    const hours = t[p] + tz - lng / 15; // local clock hours in the location's time zone
    let ms = base + (hours - tz) * 3600000;
    ms = Math.round(ms / 60000) * 60000 + ((s.adjust && s.adjust[p]) || 0) * 60000;
    out[p] = new Date(ms);
  }
  cache.set(ck, out);
  return out;
}

// The night that *starts* on day k: Maghrib(k) → Fajr(k+1)
export function nightOf(k, s) {
  const a = prayerTimes(k, s), b = prayerTimes(addDays(k, 1), s);
  const len = b.fajr - a.maghrib;
  return {
    maghrib: a.maghrib, isha: a.isha, fajr: b.fajr,
    middle: new Date(a.maghrib.getTime() + len / 2),
    lastThird: new Date(b.fajr.getTime() - len / 3)
  };
}

// Which night "belongs" to now: before today's Fajr, we are still in last night.
export function currentNightKey(s, now = new Date()) {
  const k = keyOf(now);
  return now < prayerTimes(k, s).fajr ? addDays(k, -1) : k;
}

// ---------- Hijri (Umm al-Qurā) ----------
let hijriFmt;
try { hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }); }
catch (e) { hijriFmt = null; }

export function hijri(k, offset = 0) {
  const d = parseKey(addDays(k, offset)); d.setHours(12);
  if (!hijriFmt) return null;
  const parts = hijriFmt.formatToParts(d);
  const get = t => parseInt((parts.find(p => p.type === t) || {}).value, 10);
  const day = get('day'), month = get('month'), year = get('year');
  if (!day || !month) return null;
  return { day, month, year, monthName: HIJRI_MONTHS[month - 1], text: `${day} ${HIJRI_MONTHS[month - 1]} ${year} AH` };
}

// Which "phase" of the sky we're in, for the theme.
export function skyPhase(s, now = new Date()) {
  const k = keyOf(now);
  const t = prayerTimes(k, s);
  const min = 60000;
  if (now < t.fajr) return 'night';
  if (now < new Date(t.sunrise.getTime() + 25 * min)) return 'dawn';
  if (now < t.dhuhr) return 'morning';
  if (now < t.asr) return 'noon';
  if (now < new Date(t.maghrib.getTime() - 25 * min)) return 'afternoon';
  if (now < new Date(t.maghrib.getTime() + 20 * min)) return 'golden';
  if (now < t.isha) return 'dusk';
  return 'night';
}
