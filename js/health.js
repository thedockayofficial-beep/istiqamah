// Health screen: medicines & doses, guided BP check, BP charts, doctor report and CSV exports.
import * as db from './db.js';
import * as L from './logic.js';
import { app, actions, views, rerender, settings, formData } from './state.js';
import { openSheet, setSheetBody, closeSheet, toast, esc, fmt, bpChart, download } from './components.js';
import { seg, toggle, live } from './sheets.js';
import { ICON } from './icons.js';
import { bpGauge, gring } from './visuals.js';
import { todayKey, addDays, fmtTime, hhmm, keyOf } from './prayer.js';
import { stepsView } from './steps.js';

const FREQ = { daily: 'Every day', alternate: 'Every other day', days: 'Specific days', asNeeded: 'Only when needed' };
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SYMPTOMS = { none: 'None', headache: 'Headache', dizzy: 'Dizzy', chest: 'Chest pain', breath: 'Breathless', vision: 'Vision change', faint: 'Fainted / nearly', weak: 'Weakness / numbness' };

export function scheduleText(m) {
  const times = (m.times || []).map(t => fmtTime(new Date('2000-01-01T' + t))).join(', ');
  if (m.freq === 'asNeeded') return 'Only when needed';
  if (m.freq === 'days') return `${(m.days || []).map(d => DOWS[d]).join(', ')} · ${times}`;
  return `${FREQ[m.freq] || 'Every day'} · ${times}`;
}

// ---------------------------------------------------------------- dose row (also used on Today)
export function doseRow(d) {
  const st = L.doseState(d);
  const name = esc(d.med.name), dose = esc(d.med.dose || '');
  const label = { taken: 'Taken', late: 'Taken late', missed: 'Missed. Still able to take it?', due: 'Due now', upcoming: 'Upcoming', skipped: 'Skipped' }[st];
  let btn;
  if (st === 'taken' || st === 'late') btn = `<button class="pill-btn done" data-a="doseMenu" data-id="${esc(d.id)}">${ICON.check}<span>${fmtTime(new Date(d.ev.takenAt))}</span></button>`;
  else if (st === 'skipped') btn = `<button class="pill-btn muted" data-a="doseMenu" data-id="${esc(d.id)}">Skipped</button>`;
  else btn = `<button class="pill-btn ${st === 'due' ? 'primary' : st === 'missed' ? 'warn' : ''}" data-a="takeDose" data-id="${esc(d.id)}">${st === 'missed' ? 'Take now' : 'Take'}</button>`;
  return `<div class="dose h-meds st-${st}">
    <div class="hicon">${ICON.pill}</div>
    <div class="hbody" data-a="doseMenu" data-id="${esc(d.id)}"><div class="hname">${name} <small>${dose}</small></div>
    <div class="hsub">${fmtTime(d.at)} · ${label}${d.med.supplement ? ' · supplement' : ''}</div></div>
    ${btn}</div>`;
}

// ---------------------------------------------------------------- view
views.health = () => `
  <header class="page-head"><h1>Health</h1><p class="sub">Medication, blood pressure and steps</p></header>
  <div class="tabs2 three">
    <button class="${app.healthSeg === 'meds' ? 'on' : ''}" data-a="healthSeg" data-v="meds">${ICON.pill}<span>Meds</span></button>
    <button class="${app.healthSeg === 'bp' ? 'on' : ''}" data-a="healthSeg" data-v="bp">${ICON.heart}<span>BP</span></button>
    <button class="${app.healthSeg === 'steps' ? 'on' : ''}" data-a="healthSeg" data-v="steps">${ICON.steps}<span>Steps</span></button>
  </div>
  ${app.healthSeg === 'meds' ? medsView() : app.healthSeg === 'steps' ? stepsView() : bpView()}`;
actions.healthSeg = d => { app.healthSeg = d.v; rerender(); };

