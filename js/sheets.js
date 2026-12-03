// Logging sheets shared across screens: Qur'an, Tahajjud, Reading (+ books), Exercise, doses,
// plus the one-tap "minimum" quick logs.
import * as db from './db.js';
import * as L from './logic.js';
import { actions, rerender, settings, saveSettings, formData } from './state.js';
import { openSheet, closeSheet, toast, esc, fmt } from './components.js';
import { todayKey, currentNightKey, nightOf, fmtTime, hhmm } from './prayer.js';
import {
  SURAH_NAMES, SURAH_AYAHS, pageOfAyah, juzStartPage, juzEndPage, juzOfPage, surahOfPage, EXERCISE_TYPES, MUSHAF_PAGES
} from './data.js';

export const live = {}; // live form handlers: form[data-live=name] → live[name](form, changedEl)

export function seg(name, opts, val, cls = '') {
  return `<div class="seg ${cls}" role="radiogroup">${Object.entries(opts).map(([v, l]) =>
    `<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(val) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
}
export function toggle(name, label, checked, sub = '') {
  return `<label class="toggle"><span class="tl-text">${label}${sub ? `<small>${sub}</small>` : ''}</span>
    <input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span class="switch"></span></label>`;
}
export function dateField(val = todayKey(), name = 'date', label = 'Date') {
  return `<label class="field"><span>${label}</span><input type="date" name="${name}" value="${val}" max="${todayKey()}" required></label>`;
}
export function num(name, label, val = '', attrs = '') {
  return `<label class="field"><span>${label}</span><input type="number" inputmode="numeric" name="${name}" value="${val}" ${attrs}></label>`;
}
const clampPage = p => Math.max(1, Math.min(MUSHAF_PAGES, Math.round(Number(p) || 1)));
const surahOptions = sel => SURAH_NAMES.map((n, i) => `<option value="${i + 1}" ${i + 1 === sel ? 'selected' : ''}>${i + 1}. ${n}</option>`).join('');

// ============================================================ QUR'AN
export function quranSheet({ mode = 'tilawah', by = 'pages', date } = {}) {
  const s = settings();
  const bm = s.quranBookmark[mode] || 0;
  const from = bm >= MUSHAF_PAGES ? 1 : bm + 1;
  const sur = surahOfPage(from);
  openSheet('Log Qur’ān', `
    <form class="form" data-live="quran" data-by="${by}" data-mode="${mode}" onsubmit="return false">
      ${seg('mode', { tilawah: 'Tilāwah', hifz: 'Ḥifẓ', murajaah: 'Murāja‘ah' }, mode)}
      <div class="label-row">Log by</div>
      ${seg('by', { pages: 'Pages', juz: 'Juz’', range: 'Sūrah', minutes: 'Minutes' }, by, 'small')}
      <div class="by by-pages grid2">
        ${num('from', 'From page', from, 'min="1" max="604"')}
        ${num('to', 'To page', from, 'min="1" max="604"')}
      </div>
      <div class="by by-juz">
        <label class="field"><span>Juz’</span><select name="juz">${Array.from({ length: 30 }, (_, i) =>
          `<option value="${i + 1}" ${i + 1 === juzOfPage(from) ? 'selected' : ''}>Juz’ ${i + 1} (p. ${juzStartPage(i + 1)}–${juzEndPage(i + 1)})</option>`).join('')}</select></label>
      </div>
      <div class="by by-range">
        <div class="grid2x">
          <label class="field"><span>From sūrah</span><select name="s1">${surahOptions(sur)}</select></label>
          ${num('a1', 'Āyah', 1, 'min="1"')}
          <label class="field"><span>To sūrah</span><select name="s2">${surahOptions(sur)}</select></label>
          ${num('a2', 'Āyah', Math.min(10, SURAH_AYAHS[sur - 1]), 'min="1"')}
        </div>
      </div>
      <div class="by by-minutes">${num('minutesOnly', 'Minutes', 15, 'min="1"')}</div>
      <div class="by-notmin">${num('minutes', 'Minutes spent (optional)', '', 'min="0"')}</div>
      ${dateField(date || todayKey())}
      <p class="hint" data-hint></p>
      <button class="btn primary block" data-a="saveQuran">Save</button>
    </form>`);
  live.quran(document.querySelector('form[data-live="quran"]'));
}

