// Main screens: Today (prayer-anchored timeline), Qur'an, Progress (weekly review).
import * as db from './db.js';
import * as L from './logic.js';
import { app, actions, views, rerender, settings, saveSettings } from './state.js';
import { esc, fmt, ring, checkButton, dotStrip, weekBars, toast } from './components.js';
import { ICON } from './icons.js';
import { prayerTimes, nightOf, hijri, todayKey, addDays, fmtTime, currentNightKey, atClock } from './prayer.js';
import { PRAYER_LABEL, PRAYER_AR, HABIT_META, HABIT_IDS, MUSHAF_PAGES, juzOfPage, surahOfPage, SURAH_NAMES } from './data.js';
import {
  quickQuran, quickWitr, quickReading, quickExercise, quranSheet, tahajjudSheet, readingSheet, exerciseSheet, currentBooks
} from './sheets.js';
import { doseRow } from './health.js';
import { gring, ringStack, skyArc, moonPhaseOf, heatmap, juzMap } from './visuals.js';
import { needsSync, gcal } from './gcal.js';
import { driveDue } from './drive.js';
import { stepsOn } from './steps.js';

const statusKey = id => id === 'tahajjud' ? currentNightKey(settings()) : todayKey();

// ================================================================ TODAY
function habitCard(id) {
  const s = settings(), h = s.habits[id], meta = HABIT_META[id];
  const k = statusKey(id), st = L.status(id, k);
  let sub = '';
  if (id === 'quran') {
    const a = L.quranAmount(k), bm = s.quranBookmark.tilawah || 0;
    const done = h.unit === 'minutes' ? `${a.minutes} / ${h.full} min` : `${a.pages} / ${h.full} pages`;
    const plan = L.khatm().plan;
    sub = `${done} · continue p. ${bm >= MUSHAF_PAGES ? 1 : bm + 1}${plan ? ` · plan ${plan.perDay}/day` : ''}`;
  } else if (id === 'tahajjud') {
    const r = db.get('tahajjud', k), n = nightOf(k, s);
    sub = r && (r.prayed || r.taraweeh) ? `${r.taraweeh ? 'Tarāwīḥ' : 'Prayed'} · ${r.rakaat} rak‘āt${r.witr ? ' · witr' : ''}`
      : r && r.witr ? 'Witr prayed (minimum) · tap to add Tahajjud'
      : `Last third ${fmtTime(n.lastThird)} – ${fmtTime(n.fajr)}`;
  } else if (id === 'reading') {
    const a = L.readingAmount(k), b = currentBooks()[0];
    const done = h.unit === 'minutes' ? `${a.minutes} / ${h.full} min` : `${a.pages} / ${h.full} pages`;
    sub = b ? `${done} · ${esc(b.title)}${b.totalPages ? ` (${Math.round((b.currentPage || 0) / b.totalPages * 100)}%)` : ''}` : 'Tap to add the book you are reading';
  } else if (id === 'exercise') {
    const w = L.exerciseWeek(L.weekStart(k)), ds = L.exerciseDayStreak();
    sub = `${ds.cur ? `<span class="flame lit inline">${ICON.flame}<b>${ds.cur.toLocaleString()}</b></span> days${ds.atRisk ? ' · train today to keep it' : ''} · ` : ''}${[L.exerciseReps(k) ? `${L.exerciseReps(k)} push-ups` : '', L.exerciseMinutes(k) ? `${L.exerciseMinutes(k)} min` : ''].filter(Boolean).join(' + ') || 'nothing yet'} today · week ${w.eq}/${w.needMin} min`;
    const stp = stepsOn(k);
    if (stp) sub += ` · <span class="steps-inline">${ICON.steps}${stp.toLocaleString()} steps</span>`;
  } else if (id === 'bp') {
    const rs = L.rowsOn('bp', k).sort((a, b) => new Date(b.at) - new Date(a.at));
    sub = rs.length ? `Latest ${rs[0].avg.sys}/${rs[0].avg.dia} · ${L.bpPeriods(k)} of ${h.full} check${h.full > 1 ? 's' : ''}` : (h.full > 1 ? 'Morning and evening check' : 'One check today');
  }
  const pr = L.progressOf(id, k);
  return `<div class="hcard h-${id} st-${st}">
    <div class="hicon i-${id}">${ICON[meta.icon]}</div>
    <div class="hbody" data-a="openHabit" data-h="${id}"><div class="hname">${meta.name}</div><div class="hsub">${sub}</div>
      ${pr != null ? `<div class="hbar"><i style="width:${Math.round(pr * 100)}%"></i></div>` : ''}
      ${id === 'exercise' ? `<button class="m10-chip" data-a="woOpen">${ICON.run}<span>Morning 10</span></button>` : ''}</div>
    ${checkButton(st, `data-a="quick" data-h="${id}"`)}
  </div>`;
}