function medsView() {
  const k = todayKey(), meds = db.all('meds');
  const doses = L.dosesOn(k);
  const a7 = L.adherence(7), a30 = L.adherence(30);
  const ram = L.isRamadan(k);
  if (!meds.length) return `
    <div class="card empty">
      <div class="empty-icon">${ICON.pill}</div>
      <h3>Add your medicines</h3>
      <p>Enter each medicine and supplement exactly as your doctor prescribed: the dose, the time and how often. Nothing is filled in for you.</p>
      <button class="btn primary" data-a="editMed">${ICON.plus}<span>Add medicine</span></button>
    </div>`;
  return `
    ${ram ? `<div class="banner calm">${ICON.crescent}<div><b>Ramaḍān timing is on.</b> Morning doses are shown at suḥūr (20 min before Fajr) and later doses at ifṭār (10 min after Maghrib). Confirm this timing with your doctor.</div></div>` : ''}
    <section class="card">
      <div class="card-head meds-head h-meds"><span class="mh-ring">${gring(doses.length ? doses.filter(d => d.ev && d.ev.takenAt).length / doses.length : 0, { size: 46, stroke: 5 })}<span>${ICON.pill}</span></span>
        <h3>Today</h3><span class="muted">${doses.filter(d => d.ev && d.ev.takenAt).length} of ${doses.length} taken</span></div>
      ${doses.length ? doses.map(doseRow).join('') : '<p class="muted">No doses scheduled today.</p>'}
    </section>
    <section class="stats3">
      <div class="stat"><b>${a7.pct ?? '–'}${a7.pct != null ? '%' : ''}</b><span>taken, 7 days</span></div>
      <div class="stat"><b>${a30.pct ?? '–'}${a30.pct != null ? '%' : ''}</b><span>taken, 30 days</span></div>
      <div class="stat"><b>${a30.late}</b><span>late, 30 days</span></div>
    </section>
    <section class="card">
      <div class="card-head"><h3>My medicines</h3><button class="icon-btn" data-a="editMed" aria-label="Add">${ICON.plus}</button></div>
      ${meds.sort((a, b) => (b.active !== false) - (a.active !== false)).map(m => {
        const ad = L.adherence(30, m.id);
        return `<button class="row" data-a="editMed" data-id="${m.id}">
          <div class="row-main"><b>${esc(m.name)}</b> <span class="muted">${esc(m.dose || '')}</span>
          <small>${m.active === false ? 'Stopped' : esc(scheduleText(m))}${m.supplement ? ' · supplement' : ''}</small></div>
          <span class="row-side">${ad.pct != null ? ad.pct + '%' : ''}</span>${ICON.chevron}</button>`;
      }).join('')}
    </section>`;
}

function bpView() {
  const s = settings(), range = app.bpRange || 30;
  const to = todayKey(), from = addDays(to, -(range - 1));
  const rows = L.bpReadings(from, to);
  const all = db.all('bp').sort((a, b) => new Date(b.at) - new Date(a.at));
  const last = all[0];
  const s7 = L.bpStats(7), s30 = L.bpStats(30);
  const cell = a => a ? `<b class="z-${L.bpZone(a)}">${a.sys}/${a.dia}</b><small>${a.n} check${a.n === 1 ? '' : 's'}</small>` : '<span class="muted">–</span>';
  return `
    <button class="bp-cta" data-a="bpStart">${ICON.heart}<span><b>Check my BP</b><small>Guided: rest 5 min, then 2 readings</small></span>${ICON.chevron}</button>
    ${navigator.bluetooth ? `<button class="btn ghost block ble-btn" data-a="bleOpen">${ICON.download}<span>Import from a Bluetooth monitor (beta)</span></button>` : ''}
    ${last ? `<section class="card latest z-${L.bpZone(last.avg)}">
      <div class="gauge-wrap">${bpGauge(last.avg, L.bpZone(last.avg), s.bpTarget)}</div>
      <div class="latest-num">${last.avg.sys}<span>/</span>${last.avg.dia}<small>mmHg</small></div>
      <div class="latest-meta"><b>Latest</b> · ${fmt.rel(last.date)} ${fmtTime(new Date(last.at))}${last.avg.pulse ? ` · pulse ${last.avg.pulse}` : ''}<br><span class="muted">Target below ${s.bpTarget.sys}/${s.bpTarget.dia}</span></div>
    </section>` : ''}
    <section class="card">
      <div class="card-head"><h3>Averages</h3></div>
      <table class="avg-table"><thead><tr><th></th><th>Morning</th><th>Evening</th><th>All</th></tr></thead>
      <tbody><tr><th>7 days</th><td>${cell(s7.morning)}</td><td>${cell(s7.evening)}</td><td>${cell(s7.all)}</td></tr>
      <tr><th>30 days</th><td>${cell(s30.morning)}</td><td>${cell(s30.evening)}</td><td>${cell(s30.all)}</td></tr></tbody></table>
    </section>
    <section class="card">
      <div class="card-head"><h3>Trend</h3>
        <div class="mini-seg">${[7, 30, 90].map(r => `<button class="${r === range ? 'on' : ''}" data-a="bpRange" data-v="${r}">${r}d</button>`).join('')}</div></div>
      ${bpChart(rows, { fromKey: from, toKey: to, target: s.bpTarget })}
      <div class="legend"><span><i class="lg sys"></i>Systolic</span><span><i class="lg dia"></i>Diastolic</span><span><i class="lg tgt"></i>Target</span></div>
    </section>
    <section class="actions-row">
      <button class="btn" data-a="openReport">${ICON.doc}<span>Doctor report</span></button>
      <button class="btn" data-a="csvBP">${ICON.download}<span>BP CSV</span></button>
      <button class="btn" data-a="csvMeds">${ICON.download}<span>Meds CSV</span></button>
    </section>
    <section class="card">
      <div class="card-head"><h3>Readings</h3><span class="muted">${all.length}</span></div>
      ${all.slice(0, 30).map(r => `<div class="row static">
        <div class="row-main"><b class="z-${L.bpZone(r.avg)}">${r.avg.sys}/${r.avg.dia}</b> ${r.avg.pulse ? `<span class="muted">♥ ${r.avg.pulse}</span>` : ''}
        <small>${fmt.rel(r.date)} ${fmtTime(new Date(r.at))} · ${r.period} · ${esc(r.arm)} arm${r.r2 ? ' · avg of 2' : ''}${(r.symptoms || []).filter(x => x !== 'none').length ? ' · ' + r.symptoms.filter(x => x !== 'none').map(x => SYMPTOMS[x]).join(', ') : ''}${r.note ? ' · ' + esc(r.note) : ''}</small></div>
        <button class="icon-btn subtle" data-a="delBP" data-id="${r.id}" aria-label="Delete">${ICON.trash}</button></div>`).join('') || '<p class="muted">No readings yet. Tap “Check my BP” to begin.</p>'}
    </section>`;
}
actions.bpRange = d => { app.bpRange = Number(d.v); rerender(); };
actions.delBP = async d => { if (confirm('Delete this reading?')) { await db.del('bp', d.id); rerender(); } };

