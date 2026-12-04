// Steps: a daily step tracker (Health → Steps). The phone's built-in step-counter chip counts all day;
// the free MacroDroid macro "Istiqāmah steps" reads it every 15 minutes in the background and keeps
// today's total and the last 6 days. Tapping its notification opens the app with
// ?steps=today,yesterday,…&day=YYYY-MM-DD, and the numbers are saved here. Steps can also be typed in.
import * as db from './db.js';
import { actions, rerender, settings, saveSettings, formData } from './state.js';
import { openSheet, closeSheet, toast, fmt, esc } from './components.js';
import { ICON } from './icons.js';
import { gring } from './visuals.js';
import { todayKey, addDays, parseKey, keyOf, fmtTime } from './prayer.js';

export const MACRO_LINK = 'https://macrodroidlink.com/m/GpgE49DogLt_'; // expires 11 Dec 2026; the .macro file below does not
export const MACRO_FILE = 'macros/istiqamah-steps.macro';
const STRIDE_M = 0.76;

export const stepsGoal = () => settings().stepsGoal || 8000;
// steps for a day: the phone count if there is one, otherwise steps typed into workouts
export function stepsOn(k) {
  const r = db.get('steps', k);
  if (r) return r.steps;
  return db.all('workouts').filter(w => w.date === k).reduce((a, w) => a + (Number(w.steps) || 0), 0);
}
export function stepsStreak() {
  const goal = stepsGoal(), t = todayKey();
  let cur = 0, k = stepsOn(t) >= goal ? t : addDays(t, -1);
  while (stepsOn(k) >= goal && cur < 5000) { cur++; k = addDays(k, -1); }
  return cur;
}
export const lastSync = () => {
  const rs = db.all('steps').filter(r => r.source === 'phone').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  return rs[0] ? rs[0].at : null;
};

// ---------------------------------------------------------------- import from the MacroDroid link
// Returns a summary string, or null if the address carries no steps.
export async function takeStepsFromUrl() {
  const p = new URLSearchParams(location.search);
  if (!p.has('steps')) return null;
  history.replaceState(null, '', location.pathname);
  const nums = (p.get('steps') || '').split(',').map(x => Math.round(Number(x)));
  let day = (p.get('day') || '').trim();
  const m = day.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  day = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : todayKey();
  if (day > todayKey()) day = todayKey();
  const now = new Date().toISOString();
  let saved = 0, keptManual = false;
  for (let i = 0; i < nums.length && i < 7; i++) {
    const n = nums[i];
    if (!Number.isFinite(n) || n <= 0 || n > 150000) continue;
    const k = addDays(day, -i), old = db.get('steps', k);
    if (old && old.source === 'manual') { if (i === 0) keptManual = true; continue; } // a number you typed yourself wins
    if (old && old.steps >= n) continue;          // never go down (e.g. a phone restart)
    await db.put('steps', { id: k, date: k, steps: n, source: 'phone', at: now });
    saved++;
  }
  const today = nums[0] > 0 ? nums[0] : 0;
  if (keptManual) return `Phone count today: ${today.toLocaleString()}. Your typed number is kept.`;
  return `Steps saved: ${today.toLocaleString()} today${saved > 1 ? ` (+${saved - 1} earlier day${saved > 2 ? 's' : ''})` : ''}.`;
}