function computeQuran(f) {
  const by = f.by;
  if (by === 'minutes') return { minutes: Math.max(1, Number(f.minutesOnly) || 0), pages: 0 };
  let from, to, range = '';
  if (by === 'pages') { from = clampPage(f.from); to = Math.max(from, clampPage(f.to)); }
  else if (by === 'juz') { const j = Number(f.juz); from = juzStartPage(j); to = juzEndPage(j); range = `Juz’ ${j}`; }
  else {
    const s1 = Number(f.s1), s2 = Number(f.s2);
    const a1 = Math.max(1, Math.min(SURAH_AYAHS[s1 - 1], Number(f.a1) || 1));
    const a2 = Math.max(1, Math.min(SURAH_AYAHS[s2 - 1], Number(f.a2) || 1));
    from = pageOfAyah(s1, a1); to = Math.max(from, pageOfAyah(s2, a2));
    range = s1 === s2 ? `${SURAH_NAMES[s1 - 1]} ${a1}–${a2}` : `${SURAH_NAMES[s1 - 1]} ${a1} – ${SURAH_NAMES[s2 - 1]} ${a2}`;
  }
  return { from, to, pages: to - from + 1, range, minutes: Number(f.minutes) || 0 };
}

live.quran = (form, el) => {
  const f = formData(form);
  form.dataset.by = f.by;
  if (el && el.name === 'mode') {
    const bm = settings().quranBookmark[f.mode] || 0, p = bm >= MUSHAF_PAGES ? 1 : bm + 1;
    form.elements.from.value = p; form.elements.to.value = p;
  }
  if (el && el.name === 'from' && Number(form.elements.to.value) < Number(el.value)) form.elements.to.value = el.value;
  if (el && el.name === 's1') { form.elements.s2.value = el.value; form.elements.a2.value = SURAH_AYAHS[Number(el.value) - 1]; }
  const c = computeQuran(f);
  const hint = form.querySelector('[data-hint]');
  hint.textContent = f.by === 'minutes' ? `${c.minutes} minutes of ${f.mode === 'tilawah' ? 'recitation' : f.mode === 'hifz' ? 'memorisation' : 'revision'}.`
    : `${f.by === 'range' ? '≈ ' : ''}${c.pages} page${c.pages === 1 ? '' : 's'} · p. ${c.from}–${c.to} · Juz’ ${juzOfPage(c.from)}${juzOfPage(c.to) !== juzOfPage(c.from) ? '–' + juzOfPage(c.to) : ''}`;
};

async function addQuranLog(rec) {
  const s = settings();
  const prevBm = { ...s.quranBookmark };
  const log = { id: db.uid(), at: new Date().toISOString(), ...rec };
  await db.put('quran', log);
  if (rec.to) await saveSettings({ quranBookmark: { ...s.quranBookmark, [rec.mode]: rec.to } });
  return { log, prevBm };
}
async function undoQuran(log, prevBm) {
  await db.del('quran', log.id);
  await saveSettings({ quranBookmark: prevBm });
  rerender();
}

actions.saveQuran = async (d, el) => {
  const form = el.closest('form'), f = formData(form);
  const c = computeQuran(f);
  const { log, prevBm } = await addQuranLog({ date: f.date || todayKey(), mode: f.mode, by: f.by, ...c });
  closeSheet();
  rerender();
  const done = f.mode === 'tilawah' && c.to === MUSHAF_PAGES;
  toast(done ? 'You reached the end of the muṣḥaf. Alḥamdulillāh! Mark the khatm on the Qur’ān tab.'
    : c.pages ? `Saved ${c.pages} page${c.pages === 1 ? '' : 's'} (to p. ${c.to}).` : `Saved ${c.minutes} minutes.`,
    { undo: () => undoQuran(log, prevBm) });
};

