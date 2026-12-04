// Istiqāmah: boot, navigation, events, theme (live sky), in-app notifications, service worker.
import * as db from './db.js';
import * as L from './logic.js';
import { app, actions, views, setRender, settings } from './state.js';
import { live } from './sheets.js';
import './health.js';
import './screens.js';
import './share.js';
import './ble.js';
import './workout.js';
import { takeStepsFromUrl } from './steps.js';
import { autoBackupIfDue } from './more.js';
import { celebrate } from './visuals.js';
import { takeRedirect, disconnect as gcalDisconnect } from './gcal.js';
import { closeSheet, sheetOpen, fmt, toast } from './components.js';
import { ICON } from './icons.js';
import { todayKey, skyPhase, currentNightKey } from './prayer.js';
import { defaultSettings, HABIT_IDS } from './data.js';

const TABS = [['today', 'sun', 'Today'], ['quran', 'quran', 'Qur’ān'], ['health', 'heart', 'Health'], ['progress', 'chart', 'Progress'], ['more', 'dots', 'More']];
const main = document.getElementById('main');
const nav = document.getElementById('nav');

// ---------------------------------------------------------------- render
let lastTab = null, prevDone = null;
function doneMap() {
  const s = settings(), out = {};
  for (const id of HABIT_IDS) { const st = L.status(id, id === 'tahajjud' ? currentNightKey(s) : todayKey()); if (st !== 'off') out[id] = L.isDone(st); }
  return out;
}
function render() {
  const wasToday = lastTab === 'today';
  const keepScroll = lastTab === app.tab + (app.sub || '');
  const y = window.scrollY;
  try {
    main.innerHTML = views[app.tab]();
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="card alert red"><b>Something went wrong on this screen.</b><p>${String(e.message || e)}</p><p class="small">Your data is safe. Try another tab, or reload the app.</p></div>`;
  }
  nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === app.tab));
  if (keepScroll) window.scrollTo(0, y);
  lastTab = app.tab + (app.sub || '');
  applyTheme();
  // a little burst when a habit becomes done on the Today screen
  const now = doneMap();
  if (prevDone && wasToday && app.tab === 'today') {
    const newly = Object.keys(now).filter(id => now[id] && prevDone[id] === false);
    const allDone = Object.values(now).length && Object.values(now).every(Boolean) && Object.values(prevDone).some(v => !v);
    newly.forEach((id, i) => setTimeout(() => celebrate(document.querySelector(`.hcard.h-${id} .check`) || document.querySelector(`.tring.h-${id}`)), i * 120));
    if (newly.includes('exercise')) {
      const ds = L.exerciseDayStreak();
      if (ds.cur && (ds.cur % 100 === 0 || ds.cur % 365 === 0)) setTimeout(() => {
        celebrate(document.querySelector('.hcard.h-exercise .check'), { big: true });
        toast(`${ds.cur.toLocaleString()} days in a row${ds.cur % 365 === 0 ? ` (${ds.cur / 365} year${ds.cur === 365 ? '' : 's'})` : ''}. Mā shā’ Allāh!`, { ms: 6000 });
      }, 500);
    }
    if (allDone) setTimeout(() => { celebrate(document.querySelector('.trings .tr-head') || main, { big: true }); }, 450);
  }
  prevDone = now;
}
setRender(render);

function buildNav() {
  nav.innerHTML = TABS.map(([id, ic, label]) => `<button data-a="tab" data-tab="${id}" aria-label="${label}">${ICON[ic]}<span>${label}</span></button>`).join('');
}
actions.tab = d => {
  if (sheetOpen()) closeSheet();
  app.tab = d.tab; app.sub = null;
  render(); window.scrollTo(0, 0);
};
actions.closeSheet = () => closeSheet();

// report needs the Android back button too
const openReport = actions.openReport, closeReport = actions.closeReport;
actions.openReport = d => { openReport(d); if (!(history.state && history.state.report)) history.pushState({ report: true }, ''); };
actions.closeReport = () => { if (history.state && history.state.report) history.back(); else closeReport(); };

// ---------------------------------------------------------------- events
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const fn = actions[el.dataset.a];
  if (!fn) return;
  if (el.tagName === 'BUTTON') e.preventDefault();
  Promise.resolve(fn(el.dataset, el, e)).catch(err => { console.error(err); alert('Sorry, that did not work: ' + (err.message || err)); });
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset && el.dataset.aChange && actions[el.dataset.aChange]) {
    Promise.resolve(actions[el.dataset.aChange](el.dataset, el, e)).catch(err => console.error(err));
  }
  const form = el.closest && el.closest('form[data-live]');
  if (form && live[form.dataset.live]) live[form.dataset.live](form, el);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset && el.dataset.filter) {
    const q = el.value.trim().toLowerCase();
    document.querySelectorAll(el.dataset.filter + ' [data-text]').forEach(n => { n.hidden = q && !n.dataset.text.includes(q); });
  }
  const form = el.closest && el.closest('form[data-live]');
  if (form && live[form.dataset.live] && el.type !== 'radio' && el.type !== 'checkbox') live[form.dataset.live](form, el);
});
window.addEventListener('popstate', () => {
  if (window.__istSkipPop) { window.__istSkipPop = false; return; }
  if (actions.workoutPop && actions.workoutPop()) return;
  if (sheetOpen()) { closeSheet(true); return; }
  if (document.getElementById('report-root').classList.contains('open')) { closeReport(); return; }
  if (app.sub) { app.sub = null; render(); }
});

// ---------------------------------------------------------------- theme: the live sky
const PHASE_COLOR = { night: '#05081A', dawn: '#0E1236', morning: '#0F2447', noon: '#0E2A4F', afternoon: '#12284C', golden: '#1B1B42', dusk: '#0C0D2A' };
function applyTheme() {
  const s = settings(); if (!s) return;
  const dark = s.theme === 'dark' || (s.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const phase = skyPhase(s);
  root.dataset.phase = phase;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? PHASE_COLOR[phase] : '#F4F1EA';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
window.addEventListener('istiqamah:theme', applyTheme);

// ---------------------------------------------------------------- clock tick
let lastDay = todayKey();
function tick() {
  applyTheme();
  const now = Date.now();
  let stale = false;
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const t = Number(el.dataset.countdown);
    if (t <= now) stale = true; else el.textContent = 'in ' + fmt.dur(t - now);
  });
  const busy = sheetOpen() || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if ((stale || todayKey() !== lastDay) && !busy) { lastDay = todayKey(); render(); scheduleNotifications(); }
}

// ---------------------------------------------------------------- in-app notifications (while the app is alive)
let timers = [];
function scheduleNotifications() {
  timers.forEach(clearTimeout); timers = [];
  const s = settings();
  if (!s.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now(), k = todayKey();
  for (const it of L.reminderItems(k)) {
    if (it.id.startsWith('med:') && it.startKey !== k) continue;
    const ms = it.at.getTime() - now;
    if (ms <= 0 || ms > 20 * 3600000) continue;
    timers.push(setTimeout(async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        reg.showNotification('Istiqāmah', { body: it.title, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: it.id + k, vibrate: [120, 60, 120] });
      } catch (e) { try { new Notification('Istiqāmah', { body: it.title }); } catch (e2) { /* ignore */ } }
    }, ms));
  }
}
window.addEventListener('istiqamah:reschedule', scheduleNotifications);

// ---------------------------------------------------------------- install button (Android)
let installEvt = null;
const installBtn = document.getElementById('install-btn');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installBtn.hidden = false; });
installBtn.addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice.catch(() => null);
  installEvt = null; installBtn.hidden = true;
});
window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

// ---------------------------------------------------------------- settings migration
function migrate(s) {
  const d = defaultSettings(s.startDate || todayKey());
  const habits = {};
  for (const id of HABIT_IDS) {
    const h = { ...d.habits[id], ...((s.habits || {})[id] || {}) };
    if (d.habits[id].anchor) h.anchor = { ...d.habits[id].anchor, ...(h.anchor || {}) };
    habits[id] = h;
  }
  return {
    ...d, ...s, habits,
    location: { ...d.location, ...(s.location || {}) },
    adjust: { ...d.adjust, ...(s.adjust || {}) },
    bpTarget: { ...d.bpTarget, ...(s.bpTarget || {}) },
    exerciseTarget: { ...d.exerciseTarget, ...(s.exerciseTarget || {}) },
    quranBookmark: { ...d.quranBookmark, ...(s.quranBookmark || {}) },
    khatm: { ...d.khatm, ...(s.khatm || {}) }
  };
}

// ---------------------------------------------------------------- boot
async function boot() {
  try {
    await db.init();
  } catch (e) {
    main.innerHTML = `<div class="card alert red"><b>Storage is not available.</b><p>Istiqāmah needs the browser's on-device storage. Private/incognito tabs block it. Open the app in a normal Chrome tab or from the installed icon.</p></div>`;
    return;
  }
  const s = db.get('settings', 'settings');
  await db.put('settings', s ? migrate(s) : defaultSettings(todayKey()));
  const back = takeRedirect(); // returning from Google sign-in?
  buildNav();
  const toDrive = back && back.pending.startsWith('drive');
  if (back) { app.tab = 'more'; app.sub = toDrive ? 'backup' : 'reminders'; }
  const stepsMsg = await takeStepsFromUrl(); // tapped the MacroDroid "Steps today" notification?
  if (stepsMsg) { app.tab = 'health'; app.healthSeg = 'steps'; }
  const go = handleShortcut();
  render();
  if (stepsMsg) toast(stepsMsg, { ms: 5000 });
  if (go) go();
  if (back && back.error) toast(back.error, { ms: 7000 });
  else if (back && back.pending === 'drive-backup') actions.driveBackup();
  else if (back && back.pending === 'drive-restore') actions.driveRestore();
  else if (back && back.pending === 'delete') gcalDisconnect(true).then(() => { render(); toast('Disconnected and calendar deleted.'); }).catch(e => toast('Could not delete the calendar: ' + e.message));
  else if (back) actions.gcalSync();
  setInterval(tick, 15000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    lastDay = todayKey();
    if (!sheetOpen()) render(); else applyTheme();
    scheduleNotifications();
    autoBackupIfDue();
  });
  scheduleNotifications();
  autoBackupIfDue();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('Service worker not registered', err));
  }
}
// Home-screen shortcuts (long-press the app icon): ./?go=quran | bp | meds | pushups
function handleShortcut() {
  const go = new URLSearchParams(location.search).get('go');
  if (!go) return null;
  history.replaceState(null, '', location.pathname);
  if (go === 'steps') { app.tab = 'health'; app.healthSeg = 'steps'; return null; }
  if (go === 'meds') { app.tab = 'health'; app.healthSeg = 'meds'; return null; }
  if (go === 'bp') { app.tab = 'health'; app.healthSeg = 'bp'; return () => actions.bpStart(); }
  if (go === 'quran') { app.tab = 'quran'; return () => actions.openQuran({ mode: 'tilawah' }); }
  if (go === 'morning10') { app.tab = 'today'; return () => actions.woOpen(); }
  if (go === 'pushups') { app.tab = 'today'; return () => actions.quick({ h: 'exercise' }); }
  return null;
}
boot();