// ---------------------------------------------------------------- medicine editor
actions.editMed = d => {
  const m = db.get('meds', d.id) || { freq: 'daily', times: ['08:00'], days: [0, 1, 2, 3, 4, 5, 6], active: true, ramadanShift: true, start: todayKey() };
  const t = [...(m.times || []), '', '', ''].slice(0, 3);
  openSheet(d.id ? 'Edit medicine' : 'Add medicine', `
    <form class="form" data-live="med" data-freq="${m.freq}" onsubmit="return false">
      <input type="hidden" name="id" value="${esc(d.id || '')}">
      <label class="field"><span>Name</span><input name="name" value="${esc(m.name || '')}" placeholder="e.g. the name on the pack" required></label>
      <label class="field"><span>Dose</span><input name="dose" value="${esc(m.dose || '')}" placeholder="e.g. 5 mg, 1 tablet"></label>
      <label class="field"><span>How often (as prescribed)</span>${seg('freq', FREQ, m.freq, 'wrap')}</label>
      <div class="f-alt"><label class="field"><span>First day of the cycle</span><input type="date" name="start" value="${m.start || todayKey()}"></label></div>
      <div class="f-days"><div class="chips">${DOWS.map((n, i) => `<label class="chip"><input type="checkbox" name="days" data-group value="${i}" ${(m.days || []).includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>
      <div class="f-times grid3">${t.map((v, i) => `<label class="field"><span>${i ? `Time ${i + 1} (optional)` : 'Time'}</span><input type="time" name="t${i}" value="${v}"></label>`).join('')}</div>
      ${toggle('supplement', 'This is a supplement', m.supplement)}
      ${toggle('ramadanShift', 'In Ramaḍān, move to suḥūr / ifṭār', m.ramadanShift !== false)}
      ${toggle('active', 'Currently taking', m.active !== false)}
      <button class="btn primary block" data-a="saveMed">Save</button>
      ${d.id ? '<button class="btn ghost block danger" data-a="delMed">Delete medicine and its history</button>' : ''}
      <p class="hint">Change doses or timing only on your doctor's instructions.</p>
    </form>`);
};
live.med = form => { form.dataset.freq = formData(form).freq; };

actions.saveMed = async (d, el) => {
  const f = formData(el.closest('form'));
  if (!f.name.trim()) return toast('Please enter the medicine name.');
  const times = [f.t0, f.t1, f.t2].filter(Boolean).sort();
  if (f.freq !== 'asNeeded' && !times.length) return toast('Please add at least one time.');
  if (f.freq === 'days' && !(f.days || []).length) return toast('Choose at least one day.');
  const old = db.get('meds', f.id) || {};
  const m = { ...old, id: f.id || db.uid(), name: f.name.trim(), dose: f.dose.trim(), freq: f.freq, times, start: f.start || todayKey(), days: (f.days || []).map(Number), supplement: !!f.supplement, ramadanShift: !!f.ramadanShift, active: !!f.active };
  await db.put('meds', m); closeSheet(); rerender(); toast('Medicine saved.');
};
actions.delMed = async (d, el) => {
  const f = formData(el.closest('form'));
  if (!confirm('Delete this medicine and all its dose history? (To keep the history, switch off “Currently taking” instead.)')) return;
  for (const r of db.all('doses').filter(r => r.medId === f.id)) await db.del('doses', r.id);
  await db.del('meds', f.id); closeSheet(); rerender();
};

// ---------------------------------------------------------------- guided BP check
let bp = null, timer = null;
const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };

actions.bpStart = () => {
  bp = { step: 'intro', r1: null, r2: null };
  openSheet('Check my BP', '', { onClose: () => { stopTimer(); bp = null; } });
  bpRender();
};

function readingFields(r) {
  return `<div class="bp-inputs">
    <label class="bpbox"><span>Systolic</span><input type="number" inputmode="numeric" name="sys" value="${r ? r.sys : ''}" placeholder="120" autofocus></label>
    <span class="bp-slash">/</span>
    <label class="bpbox"><span>Diastolic</span><input type="number" inputmode="numeric" name="dia" value="${r ? r.dia : ''}" placeholder="80"></label>
  </div>
  <label class="field center"><span>Pulse (optional)</span><input type="number" inputmode="numeric" name="pulse" value="${r && r.pulse ? r.pulse : ''}" placeholder="72"></label>`;
}
function timerBlock(total, label) {
  return `<div class="timer"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="ring-track"/><circle cx="60" cy="60" r="52" class="ring-fill" id="tring"
    stroke-dasharray="${2 * Math.PI * 52}" stroke-dashoffset="0" transform="rotate(-90 60 60)"/></svg>
    <div class="timer-text"><b id="tleft">${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}</b><span>${label}</span></div></div>`;
}
function startTimer(total, next) {
  stopTimer();
  const end = Date.now() + total * 1000, C = 2 * Math.PI * 52;
  timer = setInterval(() => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    const el = document.getElementById('tleft'), rg = document.getElementById('tring');
    if (!el) return stopTimer();
    el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    rg.setAttribute('stroke-dashoffset', String(C * (1 - left / total)));
    if (left <= 0) { stopTimer(); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { /* ignore */ } bp.step = next; bpRender(); }
  }, 250);
}

function bpRender() {
  if (!bp) return;
  const now = new Date();
  let html = '';
  if (bp.step === 'intro') html = `
    <ol class="steps-list">
      <li>Sit in a chair with your back supported and feet flat. Don't cross your legs.</li>
      <li>Rest your arm on a table so the cuff is at heart level. Use bare skin, not over a sleeve.</li>
      <li>No tea, coffee, kola, exercise or smoking in the last 30 minutes. Empty your bladder first.</li>
      <li>Stay quiet: no talking or phone during the rest and the readings.</li>
    </ol>
    <button class="btn primary block" data-a="bpGo" data-s="rest">Start 5-minute rest</button>
    <button class="btn ghost block" data-a="bpGo" data-s="r1">I've already rested 5 minutes</button>`;
  else if (bp.step === 'rest') { html = `${timerBlock(300, 'rest quietly')}<p class="hint center">Breathe slowly. The phone will vibrate when it's time.</p><button class="btn ghost block" data-a="bpGo" data-s="r1">Skip the timer</button>`; }
  else if (bp.step === 'r1') html = `<form class="form" onsubmit="return false"><p class="lead center">Reading 1</p>${readingFields(bp.r1)}
    <button class="btn primary block" data-a="bpR1">Next: wait 1 minute</button></form>`;
  else if (bp.step === 'wait') html = `${timerBlock(60, 'then take reading 2')}<button class="btn ghost block" data-a="bpGo" data-s="r2">Skip the wait</button>`;
  else if (bp.step === 'r2') html = `<form class="form" onsubmit="return false"><p class="lead center">Reading 2 <small class="muted">· reading 1 was ${bp.r1.sys}/${bp.r1.dia}</small></p>${readingFields(bp.r2)}
    <button class="btn primary block" data-a="bpR2">Next</button><button class="btn ghost block" data-a="bpGo" data-s="details">Skip the second reading</button></form>`;
  else if (bp.step === 'details') {
    const avg = average(bp.r1, bp.r2);
    html = `<form class="form" onsubmit="return false">
      <p class="lead center">Average <b class="z-${L.bpZone(avg)}">${avg.sys}/${avg.dia}</b>${avg.pulse ? ` · pulse ${avg.pulse}` : ''}</p>
      <label class="field"><span>Arm</span>${seg('arm', { left: 'Left', right: 'Right' }, 'left', 'small')}</label>
      <label class="field"><span>Position</span>${seg('position', { sitting: 'Sitting', lying: 'Lying', standing: 'Standing' }, 'sitting', 'small')}</label>
      <label class="field"><span>Time of day</span>${seg('period', { morning: 'Morning', evening: 'Evening' }, now.getHours() < 12 ? 'morning' : 'evening', 'small')}</label>
      <label class="field"><span>How do you feel?</span><div class="chips">${Object.entries(SYMPTOMS).map(([v, l]) => `<label class="chip"><input type="checkbox" name="symptoms" data-group value="${v}" ${v === 'none' ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></label>
      <label class="field"><span>Note (optional)</span><input name="note" placeholder="e.g. before meds, after a stressful day"></label>
      <button class="btn primary block" data-a="bpSave">Save reading</button></form>`;
  } else if (bp.step === 'result') {
    const r = bp.saved, alert = L.bpAlert(r.avg, r.symptoms);
    html = `<div class="result z-${L.bpZone(r.avg)}"><div class="latest-num">${r.avg.sys}<span>/</span>${r.avg.dia}</div>
      <p>${zoneText(L.bpZone(r.avg))}</p></div>${alert ? alertBox(alert) : ''}
      <button class="btn primary block" data-a="closeSheet">Done</button>`;
  }
  setSheetBody(html);
  if (bp.step === 'rest') startTimer(300, 'r1');
  if (bp.step === 'wait') startTimer(60, 'r2');
  const f = document.querySelector('#sheet-root input[name="sys"]');
  if (f) setTimeout(() => f.focus(), 50);
}

function zoneText(z) {
  const t = settings().bpTarget;
  return {
    good: `Below your target of ${t.sys}/${t.dia}.`,
    near: `Above your target of ${t.sys}/${t.dia}, but below 140/90.`,
    high: `Above your target of ${t.sys}/${t.dia}. Keep logging and share the averages with your doctor.`,
    low: 'Lower than usual.',
    danger: 'Very high.'
  }[z] || '';
}
export function alertBox(kind) {
  const m = {
    urgent: ['Very high reading (180/120 or above)', 'Sit quietly for 5 minutes and measure again. If it is still this high, <b>contact your doctor today</b>. If you have chest pain, shortness of breath, a severe headache, vision changes, weakness, numbness or difficulty speaking, <b>go to the emergency department now</b>. Do not change your medication yourself.'],
    urgentSymptoms: ['Very high reading with symptoms', '<b>Seek urgent medical care now</b> (emergency department or call for help). Do not drive yourself if you feel unwell. Do not change your medication yourself.'],
    lowSymptoms: ['Low reading and you feel unwell', 'Sit or lie down and drink some water. <b>Contact your doctor today.</b> If you fainted, or have chest pain or confusion, seek urgent care. Do not change your medication yourself.'],
    low: ['Lower than usual (below 90/60)', 'If you feel dizzy, light-headed or unwell, contact your doctor. Do not change your medication yourself.']
  }[kind];
  return `<div class="alert ${kind.startsWith('urgent') ? 'red' : 'amber'}" role="alert"><b>${m[0]}</b><p>${m[1]}</p><p class="small">This app records readings. It does not diagnose.</p></div>`;
}

function readFields(form) {
  const f = formData(form);
  const sys = Math.round(Number(f.sys)), dia = Math.round(Number(f.dia)), pulse = f.pulse ? Math.round(Number(f.pulse)) : null;
  if (!(sys >= 60 && sys <= 260) || !(dia >= 30 && dia <= 160) || sys <= dia) { toast('Please check the numbers: systolic (top) should be 60–260 and higher than diastolic (bottom, 30–160).'); return null; }
  if (pulse != null && !(pulse >= 30 && pulse <= 220)) { toast('Pulse looks unusual. Please check it (30–220).'); return null; }
  return { sys, dia, pulse };
}
function average(a, b) {
  if (!b) return { ...a };
  const pulse = a.pulse && b.pulse ? Math.round((a.pulse + b.pulse) / 2) : (a.pulse || b.pulse || null);
  return { sys: Math.round((a.sys + b.sys) / 2), dia: Math.round((a.dia + b.dia) / 2), pulse };
}
actions.bpGo = d => { if (!bp) return; stopTimer(); bp.step = d.s; bpRender(); };
actions.bpR1 = (d, el) => {
  const r = readFields(el.closest('form')); if (!r) return;
  bp.r1 = r;
  if (L.bpAlert(r, []) && L.bpAlert(r, []).startsWith('urgent')) toast('That first reading is very high. Take the second reading after the 1-minute wait.');
  bp.step = 'wait'; bpRender();
};
actions.bpR2 = (d, el) => { const r = readFields(el.closest('form')); if (!r) return; bp.r2 = r; bp.step = 'details'; bpRender(); };
actions.bpSave = async (d, el) => {
  const f = formData(el.closest('form'));
  const now = new Date();
  let symptoms = (f.symptoms || []);
  if (symptoms.length > 1) symptoms = symptoms.filter(x => x !== 'none');
  const rec = { id: db.uid(), at: now.toISOString(), date: keyOf(now), r1: bp.r1, r2: bp.r2, avg: average(bp.r1, bp.r2), arm: f.arm, position: f.position, period: f.period, symptoms, note: (f.note || '').trim() };
  await db.put('bp', rec);
  bp.saved = rec; bp.step = 'result'; bpRender(); rerender();
};

// ---------------------------------------------------------------- doctor report
actions.openReport = () => renderReport(app.reportDays || 30);
actions.reportDays = (d, el) => { app.reportDays = Number(el.value || d.v); renderReport(app.reportDays); };
actions.closeReport = () => { const r = document.getElementById('report-root'); r.classList.remove('open'); r.innerHTML = ''; document.body.classList.remove('report-open'); };
actions.printReport = () => window.print();

function renderReport(days) {
  const s = settings(), to = todayKey(), from = addDays(to, -(days - 1));
  const rows = L.bpReadings(from, to);
  const sumRow = (label, rs) => {
    const a = L.bpAverage(rs);
    if (!a) return `<tr><th>${label}</th><td colspan="5">No readings</td></tr>`;
    const sy = rs.map(r => r.avg.sys), di = rs.map(r => r.avg.dia);
    const atT = rs.filter(r => r.avg.sys < s.bpTarget.sys && r.avg.dia < s.bpTarget.dia).length;
    return `<tr><th>${label}</th><td>${rs.length}</td><td><b>${a.sys}/${a.dia}</b></td><td>${Math.min(...sy)}/${Math.min(...di)}</td><td>${Math.max(...sy)}/${Math.max(...di)}</td><td>${Math.round(atT / rs.length * 100)}%</td></tr>`;
  };
  const meds = db.all('meds');
  const medRows = meds.map(m => {
    const a = L.adherenceRange(from, to, m.id);
    return `<tr><td><b>${esc(m.name)}</b> ${esc(m.dose || '')}${m.supplement ? ' (supplement)' : ''}</td><td>${esc(m.active === false ? 'Stopped' : scheduleText(m))}</td><td>${a.taken}/${a.sched}</td><td>${a.pct ?? '–'}${a.pct != null ? '%' : ''}</td><td>${a.late}</td></tr>`;
  }).join('');
  const html = `
    <div class="report-bar no-print">
      <button class="btn ghost" data-a="closeReport">${ICON.back}<span>Back</span></button>
      <select data-a-change="reportDays">${[14, 30, 60, 90].map(n => `<option value="${n}" ${n === days ? 'selected' : ''}>Last ${n} days</option>`).join('')}</select>
      <button class="btn primary" data-a="printReport">${ICON.download}<span>Save as PDF</span></button>
    </div>
    <article class="report">
      <header><h1>Home blood pressure &amp; medication report</h1>
        <p>${s.name ? `<b>${esc(s.name)}</b> · ` : ''}${fmt.full(from)} – ${fmt.full(to)} · generated ${fmt.full(to)} ${fmtTime(new Date())}</p>
        <p class="small">Self-measured at home. Each check is the average of two readings taken one minute apart after five minutes' seated rest, unless only one reading was recorded. Personal target: below ${s.bpTarget.sys}/${s.bpTarget.dia} mmHg.</p></header>
      <h2>Summary</h2>
      <table><thead><tr><th></th><th>Checks</th><th>Average</th><th>Lowest</th><th>Highest</th><th>Below target</th></tr></thead>
      <tbody>${sumRow('Morning', rows.filter(r => r.period === 'morning'))}${sumRow('Evening', rows.filter(r => r.period === 'evening'))}${sumRow('All', rows)}</tbody></table>
      <h2>Trend</h2>
      ${bpChart(rows, { fromKey: from, toKey: to, target: s.bpTarget, print: true })}
      <h2>Medication adherence</h2>
      ${meds.length ? `<table><thead><tr><th>Medicine</th><th>Schedule</th><th>Taken</th><th>%</th><th>Late (&gt;1 h)</th></tr></thead><tbody>${medRows}</tbody></table>` : '<p>No medicines recorded.</p>'}
      <h2>All readings</h2>
      <table class="readings"><thead><tr><th>Date</th><th>Time</th><th>Period</th><th>Reading 1</th><th>Reading 2</th><th>Average</th><th>Pulse</th><th>Arm / position</th><th>Notes</th></tr></thead>
      <tbody>${rows.slice().reverse().map(r => `<tr><td>${fmt.short(r.date)}</td><td>${fmtTime(new Date(r.at))}</td><td>${r.period}</td>
        <td>${r.r1.sys}/${r.r1.dia}</td><td>${r.r2 ? r.r2.sys + '/' + r.r2.dia : '–'}</td><td><b>${r.avg.sys}/${r.avg.dia}</b></td><td>${r.avg.pulse || '–'}</td>
        <td>${esc(r.arm)}, ${esc(r.position)}</td><td>${esc([...(r.symptoms || []).filter(x => x !== 'none').map(x => SYMPTOMS[x]), r.note].filter(Boolean).join('; '))}</td></tr>`).join('') || '<tr><td colspan="9">No readings in this period.</td></tr>'}</tbody></table>
      <footer>Recorded by the patient with a personal tracking app, for discussion with a healthcare professional. It is not a diagnosis.</footer>
    </article>`;
  const root = document.getElementById('report-root');
  root.innerHTML = html;
  root.classList.add('open');
  document.body.classList.add('report-open');
  root.scrollTop = 0;
}

// ---------------------------------------------------------------- CSV
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');
actions.csvBP = () => {
  const rows = [['date', 'time', 'period', 'sys1', 'dia1', 'pulse1', 'sys2', 'dia2', 'pulse2', 'avg_sys', 'avg_dia', 'avg_pulse', 'arm', 'position', 'symptoms', 'note']];
  for (const r of db.all('bp').sort((a, b) => new Date(a.at) - new Date(b.at))) {
    rows.push([r.date, hhmm(new Date(r.at)), r.period, r.r1.sys, r.r1.dia, r.r1.pulse || '', r.r2?.sys || '', r.r2?.dia || '', r.r2?.pulse || '', r.avg.sys, r.avg.dia, r.avg.pulse || '', r.arm, r.position, (r.symptoms || []).join(' '), r.note]);
  }
  download(`bp-readings-${todayKey()}.csv`, csv(rows), 'text/csv');
};
actions.csvMeds = () => {
  const s = settings(), rows = [['date', 'scheduled_time', 'medicine', 'dose', 'supplement', 'status', 'taken_at']];
  for (let k = s.startDate; k <= todayKey(); k = addDays(k, 1)) {
    for (const d of L.dosesOn(k)) {
      rows.push([k, hhmm(d.at), d.med.name, d.med.dose || '', d.med.supplement ? 'yes' : 'no', L.doseState(d), d.ev && d.ev.takenAt ? new Date(d.ev.takenAt).toLocaleString() : '']);
    }
  }
  download(`medication-log-${todayKey()}.csv`, csv(rows), 'text/csv');
};

