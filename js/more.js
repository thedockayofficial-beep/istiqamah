// "More" tab: library, exercise log, excused days, reminders, Ramaḍān, habits & targets,
// prayer settings, appearance, backup & data, about.
import * as db from './db.js';
import * as L from './logic.js';
import { app, actions, views, rerender, settings, saveSettings, formData } from './state.js';
import { esc, fmt, toast, download, openSheet, closeSheet, weekBars } from './components.js';
import { seg, toggle, num, dateField, workoutText } from './sheets.js';
import { ICON } from './icons.js';
import { prayerTimes, hijri, todayKey, addDays, fmtTime, pad } from './prayer.js';
import { METHODS, PRAYER_LABEL, EXERCISE_TYPES, HABIT_META } from './data.js';
import { coverHue } from './visuals.js';
import { gcal, redirectUri, needsSync, sync as gcalSyncNow, disconnect as gcalDisconnect } from './gcal.js';
import { dayStreakCard } from './screens.js';
import * as D from './drive.js';
import { figure, startFigures } from './workout.js';
import { stepsOn, stepsGoal } from './steps.js';

const VERSION = '1.7.0';
const MENU_TINT = { library: 'reading', exercise: 'exercise', reminders: 'tahajjud', excused: 'quran', ramadan: 'tahajjud', habits: 'reading', prayer: 'quran', appearance: 'bp', backup: 'meds', about: 'meds' };
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MENU = [
  ['library', 'book', 'Library & takeaways', 'Books, progress and your notes'],
  ['exercise', 'run', 'Exercise log', 'Weekly target and history'],
  ['reminders', 'bell', 'Reminders & alarms', 'Google Calendar sync and ringing alarms'],
  ['excused', 'leaf', 'Excused days', 'Illness, travel or any valid reason'],
  ['ramadan', 'crescent', 'Ramaḍān mode', 'Tarāwīḥ, khatm plan, suḥūr/ifṭār doses'],
  ['habits', 'target', 'Habits & targets', 'Minimum and full targets, anchors, days'],
  ['prayer', 'pin', 'Prayer times & location', 'Method, ‘Aṣr, Hijri date, adjustments'],
  ['appearance', 'palette', 'Appearance', 'Theme and your name for reports'],
  ['backup', 'shield', 'Backup & data', 'Export, import, CSV, doctor report'],
  ['about', 'info', 'About & privacy', `Version ${VERSION}`]
];

const subHead = (title, sub = '') => `<header class="page-head sub-head">
  <button class="icon-btn" data-a="subBack" aria-label="Back">${ICON.back}</button>
  <div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></header>`;

views.more = () => {
  if (app.sub && SUB[app.sub]) return SUB[app.sub]();
  return `<header class="page-head"><h1>More</h1></header>
    <section class="card list">${MENU.map(([id, ic, t, s]) => `
      <button class="row" data-a="sub" data-v="${id}"><span class="row-icon tint h-${MENU_TINT[id]}">${ICON[ic]}</span>
      <div class="row-main"><b>${t}</b><small>${s}</small></div>${ICON.chevron}</button>`).join('')}</section>`;
};
actions.openSteps = () => { app.tab = 'health'; app.healthSeg = 'steps'; app.sub = null; rerender(); window.scrollTo(0, 0); };
actions.sub = d => { app.sub = d.v; history.pushState({ sub: d.v }, ''); rerender(); window.scrollTo(0, 0); };
actions.subBack = () => { if (history.state && history.state.sub) history.back(); else { app.sub = null; rerender(); } };

const SUB = {};

// ------------------------------------------------------------ library
SUB.library = () => {
  const books = db.all('books');
  const group = st => books.filter(b => b.status === st).sort((a, b) => (b.lastAt || b.startedAt || '').localeCompare(a.lastAt || a.startedAt || ''));
  const card = b => `<button class="row book" data-a="openBook" data-id="${b.id}">
    <span class="cover" style="--hue:${coverHue(b.title)}"><b>${esc((b.title || '?').trim().slice(0, 1).toUpperCase())}</b><i></i></span>
    <div class="row-main"><b>${esc(b.title)}</b>${b.author ? ` <span class="muted">· ${esc(b.author)}</span>` : ''}
      <div class="bar"><i style="width:${b.totalPages ? Math.min(100, Math.round((b.currentPage || 0) / b.totalPages * 100)) : 0}%"></i></div>
      <small>${b.currentPage || 0}${b.totalPages ? ' / ' + b.totalPages : ''} pages · ${b.category}${b.finishedAt ? ' · finished ' + fmt.full(b.finishedAt) : ''}</small></div>${ICON.chevron}</button>`;
  const notes = db.all('reading').filter(r => r.takeaway).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const y = todayKey().slice(0, 4);
  return `${subHead('Library', `${L.booksFinished(y).length} finished in ${y}`)}
    <div class="tabs2"><button class="${app.libSeg === 'books' ? 'on' : ''}" data-a="libSeg" data-v="books">${ICON.book}<span>Books</span></button>
      <button class="${app.libSeg === 'notes' ? 'on' : ''}" data-a="libSeg" data-v="notes">${ICON.edit}<span>Takeaways (${notes.length})</span></button></div>
    ${app.libSeg === 'books' ? `
      <div class="actions-row"><button class="btn primary" data-a="openBook">${ICON.plus}<span>Add book</span></button><button class="btn" data-a="openReading">${ICON.edit}<span>Log reading</span></button></div>
      ${['reading', 'paused', 'finished'].map(st => { const g = group(st); return g.length ? `<section class="card list"><div class="card-head"><h3>${{ reading: 'Reading now', paused: 'Paused', finished: 'Finished' }[st]}</h3></div>${g.map(card).join('')}</section>` : ''; }).join('')}
      ${!books.length ? '<p class="muted center">No books yet. Add the one you are reading now.</p>' : ''}`
    : `<label class="search">${ICON.search}<input type="search" placeholder="Search your takeaways" data-filter="#notes" value=""></label>
      <section class="card list" id="notes">${notes.map(n => { const b = db.get('books', n.bookId); return `<div class="note" data-text="${esc((n.takeaway + ' ' + (b ? b.title : '')).toLowerCase())}">
        <p>${esc(n.takeaway)}</p><small class="muted">${esc(b ? b.title : 'Deleted book')} · ${fmt.rel(n.date)}${n.toPage ? ' · p. ' + n.toPage : ''}</small>
        <button class="icon-btn subtle" data-a="delReading" data-id="${n.id}" aria-label="Delete session">${ICON.trash}</button></div>`; }).join('') || '<p class="muted">Takeaways you write after reading will appear here.</p>'}</section>`}`;
};
actions.libSeg = d => { app.libSeg = d.v; rerender(); };

