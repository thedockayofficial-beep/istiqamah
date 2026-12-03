// Encrypted backup to the user's own Google Drive, in the app's private Drive folder ("appDataFolder"):
// invisible in the Drive file list, only this app's Client ID can read it, and the contents are encrypted
// on the phone (AES-256-GCM, key from the user's passphrase with PBKDF2) before they leave it.
// Google never sees the data, only an unreadable blob. Without the passphrase the backup cannot be opened.
import * as db from './db.js';
import { settings, saveSettings } from './state.js';
import { gcal, token, signIn, authFetch, DRIVE_SCOPE } from './gcal.js';

const PASS_KEY = 'ist_drive_pass';        // kept in this browser only, never inside a backup
const FILE = 'istiqamah-backup.enc.json';
const ITER = 310000;
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const DAY = 86400000;

export const drive = () => settings().drive || {};
export const passphrase = () => { try { return localStorage.getItem(PASS_KEY) || ''; } catch (e) { return ''; } };
export function setPassphrase(p) { localStorage.setItem(PASS_KEY, p); }
export function forgetPassphrase() { localStorage.removeItem(PASS_KEY); }

// ---------------------------------------------------------------- encryption
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function streamBytes(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer()); }
async function keyFrom(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJson(obj, pass) {
  let bytes = enc.encode(JSON.stringify(obj));
  const z = typeof CompressionStream === 'function';
  if (z) bytes = await streamBytes(bytes, CompressionStream);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt, ITER), bytes);
  return { app: 'istiqamah-encrypted', v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), gzip: z, at: new Date().toISOString(), data: b64(ct) };
}
export async function decryptJson(env, pass) {
  if (!env || env.app !== 'istiqamah-encrypted') throw new Error('This is not an Istiqāmah Drive backup.');
  let bytes;
  try { bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, await keyFrom(pass, unb64(env.salt), env.iter), unb64(env.data))); }
  catch (e) { throw new Error('Wrong passphrase. The backup could not be opened.'); }
  if (env.gzip) bytes = await streamBytes(bytes, DecompressionStream);
  return JSON.parse(dec.decode(bytes));
}

// ---------------------------------------------------------------- Drive
async function findFile() {
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}' and trashed=false`, fields: 'files(id,modifiedTime,size)', orderBy: 'modifiedTime desc' });
  const r = await (await authFetch(DRIVE_SCOPE, DRIVE + '?' + q)).json();
  return (r.files || [])[0] || null;
}
async function upload(text) {
  const existing = await findFile();
  if (existing) {
    await authFetch(DRIVE_SCOPE, `${UPLOAD}/${encodeURIComponent(existing.id)}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
    return;
  }
  const boundary = 'ist' + Math.random().toString(36).slice(2);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' })}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
  await authFetch(DRIVE_SCOPE, `${UPLOAD}?uploadType=multipart`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
}

const needsSignIn = e => e && e.signin;
const apiHint = e => e && e.status === 403 && /drive api|has not been used|disabled/i.test(e.message)
  ? new Error('The Google Drive API is not switched on in your Google Cloud project. Enable it there (see the README), wait a few minutes, then try again.') : e;

// Returns { redirected } when it had to send the user to Google first, else { bytes }.
export async function backupNow() {
  const pass = passphrase();
  if (!pass) throw new Error('Set your backup passphrase first.');
  if (!gcal().clientId) throw new Error('Add your Google Client ID first (More → Reminders & alarms).');
  if (!token(DRIVE_SCOPE)) { signIn('drive-backup'); return { redirected: true }; }
  try {
    const text = JSON.stringify(await encryptJson(db.exportAll(), pass));
    await upload(text);
    const now = new Date().toISOString();
    await saveSettings({ drive: { ...drive(), enabled: true, lastBackup: now, lastError: '' }, lastBackup: now });
    return { bytes: text.length };
  } catch (e) {
    if (needsSignIn(e)) { signIn('drive-backup'); return { redirected: true }; }
    const err = apiHint(e);
    await saveSettings({ drive: { ...drive(), lastError: err.message } });
    throw err;
  }
}

// Downloads and decrypts the backup (does not restore yet). Returns { redirected } or { json, at }.
export async function fetchBackup() {
  const pass = passphrase();
  if (!pass) throw new Error('Type the backup passphrase first.');
  if (!gcal().clientId) throw new Error('Add your Google Client ID first (More → Reminders & alarms).');
  if (!token(DRIVE_SCOPE)) { signIn('drive-restore'); return { redirected: true }; }
  try {
    const f = await findFile();
    if (!f) throw new Error('No Istiqāmah backup was found in this Google account’s Drive.');
    const env = await (await authFetch(DRIVE_SCOPE, `${DRIVE}/${encodeURIComponent(f.id)}?alt=media`)).json();
    return { json: await decryptJson(env, pass), at: env.at || f.modifiedTime };
  } catch (e) {
    if (needsSignIn(e)) { signIn('drive-restore'); return { redirected: true }; }
    throw apiHint(e);
  }
}

// Weekly reminder on the Today screen when Drive backup is on.
export function driveDue() {
  const d = drive();
  return !!(d.enabled && passphrase() && (!d.lastBackup || Date.now() - new Date(d.lastBackup) > 7 * DAY));
}
// Quietly back up (no sign-in screen) when the user is already signed in and the last copy is over a day old.
export async function driveAutoIfPossible() {
  const d = drive();
  if (!d.enabled || !passphrase() || !token(DRIVE_SCOPE)) return false;
  if (d.lastBackup && Date.now() - new Date(d.lastBackup) < DAY) return false;
  try { const r = await backupNow(); return !r.redirected; } catch (e) { console.warn('Drive backup failed', e); return false; }
}