export async function quickQuran(pages) {
  const s = settings(), h = s.habits.quran;
  let rec;
  if (!pages && h.unit === 'minutes') rec = { mode: 'tilawah', by: 'minutes', minutes: h.min, pages: 0 };
  else {
    const n = pages || h.min;
    const bm = s.quranBookmark.tilawah || 0, from = bm >= MUSHAF_PAGES ? 1 : bm + 1, to = Math.min(MUSHAF_PAGES, from + n - 1);
    rec = { mode: 'tilawah', by: 'pages', from, to, pages: to - from + 1, minutes: 0 };
  }
  const { log, prevBm } = await addQuranLog({ date: todayKey(), ...rec });
  rerender();
  toast(rec.pages ? `${rec.pages} page${rec.pages === 1 ? '' : 's'} logged · p. ${rec.from}–${rec.to}` : `${rec.minutes} minutes logged`,
    { undo: () => undoQuran(log, prevBm) });
}
actions.quickQuranPages = d => quickQuran(Number(d.n));
actions.openQuran = d => quranSheet({ mode: d.mode || 'tilawah', by: d.by || 'pages' });
actions.delQuran = async d => {
  if (!confirm('Delete this Qur’ān entry?')) return;
  await db.del('quran', d.id); rerender();
};

// ============================================================ TAHAJJUD
export function tahajjudSheet(k) {
  const s = settings();
  k = k || currentNightKey(s);
  const n = nightOf(k, s);
  const r = db.get('tahajjud', k) || {};
  const ram = L.isRamadan(k);
  const alarm = new Date(n.lastThird.getTime() + (s.tahajjudAlarmOffset || 0) * 60000);
  openSheet('Qiyām al-Layl', `
    <div class="night-card">
      <div class="nc-row"><span>Night of</span><b>${fmt.short(k)}</b></div>
      <div class="nc-row"><span>Last third</span><b>${fmtTime(n.lastThird)} → ${fmtTime(n.fajr)}</b></div>
      <div class="nc-row"><span>Suggested alarm</span><b>${fmtTime(alarm)}</b></div>
      <div class="nc-row muted"><span>Middle of the night</span><b>${fmtTime(n.middle)}</b></div>
    </div>
    <form class="form" data-live="tahajjud" onsubmit="return false">
      <input type="hidden" name="key" value="${k}">
      ${ram ? toggle('taraweeh', 'Tarāwīḥ prayed', r.taraweeh, 'Qiyām of Ramaḍān counts for this habit') : ''}
      ${toggle('prayed', 'Tahajjud prayed', r.prayed)}
      <label class="field"><span>Rak‘āt</span><select name="rakaat">${[2, 4, 6, 8, 10, 12, 20].map(x => `<option ${Number(r.rakaat || 2) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      ${toggle('witr', 'Witr prayed', r.witr, 'Witr alone is the minimum, and it keeps the habit alive')}
      ${toggle('dua', 'Du‘ā’ / istighfār before Fajr', r.dua)}
      <label class="field"><span>Private note (optional)</span><textarea name="note" rows="2">${esc(r.note || '')}</textarea></label>
      <button class="btn primary block" data-a="saveTahajjud">Save</button>
      ${r.id ? '<button class="btn ghost block danger" data-a="delTahajjud">Clear this night</button>' : ''}
    </form>`);
}
live.tahajjud = () => {};
actions.openTahajjud = d => tahajjudSheet(d.k);
actions.saveTahajjud = async (d, el) => {
  const f = formData(el.closest('form'));
  await db.put('tahajjud', { id: f.key, date: f.key, prayed: !!f.prayed, taraweeh: !!f.taraweeh, rakaat: Number(f.rakaat), witr: !!f.witr, dua: !!f.dua, note: f.note || '' });
  closeSheet(); rerender();
  toast(f.prayed || f.taraweeh ? 'Qiyām logged. May Allah accept it.' : f.witr ? 'Witr logged. The minimum counts.' : 'Saved.');
};
actions.delTahajjud = async (d, el) => {
  const f = formData(el.closest('form'));
  await db.del('tahajjud', f.key); closeSheet(); rerender();
};
export async function quickWitr() {
  const s = settings(), k = currentNightKey(s), prev = db.get('tahajjud', k);
  await db.put('tahajjud', { id: k, date: k, prayed: false, rakaat: 2, dua: false, note: '', ...(prev || {}), witr: true });
  rerender();
  toast('Witr logged. The minimum counts.', { undo: async () => { prev ? await db.put('tahajjud', prev) : await db.del('tahajjud', k); rerender(); } });
}

// ============================================================ READING
export const currentBooks = () => db.all('books').filter(b => b.status === 'reading').sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));

export function readingSheet({ bookId, date } = {}) {
  const books = currentBooks();
  const sel = bookId || (books[0] && books[0].id) || 'new';
  const b = db.get('books', sel);
  openSheet('Log reading', `
    <form class="form" data-live="reading" data-book="${sel}" onsubmit="return false">
      <label class="field"><span>Book or material</span><select name="bookId">
        ${books.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}
        <option value="new" ${sel === 'new' ? 'selected' : ''}>＋ New book…</option></select></label>
      <div class="newbook grid2">
        <label class="field span2"><span>Title</span><input name="title" autocomplete="off"></label>
        ${num('totalPages', 'Total pages', '', 'min="1"')}
        <label class="field"><span>Category</span><select name="category"><option value="islamic">Islamic</option><option value="professional">Professional</option><option value="general">General</option></select></label>
      </div>
      ${seg('by', { pages: 'Pages read', upto: 'Up to page', minutes: 'Minutes' }, 'pages', 'small')}
      <div class="grid2">
        <div class="by-val">${num('val', 'Pages', settings().habits.reading.min, 'min="1"')}</div>
        ${num('minutes', 'Minutes (optional)', '', 'min="0"')}
      </div>
      <p class="hint" data-hint>${b ? `Currently on page ${b.currentPage || 0} of ${b.totalPages}` : ''}</p>
      <label class="field"><span>One takeaway (optional)</span><textarea name="takeaway" rows="3" placeholder="What is one thing worth remembering?"></textarea></label>
      ${dateField(date || todayKey())}
      <button class="btn primary block" data-a="saveReading">Save</button>
    </form>`);
  live.reading(document.querySelector('form[data-live="reading"]'));
}
live.reading = form => {
  const f = formData(form);
  form.dataset.book = f.bookId;
  const lab = form.querySelector('.by-val .field span');
  lab.textContent = f.by === 'upto' ? 'Now on page' : f.by === 'minutes' ? 'Minutes' : 'Pages';
  form.querySelector('.by-val').nextElementSibling.style.display = f.by === 'minutes' ? 'none' : '';
  const b = db.get('books', f.bookId);
  form.querySelector('[data-hint]').textContent = b ? `Currently on page ${b.currentPage || 0} of ${b.totalPages}` : '';
};
actions.saveReading = async (d, el) => {
  const f = formData(el.closest('form'));
  let b = db.get('books', f.bookId);
  if (!b) {
    if (!f.title.trim()) return toast('Add the book title first.');
    b = { id: db.uid(), title: f.title.trim(), author: '', totalPages: Number(f.totalPages) || 0, category: f.category, status: 'reading', currentPage: 0, startedAt: f.date };
  }
  const val = Number(f.val) || 0;
  let pages = 0, minutes = Number(f.minutes) || 0;
  if (f.by === 'pages') pages = val;
  else if (f.by === 'upto') { pages = Math.max(0, val - (b.currentPage || 0)); }
  else { minutes = val; }
  const prevBook = { ...b };
  const newPage = f.by === 'upto' ? val : (b.currentPage || 0) + pages;
  b = { ...b, currentPage: b.totalPages ? Math.min(b.totalPages, newPage) : newPage, lastAt: new Date().toISOString() };
  let finished = false;
  if (b.totalPages && b.currentPage >= b.totalPages && b.status !== 'finished') { b.status = 'finished'; b.finishedAt = f.date; finished = true; }
  await db.put('books', b);
  const log = { id: db.uid(), date: f.date, at: new Date().toISOString(), bookId: b.id, pages, minutes, toPage: b.currentPage, takeaway: (f.takeaway || '').trim() };
  await db.put('reading', log);
  closeSheet(); rerender();
  toast(finished ? `You finished “${esc(b.title)}”. Well done.` : `Reading logged${pages ? ` · ${pages} pages` : ''}.`,
    { undo: async () => { await db.del('reading', log.id); await db.put('books', prevBook); rerender(); } });
};
export async function quickReading() {
  const b = currentBooks()[0];
  if (!b) return readingSheet();
  const h = settings().habits.reading;
  const pages = h.unit === 'minutes' ? 0 : h.min, minutes = h.unit === 'minutes' ? h.min : 0;
  const prev = { ...b };
  const nb = { ...b, currentPage: Math.min(b.totalPages || Infinity, (b.currentPage || 0) + pages), lastAt: new Date().toISOString() };
  if (nb.totalPages && nb.currentPage >= nb.totalPages) { nb.status = 'finished'; nb.finishedAt = todayKey(); }
  await db.put('books', nb);
  const log = { id: db.uid(), date: todayKey(), at: new Date().toISOString(), bookId: b.id, pages, minutes, toPage: nb.currentPage, takeaway: '' };
  await db.put('reading', log);
  rerender();
  toast(`${pages ? pages + ' pages' : minutes + ' minutes'} of “${esc(b.title)}” logged`, { undo: async () => { await db.del('reading', log.id); await db.put('books', prev); rerender(); } });
}

export function bookSheet(id) {
  const b = db.get('books', id) || { status: 'reading', category: 'general', currentPage: 0 };
  openSheet(id ? 'Edit book' : 'Add a book', `
    <form class="form" onsubmit="return false">
      <input type="hidden" name="id" value="${esc(id || '')}">
      <label class="field"><span>Title</span><input name="title" value="${esc(b.title || '')}" required></label>
      <label class="field"><span>Author</span><input name="author" value="${esc(b.author || '')}"></label>
      <div class="grid2">${num('totalPages', 'Total pages', b.totalPages || '', 'min="1"')}${num('currentPage', 'Current page', b.currentPage || 0, 'min="0"')}</div>
      <label class="field"><span>Category</span>${seg('category', { islamic: 'Islamic', professional: 'Professional', general: 'General' }, b.category, 'small')}</label>
      <label class="field"><span>Status</span>${seg('status', { reading: 'Reading', paused: 'Paused', finished: 'Finished' }, b.status, 'small')}</label>
      <button class="btn primary block" data-a="saveBook">Save</button>
      ${id ? '<button class="btn ghost block danger" data-a="delBook">Delete book and its sessions</button>' : ''}
    </form>`);
}
actions.openBook = d => bookSheet(d.id);
actions.saveBook = async (d, el) => {
  const f = formData(el.closest('form'));
  if (!f.title.trim()) return toast('Please add a title.');
  const old = db.get('books', f.id) || {};
  const b = { ...old, id: f.id || db.uid(), title: f.title.trim(), author: f.author.trim(), totalPages: Number(f.totalPages) || 0, currentPage: Number(f.currentPage) || 0, category: f.category, status: f.status, startedAt: old.startedAt || todayKey() };
  if (b.status === 'finished' && !b.finishedAt) b.finishedAt = todayKey();
  if (b.status !== 'finished') b.finishedAt = '';
  await db.put('books', b); closeSheet(); rerender(); toast('Book saved.');
};
actions.delBook = async (d, el) => {
  const f = formData(el.closest('form'));
  if (!confirm('Delete this book and all its reading sessions and takeaways?')) return;
  for (const r of db.all('reading').filter(r => r.bookId === f.id)) await db.del('reading', r.id);
  await db.del('books', f.id); closeSheet(); rerender();
};
actions.openReading = d => readingSheet({ bookId: d.id });
actions.delReading = async d => { if (confirm('Delete this reading session?')) { await db.del('reading', d.id); rerender(); } };

// ============================================================ EXERCISE
export function exerciseSheet({ date } = {}) {
  openSheet('Log exercise', `
    <form class="form ex-form type-pushups" data-live="exercise" onsubmit="return false">
      <label class="field"><span>Type</span>${seg('type', EXERCISE_TYPES, 'pushups', 'wrap')}</label>
      <label class="field reps-field"><span>Reps</span>
        <div class="stepper"><button type="button" data-a="step" data-f="reps" data-n="-10">−</button>
        <input type="number" inputmode="numeric" name="reps" value="${settings().habits.exercise.minReps || 50}" min="0">
        <button type="button" data-a="step" data-f="reps" data-n="10">+</button></div></label>
      <label class="field"><span>Minutes <small class="muted">(optional for push-ups)</small></span>
        <div class="stepper"><button type="button" data-a="step" data-f="minutes" data-n="-5">−</button>
        <input type="number" inputmode="numeric" name="minutes" value="" min="0" placeholder="0">
        <button type="button" data-a="step" data-f="minutes" data-n="5">+</button></div></label>
      <label class="field"><span>Intensity</span>${seg('intensity', { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' }, 'moderate', 'small')}</label>
      <p class="hint">Moderate = you can talk but not sing. Hard = only a few words at a time (counts double toward the weekly target).</p>
      <div class="grid2">${num('steps', 'Steps (optional)', '', 'min="0"')}<label class="field"><span>Distance km (optional)</span><input type="number" inputmode="decimal" step="0.1" name="distance"></label></div>
      ${dateField(date || todayKey())}
      <button class="btn primary block" data-a="saveExercise">Save</button>
    </form>`);
}
actions.step = (d, el) => {
  const inp = el.closest('form').elements[d.f];
  inp.value = Math.max(Number(inp.min) || 0, (Number(inp.value) || 0) + Number(d.n));
};
// show the reps field for push-ups; suggest 30 minutes for the other types
live.exercise = (form, el) => {
  if (!el || el.name !== 'type') return;
  const push = el.value === 'pushups';
  form.classList.toggle('type-pushups', push);
  if (!push && !form.elements.minutes.value) form.elements.minutes.value = 30;
  if (push && form.elements.minutes.value === '30') form.elements.minutes.value = '';
};
export const workoutText = w => [w.reps ? `${w.reps} ${w.type === 'pushups' || w.type === 'circuit' ? 'push-ups' : 'reps'}` : '', w.minutes ? `${w.minutes} min` : ''].filter(Boolean).join(' · ');
function streakNote() {
  const ds = L.exerciseDayStreak();
  return ds.cur > 1 ? ` Streak: ${ds.cur.toLocaleString()} days 🔥` : '';
}
actions.openExercise = () => exerciseSheet();
actions.saveExercise = async (d, el) => {
  const f = formData(el.closest('form'));
  const push = f.type === 'pushups';
  const minutes = Math.max(0, Number(f.minutes) || 0), reps = push ? Math.max(0, Number(f.reps) || 0) : 0;
  if (!minutes && !reps) return toast(push ? 'Enter how many push-ups.' : 'Enter the minutes.');
  const w = { id: db.uid(), date: f.date, at: new Date().toISOString(), type: f.type, minutes, reps, intensity: f.intensity, steps: Number(f.steps) || 0, distance: Number(f.distance) || 0 };
  await db.put('workouts', w); closeSheet(); rerender();
  toast(`${workoutText(w)} ${push ? '' : EXERCISE_TYPES[w.type].toLowerCase() + ' '}logged.${streakNote()}`, { undo: async () => { await db.del('workouts', w.id); rerender(); } });
};
export async function quickExercise() {
  const h = settings().habits.exercise;
  const push = (h.minKind || 'pushups') === 'pushups';
  const w = push
    ? { id: db.uid(), date: todayKey(), at: new Date().toISOString(), type: 'pushups', minutes: 0, reps: h.minReps || 50, intensity: 'moderate', steps: 0, distance: 0 }
    : { id: db.uid(), date: todayKey(), at: new Date().toISOString(), type: 'walk', minutes: h.min, reps: 0, intensity: 'moderate', steps: 0, distance: 0 };
  await db.put('workouts', w); rerender();
  toast(`${push ? `${w.reps} push-ups` : `${h.min}-minute walk`} logged.${streakNote()}`, { undo: async () => { await db.del('workouts', w.id); rerender(); } });
}
actions.delWorkout = async d => { if (confirm('Delete this workout?')) { await db.del('workouts', d.id); rerender(); } };

// ============================================================ DOSES
actions.takeDose = async d => {
  const [medId, key, t] = d.id.split('|');
  const rec = { id: d.id, date: key, medId, t, takenAt: new Date().toISOString() };
  await db.put('doses', rec); rerender();
  const med = db.get('meds', medId);
  toast(`${esc(med ? med.name : 'Dose')} taken at ${fmtTime(new Date())}`, { undo: async () => { await db.del('doses', d.id); rerender(); } });
};
actions.doseMenu = d => {
  const ev = db.get('doses', d.id);
  const [medId, key, t] = d.id.split('|');
  const med = db.get('meds', medId);
  const takenAt = ev && ev.takenAt ? new Date(ev.takenAt) : null;
  openSheet(esc(med ? med.name : 'Dose'), `
    <form class="form" onsubmit="return false">
      <input type="hidden" name="id" value="${esc(d.id)}">
      <p class="lead">${esc(med?.dose || '')} · scheduled ${esc(t)} on ${fmt.short(key)}</p>
      ${takenAt ? `<p>Taken at <b>${fmtTime(takenAt)}</b>.</p>` : ev && ev.skipped ? '<p>Marked as skipped.</p>' : '<p>Not taken yet.</p>'}
      <label class="field"><span>Taken at</span><input type="time" name="time" value="${takenAt ? hhmm(takenAt) : hhmm(new Date())}"></label>
      <button class="btn primary block" data-a="setDoseTime">Save as taken at this time</button>
      ${!takenAt ? '<button class="btn ghost block" data-a="skipDose">Mark as skipped</button>' : ''}
      ${ev ? '<button class="btn ghost block danger" data-a="clearDose">Clear (not taken)</button>' : ''}
      <p class="hint">Skipping or changing doses is a decision for your doctor. This only records what happened.</p>
    </form>`);
};
actions.setDoseTime = async (d, el) => {
  const f = formData(el.closest('form'));
  const [medId, key, t] = f.id.split('|');
  const [h, m] = f.time.split(':').map(Number);
  const at = new Date(key + 'T00:00:00'); at.setHours(h, m, 0, 0);
  await db.put('doses', { id: f.id, date: key, medId, t, takenAt: at.toISOString() });
  closeSheet(); rerender(); toast('Dose time saved.');
};
actions.skipDose = async (d, el) => {
  const f = formData(el.closest('form'));
  const [medId, key, t] = f.id.split('|');
  await db.put('doses', { id: f.id, date: key, medId, t, skipped: true });
  closeSheet(); rerender();
};
actions.clearDose = async (d, el) => {
  const f = formData(el.closest('form'));
  await db.del('doses', f.id); closeSheet(); rerender();
};