// ------------------------------------------------------------ exercise
SUB.exercise = () => {
  const wk = L.weekStart(todayKey()), w = L.exerciseWeek(wk);
  const weeks = Array.from({ length: 12 }, (_, i) => L.exerciseWeek(addDays(wk, (i - 11) * 7)));
  const list = db.all('workouts').sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at)).slice(0, 50);
  const t = settings().exerciseTarget;
  return `${subHead('Exercise', `Target: ${t.minutes} min a week + ${t.strengthDays} strength days`)}
    <section class="card h-exercise"><div class="card-head"><h3>Daily streak</h3><button class="link-btn inline" data-a="editCarry">${settings().exerciseCarry ? 'Edit' : '+ Add earlier days'}</button></div>
      ${dayStreakCard()}
      <p class="small muted">Counts every day with any exercise logged. An excused day (illness, travel) doesn't break it. ${settings().exerciseCarry ? `Includes ${settings().exerciseCarry.days.toLocaleString()} days from before the app, up to ${fmt.full(settings().exerciseCarry.through)}.` : ''}</p></section>
    <section class="card"><div class="card-head"><h3>This week</h3><span class="${w.met ? 'mint-text' : 'muted'}">${w.met ? 'Target met' : 'In progress'}</span></div>
      <div class="stats3 flat"><div class="stat"><b>${w.eq}</b><span>of ${w.needMin} min</span></div><div class="stat"><b>${w.strength}</b><span>of ${w.needStr} strength days</span></div><div class="stat"><b>${w.activeDays}</b><span>active days</span></div></div>
      <button class="btn primary block" data-a="openExercise">${ICON.plus}<span>Log exercise</span></button></section>
    <button class="row card-row h-steps" data-a="openSteps"><span class="hicon i-steps">${ICON.steps}</span><div class="row-main"><b>Steps</b><small>${stepsOn(todayKey()).toLocaleString()} today · goal ${stepsGoal().toLocaleString()} · counted by your phone</small></div>${ICON.chevron}</button>
    <section class="card m10-card h-exercise"><div class="m10-figs">${['squat', 'lunge', 'pushup', 'climber', 'wallsit'].map(m => figure(m, { cls: 'live' })).join('')}</div>
      <div class="card-head"><h3>Morning 10</h3><span class="muted">10 min · no equipment</span></div>
      <p class="small muted">Guided circuit for busy mornings: arm circles, then 2 rounds of squats, reverse lunges, push-ups, mountain climbers and a wall sit. Animated, with a timer, beeps and optional voice.</p>
      <button class="btn primary block" data-a="woOpen">${ICON.run}<span>Start Morning 10</span></button></section>
    <section class="card"><div class="card-head"><h3>Last 12 weeks</h3><span class="muted">line = target</span></div>${weekBars(weeks)}</section>
    <section class="card list"><div class="card-head"><h3>History</h3></div>${list.map(x => `<div class="row static">
      <div class="row-main"><b>${EXERCISE_TYPES[x.type] || x.type}</b> <span class="muted">${workoutText(x)}${x.type !== 'pushups' ? ' · ' + x.intensity : ''}</span>
      <small>${fmt.rel(x.date)}${x.steps ? ' · ' + x.steps + ' steps' : ''}${x.distance ? ' · ' + x.distance + ' km' : ''}</small></div>
      <button class="icon-btn subtle" data-a="delWorkout" data-id="${x.id}" aria-label="Delete">${ICON.trash}</button></div>`).join('') || '<p class="muted">No workouts yet.</p>'}</section>`;
};

actions.editCarry = () => {
  const c = settings().exerciseCarry || { days: '', through: todayKey() };
  openSheet('Streak before the app', `
  <form class="form" onsubmit="return false">
    <p class="small muted">Enter the daily exercise streak you already had. From then on the app continues it from what you log.</p>
    ${num('days', 'Streak (days)', c.days, 'min="1" max="40000" inputmode="numeric" placeholder="e.g. 1289"')}
    <label class="field"><span>Counted up to and including</span><input type="date" name="through" value="${c.through}" max="${todayKey()}"></label>
    <p class="small muted">If the number already includes today, keep today's date. If it only counts up to yesterday, pick yesterday and log today's exercise in the app.</p>
    <button class="btn primary block" data-a="saveCarry">Save streak</button>
    ${settings().exerciseCarry ? '<button class="btn ghost block danger" data-a="clearCarry">Remove carried-over days</button>' : ''}
  </form>`);
};
actions.saveCarry = async (d, el) => {
  const f = formData(el.closest('form'));
  const days = Math.round(Number(f.days));
  if (!days || days < 1 || days > 40000) return toast('Enter the number of days, e.g. 1289.');
  if (!f.through || f.through > todayKey()) return toast('Pick a date up to today.');
  await saveSettings({ exerciseCarry: { days, through: f.through } });
  closeSheet(); rerender();
  toast(`Streak saved: ${L.exerciseDayStreak().cur.toLocaleString()} days. Mā shā’ Allāh.`);
};
actions.clearCarry = async () => {
  if (!confirm('Remove the days carried over from before the app?')) return;
  await saveSettings({ exerciseCarry: null }); closeSheet(); rerender();
};

// ------------------------------------------------------------ excused days
SUB.excused = () => {
  const list = db.all('excused').sort((a, b) => b.id.localeCompare(a.id));
  return `${subHead('Excused days', 'They never count against you')}
    <p class="muted">For illness, travel or any valid reason. An excused day doesn't break a streak and isn't counted in your consistency. This stays private on your phone.</p>
    <button class="btn primary block" data-a="addExcused">${ICON.plus}<span>Add excused day(s)</span></button>
    <section class="card list">${list.map(e => `<div class="row static"><div class="row-main"><b>${fmt.short(e.id)}</b> <span class="muted">${esc(e.reason || '')}</span>
      <small>${e.habits === 'all' || !e.habits ? 'All habits' : e.habits.map(h => HABIT_META[h].name).join(', ')}</small></div>
      <button class="icon-btn subtle" data-a="delExcused" data-id="${e.id}" aria-label="Remove">${ICON.trash}</button></div>`).join('') || '<p class="muted">None yet.</p>'}</section>`;
};
actions.addExcused = () => openSheet('Excused day(s)', `
  <form class="form" onsubmit="return false">
    <div class="grid2"><label class="field"><span>From</span><input type="date" name="from" value="${todayKey()}"></label>
    <label class="field"><span>To</span><input type="date" name="to" value="${todayKey()}"></label></div>
    <label class="field"><span>Reason (private)</span>${seg('reason', { Illness: 'Illness', Travel: 'Travel', Other: 'Other' }, 'Illness', 'small')}</label>
    <label class="field"><span>Which habits?</span><div class="chips">${Object.entries(HABIT_META).map(([id, m]) => `<label class="chip"><input type="checkbox" name="habits" data-group value="${id}" checked><span>${m.name}</span></label>`).join('')}</div></label>
    <button class="btn primary block" data-a="saveExcused">Save</button>
  </form>`);
