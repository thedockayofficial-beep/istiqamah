// Google Calendar sync: keeps a separate "Istiqāmah" calendar filled with the next 3 weeks of reminders
// at the exact prayer-based times. Uses Google's browser sign-in (OAuth implicit flow, redirect mode, which
// works inside an installed Android web app) and the narrow scope that only touches calendars this app created.
import * as L from './logic.js';
import { settings, saveSettings } from './state.js';
import { todayKey, addDays } from './prayer.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
const API = 'https://www.googleapis.com/calendar/v3';
const DAYS = 21;
const TOKEN_KEY = 'ist_gtoken', PENDING_KEY = 'ist_gpending', STATE_KEY = 'ist_gstate';

export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos';
export const gcal = () => settings().gcal || {};

// ---------------------------------------------------------------- token (shared with the Drive backup)
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const NEEDS = { sync: SCOPE, delete: SCOPE, 'drive-backup': DRIVE_SCOPE, 'drive-restore': DRIVE_SCOPE };
// a valid access token that includes `scope`, or null
export function token(scope = SCOPE) {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (!t || t.exp <= Date.now() + 60000) return null;
    return !t.scopes || t.scopes.includes(scope) ? t.value : null;
  } catch (e) { return null; }
}
export const forgetToken = () => sessionStorage.removeItem(TOKEN_KEY);
// Sends the user to Google to sign in; Google sends them back to the app with a token.
// One sign-in asks for both permissions (calendar + the app's private Drive folder), so one tap covers both.
export function signIn(pending) {
  const g = gcal();
  if (!g.clientId) throw new Error('Paste your Google Client ID first (More → Reminders & alarms).');
  const state = Math.random().toString(36).slice(2);
  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(PENDING_KEY, pending || 'sync');
  const p = new URLSearchParams({
    client_id: g.clientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE + ' ' + DRIVE_SCOPE,
    include_granted_scopes: 'true', state, prompt: g.signedInBefore ? 'select_account' : 'consent'
  });
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + p.toString();
}
// Called once at start-up: picks the token out of the address after Google sends the user back.
// Returns { pending } or { error }, or null if this was not a sign-in return.
export function takeRedirect() {
  if (!location.hash || !/access_token=|error=/.test(location.hash)) return null;
  const p = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  const pending = sessionStorage.getItem(PENDING_KEY) || 'sync';
  sessionStorage.removeItem(PENDING_KEY);
  if (p.get('error')) return { pending, error: p.get('error') === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in failed: ' + p.get('error') };
  if (!expected || p.get('state') !== expected) return { pending, error: 'Sign-in could not be verified. Please try again.' };
  const scopes = (p.get('scope') || '').split(' ');
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ value: p.get('access_token'), scopes, exp: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 }));
  saveSettings({ gcal: { ...gcal(), signedInBefore: true } });
  const need = NEEDS[pending] || SCOPE;
  if (!scopes.includes(need)) return { pending, error: need === SCOPE ? 'Calendar permission was not granted. Tick the calendar box when Google asks.' : 'Drive permission was not granted. Tick the Google Drive box when Google asks.' };
  return { pending };
}

// ---------------------------------------------------------------- API
// fetch with the Google token; throws { signin: true } when a (new) sign-in is needed
export async function authFetch(scope, url, opts = {}) {
  const t = token(scope);
  if (!t) { const e = new Error('signin'); e.signin = true; throw e; }
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + t, ...(opts.headers || {}) } });
  if (res.status === 401) { forgetToken(); const e = new Error('signin'); e.signin = true; throw e; }
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    const e = new Error((json && json.error && json.error.message) || ('Google error ' + res.status));
    e.status = res.status; throw e;
  }
  return res;
}
async function api(method, path, body, query) {
  const url = API + path + (query ? '?' + new URLSearchParams(query).toString() : '');
  const res = await authFetch(SCOPE, url, {
    method, headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}
async function pool(items, n, fn) {
  let i = 0, done = 0;
  const errors = [];
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const it = items[i++];
      try { await fn(it); } catch (e) { if (e.signin) throw e; errors.push(e); }
      done++;
    }
  }));
  return errors;
}

// ---------------------------------------------------------------- what the calendar should contain
export function desiredEvents(fromKey = todayKey(), days = DAYS) {
  const now = new Date(), out = [];
  for (let i = 0; i < days; i++) {
    const k = addDays(fromKey, i);
    for (const it of L.reminderItems(k)) {
      if (it.id.startsWith('med:') && it.startKey !== k) continue;
      if (it.at < now) continue;
      out.push({ key: it.id + '|' + k, title: it.title, at: it.at });
    }
  }
  return out;
}
// short fingerprint of the next 7 days, to notice when habits, medicines or times have changed
export function signature() {
  const s = desiredEvents(todayKey(), 7).map(e => e.key + '@' + Math.round(e.at / 60000) + e.title).join(';');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h);
}
export function needsSync() {
  const g = gcal();
  if (!g.connected) return false;
  if (!g.lastSync || Date.now() - new Date(g.lastSync) > 7 * 86400000) return true;
  return g.sig !== signature() && Date.now() - new Date(g.lastSync) > 60000;
}