// ---------------------------------------------------------------- view (Health → Steps)
function bars(days) {
  const goal = stepsGoal(), max = Math.max(goal * 1.15, ...days.map(d => d.n));
  const H = 140;
  return `<div class="st-bars">${days.map(d => `<div class="st-bar ${d.n >= goal ? 'met' : ''} ${d.k === todayKey() ? 'today' : ''}">
      <div class="st-plot"><div class="st-fill" style="height:${Math.round(d.n / max * H)}px"></div><b>${d.n ? (d.n >= 1000 ? (d.n / 1000).toFixed(d.n >= 10000 ? 0 : 1) + 'k' : d.n) : ''}</b></div>
      <span>${'SMTWTFS'[parseKey(d.k).getDay()]}</span></div>`).join('')}
    <div class="st-goal" style="bottom:${22 + Math.round(goal / max * H)}px"></div></div>`;
}
export function stepsView() {
  const goal = stepsGoal(), t = todayKey(), n = stepsOn(t), pct = Math.min(1, n / goal);
  const week = Array.from({ length: 7 }, (_, i) => { const k = addDays(t, i - 6); return { k, n: stepsOn(k) }; });
  const month = Array.from({ length: 30 }, (_, i) => stepsOn(addDays(t, -i)));
  const logged = month.filter(x => x > 0);
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0;
  const best = Math.max(0, ...month);
  const sync = lastSync(), synced = sync && Date.now() - new Date(sync) < 3 * 86400000;
  const streak = stepsStreak();
  const hist = db.all('steps').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  return `
    <section class="card st-hero h-steps">
      <div class="st-ring">${gring(pct, { size: 200, stroke: 16 })}
        <div class="st-center">${ICON.steps}<b>${n.toLocaleString()}</b><span>of ${goal.toLocaleString()} steps</span></div></div>
      <div class="stats3 flat st-mini">
        <div class="stat"><b>${(n * STRIDE_M / 1000).toFixed(1)}</b><span>km (about)</span></div>
        <div class="stat"><b>${n >= goal ? '✓' : (goal - n).toLocaleString()}</b><span>${n >= goal ? 'goal reached' : 'to go'}</span></div>
        <div class="stat"><b>${streak}</b><span>day${streak === 1 ? '' : 's'} at goal</span></div>
      </div>
      <p class="small muted st-src">${(db.get('steps', t) || {}).source === 'manual' ? 'Today’s number was typed in by hand, so the phone count will not replace it. Delete it in History to go back to the phone count.' : synced ? `From your phone's step counter · saved ${fmt.rel(sync.slice(0, 10))} ${fmtTime(new Date(sync))}. Tap the “Steps today” notification to update.` : n ? 'Typed in by hand.' : 'No steps yet today.'}</p>
      <div class="actions-row"><button class="btn" data-a="stepsAdd">${ICON.plus}<span>Enter steps</span></button><button class="btn ghost" data-a="stepsGoalEdit">Goal: ${goal.toLocaleString()}</button></div>
    </section>
    <section class="card h-steps"><div class="card-head"><h3>Last 7 days</h3><span class="muted">line = goal</span></div>${bars(week)}
      <div class="stats3 flat"><div class="stat"><b>${avg.toLocaleString()}</b><span>daily average, 30 days</span></div><div class="stat"><b>${best.toLocaleString()}</b><span>best day, 30 days</span></div><div class="stat"><b>${month.filter(x => x >= goal).length}</b><span>days at goal, 30 days</span></div></div></section>
    ${synced ? '' : `<section class="card st-setup">
      <div class="card-head"><h3>Count steps automatically</h3></div>
      <p class="small">Your phone has a step-counter chip that counts all day, even with every app closed. The free <b>MacroDroid</b> app reads it every 15 minutes and shows a quiet <b>“Steps today”</b> notification. Tap it and the numbers land here (today and the last 6 days).</p>
      <ol class="small steps"><li>Install <b>MacroDroid</b> from the Play Store (you may have it already for the alarms).</li>
        <li>Import the <b>“Istiqāmah steps”</b> macro: <a href="${MACRO_LINK}" target="_blank" rel="noopener">open the macro link</a> on this phone. If the link has expired, <a href="${MACRO_FILE}" download>download the macro file</a> and open it with MacroDroid.</li>
        <li>Allow <b>Physical activity</b> when MacroDroid asks, and set <b>Settings → Apps → MacroDroid → Battery → Unrestricted</b>.</li>
        <li>It starts counting from the moment it is installed. Tap the notification any time to save.</li></ol>
    </section>`}
    <section class="card"><div class="card-head"><h3>History</h3><span class="muted">${hist.length}</span></div>
      ${hist.map(r => `<div class="row static"><div class="row-main"><b class="${r.steps >= goal ? 'mint-text' : ''}">${r.steps.toLocaleString()}</b> <span class="muted">steps</span>
        <small>${fmt.rel(r.date)} · ${r.source === 'manual' ? 'entered by hand' : 'phone step counter'}</small></div>
        <button class="icon-btn subtle" data-a="stepsDel" data-id="${r.id}" aria-label="Delete">${ICON.trash}</button></div>`).join('') || '<p class="muted">Your daily steps will appear here.</p>'}
    </section>`;
}

actions.stepsAdd = d => {
  const k = d.k || todayKey(), r = db.get('steps', k);
  openSheet('Enter steps', `<form class="form" onsubmit="return false">
    <p class="small muted">From your phone's health app or a watch. A number you type here is kept even if MacroDroid sends a different one.</p>
    <label class="field"><span>Day</span><input type="date" name="date" value="${k}" max="${todayKey()}"></label>
    <label class="field"><span>Steps</span><input type="number" name="steps" inputmode="numeric" min="0" max="150000" value="${r ? r.steps : ''}" placeholder="e.g. 7500"></label>
    <button class="btn primary block" data-a="stepsSave">Save</button></form>`);
};
actions.stepsSave = async (d, el) => {
  const f = formData(el.closest('form')), n = Math.round(Number(f.steps));
  if (!f.date || f.date > todayKey()) return toast('Pick a day up to today.');
  if (!(n >= 0 && n <= 150000)) return toast('Enter a number of steps.');
  if (n === 0) await db.del('steps', f.date);
  else await db.put('steps', { id: f.date, date: f.date, steps: n, source: 'manual', at: new Date().toISOString() });
  closeSheet(); rerender(); toast(`${n.toLocaleString()} steps saved for ${fmt.rel(f.date)}.`);
};
actions.stepsDel = async d => { if (confirm('Delete the steps for this day?')) { await db.del('steps', d.id); rerender(); } };
actions.stepsGoalEdit = () => openSheet('Daily step goal', `<form class="form" onsubmit="return false">
    <label class="field"><span>Steps a day</span><input type="number" name="goal" inputmode="numeric" min="500" max="50000" step="500" value="${stepsGoal()}"></label>
    <div class="chips">${[5000, 6000, 7500, 8000, 10000].map(g => `<button class="chip-btn" type="button" data-a="stepsGoalPick" data-v="${g}">${g.toLocaleString()}</button>`).join('')}</div>
    <p class="small muted">Pick a goal you can reach most days, then raise it. If your doctor has given you an activity target, use that.</p>
    <button class="btn primary block" data-a="stepsGoalSave">Save goal</button></form>`);
actions.stepsGoalPick = (d, el) => { el.closest('form').elements.goal.value = d.v; };
actions.stepsGoalSave = async (d, el) => {
  const g = Math.round(Number(el.closest('form').elements.goal.value));
  if (!(g >= 500 && g <= 50000)) return toast('Choose a goal between 500 and 50,000.');
  await saveSettings({ stepsGoal: g }); closeSheet(); rerender(); toast(`Daily goal: ${g.toLocaleString()} steps.`);
};