actions.saveExcused = async (d, el) => {
  const f = formData(el.closest('form'));
  if (!f.from || !f.to || f.to < f.from) return toast('Check the dates.');
  if (!(f.habits || []).length) return toast('Choose at least one habit.');
  const habits = f.habits.length === Object.keys(HABIT_META).length ? 'all' : f.habits;
  let n = 0;
  for (let k = f.from; k <= f.to && n < 60; k = addDays(k, 1), n++) await db.put('excused', { id: k, reason: f.reason, habits });
  closeSheet(); rerender(); toast(`${n} day${n === 1 ? '' : 's'} excused.`);
};
actions.delExcused = async d => { await db.del('excused', d.id); rerender(); };

// ------------------------------------------------------------ reminders
const tzName = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos'; } catch (e) { return 'Africa/Lagos'; } };
const localStamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utcStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function rrule(r) {
  if (r === 'daily') return 'RRULE:FREQ=DAILY';
  if (r === 'alternate') return 'RRULE:FREQ=DAILY;INTERVAL=2';
  if (r.startsWith('days:')) return 'RRULE:FREQ=WEEKLY;BYDAY=' + r.slice(5).split(',').map(i => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][i]).join(',');
  return '';
}
function gcalLink(it) {
  let at = it.at;
  if (at < new Date() && it.recur === 'daily') at = new Date(at.getTime() + 86400000);
  const end = new Date(at.getTime() + 10 * 60000);
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: it.title, dates: `${localStamp(at)}/${localStamp(end)}`, ctz: tzName(),
    details: 'Reminder from Istiqāmah. Prayer-based times shift slowly through the year; re-add this reminder every couple of months, or use the 30-day calendar file.'
  });
  const r = rrule(it.recur); if (r) p.set('recur', r);
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');

