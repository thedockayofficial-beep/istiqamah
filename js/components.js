// Small, state-free UI helpers: escaping, rings, dot strips, charts, sheets, toasts, downloads.
import { ICON } from './icons.js';
import { parseKey, addDays, todayKey } from './prayer.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const fmt = {
  short(k) { const d = parseKey(k); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; },
  long(k) { const d = parseKey(k); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON_LONG[d.getMonth()]}`; },
  full(k) { const d = parseKey(k); return `${d.getDate()} ${MON_LONG[d.getMonth()]} ${d.getFullYear()}`; },
  rel(k) {
    const t = todayKey();
    if (k === t) return 'Today';
    if (k === addDays(t, -1)) return 'Yesterday';
    if (k === addDays(t, 1)) return 'Tomorrow';
    return fmt.short(k);
  },
  dur(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    const h = Math.floor(m / 60), r = m % 60;
    return h ? `${h}h ${String(r).padStart(2, '0')}m` : `${r} min`;
  },
  monthName(i) { return MON_LONG[i]; }
};

export function ring(pct, { size = 64, stroke = 6, cls = '', label = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct || 0));
  return `<svg class="ring ${cls}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-label="${esc(label || p + '%')}">
    <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"/>
    <circle class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 ${size / 2} ${size / 2})" stroke-linecap="round"/>
  </svg>`;
}

export function checkButton(st, attrs) {
  const inner = st === 'full' ? ICON.check
    : st === 'min' ? '<span class="half"></span>'
    : st === 'excused' ? '<span class="dash"></span>' : '';
  return `<button class="check st-${st}" ${attrs} aria-label="${st === 'pending' ? 'Log the minimum' : 'Details'}">${inner}</button>`;
}

export function dotStrip(items) {
  return `<div class="dots">${items.map(x => `<i class="dot st-${x.st}" title="${esc(fmt.short(x.k))}: ${x.st}"></i>`).join('')}</div>`;
}

// ---------- sheet (bottom drawer) ----------
let sheetCleanup = null;
export function openSheet(title, body, { onClose, wide } = {}) {
  closeSheet(true);
  const root = document.getElementById('sheet-root');
  root.innerHTML = `<div class="sheet-backdrop" data-a="closeSheet"></div>
    <section class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-grip"></div>
      <header class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-a="closeSheet" aria-label="Close">${ICON.x}</button></header>
      <div class="sheet-body">${body}</div>
    </section>`;
  root.classList.add('open');
  document.body.classList.add('sheet-open');
  sheetCleanup = onClose || null;
  if (!history.state || !history.state.sheet) history.pushState({ sheet: true }, '');
  return root.querySelector('.sheet');
}
export function setSheetBody(html) {
  const b = document.querySelector('#sheet-root .sheet-body');
  if (b) b.innerHTML = html;
}
export function closeSheet(silent) {
  const root = document.getElementById('sheet-root');
  if (!root || !root.classList.contains('open')) return;
  if (sheetCleanup) { const f = sheetCleanup; sheetCleanup = null; f(); }
  root.classList.remove('open');
  root.innerHTML = '';
  document.body.classList.remove('sheet-open');
  if (!silent && history.state && history.state.sheet) { window.__istSkipPop = true; history.back(); }
}
export const sheetOpen = () => document.getElementById('sheet-root')?.classList.contains('open');

// ---------- toast ----------
let toastTimer = null;
export function toast(msg, { undo, ms = 4200 } = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${msg}</span>${undo ? '<button class="toast-undo">Undo</button>' : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  if (undo) el.querySelector('.toast-undo').onclick = () => { el.classList.remove('show'); undo(); };
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* ignore */ }
}

// ---------- file download ----------
export function download(name, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------- BP chart ----------
export function bpChart(rows, { fromKey, toKey, target, height = 190, print = false }) {
  const W = 340, H = height, L = 30, Rr = 8, T = 10, B = 22;
  const days = Math.max(1, Math.round((parseKey(toKey) - parseKey(fromKey)) / 86400000) + 1);
  if (!rows.length) return `<div class="empty-chart">No readings in this period yet.</div>`;
  const vals = rows.flatMap(r => [r.avg.sys, r.avg.dia]).concat([target.sys, target.dia]);
  const lo = Math.max(40, Math.floor((Math.min(...vals) - 10) / 10) * 10);
  const hi = Math.min(240, Math.ceil((Math.max(...vals) + 10) / 10) * 10);
  const x = r => {
    const t = (new Date(r.at) - parseKey(fromKey)) / 86400000;
    return L + (W - L - Rr) * Math.max(0, Math.min(1, t / days));
  };
  const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const grid = [];
  for (let v = lo; v <= hi; v += (hi - lo > 100 ? 20 : 10)) grid.push(`<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 5}" y="${y(v) + 3.5}" class="yl">${v}</text>`);
  const line = key => rows.map((r, i) => `${i ? 'L' : 'M'}${x(r).toFixed(1)} ${y(r.avg[key]).toFixed(1)}`).join(' ');
  const pts = rows.map(r => `<circle cx="${x(r)}" cy="${y(r.avg.sys)}" r="3.2" class="ps ${r.period}"/><circle cx="${x(r)}" cy="${y(r.avg.dia)}" r="3.2" class="pd ${r.period}"/>`).join('');
  const ticks = [];
  const step = days <= 8 ? 1 : days <= 31 ? 7 : 14;
  for (let i = 0; i < days; i += step) {
    const k = addDays(fromKey, i), d = parseKey(k);
    ticks.push(`<text x="${L + (W - L - Rr) * (i / days)}" y="${H - 6}" class="xl">${d.getDate()}/${d.getMonth() + 1}</text>`);
  }
  return `<svg class="bpchart ${print ? 'print' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Blood pressure chart">
    ${grid.join('')}
    <line x1="${L}" x2="${W - Rr}" y1="${y(target.sys)}" y2="${y(target.sys)}" class="tgt"/>
    <line x1="${L}" x2="${W - Rr}" y1="${y(target.dia)}" y2="${y(target.dia)}" class="tgt"/>
    <text x="${W - Rr - 2}" y="${y(target.sys) - 4}" class="tl">target ${target.sys}</text>
    <text x="${W - Rr - 2}" y="${y(target.dia) - 4}" class="tl">target ${target.dia}</text>
    <path d="${line('sys')}" class="ls"/><path d="${line('dia')}" class="ld"/>
    ${pts}${ticks.join('')}
  </svg>`;
}

export function weekBars(weeks) {
  const max = Math.max(1, ...weeks.map(w => Math.max(w.eq, w.needMin)));
  return `<div class="wbars">${weeks.map(w => `
    <div class="wbar ${w.met ? 'met' : ''}" title="${w.eq} min">
      <div class="wfill" style="height:${Math.round(w.eq / max * 100)}%"></div>
      <div class="wneed" style="bottom:${Math.round(w.needMin / max * 100)}%"></div>
      <span>${parseKey(w.wk).getDate()}/${parseKey(w.wk).getMonth() + 1}</span>
    </div>`).join('')}</div>`;
}