actions.quick = d => {
  const id = d.h, st = L.status(id, statusKey(id));
  if (L.isDone(st) || st === 'excused') return actions.openHabit(d);
  if (id === 'quran') return quickQuran();
  if (id === 'tahajjud') return quickWitr();
  if (id === 'reading') return quickReading();
  if (id === 'exercise') return quickExercise();
  if (id === 'bp') return actions.bpStart();
};
actions.openHabit = d => {
  if (d.h === 'quran') return quranSheet();
  if (d.h === 'tahajjud') return tahajjudSheet();
  if (d.h === 'reading') return readingSheet();
  if (d.h === 'exercise') return exerciseSheet();
  if (d.h === 'bp') { app.tab = 'health'; app.healthSeg = 'bp'; rerender(); window.scrollTo(0, 0); }
  if (d.h === 'meds') { app.tab = 'health'; app.healthSeg = 'meds'; rerender(); window.scrollTo(0, 0); }
};

// the sun or moon between the prayers
function heroSky(s, now, k, t, hj) {
  const marks = (list, next) => list.map(([at, p]) => ({ at, cls: p === next ? 'next' : at < now ? 'past' : '' }));
  const np = L.nextPrayer(now).p;
  if (now >= t.fajr && now < t.isha) {
    return skyArc({ start: t.fajr, end: t.isha, now, body: now >= t.sunrise && now < t.maghrib ? 'sun' : 'moon', phase: moonPhaseOf(hj && hj.day),
      marks: marks([[t.fajr, 'fajr'], [t.sunrise, 'sunrise'], [t.dhuhr, 'dhuhr'], [t.asr, 'asr'], [t.maghrib, 'maghrib'], [t.isha, 'isha']], np) });
  }
  const nk = currentNightKey(s), n = nightOf(nk, s);
  return skyArc({ start: n.isha, end: n.fajr, now, body: 'moon', phase: moonPhaseOf(hj && hj.day),
    marks: [{ at: n.isha, cls: 'past' }, { at: n.middle, cls: now > n.middle ? 'past' : '' }, { at: n.lastThird, cls: 'third' + (now >= n.lastThird ? ' past' : '') }, { at: n.fajr, cls: np === 'fajr' ? 'next' : '' }] });
}

// today's rings, one per habit
function todayRings(active) {
  const ids = HABIT_IDS.filter(id => active(id) || (id === 'tahajjud' && settings().habits.tahajjud.active));
  const rows = ids.map(id => ({ id, k: statusKey(id) })).map(x => ({ ...x, st: L.status(x.id, x.k), p: L.progressOf(x.id, x.k) })).filter(x => x.p != null);
  if (!rows.length) return '';
  const done = rows.filter(x => L.isDone(x.st)).length;
  const label = { quran: 'Qur’ān', tahajjud: 'Qiyām', reading: 'Reading', exercise: 'Exercise', meds: 'Meds', bp: 'BP' };
  return `<section class="card trings">
    <div class="tr-head"><b>Today</b><span>${done < rows.length ? `${done} of ${rows.length} done` : rows.every(x => x.st === 'full') ? 'All done. Alḥamdulillāh ✦' : 'Every minimum done ✦'}</span></div>
    <div class="tr-row">${rows.map(x => `<button class="tring h-${x.id} ${L.isDone(x.st) ? 'done' : ''}" data-a="openHabit" data-h="${x.id}" aria-label="${label[x.id]}">
      <span class="tr-ring">${gring(x.st === 'min' && x.p < 0.5 ? 0.5 : x.p, { size: 54, stroke: 5.5 })}<span class="tr-ic">${ICON[HABIT_META[x.id].icon]}</span></span>
      <small>${label[x.id]}</small></button>`).join('')}</div>
  </section>`;
}