const body = (e, tzName) => ({
  summary: e.title,
  description: 'Reminder from Istiqāmah. Synced automatically; edit your habits in the app, not here.',
  start: { dateTime: e.at.toISOString(), timeZone: tzName },
  end: { dateTime: new Date(e.at.getTime() + 10 * 60000).toISOString(), timeZone: tzName },
  reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
  transparency: 'transparent',
  extendedProperties: { private: { ist: '1', key: e.key } }
});

async function ensureCalendar() {
  const g = gcal();
  if (g.calendarId) {
    try { await api('GET', '/calendars/' + encodeURIComponent(g.calendarId)); return g.calendarId; }
    catch (e) { if (e.signin) throw e; if (e.status !== 404 && e.status !== 403) throw e; }
  }
  const cal = await api('POST', '/calendars', { summary: 'Istiqāmah', description: 'Prayer-anchored reminders from the Istiqāmah habit app.', timeZone: tz() });
  await saveSettings({ gcal: { ...gcal(), calendarId: cal.id } });
  return cal.id;
}

// ---------------------------------------------------------------- the sync itself
// onProgress(text) is called with short status lines. Returns { added, changed, removed, errors }.
export async function sync(onProgress = () => {}) {
  if (!token()) { signIn('sync'); return { redirected: true }; }
  try {
    onProgress('Connecting to Google Calendar…');
    const calId = await ensureCalendar();
    const path = '/calendars/' + encodeURIComponent(calId) + '/events';
    const now = new Date(), until = new Date(now.getTime() + (DAYS + 2) * 86400000);
    const existing = [];
    let pageToken;
    do {
      const r = await api('GET', path, null, { timeMin: now.toISOString(), timeMax: until.toISOString(), singleEvents: 'true', maxResults: '2500', ...(pageToken ? { pageToken } : {}) });
      existing.push(...(r.items || []));
      pageToken = r.nextPageToken;
    } while (pageToken);
    const have = new Map();
    for (const ev of existing) {
      const key = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.key;
      if (key && !have.has(key)) have.set(key, ev); else have.set('dup:' + ev.id, ev);
    }
    const want = desiredEvents(), tzName = tz();
    const add = [], change = [];
    for (const e of want) {
      const ev = have.get(e.key);
      if (!ev) { add.push(e); continue; }
      have.delete(e.key);
      const at = ev.start && ev.start.dateTime ? new Date(ev.start.dateTime).getTime() : 0;
      if (Math.abs(at - e.at.getTime()) > 30000 || ev.summary !== e.title) change.push({ e, id: ev.id });
    }
    const remove = [...have.values()];
    const total = add.length + change.length + remove.length;
    let n = 0;
    const tick = () => onProgress(total ? `Updating calendar… ${++n} of ${total}` : 'Already up to date.');
    if (!total) tick();
    const errors = [
      ...await pool(remove, 4, async ev => { await api('DELETE', path + '/' + encodeURIComponent(ev.id)).catch(err => { if (err.status !== 410 && err.status !== 404) throw err; }); tick(); }),
      ...await pool(change, 4, async c => { await api('PATCH', path + '/' + encodeURIComponent(c.id), body(c.e, tzName)); tick(); }),
      ...await pool(add, 4, async e => { await api('POST', path, body(e, tzName)); tick(); })
    ];
    await saveSettings({ gcal: { ...gcal(), connected: true, lastSync: new Date().toISOString(), sig: signature(), lastError: errors.length ? errors[0].message : '' } });
    return { added: add.length, changed: change.length, removed: remove.length, errors: errors.length };
  } catch (e) {
    if (e.signin) { signIn('sync'); return { redirected: true }; }
    await saveSettings({ gcal: { ...gcal(), lastError: e.message } });
    throw e;
  }
}

// Disconnect: optionally delete the Istiqāmah calendar, then forget the connection on this phone.
export async function disconnect(deleteCalendar) {
  const g = gcal();
  if (deleteCalendar && g.calendarId) {
    if (!token()) { signIn('delete'); return { redirected: true }; }
    try { await api('DELETE', '/calendars/' + encodeURIComponent(g.calendarId)); } catch (e) { if (e.signin) { signIn('delete'); return { redirected: true }; } if (e.status !== 404) throw e; }
  }
  const t = token();
  if (t && !(settings().drive || {}).enabled) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).catch(() => {});
  forgetToken();
  await saveSettings({ gcal: { clientId: g.clientId, signedInBefore: g.signedInBefore } });
  return {};
}