SUB.reminders = () => {
  const s = settings(), items = L.reminderItems(todayKey()), g = gcal();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const synced = g.connected;
  const rec = it => it.recur === 'daily' ? 'every day' : it.recur === 'alternate' ? 'every other day' : 'selected days';
  return `${subHead('Reminders & alarms', 'Google Calendar + MacroDroid')}
    <div class="banner calm">${ICON.info}<div>A web app can't ring your phone by itself. Istiqāmah puts your reminders in <b>Google Calendar</b> (works with the app closed), and the free <b>MacroDroid</b> app turns the ones marked ⏰ into real ringing alarms.</div></div>

    <section class="card h-tahajjud"><div class="card-head"><h3>1 · Google Calendar sync</h3>${synced ? '<span class="pill-btn done small-pill">Connected</span>' : ''}</div>
      ${!g.clientId ? `
        <p class="small">Fills a separate <b>“Istiqāmah”</b> calendar with the next 3 weeks of reminders at the exact prayer-based times, and updates it when times or habits change. It can only see the calendar it creates.</p>
        <p class="small muted">One-time setup on Google's site (free, about 15 minutes; the step-by-step guide is in the README). You'll need this address:</p>
        <div class="copy-row"><code>${esc(redirectUri())}</code><button class="pill-btn" data-a="copyRedirect">Copy</button></div>
        <form class="form" onsubmit="return false"><label class="field"><span>Google OAuth Client ID</span><input name="clientId" placeholder="…apps.googleusercontent.com" autocomplete="off" spellcheck="false"></label>
        <button class="btn primary block" data-a="saveClientId">Save Client ID</button></form>`
      : !synced ? `
        <p class="small">Client ID saved. Tap Connect, choose your Google account, allow the calendar permission, and you'll come straight back here. Google may say the app is unverified: that's expected for your own private app. Tap <b>Continue</b>.</p>
        <button class="btn primary block" data-a="gcalSync">${ICON.calendar}<span>Connect Google Calendar</span></button>
        <button class="btn ghost block" data-a="editClientId">Change Client ID</button>`
      : `
        <p class="small">Last synced <b>${g.lastSync ? fmt.rel(g.lastSync.slice(0, 10)) + ' ' + fmtTime(new Date(g.lastSync)) : 'never'}</b>. ${needsSync() ? '<span class="warm-text">Needs a refresh.</span>' : 'Up to date for the next 3 weeks.'}</p>
        ${g.lastError ? `<p class="small warm-text">Last problem: ${esc(g.lastError)}</p>` : ''}
        <p class="small muted">The app reminds you on the Today screen when it's time to refresh (weekly, or when habits, medicines or prayer settings change). Each refresh is one tap and, if Google asks, a quick sign-in.</p>
        <button class="btn primary block" data-a="gcalSync">${ICON.calendar}<span>Sync now</span></button>
        <div class="actions-row"><button class="btn ghost" data-a="gcalDisconnect" data-del="0">Disconnect</button><button class="btn ghost danger" data-a="gcalDisconnect" data-del="1">Disconnect &amp; delete calendar</button></div>
        <p class="small muted">If you earlier added repeating reminders with the old “Add” buttons, delete those from Google Calendar so you don't get each reminder twice.</p>`}
    </section>

    <section class="card"><div class="card-head"><h3>2 · Your reminders</h3><span class="muted small">⏰ = rings</span></div>
      <p class="small muted">Tap <b>⏰</b> to choose which reminders ring as an alarm through MacroDroid. The others arrive as normal calendar notifications.${synced ? '' : ' Without sync, tap <b>Add</b> to put a repeating event in Google Calendar by hand.'}</p>
      ${items.map(it => `<div class="row static rem-row"><div class="row-main"><b>${esc(it.title.replace(/^⏰ /, ''))}</b><small>${fmtTime(it.at)} · ${rec(it)}</small></div>
        <button class="ring-btn ${it.ring ? 'on' : ''}" data-a="toggleRing" data-id="${it.base}" aria-pressed="${it.ring}" aria-label="Ring as alarm">⏰</button>
        ${synced ? '' : `<a class="pill-btn" href="${esc(gcalLink(it))}" target="_blank" rel="noopener">Add</a>`}</div>`).join('') || '<p class="muted">Turn on some habits first.</p>'}
    </section>

    <section class="card"><div class="card-head"><h3>3 · Real alarms with MacroDroid</h3></div>
      <p class="small">Install <b>MacroDroid</b> (free, Play Store) and import the <b>“Istiqāmah alarms”</b> macro. One minute before any calendar event with ⏰ in its title, it sets a real Clock alarm with that title, so it rings like your morning alarm, even on silent.</p>
      <p class="small muted">Give MacroDroid the Calendar permission, and turn off battery optimisation for it (Settings → Apps → MacroDroid → Battery → Unrestricted).</p>
    </section>

    <section class="card"><div class="card-head"><h3>Other options</h3></div>
      <p class="small muted"><b>30-day calendar file:</b> every reminder for the next 30 days at the exact time, for importing into any calendar.</p>
      <button class="btn block" data-a="downloadIcs">${ICON.calendar}<span>Download reminders.ics</span></button>
      <p class="small muted" style="margin-top:14px"><b>In-app notifications:</b> only while Istiqāmah is open or was used recently.</p>
      ${perm === 'unsupported' ? '<p class="muted">Not supported in this browser.</p>' : toggle('notify', 'Notify me while the app is open', s.notify && perm === 'granted', perm === 'denied' ? 'Blocked. Allow notifications in Chrome site settings.' : '').replace('<input', '<input data-a-change="toggleNotify"')}
    </section>
    <section class="card"><div class="card-head"><h3>Tahajjud alarm</h3></div>
      <p class="small">Tonight's last third begins at <b>${fmtTime(L.anchorTime({ prayer: 'lastThird', rel: 'after', offset: 0 }, todayKey()))}</b>. Your alarm is set ${s.tahajjudAlarmOffset || 0} minutes after that. Change it in Habits &amp; targets.</p>
    </section>`;
};
actions.copyRedirect = async () => {
  try { await navigator.clipboard.writeText(redirectUri()); toast('Address copied.'); }
  catch (e) { prompt('Copy this address:', redirectUri()); }
};
actions.saveClientId = async (d, el) => {
  const id = el.closest('form').elements.clientId.value.trim();
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) return toast('That does not look like a Client ID. It ends with .apps.googleusercontent.com');
  await saveSettings({ gcal: { ...gcal(), clientId: id } }); rerender(); toast('Client ID saved. Now tap Connect.');
};
actions.editClientId = async () => {
  if (!confirm('Remove the saved Client ID so you can paste a new one?')) return;
  await saveSettings({ gcal: {} }); rerender();
};
actions.gcalSync = async () => {
  if (gcalBusy) return;
  gcalBusy = true;
  try {
    const r = await gcalSyncNow(t => toast(t, { ms: 60000 }));
    if (r.redirected) return;
    D.driveAutoIfPossible().then(ok => ok && rerender());
    rerender();
    toast(r.added + r.changed + r.removed === 0 ? 'Google Calendar is already up to date.' :
      `Google Calendar updated: ${r.added} added, ${r.changed} moved, ${r.removed} removed.${r.errors ? ` ${r.errors} failed; tap Sync now again.` : ''}`, { ms: 6000 });
  } catch (e) { rerender(); toast('Sync failed: ' + e.message, { ms: 7000 }); }
  finally { gcalBusy = false; }
};
let gcalBusy = false;
actions.gcalDisconnect = async d => {
  const del = d.del === '1';
  if (!confirm(del ? 'Disconnect and delete the “Istiqāmah” calendar from your Google account?' : 'Disconnect Google Calendar? The events already in the Istiqāmah calendar stay until you delete it.')) return;
  try { const r = await gcalDisconnect(del); if (r.redirected) return; rerender(); toast(del ? 'Disconnected and calendar deleted.' : 'Disconnected.'); }
  catch (e) { toast('Could not disconnect: ' + e.message); }
};
actions.toggleRing = async d => {
  const cur = L.ringIds(settings());
  const next = cur.includes(d.id) ? cur.filter(x => x !== d.id) : [...cur, d.id];
  await saveSettings({ ringIds: next }); rerender();
  toast(next.includes(d.id) ? 'This reminder will ring as an alarm (needs MacroDroid).' : 'This reminder will be a normal notification.');
};
actions.downloadIcs = () => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Istiqamah//Habits//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Istiqāmah reminders'];
  const stamp = utcStamp(new Date());
  for (let i = 0; i < 30; i++) {
    const k = addDays(todayKey(), i);
    for (const it of L.reminderItems(k)) {
      if (it.id.startsWith('med:') && it.startKey !== k) continue;
      lines.push('BEGIN:VEVENT', `UID:${it.id.replace(/[^\w-]/g, '')}-${k}@istiqamah`, `DTSTAMP:${stamp}`,
        `DTSTART:${utcStamp(it.at)}`, `DTEND:${utcStamp(new Date(it.at.getTime() + 10 * 60000))}`, `SUMMARY:${icsText(it.title)}`,
        'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(it.title)}`, 'END:VALARM', 'END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  download('istiqamah-reminders.ics', lines.join('\r\n'), 'text/calendar');
};
actions.toggleNotify = async (d, el) => {
  if (el.checked) {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { el.checked = false; return toast('Notifications were not allowed.'); }
  }
  await saveSettings({ notify: el.checked });
  window.dispatchEvent(new Event('istiqamah:reschedule'));
  toast(el.checked ? 'In-app notifications on.' : 'In-app notifications off.');
};

