// Visual pieces: the sky arc with sun/moon, moon phases, gradient rings, heatmaps, the juz' map,
// the BP gauge and the completion burst. All plain SVG/HTML strings, coloured by CSS variables.
import { ICON } from './icons.js';
import { fmt, esc } from './components.js';
import { addDays, parseKey } from './prayer.js';
import { juzStartPage, juzEndPage } from './data.js';

let gid = 0;

// ---------------------------------------------------------------- gradient ring (uses --c / --c2 of its container)
export function gring(frac, { size = 56, stroke = 6, track = true } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, id = 'gr' + (++gid);
  const p = Math.max(0, Math.min(1, frac || 0));
  return `<svg class="gring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--c)"/><stop offset="1" style="stop-color:var(--c2)"/></linearGradient></defs>
    ${track ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none" class="gr-track"/>` : ''}
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none" stroke="url(#${id})" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})" class="gr-fill ${p <= 0 ? 'zero' : ''}"/>
  </svg>`;
}

// concentric rings, one per habit (outer first)
export function ringStack(items, size = 168) {
  const n = items.length, stroke = n >= 5 ? 7 : n >= 3 ? 9 : 12, gap = n >= 5 ? 2.5 : 3;
  let out = '';
  items.forEach((it, i) => {
    const r = size / 2 - stroke / 2 - i * (stroke + gap);
    if (r < stroke) return;
    const c = 2 * Math.PI * r, id = 'rs' + (++gid), p = Math.max(0, Math.min(1, it.frac || 0));
    out += `<g class="h-${it.id}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--c)"/><stop offset="1" style="stop-color:var(--c2)"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none" class="rs-track"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none" stroke="url(#${id})" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})" class="gr-fill ${p <= 0 ? 'zero' : ''}"/></g>`;
  });
  return `<svg class="ringstack" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${out}</svg>`;
}

// ---------------------------------------------------------------- moon phase
// p: 0 = new moon, 0.5 = full, 1 = new again (waxing lit on the right, as seen from the northern tropics)
export function moonShape(cx, cy, r, p) {
  p = ((p % 1) + 1) % 1;
  const k = Math.cos(2 * Math.PI * p), rx = Math.abs(k) * r, litRight = p < 0.5;
  const outer = litRight ? 1 : 0;
  const inner = litRight ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
  return `<circle cx="${cx}" cy="${cy}" r="${r}" class="moon-dark"/>
    <path d="M${cx} ${cy - r} A${r} ${r} 0 0 ${outer} ${cx} ${cy + r} A${rx.toFixed(2)} ${r} 0 0 ${inner} ${cx} ${cy - r}Z" class="moon-lit"/>`;
}
export const moonPhaseOf = hijriDay => ((hijriDay || 1) - 1) / 29.53 + 0.035;