views.today = () => {
  const s = settings(), now = new Date(), k = todayKey(), t = prayerTimes(k, s);
  const np = L.nextPrayer(now);
  const afterMaghrib = now >= t.maghrib;
  const hj = hijri(afterMaghrib ? addDays(k, 1) : k, s.hijriOffset);
  const fasts = L.sunnahFast(k), fastsTmr = afterMaghrib ? L.sunnahFast(addDays(k, 1)) : [];
  const ram = L.isRamadan(k);
  const H = s.habits;
  const weekday = new Date().getDay();
  const active = id => H[id] && H[id].active && (!H[id].days || H[id].days.includes(weekday));

  // ---- banners
  const banners = [];
  for (const id of HABIT_IDS) {
    if (!active(id) || id === 'exercise') continue;
    const sk = L.streak(id);
    if (sk.atRisk) banners.push(`<div class="banner warm"><div>${ICON.leaf}</div><div><b>Never miss twice.</b> You missed ${HABIT_META[id].name} yesterday. ${id === 'meds' ? 'Take today’s doses as prescribed.' : `Just the minimum today${sk.cur ? ` keeps your ${sk.cur}-day streak` : ' restarts the chain'}.`}
      ${id !== 'meds' ? `<button class="link-btn" data-a="quick" data-h="${id}">Do the minimum</button>` : ''}</div></div>`);
  }
  const hasData = db.all('quran').length + db.all('bp').length + db.all('reading').length + db.all('workouts').length > 0;
  const lb = s.lastBackup;
  if (needsSync())
    banners.push(`<div class="banner calm"><div>${ICON.calendar}</div><div><b>Refresh your calendar alarms.</b> ${gcal().lastSync && Date.now() - new Date(gcal().lastSync) > 7 * 86400000 ? 'It has been a week since the last sync.' : 'Your habits, medicines or prayer times changed.'}<button class="link-btn" data-a="gcalSync">Sync Google Calendar</button></div></div>`);
  if (hasData && driveDue())
    banners.push(`<div class="banner calm"><div>${ICON.shield}</div><div><b>Drive backup due.</b> It has been over a week since your last encrypted copy.<button class="link-btn" data-a="driveBackup">Back up to Drive</button></div></div>`);
  else if (hasData && lb && (Date.now() - new Date(lb)) > 35 * 86400000)
    banners.push(`<div class="banner calm"><div>${ICON.shield}</div><div><b>Backup overdue.</b> Your last backup was ${fmt.full(lb.slice(0, 10))}. Your data lives only on this phone.<button class="link-btn" data-a="backupNow">Back up now</button></div></div>`);
  if (weekday === (s.weekStart ?? 1) && addDays(s.startDate, 6) < k)
    banners.push(`<div class="banner calm"><div>${ICON.chart}</div><div><b>Your weekly review is ready.</b><button class="link-btn" data-a="tab" data-tab="progress">Open review</button></div></div>`);
  if (!hasData && !db.all('meds').length && !db.all('books').length)
    banners.push(`<div class="card welcome"><p class="ar-big" lang="ar" dir="rtl">بِسْمِ اللَّهِ</p>
      <h3>Welcome. Start small.</h3><p>Tap the circle on any card to log its <b>minimum</b>. Tap the card itself for full details. Two quick setup steps:</p>
      <div class="actions-row"><button class="btn" data-a="goMeds">${ICON.pill}<span>Add medicines</span></button><button class="btn" data-a="newBook">${ICON.book}<span>Add a book</span></button></div></div>`);

  // ---- timeline
  const nk = currentNightKey(s), preDawn = nk !== k;
  const sleepAt = L.anchorTime({ prayer: 'sleep', rel: 'after', offset: 0 }, k);
  const secs = [
    { id: 'fajr', at: t.fajr }, { id: 'dhuhr', at: t.dhuhr }, { id: 'asr', at: t.asr },
    { id: 'maghrib', at: t.maghrib }, { id: 'isha', at: t.isha }, { id: 'sleep', at: sleepAt }
  ];
  const lt = { id: 'lastThird', at: nightOf(nk, s).lastThird };
  if (preDawn) secs.unshift(lt); else secs.push(lt);
  const items = Object.fromEntries(secs.map(x => [x.id, []]));
  for (const id of ['bp', 'quran', 'exercise', 'reading']) if (active(id)) items[H[id].anchor.prayer]?.push(habitCard(id));
  if (H.tahajjud.active) items.lastThird.push(habitCard('tahajjud'));
  if (H.meds.active) for (const d of L.dosesOn(k)) {
    let sec = 'fajr';
    for (const x of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) if (d.at >= t[x]) sec = x;
    if (d.at >= sleepAt) sec = 'sleep';
    items[sec].push(doseRow(d));
  }
  let currentSec = null;
  for (const x of secs) if (x.at <= now) currentSec = x.id;
  if (preDawn) currentSec = 'lastThird';

  const timeline = secs.filter(x => items[x.id].length).map(x => `
    <section class="tl-sec ${x.id === currentSec ? 'now' : x.at < now && !preDawn ? 'past' : ''}">
      <header class="tl-head"><span class="tl-dot"></span><b>${x.id === 'sleep' ? 'Before sleep' : x.id === 'lastThird' ? 'Last third' : PRAYER_LABEL[x.id]}</b>
        <span class="ar" lang="ar">${PRAYER_AR[x.id]}</span><span class="tl-time">${fmtTime(x.at)}</span>${x.id === currentSec ? '<span class="now-pill">now</span>' : ''}</header>
      <div class="tl-items">${items[x.id].join('')}</div>
    </section>`).join('');

  const strip = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(p =>
    `<div class="pchip ${p === np.p && np.at.getDate() === now.getDate() ? 'next' : t[p] < now ? 'past' : ''}"><span>${PRAYER_LABEL[p]}</span><b>${fmtTime(t[p]).replace(' ', '')}</b></div>`).join('');

  return `
    <header class="hero">
      <div class="dates"><div class="greg">${fmt.long(k)}</div>
        <div class="hijri">${hj ? `${hj.day} ${hj.monthName} ${hj.year}${afterMaghrib ? ' <small>(from Maghrib)</small>' : ''}` : ''}</div></div>
      <div class="next card glass">
        <div class="sky-wrap">${heroSky(s, now, k, t, hj)}</div>
        <div class="np-top"><span>Next prayer</span><span class="ar" lang="ar">${PRAYER_AR[np.p]}</span></div>
        <div class="np-main"><b>${PRAYER_LABEL[np.p]}</b><span class="np-time">${fmtTime(np.at)}</span></div>
        <div class="np-count" data-countdown="${np.at.getTime()}">in ${fmt.dur(np.at - now)}</div>
        <div class="pstrip">${strip}</div>
      </div>
      <div class="badges">
        ${ram ? `<span class="badge gold">${ICON.crescent}Ramaḍān</span>` : ''}
        ${fasts.length ? `<span class="badge">${ICON.leaf}Sunnah fast today: ${fasts.join(', ')}</span>` : ''}
        ${fastsTmr.length ? `<span class="badge">${ICON.leaf}Tomorrow: ${fastsTmr.join(', ')} (optional fast)</span>` : ''}
        ${L.isExcused('all', k) ? `<span class="badge muted">Excused day</span>` : ''}
      </div>
    </header>
    ${todayRings(active)}
    ${banners.join('')}
    <div class="timeline">${timeline || '<p class="muted center">No habits active today. Turn them on in More → Habits & targets.</p>'}</div>`;
};
actions.goMeds = () => { app.tab = 'health'; app.healthSeg = 'meds'; rerender(); actions.editMed({}); };
actions.newBook = () => actions.openBook({});