// ------------------------------------------------------------ Ramaḍān
SUB.ramadan = () => {
  const s = settings(), k = todayKey(), h = hijri(k, s.hijriOffset), on = L.isRamadan(k), end = L.ramadanEnd(k);
  return `${subHead('Ramaḍān mode', h ? `Today: ${h.text}` : '')}
    <section class="card"><label class="field"><span>Mode</span>${seg('ramadan', { auto: 'Automatic (Hijri)', on: 'On', off: 'Off' }, s.ramadan || 'auto', 'small').replace(/<input/g, '<input data-a-change="setRamadan"')}</label>
      <p class="small">${on ? `<b class="gold-text">Ramaḍān mode is active.</b>` : `Next Ramaḍān ends around ${end ? fmt.full(end) : '—'}. Automatic mode switches on by itself.`}</p></section>
    <section class="card"><h3>What changes</h3><ul class="ticks">
      <li><b>Tarāwīḥ</b> appears in the Qiyām log and counts for your Tahajjud habit.</li>
      <li><b>Doses</b>: morning doses are shown at suḥūr (20 min before Fajr) and later doses at ifṭār (10 min after Maghrib), for medicines with that option on. <b>Agree this timing with your doctor first.</b></li>
      <li><b>Khatm planner</b>: one tap sets the target to the end of Ramaḍān.</li>
      <li>The Hijri date can be shifted ±1–2 days in Prayer settings to match the local moon sighting.</li></ul>
      <button class="btn block" data-a="khatmRamadan">${ICON.quran}<span>Plan a khatm by the end of Ramaḍān</span></button></section>`;
};
actions.setRamadan = async (d, el) => { await saveSettings({ ramadan: el.value }); rerender(); };

