// "Share my khatm": draws a 1080×1350 picture of the khatm (progress or completion) on a canvas,
// then lets the user share it (WhatsApp, Status…) or save it. Nothing is shared unless they tap Share.
import * as L from './logic.js';
import { actions, settings } from './state.js';
import { openSheet, toast, fmt } from './components.js';
import { ICON } from './icons.js';
import { hijri, todayKey } from './prayer.js';
import { MUSHAF_PAGES, juzStartPage, juzEndPage, juzOfPage, surahOfPage, SURAH_NAMES } from './data.js';

const W = 1080, H = 1350, GOLD = '#F2C46D', GOLD2 = '#E59A3C', INK = '#F4F1E8', MUTED = 'rgba(244,241,232,.62)';

function stars(ctx) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) {
    const x = rnd() * W, y = rnd() * H * 0.75, r = rnd() * 2.2 + 0.4;
    ctx.globalAlpha = 0.15 + rnd() * 0.55;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function centred(ctx, text, y, font, color) { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, W / 2, y); }

export async function drawKhatmCard({ done = false, count = 0, page = 0, dateKey = todayKey() } = {}) {
  try { await Promise.all(['600 64px "Noto Serif Display"', '700 40px Manrope', '700 60px Amiri'].map(f => document.fonts.load(f))); } catch (e) { /* fall back to system fonts */ }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // night sky
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#05081A'); bg.addColorStop(0.55, '#0F1D45'); bg.addColorStop(1, '#2A2350');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520);
  glow.addColorStop(0, 'rgba(242,196,109,.20)'); glow.addColorStop(1, 'rgba(242,196,109,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  stars(ctx);

  centred(ctx, 'I S T I Q Ā M A H', 110, '700 30px Manrope', MUTED);
  ctx.direction = 'rtl'; centred(ctx, 'وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا', 200, '700 60px Amiri', GOLD); ctx.direction = 'ltr';

  // ring
  const cx = W / 2, cy = 560, r = 230, f = done ? 1 : Math.min(1, page / MUSHAF_PAGES);
  ctx.lineCap = 'round';
  ctx.lineWidth = 30; ctx.strokeStyle = 'rgba(255,255,255,.09)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  if (f > 0) {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, GOLD); g.addColorStop(1, GOLD2);
    ctx.strokeStyle = g; ctx.shadowColor = 'rgba(242,196,109,.55)'; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  if (done) {
    ctx.direction = 'rtl'; centred(ctx, 'خَتْمٌ', cy + 10, '700 120px Amiri', GOLD); ctx.direction = 'ltr';
    centred(ctx, 'Khatm complete', cy + 90, '600 44px "Noto Serif Display"', INK);
  } else {
    centred(ctx, `${Math.round(f * 1000) / 10}%`, cy + 30, '600 118px "Noto Serif Display"', INK);
    centred(ctx, `page ${page} of ${MUSHAF_PAGES}`, cy + 95, '600 36px Manrope', MUTED);
  }

  // the 30 ajzā’
  const cols = 10, size = 62, gap = 14, gx = (W - (cols * size + (cols - 1) * gap)) / 2, gy = 880;
  for (let j = 1; j <= 30; j++) {
    const a = juzStartPage(j), b = juzEndPage(j);
    const ff = done ? 1 : page >= b ? 1 : page < a ? 0 : (page - a + 1) / (b - a + 1);
    const x = gx + ((j - 1) % cols) * (size + gap), y = gy + Math.floor((j - 1) / cols) * (size + gap);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; roundRect(ctx, x, y, size, size, 14); ctx.fill();
    if (ff > 0) { ctx.save(); roundRect(ctx, x, y, size, size, 14); ctx.clip(); ctx.fillStyle = ff >= 1 ? GOLD : 'rgba(242,196,109,.55)'; ctx.fillRect(x, y + size * (1 - ff), size, size * ff); ctx.restore(); }
    ctx.font = '700 22px Manrope'; ctx.textAlign = 'center'; ctx.fillStyle = ff >= 1 ? '#1B1405' : MUTED; ctx.fillText(String(j), x + size / 2, y + size / 2 + 8);
  }

  const line = done ? (count > 1 ? `Khatm number ${count} · Alḥamdulillāh` : 'Alḥamdulillāh') : `Juz’ ${juzOfPage(Math.max(1, page))} · ${SURAH_NAMES[surahOfPage(Math.max(1, page)) - 1]}`;
  centred(ctx, line, 1170, '600 42px "Noto Serif Display"', INK);
  const h = hijri(dateKey, settings().hijriOffset || 0);
  centred(ctx, `${fmt.full(dateKey)}${h ? ' · ' + h.text : ''}`, 1240, '600 30px Manrope', MUTED);
  return c;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

let cardFile = null;
// d.done = '1' → the most recent completed khatm (or the one just finished)
actions.shareKhatm = async d => {
  const kh = L.khatm(), finished = kh.page >= MUSHAF_PAGES, last = kh.completed[kh.completed.length - 1];
  const done = finished || d.done === '1';
  const opts = done
    ? { done: true, count: kh.completed.length + (finished ? 1 : 0), dateKey: finished ? todayKey() : (last ? last.date : todayKey()) }
    : { page: kh.page };
  const canvas = await drawKhatmCard(opts);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  cardFile = new File([blob], `khatm-${opts.dateKey || todayKey()}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const canShare = navigator.canShare && navigator.canShare({ files: [cardFile] });
  openSheet('Share my khatm', `
    <img class="share-preview" src="${url}" alt="Khatm card">
    <p class="small muted">Shared only if you tap Share. A reminder for whoever sees it, in shā’ Allāh; the intention stays between you and Allah.</p>
    <div class="actions-row">${canShare ? `<button class="btn primary" data-a="shareCardGo">${ICON.upload}<span>Share…</span></button>` : ''}
    <a class="btn ${canShare ? '' : 'primary'}" href="${url}" download="${cardFile.name}">${ICON.download}<span>Save image</span></a></div>`);
};
actions.shareCardGo = async () => {
  if (!cardFile) return;
  try { await navigator.share({ files: [cardFile], title: 'My khatm' }); }
  catch (e) { if (e.name !== 'AbortError') toast('Sharing failed. Use “Save image” instead.'); }
};