// ================================================================ QUR'AN
views.quran = () => {
  const s = settings(), kh = L.khatm(), bm = kh.page, next = bm >= MUSHAF_PAGES ? 1 : bm + 1;
  const all = db.all('quran').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const last = mode => all.find(r => r.mode === mode);
  const hifzPages = L.hifzTotal();
  const cons = L.consistency('quran'), sk = L.streak('quran');
  const p = kh.plan;
  const modeName = { tilawah: 'Tilāwah', hifz: 'Ḥifẓ', murajaah: 'Murāja‘ah' };
  return `
    <header class="page-head"><h1>Qur’ān</h1><p class="sub ar-line" lang="ar" dir="rtl">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p></header>
    <section class="card khatm">
      <div class="khatm-ring h-quran">${gring(kh.pct / 100, { size: 148, stroke: 11 })}
        <div class="kr-center"><b>${bm || 0}</b><span>of ${MUSHAF_PAGES} pages</span></div></div>
      <div class="khatm-meta">
        <div class="km-line">${bm ? `Juz’ ${juzOfPage(bm)} · ${SURAH_NAMES[surahOfPage(bm) - 1]}` : 'A new khatm'}</div>
        <div class="km-line muted">${kh.pct}% of this khatm${kh.completed.length ? ` · ${kh.completed.length} completed` : ''}</div>
      </div>
      <div class="h-quran">${juzMap(bm || 0)}</div>
      <button class="link-btn share-link" data-a="shareKhatm" data-done="${bm ? '0' : kh.completed.length ? '1' : '0'}">${ICON.upload}<span>${!bm && kh.completed.length ? 'Share my last khatm' : 'Share my khatm card'}</span></button>
      ${bm >= MUSHAF_PAGES ? `<div class="alert gold"><b>Khatm complete. Alḥamdulillāh.</b><p>Record it and begin again.</p><button class="btn primary" data-a="newKhatm">Record khatm and start a new one</button></div>` : `
      <button class="btn primary block big" data-a="openQuran" data-mode="tilawah">${ICON.quran}<span>Continue from page ${next}</span></button>
      <div class="quick-chips">${[[1, '+1 page'], [2, '+2'], [5, '+5'], [20, '+1 juz’']].map(([n, l]) => `<button class="chip-btn" data-a="quickQuranPages" data-n="${n}">${l}</button>`).join('')}</div>`}
    </section>
    <section class="stats3">
      <div class="stat"><b>${kh.pace ? kh.pace.toFixed(1) : '–'}</b><span>pages a day (14 days)</span></div>
      <div class="stat"><b>${kh.eta ? fmt.short(kh.eta).replace(/^\w+ /, '') : '–'}</b><span>finish at this pace</span></div>
      <div class="stat"><b>${cons.pct ?? '–'}${cons.pct != null ? '%' : ''}</b><span>consistency · ${sk.cur}d streak</span></div>
    </section>
    <section class="card">
      <div class="card-head"><h3>Khatm planner</h3>${p ? `<span class="muted">${p.left} day${p.left === 1 ? '' : 's'} left</span>` : ''}</div>
      ${p ? `<p class="big-line">Read <b>${p.perDay} pages a day</b> to finish by ${fmt.full(s.khatm.targetDate)}.<br><span class="muted">${p.readToday >= p.perDay ? 'Today’s target is done. Mā shā’ Allāh.' : `${p.perDay - p.readToday} pages left today.`}</span></p>` : '<p class="muted">Choose a date and the app tells you the daily pages.</p>'}
      <div class="row-inline"><input type="date" name="target" value="${s.khatm.targetDate || ''}" min="${todayKey()}">
        <button class="btn" data-a="setKhatmTarget">Set</button><button class="btn" data-a="khatmRamadan">${ICON.crescent}<span>Ramaḍān</span></button>
        ${p ? '<button class="btn ghost" data-a="clearKhatmTarget">Clear</button>' : ''}</div>
    </section>
    <section class="two-col">
      <div class="card mini">
        <h3>Ḥifẓ</h3><p class="big-num">${hifzPages}<small> pages memorised (logged)</small></p>
        <p class="muted small">${last('hifz') ? `Last: ${fmt.rel(last('hifz').date)} · ${esc(last('hifz').range || 'p. ' + last('hifz').from + '–' + last('hifz').to)}` : 'Nothing logged yet'}</p>
        <button class="btn block" data-a="openQuran" data-mode="hifz" data-by="range">Log ḥifẓ</button>
      </div>
      <div class="card mini">
        <h3>Murāja‘ah</h3><p class="big-num">${all.filter(r => r.mode === 'murajaah').reduce((a, r) => a + (r.pages || 0), 0)}<small> pages revised</small></p>
        <p class="muted small">${last('murajaah') ? `Last: ${fmt.rel(last('murajaah').date)} · ${esc(last('murajaah').range || 'p. ' + last('murajaah').from + '–' + last('murajaah').to)}` : 'Nothing logged yet'}</p>
        <button class="btn block" data-a="openQuran" data-mode="murajaah" data-by="range">Log murāja‘ah</button>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>Recent sessions</h3></div>
      ${all.slice(0, 20).map(r => `<div class="row static"><div class="row-main"><b>${modeName[r.mode]}</b> <span class="muted">${r.pages ? r.pages + ' p.' : ''}${r.minutes ? ' ' + r.minutes + ' min' : ''}</span>
        <small>${fmt.rel(r.date)} · ${esc(r.range || (r.from ? `p. ${r.from}–${r.to}` : 'by time'))}</small></div>
        <button class="icon-btn subtle" data-a="delQuran" data-id="${r.id}" aria-label="Delete">${ICON.trash}</button></div>`).join('') || '<p class="muted">Your sessions will appear here.</p>'}
      ${kh.completed.length ? `<p class="muted small">Khatms completed: ${kh.completed.map(c => fmt.full(c.date)).join(' · ')}</p>` : ''}
    </section>`;
};
actions.setKhatmTarget = async (d, el) => {
  const v = el.closest('.card').querySelector('input[name="target"]').value;
  if (!v) return toast('Pick a date first.');
  await saveSettings({ khatm: { ...settings().khatm, targetDate: v } }); rerender();
};
actions.clearKhatmTarget = async () => { await saveSettings({ khatm: { ...settings().khatm, targetDate: '' } }); rerender(); };
actions.khatmRamadan = async () => {
  const e = L.ramadanEnd(todayKey());
  if (!e) return toast('Could not find the next Ramaḍān.');
  await saveSettings({ khatm: { ...settings().khatm, targetDate: e } }); rerender();
  toast(`Target set to the end of Ramaḍān (${fmt.full(e)}). Adjust it if the moon is sighted differently.`);
};
actions.newKhatm = async () => {
  const s = settings();
  await saveSettings({
    khatm: { ...s.khatm, completed: [...(s.khatm.completed || []), { date: todayKey(), startedAt: s.khatm.startedAt }], startedAt: todayKey(), targetDate: '' },
    quranBookmark: { ...s.quranBookmark, tilawah: 0 }
  });
  rerender(); toast('Khatm recorded. May Allah accept it from you.', { ms: 6000 });
};