// ---------------------------------------------------------------- sky arc: where the sun or moon is between the prayers
// marks: [{at: Date, cls}], body: 'sun' | 'moon'
export function skyArc({ start, end, now, marks, body, phase }) {
  const W = 340, H = 118, x0 = 18, x1 = W - 18, base = 100, top = 20;
  const fr = d => Math.max(0, Math.min(1, (d - start) / (end - start)));
  const pt = f => [x0 + f * (x1 - x0), base - Math.sin(Math.PI * f) * (base - top)];
  const path = (a, b) => {
    let d = '';
    for (let i = 0; i <= 48; i++) { const f = a + (b - a) * i / 48, [x, y] = pt(f); d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }
    return d;
  };
  const fn = fr(now), [bx, by] = pt(fn), id = 'sa' + (++gid);
  const marksSvg = marks.map(m => { const [x, y] = pt(fr(m.at)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${m.cls === 'next' ? 5 : 3.6}" class="sa-mark ${m.cls || ''}"/>`; }).join('');
  const bodySvg = body === 'sun'
    ? `<circle cx="${bx}" cy="${by}" r="22" fill="url(#${id}g)"/><circle cx="${bx}" cy="${by}" r="11" class="sun-core"/>`
    : `<circle cx="${bx}" cy="${by}" r="26" fill="url(#${id}g)"/>${moonShape(bx, by, 12.5, phase)}`;
  const stars = body === 'moon' ? [[40, 30], [92, 16], [150, 40], [205, 12], [262, 34], [306, 18], [120, 70], [240, 66], [60, 64], [290, 70]]
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.3}" class="sa-star" style="animation-delay:${(i * 0.37).toFixed(2)}s"/>`).join('') : '';
  return `<svg class="skyarc ${body}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${body === 'sun' ? 'Position of the sun between Fajr and ‘Ishā’' : 'The night from ‘Ishā’ to Fajr'}">
    <defs>
      <linearGradient id="${id}" x1="0" x2="1"><stop offset="0" class="sa-g1"/><stop offset="1" class="sa-g2"/></linearGradient>
      <radialGradient id="${id}g"><stop offset="0" class="sa-glow1"/><stop offset="1" class="sa-glow2"/></radialGradient>
    </defs>
    ${stars}
    <line x1="6" x2="${W - 6}" y1="${base}" y2="${base}" class="sa-horizon"/>
    <path d="${path(0, 1)}" class="sa-track"/>
    <path d="${path(0, fn)}" stroke="url(#${id})" class="sa-done"/>
    ${marksSvg}${bodySvg}
  </svg>`;
}

// ---------------------------------------------------------------- heatmap: last N weeks, one column per week
export function heatmap(today, stOf, { weekStart = 1, weeks = 17 } = {}) {
  const t = parseKey(today);
  const back = (t.getDay() - weekStart + 7) % 7;
  const firstCol = addDays(today, -back - (weeks - 1) * 7);
  const cells = [], months = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const colStart = addDays(firstCol, w * 7), m = parseKey(colStart).getMonth();
    if (m !== lastMonth) { months.push(`<span style="grid-column:${w + 1}">${fmt.monthName(m).slice(0, 3)}</span>`); lastMonth = m; }
    for (let d = 0; d < 7; d++) {
      const k = addDays(colStart, d);
      const st = k > today ? 'future' : stOf(k);
      cells.push(`<i class="hm st-${st}${k === today ? ' today' : ''}" style="grid-column:${w + 1};grid-row:${d + 1}" title="${esc(fmt.short(k))}"></i>`);
    }
  }
  return `<div class="heat"><div class="hm-months" style="grid-template-columns:repeat(${weeks},1fr)">${months.join('')}</div>
    <div class="hm-grid" style="grid-template-columns:repeat(${weeks},1fr)">${cells.join('')}</div>
    <div class="hm-legend"><span>Less</span><i class="hm st-pending"></i><i class="hm st-min"></i><i class="hm st-full"></i><span>More</span></div></div>`;
}

// ---------------------------------------------------------------- the 30 ajzā’ of this khatm
export function juzMap(page) {
  let out = '';
  for (let j = 1; j <= 30; j++) {
    const a = juzStartPage(j), b = juzEndPage(j);
    const f = page >= b ? 1 : page < a ? 0 : (page - a + 1) / (b - a + 1);
    out += `<div class="juz ${f >= 1 ? 'done' : f > 0 ? 'part' : ''}" title="Juz’ ${j}"><i style="height:${Math.round(f * 100)}%"></i><span>${j}</span></div>`;
  }
  return `<div class="juzmap">${out}</div>`;
}

// ---------------------------------------------------------------- BP gauge (category bands, needle at this reading)
const BANDS = [
  { z: 'low', label: 'Low' }, { z: 'good', label: 'In target' }, { z: 'near', label: 'Above target' },
  { z: 'high', label: 'High' }, { z: 'danger', label: 'Very high' }
];
export function bpGauge(avg, zone, target) {
  const lims = { low: [70, 90], good: [90, target.sys], near: [target.sys, 140], high: [140, 180], danger: [180, 210] };
  const i = Math.max(0, BANDS.findIndex(b => b.z === zone));
  const [lo, hi] = lims[zone] || [0, 1];
  const inside = Math.max(0.08, Math.min(0.92, (avg.sys - lo) / Math.max(1, hi - lo)));
  const f = (i + inside) / BANDS.length;
  const cx = 110, cy = 104, R = 86, sw = 16;
  const at = t => { const a = Math.PI * (1 - t); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
  const seg = BANDS.map((b, j) => {
    const [ax, ay] = at(j / 5 + 0.006), [bx, by] = at((j + 1) / 5 - 0.006);
    return `<path d="M${ax.toFixed(1)} ${ay.toFixed(1)} A${R} ${R} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}" class="gz z-${b.z} ${j === i ? 'on' : ''}" stroke-width="${sw}"/>`;
  }).join('');
  const a = Math.PI * (1 - f), nx = cx + (R - 26) * Math.cos(a), ny = cy - (R - 26) * Math.sin(a);
  return `<svg class="bpgauge" viewBox="0 0 220 122" role="img" aria-label="Reading ${avg.sys}/${avg.dia}: ${BANDS[i].label}">
    ${seg}
    <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" class="needle"/>
    <circle cx="${cx}" cy="${cy}" r="7" class="needle-hub"/>
  </svg><div class="gauge-label z-${zone}">${BANDS[i].label}</div>`;
}

// ---------------------------------------------------------------- completion burst
export function celebrate(el, { big = false } = {}) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const host = el.closest('[class*="h-"]') || el;
  const cs = getComputedStyle(host);
  const colors = [cs.getPropertyValue('--c').trim() || '#F2C46D', cs.getPropertyValue('--c2').trim() || '#F2C46D', '#F2C46D', '#FFFFFF'];
  const wrap = document.createElement('div');
  wrap.className = 'burst';
  wrap.style.left = r.left + r.width / 2 + 'px';
  wrap.style.top = r.top + r.height / 2 + 'px';
  const n = big ? 42 : 20;
  let html = `<b class="burst-ring" style="border-color:${colors[0]}"></b>`;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const dist = (big ? 90 : 46) + Math.random() * (big ? 90 : 34);
    const star = i % 4 === 0;
    html += `<i class="${star ? 'star' : ''}" style="--dx:${(Math.cos(ang) * dist).toFixed(0)}px;--dy:${(Math.sin(ang) * dist).toFixed(0)}px;background:${star ? 'none' : colors[i % colors.length]};color:${colors[i % 2]};animation-delay:${(Math.random() * 60).toFixed(0)}ms">${star ? '✦' : ''}</i>`;
  }
  wrap.innerHTML = html;
  document.body.appendChild(wrap);
  if (navigator.vibrate) try { navigator.vibrate(big ? [20, 40, 20, 40, 60] : [14, 30, 24]); } catch (e) { /* ignore */ }
  setTimeout(() => wrap.remove(), 1300);
}

// book cover colour from its title
export function coverHue(title) {
  let h = 0;
  for (const ch of String(title || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