// ------------------------------------------------------------ habits & targets
const ANCHORS = { fajr: 'Fajr', dhuhr: 'Ẓuhr', asr: '‘Aṣr', maghrib: 'Maghrib', isha: '‘Ishā’', sleep: 'Bedtime' };
function anchorFields(h) {
  return `<div class="grid3">
    <label class="field"><span>When</span><select name="rel"><option value="after" ${h.anchor.rel === 'after' ? 'selected' : ''}>After</option><option value="before" ${h.anchor.rel === 'before' ? 'selected' : ''}>Before</option></select></label>
    <label class="field"><span>Anchor</span><select name="prayer">${Object.entries(ANCHORS).map(([v, l]) => `<option value="${v}" ${h.anchor.prayer === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${num('offset', 'Minutes', h.anchor.offset, 'min="0" max="240"')}</div>`;
}
const dayChips = h => `<div class="chips">${DOWS.map((n, i) => `<label class="chip"><input type="checkbox" name="days" data-group value="${i}" ${(h.days || []).includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
SUB.habits = () => {
  const s = settings(), H = s.habits;
  const box = (id, inner) => `<section class="card"><form class="form" data-h="${id}" onsubmit="return false">
    <div class="card-head"><h3>${HABIT_META[id].name}</h3></div>${toggle('active', 'Track this habit', H[id].active)}${inner}
    <button class="btn block" data-a="saveHabit" data-h="${id}">Save ${HABIT_META[id].name}</button></form></section>`;
  const targets = id => `<label class="field"><span>Measure in</span>${seg('unit', { pages: 'Pages', minutes: 'Minutes' }, H[id].unit, 'small')}</label>
    <div class="grid2">${num('min', 'Minimum (counts as done)', H[id].min, 'min="1"')}${num('full', 'Full target', H[id].full, 'min="1"')}</div>`;
  return `${subHead('Habits & targets', 'Small minimums keep the chain alive')}
    ${box('quran', `${targets('quran')}${anchorFields(H.quran)}<label class="field"><span>Days</span>${dayChips(H.quran)}</label>`)}
    ${box('tahajjud', `${num('alarm', 'Alarm: minutes after the last third begins', s.tahajjudAlarmOffset || 0, 'min="0" max="180"')}
      <p class="hint">Witr before sleep is the minimum. Tahajjud (or Tarāwīḥ in Ramaḍān) is the full habit.</p>`)}
    ${box('reading', `${targets('reading')}${anchorFields(H.reading)}<label class="field"><span>Days</span>${dayChips(H.reading)}</label>`)}
    ${box('exercise', `<label class="field"><span>Minimum (one tap on the circle logs it)</span>${seg('minKind', { pushups: 'Push-ups', walk: 'Walk (minutes)' }, H.exercise.minKind || 'pushups', 'small')}</label>
      <div class="grid2">${num('minReps', 'Push-ups', H.exercise.minReps || 50, 'min="1"')}${num('min', 'Walk minutes', H.exercise.min, 'min="1"')}</div>
      <div class="grid2">${num('weekly', 'Weekly minutes', s.exerciseTarget.minutes, 'min="10"')}${num('strength', 'Strength days', s.exerciseTarget.strengthDays, 'min="0" max="7"')}</div>
      <p class="hint">The daily streak counts every day with any exercise, so the minimum keeps it alive. The weekly target follows WHO guidance (150 min moderate + 2 strength days; push-ups count as strength).</p>${anchorFields(H.exercise)}`)}
    ${box('meds', '<p class="hint">Done when every scheduled dose is taken. Medicines are managed in Health.</p>')}
    ${box('bp', `<label class="field"><span>Checks per day</span>${seg('full', { 1: 'Once', 2: 'Morning + evening' }, H.bp.full, 'small')}</label>
      <div class="grid2">${num('sys', 'Target systolic below', s.bpTarget.sys, 'min="90" max="160"')}${num('dia', 'Target diastolic below', s.bpTarget.dia, 'min="50" max="100"')}</div>
      ${anchorFields(H.bp)}<label class="field"><span>Days</span>${dayChips(H.bp)}</label>`)}`;
};
actions.saveHabit = async (d, el) => {
  const f = formData(el.closest('form')), s = settings(), id = d.h;
  const h = { ...s.habits[id], active: !!f.active };
  const patch = {};
  if (f.prayer) h.anchor = { prayer: f.prayer, rel: f.rel, offset: Math.max(0, Number(f.offset) || 0) };
  if (f.days) { if (!f.days.length) return toast('Choose at least one day.'); h.days = f.days.map(Number); }
  if (id === 'quran' || id === 'reading') {
    h.unit = f.unit; h.min = Math.max(1, Number(f.min) || 1); h.full = Math.max(h.min, Number(f.full) || h.min);
  }
  if (id === 'tahajjud') patch.tahajjudAlarmOffset = Math.max(0, Number(f.alarm) || 0);
  if (id === 'exercise') {
    h.min = Math.max(1, Number(f.min) || 10);
    h.minKind = f.minKind === 'walk' ? 'walk' : 'pushups';
    h.minReps = Math.max(1, Number(f.minReps) || 50);
    patch.exerciseTarget = { minutes: Math.max(10, Number(f.weekly) || 150), strengthDays: Math.max(0, Math.min(7, Number(f.strength) || 0)) };
  }
  if (id === 'bp') {
    h.full = Number(f.full) || 2; h.min = 1;
    patch.bpTarget = { sys: Number(f.sys) || 130, dia: Number(f.dia) || 80 };
  }
  await saveSettings({ ...patch, habits: { ...s.habits, [id]: h } });
  rerender(); toast(`${HABIT_META[id].name} saved.`);
};

// ------------------------------------------------------------ prayer & location
SUB.prayer = () => {
  const s = settings(), t = prayerTimes(todayKey(), s), h = hijri(todayKey(), s.hijriOffset);
  return `${subHead('Prayer times & location')}
    <section class="card"><div class="card-head"><h3>Today</h3><span class="muted">${h ? esc(h.text) : ''}</span></div>
      <div class="ptable">${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(p => `<div><span>${PRAYER_LABEL[p]}</span><b>${fmtTime(t[p])}</b></div>`).join('')}</div>
      <p class="small muted">Calculated on your phone. Compare with your local mosque once, then use the minute adjustments below if needed.</p></section>
    <section class="card"><form class="form" onsubmit="return false">
      <label class="field"><span>Place name</span><input name="label" value="${esc(s.location.label)}"></label>
      <div class="grid3">
        <label class="field"><span>Latitude</span><input name="lat" type="number" step="0.0001" inputmode="decimal" value="${s.location.lat}"></label>
        <label class="field"><span>Longitude</span><input name="lng" type="number" step="0.0001" inputmode="decimal" value="${s.location.lng}"></label>
        <label class="field"><span>UTC offset (h)</span><input name="tz" type="number" step="0.5" inputmode="decimal" value="${s.location.tz}"></label></div>
      <div class="actions-row"><button class="btn" data-a="useLocation">${ICON.pin}<span>Use my location</span></button><button class="btn ghost" data-a="presetPH">Port Harcourt</button></div>
      <label class="field"><span>Calculation method</span><select name="method">${Object.entries(METHODS).map(([k, m]) => `<option value="${k}" ${s.method === k ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
      <label class="field"><span>‘Aṣr</span>${seg('asr', { 1: 'Standard (Shāfi‘ī, Mālikī, Ḥanbalī)', 2: 'Ḥanafī' }, s.asr, 'wrap')}</label>
      <label class="field"><span>Hijri date adjustment (days)</span>${seg('hijriOffset', { '-2': '−2', '-1': '−1', 0: '0', 1: '+1', 2: '+2' }, s.hijriOffset, 'small')}</label>
      <div class="label-row">Fine-tune (minutes, + or −)</div>
      <div class="grid3">${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(p => `<label class="field"><span>${PRAYER_LABEL[p]}</span><input type="number" inputmode="numeric" name="adj_${p}" value="${s.adjust[p] || 0}"></label>`).join('')}</div>
      <div class="grid2"><label class="field"><span>Usual bedtime</span><input type="time" name="sleep" value="${s.sleep}"></label>
        <label class="field"><span>Week starts on</span><select name="weekStart">${[[6, 'Saturday'], [0, 'Sunday'], [1, 'Monday']].map(([v, l]) => `<option value="${v}" ${Number(s.weekStart) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <button class="btn primary block" data-a="savePrayer">Save</button></form></section>`;
};
actions.presetPH = (d, el) => {
  const f = el.closest('form');
  f.elements.label.value = 'Port Harcourt, Nigeria'; f.elements.lat.value = 4.8156; f.elements.lng.value = 7.0498; f.elements.tz.value = 1;
};
actions.useLocation = (d, el) => {
  const f = el.closest('form');
  if (!navigator.geolocation) return toast('Location is not available on this device.');
  toast('Finding your location…');
  navigator.geolocation.getCurrentPosition(p => {
    f.elements.lat.value = p.coords.latitude.toFixed(4); f.elements.lng.value = p.coords.longitude.toFixed(4);
    f.elements.tz.value = -new Date().getTimezoneOffset() / 60; f.elements.label.value = 'My location';
    toast('Location filled in. Tap Save.');
  }, () => toast('Could not get your location. You can type it in.'), { timeout: 15000 });
};
actions.savePrayer = async (d, el) => {
  const f = formData(el.closest('form'));
  const lat = Number(f.lat), lng = Number(f.lng), tz = Number(f.tz);
  if (!(lat >= -66 && lat <= 66) || !(lng >= -180 && lng <= 180) || !(tz >= -12 && tz <= 14)) return toast('Please check the latitude, longitude and UTC offset.');
  const adjust = {}; for (const p of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) adjust[p] = Math.round(Number(f['adj_' + p]) || 0);
  await saveSettings({ location: { label: f.label || 'My location', lat, lng, tz }, method: f.method, asr: Number(f.asr), hijriOffset: Number(f.hijriOffset), adjust, sleep: f.sleep || '22:00', weekStart: Number(f.weekStart) });
  rerender(); toast('Prayer settings saved.');
};

// ------------------------------------------------------------ appearance
SUB.appearance = () => {
  const s = settings();
  return `${subHead('Appearance')}
    <section class="card"><form class="form" onsubmit="return false">
      <label class="field"><span>Theme</span>${seg('theme', { auto: 'Follow phone', dark: 'Dark', light: 'Light' }, s.theme, 'small')}</label>
      <p class="hint">The background follows the real sky over your location: night, dawn, day, golden hour and dusk, all timed by the day's prayer times.</p>
      <label class="field"><span>Your name (only printed on the doctor report)</span><input name="name" value="${esc(s.name || '')}"></label>
      <button class="btn primary block" data-a="saveAppearance">Save</button></form></section>`;
};
actions.saveAppearance = async (d, el) => {
  const f = formData(el.closest('form'));
  await saveSettings({ theme: f.theme, name: f.name.trim() });
  window.dispatchEvent(new Event('istiqamah:theme')); rerender(); toast('Saved.');
};

// ------------------------------------------------------------ backup & data
let snapList = [];
SUB.backup = () => {
  listSnapshots().then(l => { if (l.join() !== snapList.join()) { snapList = l; if (app.sub === 'backup') rerender(); } });
  const s = settings(), counts = ['quran', 'tahajjud', 'reading', 'books', 'workouts', 'meds', 'doses', 'bp'].map(x => db.all(x).length).reduce((a, b) => a + b, 0);
  return `${subHead('Backup & data', 'Your data stays on this phone unless you back it up')}
    <section class="card"><div class="card-head"><h3>Backup</h3><span class="muted">${s.lastBackup ? 'Last: ' + fmt.full(s.lastBackup.slice(0, 10)) : 'Never backed up'}</span></div>
      <p class="small muted">${counts} records stored. If you clear Chrome's data or lose the phone, a backup file is how you get everything back. Keep a copy in Google Drive.</p>
      ${toggle('autoBackup', 'Automatic monthly backup', s.autoBackup !== false, `Once a month, the first time you tap anywhere in the app, a backup file is saved to your Downloads folder and a copy is kept inside the app.${s.autoBackup !== false ? ` Next: ${fmt.full(nextAutoKey(s))}.` : ''}`).replace('<input', '<input data-a-change="toggleAutoBackup"')}
      <button class="btn primary block" data-a="backupNow">${ICON.download}<span>Save backup file (.json)</span></button>
      ${navigator.canShare ? `<button class="btn block" data-a="shareBackup">${ICON.upload}<span>Share backup to Drive / WhatsApp…</span></button>` : ''}
      <label class="btn ghost block file-btn">${ICON.upload}<span>Restore from a backup file</span><input type="file" accept="application/json,.json" data-a-change="importFile"></label></section>
    ${driveCard()}
    ${snapList.length ? `<section class="card"><div class="card-head"><h3>Copies inside the app</h3></div>
      <p class="small muted">The last ${SNAP_KEEP} monthly copies. They protect against a mistaken restore or erase, but not against clearing Chrome's data or losing the phone.</p>
      ${snapList.map(k => `<div class="row static"><div class="row-main"><b>${fmt.full(k)}</b></div><button class="pill-btn" data-a="restoreSnap" data-k="${k}">Restore</button></div>`).join('')}</section>` : ''}
    <section class="card"><div class="card-head"><h3>For your doctor</h3></div>
      <div class="actions-row"><button class="btn" data-a="openReport">${ICON.doc}<span>Doctor report (PDF)</span></button>
      <button class="btn" data-a="csvBP">${ICON.download}<span>BP CSV</span></button><button class="btn" data-a="csvMeds">${ICON.download}<span>Meds CSV</span></button></div></section>
    <section class="card"><div class="card-head"><h3>Danger zone</h3></div>
      <button class="btn ghost block danger" data-a="eraseAll">${ICON.trash}<span>Erase everything on this phone</span></button></section>`;
};
function backupJson() { return JSON.stringify(db.exportAll(), null, 1); }
// ---- automatic monthly backup: a file in Downloads (needs one tap, so it runs on the first tap) + an in-app copy
const SNAP_CACHE = 'istiqamah-snapshots', SNAP_KEEP = 3, MONTH = 30 * 86400000;
function nextAutoKey(s) {
  const last = s.lastAutoBackup || s.lastBackup;
  return last ? addDays(last.slice(0, 10), 30) : todayKey();
}
async function listSnapshots() {
  if (!('caches' in window)) return [];
  const c = await caches.open(SNAP_CACHE);
  return (await c.keys()).map(r => new URL(r.url).pathname.split('/').pop().replace('.json', '')).sort().reverse();
}
async function saveSnapshot() {
  if (!('caches' in window)) return;
  const c = await caches.open(SNAP_CACHE);
  await c.put(new Request(`./__snapshots/${todayKey()}.json`), new Response(backupJson(), { headers: { 'Content-Type': 'application/json' } }));
  const keys = (await c.keys()).sort((a, b) => b.url.localeCompare(a.url));
  for (const r of keys.slice(SNAP_KEEP)) await c.delete(r);
}
let autoArmed = false;
export async function autoBackupIfDue() {
  const s = settings();
  if (s.autoBackup === false || autoArmed) return;
  const count = ['quran', 'tahajjud', 'reading', 'books', 'workouts', 'meds', 'doses', 'bp'].reduce((a, x) => a + db.all(x).length, 0);
  if (!count) return;
  const last = s.lastAutoBackup || s.lastBackup;
  if (last && Date.now() - new Date(last) < MONTH) return;
  try { await saveSnapshot(); } catch (e) { console.warn('In-app copy failed', e); }
  autoArmed = true;
  const run = async () => {
    document.removeEventListener('pointerup', run, true);
    autoArmed = false;
    try {
      download(`istiqamah-backup-${todayKey()}.json`, backupJson(), 'application/json');
      const now = new Date().toISOString();
      await saveSettings({ lastBackup: now, lastAutoBackup: now });
      toast('Monthly backup saved to your Downloads folder ✓', { ms: 5200 });
    } catch (e) { console.warn('Automatic backup failed', e); }
  };
  document.addEventListener('pointerup', run, true);
}
// ---- encrypted Google Drive backup
function driveCard() {
  const d = D.drive(), g = gcal(), pass = D.passphrase();
  const head = `<div class="card-head"><h3>Google Drive (encrypted)</h3>${d.lastBackup ? `<span class="muted">Last: ${fmt.rel(d.lastBackup.slice(0, 10))}</span>` : ''}</div>`;
  if (!g.clientId) return `<section class="card">${head}
    <p class="small">Keeps an encrypted copy in your own Google Drive, so a lost or reset phone loses nothing. It uses the same Google Client ID as the calendar sync.</p>
    <button class="btn block" data-a="sub" data-v="reminders">${ICON.calendar}<span>Set up the Google Client ID first</span></button></section>`;
  if (!pass) return `<section class="card">${head}
    <p class="small">Your data is locked with a passphrase <b>on this phone</b> before it goes to Drive. Google cannot read it, and neither can anyone else. On a new phone, the same passphrase opens it.</p>
    <p class="small warm-text"><b>Write the passphrase down somewhere safe.</b> If you forget it, the Drive backup cannot be opened by anyone.</p>
    <form class="form" onsubmit="return false">
      <label class="field"><span>Passphrase (at least 8 characters)</span><input type="password" name="p1" autocomplete="new-password"></label>
      <label class="field"><span>Type it again</span><input type="password" name="p2" autocomplete="new-password"></label>
      <button class="btn primary block" data-a="drivePassSave">${ICON.shield}<span>Save passphrase</span></button>
      <p class="small muted">Setting up a new phone? Type the passphrase you used before, save it, then tap “Restore from Drive”.</p>
    </form></section>`;
  return `<section class="card">${head}
    ${toggle('driveAuto', 'Back up to Drive automatically', !!d.enabled, d.enabled ? 'Quietly once a day whenever you are signed in to Google (for example after a calendar sync), and the Today screen reminds you if a week passes.' : 'Off. Turn on to keep a copy in your Drive.').replace('<input', '<input data-a-change="driveToggle"')}
    ${d.lastError ? `<p class="small warm-text">Last problem: ${esc(d.lastError)}</p>` : ''}
    <button class="btn primary block" data-a="driveBackup">${ICON.upload}<span>Back up to Drive now</span></button>
    <button class="btn block" data-a="driveRestore">${ICON.download}<span>Restore from Drive</span></button>
    <button class="btn ghost block" data-a="driveForgetPass">Change passphrase on this phone</button>
    <p class="small muted">Stored in Drive's hidden app folder (not in your file list). To remove it: drive.google.com → ⚙ Settings → Manage apps → Istiqamah → Delete hidden app data.</p></section>`;
}
actions.drivePassSave = async (d, el) => {
  const f = formData(el.closest('form'));
  if ((f.p1 || '').length < 8) return toast('Use at least 8 characters.');
  if (f.p1 !== f.p2) return toast('The two passphrases do not match.');
  D.setPassphrase(f.p1); rerender(); toast('Passphrase saved on this phone. Now back up or restore.');
};
actions.driveForgetPass = async () => {
  if (!confirm('Remove the passphrase from this phone so you can type a new one? The next Drive backup will use the new passphrase.')) return;
  D.forgetPassphrase(); rerender();
};
actions.driveToggle = async (d, el) => {
  await saveSettings({ drive: { ...D.drive(), enabled: el.checked } }); rerender();
  if (el.checked) actions.driveBackup();
  else toast('Automatic Drive backup is off.');
};
let driveBusy = false;
actions.driveBackup = async () => {
  if (driveBusy) return; driveBusy = true;
  try {
    toast('Encrypting and uploading…', { ms: 60000 });
    const r = await D.backupNow();
    if (r.redirected) return;
    rerender(); toast(`Backed up to Google Drive ✓ (${Math.max(1, Math.round(r.bytes / 1024))} KB, encrypted)`, { ms: 5000 });
  } catch (e) { rerender(); toast('Drive backup failed: ' + e.message, { ms: 8000 }); }
  finally { driveBusy = false; }
};
actions.driveRestore = async () => {
  if (driveBusy) return; driveBusy = true;
  try {
    toast('Downloading and decrypting…', { ms: 60000 });
    const r = await D.fetchBackup();
    if (r.redirected) return;
    toast('Backup found.', { ms: 1500 });
    if (!confirm(`Restore the Drive backup from ${new Date(r.at).toLocaleString()}? This REPLACES all data currently on this phone.`)) return;
    await db.importAll(r.json);
    toast('Restored from Google Drive.'); setTimeout(() => location.reload(), 700);
  } catch (e) { toast('Restore failed: ' + e.message, { ms: 8000 }); }
  finally { driveBusy = false; }
};
actions.toggleAutoBackup = async (d, el) => {
  await saveSettings({ autoBackup: el.checked });
  rerender();
  if (el.checked) autoBackupIfDue();
  toast(el.checked ? 'Automatic monthly backup is on.' : 'Automatic backup is off. Remember to back up yourself.');
};
actions.restoreSnap = async d => {
  const c = await caches.open(SNAP_CACHE);
  const res = await c.match(new Request(`./__snapshots/${d.k}.json`));
  if (!res) return toast('That copy is no longer available.');
  if (!confirm(`Restore the copy from ${fmt.full(d.k)}? This REPLACES all data currently on this phone.`)) return;
  await db.importAll(await res.json());
  toast('Copy restored.'); setTimeout(() => location.reload(), 600);
};
async function markBackedUp() { await saveSettings({ lastBackup: new Date().toISOString() }); rerender(); }
actions.backupNow = async () => {
  download(`istiqamah-backup-${todayKey()}.json`, backupJson(), 'application/json');
  await markBackedUp(); toast('Backup saved to your Downloads folder.');
};
actions.shareBackup = async () => {
  const file = new File([backupJson()], `istiqamah-backup-${todayKey()}.json`, { type: 'application/json' });
  if (!navigator.canShare({ files: [file] })) return actions.backupNow();
  try { await navigator.share({ files: [file], title: 'Istiqāmah backup' }); await markBackedUp(); toast('Backup shared.'); }
  catch (e) { if (e.name !== 'AbortError') toast('Sharing failed. Use “Save backup file” instead.'); }
};
actions.importFile = async (d, el) => {
  const file = el.files && el.files[0]; if (!file) return;
  try {
    const json = JSON.parse(await file.text());
    const when = json.exportedAt ? new Date(json.exportedAt).toLocaleString() : 'unknown date';
    if (!confirm(`Restore the backup from ${when}? This REPLACES all data currently on this phone.`)) { el.value = ''; return; }
    await db.importAll(json);
    toast('Backup restored.'); setTimeout(() => location.reload(), 600);
  } catch (e) { toast(e.message && e.message.includes('Istiq') ? e.message : 'That file could not be read as a backup.'); }
  el.value = '';
};
actions.eraseAll = async () => {
  if (!confirm('Erase ALL habits, readings, medicines and settings on this phone? Make a backup first if you might need it.')) return;
  if (!confirm('Are you sure? This cannot be undone.')) return;
  await db.wipe(); location.reload();
};

// ------------------------------------------------------------ about
SUB.about = () => `${subHead('About & privacy')}
  <section class="card hadith"><p class="ar-big" lang="ar" dir="rtl">فَاسْتَقِمْ كَمَا أُمِرْتَ</p><p>“So remain steadfast as you have been commanded.” Hūd 11:112</p></section>
  <section class="card"><h3>Privacy</h3><ul class="ticks">
    <li>No account, no analytics, no ads, no social feed.</li>
    <li>Everything is stored on this phone (IndexedDB). Nothing is uploaded.</li>
    <li>The only internet use: loading fonts, and Google Calendar links when <i>you</i> tap “Add”.</li>
    <li>Your worship is between you and Allah. Nothing here is shareable unless you export it.</li></ul></section>
  <section class="card"><h3>Health note</h3><p class="small">Istiqāmah records blood pressure and medication so you can share accurate information with your doctor. It does not diagnose or give medical advice. Never start, stop or change a medicine because of this app. Follow your doctor's instructions.</p></section>
  <section class="card"><h3>Prayer times</h3><p class="small">Calculated on the device with the standard astronomical method (${esc(METHODS[settings().method].name)}). Hijri dates use the Umm al-Qurā calendar, adjustable for local sighting.</p>
    <p class="small muted">Istiqāmah v${VERSION}</p></section>`;