// ================================================================ PROGRESS
function habitProgress(id) {
  const meta = HABIT_META[id], cons = L.consistency(id), sk = L.streak(id), pat = L.weekdayPattern(id);
  const days = Array.from({ length: 30 }, (_, i) => addDays(todayKey(), i - 29));
  let extra = '';
  if (id === 'quran') {
    let p = 0; for (const k of days) p += L.quranAmount(k).pages;
    extra = `${p} pages in 30 days · khatm ${L.khatm().pct}%`;
  } else if (id === 'reading') {
    const y = todayKey().slice(0, 4), m = todayKey().slice(0, 7);
    let p = 0; for (const k of days) p += L.readingAmount(k).pages;
    extra = `${p} pages in 30 days · books finished: ${L.booksFinished(m).length} this month, ${L.booksFinished(y).length} this year`;
  } else if (id === 'meds') {
    const a = L.adherence(30); extra = a.pct != null ? `${a.taken} of ${a.sched} doses taken in 30 days (${a.late} late)` : 'Add your medicines in Health';
  } else if (id === 'bp') {
    const a = L.bpStats(30).all; extra = a ? `30-day average ${a.sys}/${a.dia} (${a.n} checks)` : 'No readings yet';
  } else if (id === 'tahajjud') {
    let full = 0, witr = 0; for (const k of days) { const st = L.status(id, k); if (st === 'full') full++; else if (st === 'min') witr++; }
    extra = `${full} nights of qiyām, ${witr} with witr only, in 30 days`;
  }
  return `<section class="card prog h-${id}">
    <div class="prog-top">
      <div class="prog-ring">${gring((cons.pct || 0) / 100, { size: 76, stroke: 7 })}<b>${cons.pct ?? '–'}${cons.pct != null ? '<small>%</small>' : ''}</b></div>
      <div class="prog-meta"><h3><span class="pm-ic">${ICON[meta.icon]}</span>${meta.name}</h3>
        <p><span class="flame ${sk.cur ? 'lit' : ''}">${ICON.flame}<b>${sk.cur}</b></span> day${sk.cur === 1 ? '' : 's'} streak · best ${sk.best}</p>
        <p class="muted small">${cons.total ? `${cons.done} of ${cons.total} days (the minimum counts)` : 'Just getting started'}</p></div>
    </div>
    ${heatmap(todayKey(), k => L.status(id, k), { weekStart: settings().weekStart ?? 1 })}
    <p class="small">${extra}</p>
    ${pat ? `<p class="small muted">Strongest on ${pat.best.day}s · hardest on ${pat.worst.day}s. Plan something smaller for ${pat.worst.day}s.</p>` : ''}
    ${sk.atRisk ? '<p class="small warm-text">Missed yesterday. Don’t miss twice: the minimum today is enough.</p>' : ''}
  </section>`;
}
export function milestoneName(n) {
  return n % 365 === 0 ? `${n / 365} year${n === 365 ? '' : 's'} (${n.toLocaleString()} days)` : `${n.toLocaleString()} days`;
}
export function dayStreakCard() {
  const ds = L.exerciseDayStreak();
  if (!ds.cur && !ds.carried) return `<div class="dstreak empty"><span class="flame">${ICON.flame}</span><div><b>Daily streak</b><small>Already training every day? Add the streak you had before the app.</small></div>
    <button class="pill-btn" data-a="editCarry">Add</button></div>`;
  return `<div class="dstreak ${ds.trainedToday ? 'today' : ''}">
    <span class="flame lit big">${ICON.flame}</span>
    <div class="ds-main"><b>${ds.cur.toLocaleString()}</b><span>days in a row</span></div>
    <div class="ds-side"><small>${ds.trainedToday ? 'Today done ✓' : ds.cur ? 'Train today to keep it' : 'Start again today'}</small>
      <small>${milestoneName(ds.next)} in ${ds.toNext} day${ds.toNext === 1 ? '' : 's'}</small><small>Best ${ds.best.toLocaleString()}</small></div>
  </div>${!ds.carried ? '<button class="link-btn" data-a="editCarry">Had a streak before the app? Add those days</button>' : ''}`;
}
function exerciseProgress() {
  const wk = L.weekStart(todayKey()), w = L.exerciseWeek(wk), sk = L.streak('exercise'), cons = L.consistency('exercise');
  const weeks = Array.from({ length: 8 }, (_, i) => L.exerciseWeek(addDays(wk, (i - 7) * 7)));
  const pct = Math.min(100, Math.round(w.eq / Math.max(1, w.needMin) * 100));
  return `<section class="card prog h-exercise">
    <div class="prog-top">
      <div class="prog-ring">${gring(pct / 100, { size: 76, stroke: 7 })}<b>${w.eq}<small>min</small></b></div>
      <div class="prog-meta"><h3><span class="pm-ic">${ICON.run}</span>Exercise · this week</h3>
        <p>${w.eq} of ${w.needMin} min · strength ${w.strength} of ${w.needStr} days</p>
        <p class="muted small">${w.met ? 'Weekly target met. Mā shā’ Allāh.' : `${Math.max(0, w.needMin - w.eq)} min and ${Math.max(0, w.needStr - w.strength)} strength day(s) to go`}</p></div>
    </div>
    ${dayStreakCard()}
    ${weekBars(weeks)}
    ${heatmap(todayKey(), k => L.status('exercise', k), { weekStart: settings().weekStart ?? 1 })}
    <p class="small"><span class="flame ${sk.cur ? 'lit' : ''}">${ICON.flame}<b>${sk.cur}</b></span> week streak · best ${sk.best} · ${cons.total ? `${cons.done} of last ${cons.total} weeks met` : 'first full week in progress'}</p>
  </section>`;
}
function overview(ids) {
  const items = ids.map(id => ({ id, pct: L.consistency(id).pct, sk: L.streak(id) }));
  return `<section class="card overview-card"><div class="card-head"><h3>Last 30 days</h3><span class="muted small">consistency</span></div><div class="overview">
    <div class="ov-rings">${ringStack(items.map(x => ({ id: x.id, frac: (x.pct || 0) / 100 })), 176)}
      <div class="ov-center"><b>${Math.round(items.reduce((a, x) => a + (x.pct || 0), 0) / Math.max(1, items.length))}<small>%</small></b></div></div>
    <ul class="ov-legend">${items.map(x => `<li class="h-${x.id}"><i></i><span>${HABIT_META[x.id].name}</span><b>${x.pct ?? '–'}${x.pct != null ? '%' : ''}</b></li>`).join('')}</ul>
  </div></section>`;
}
views.progress = () => {
  const s = settings(), obs = L.observations();
  const ids = HABIT_IDS.filter(id => s.habits[id].active);
  return `
    <header class="page-head"><h1>Progress</h1><p class="sub">Consistency over perfection</p></header>
    ${overview(ids)}
    <section class="card hadith">
      <p class="ar-big" lang="ar" dir="rtl">أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ</p>
      <p>“The most beloved deeds to Allah are the most consistent, even if small.”</p>
      <p class="muted small">Ṣaḥīḥ al-Bukhārī 6464 · Ṣaḥīḥ Muslim 783</p>
    </section>
    ${ids.map(id => id === 'exercise' ? exerciseProgress() : habitProgress(id)).join('')}
    <section class="card">
      <div class="card-head"><h3>Personal observations</h3></div>
      <p class="muted small">Patterns in your own data. These are observations, not medical conclusions: many things affect blood pressure.</p>
      ${obs.map(o => o.ready ? `<div class="obs"><b>${o.label}</b>
        <div class="obs-row"><span>${o.a.name} (${o.a.n})</span><b>${o.a.sys}/${o.a.dia}</b></div>
        <div class="obs-row"><span>${o.b.name} (${o.b.n})</span><b>${o.b.sys}/${o.b.dia}</b></div></div>`
        : `<div class="obs pending"><b>${o.label}</b><span class="muted small">Needs a few more weeks with at least 2 BP checks per week.</span></div>`).join('')}
    </section>`;
};
