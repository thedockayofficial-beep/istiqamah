// "Morning 10": a guided 10-minute bodyweight circuit for busy mornings (warm-up arm circles, then
// 2 rounds of squats, reverse lunges, push-ups, mountain climbers and a wall sit). Full-screen player with
// animated figures, a countdown ring, beeps, optional voice cues, and the screen kept awake.
// When finished it logs a workout, which keeps the daily exercise streak.
import * as db from './db.js';
import * as L from './logic.js';
import { actions, rerender, settings, saveSettings } from './state.js';
import { toast, esc } from './components.js';
import { ICON } from './icons.js';
import { todayKey } from './prayer.js';
import { celebrate } from './visuals.js';

// ---------------------------------------------------------------- poses (side view, facing right; ground y=186)
// joints: h head, n neck/shoulder, hp hip, e1/a1 near elbow/hand, e2/a2 far, k1/f1 near knee/foot, k2/f2 far
const P = {
  stand: { h: [100, 38], n: [100, 56], hp: [100, 106], e1: [104, 80], a1: [106, 104], e2: [98, 80], a2: [96, 104], k1: [102, 146], f1: [104, 186], k2: [98, 146], f2: [96, 186] },
  sqUp: { h: [100, 38], n: [100, 56], hp: [100, 106], e1: [122, 58], a1: [146, 58], e2: [120, 60], a2: [144, 60], k1: [102, 146], f1: [106, 186], k2: [98, 146], f2: [102, 186] },
  sqDown: { h: [106, 74], n: [96, 90], hp: [76, 138], e1: [120, 92], a1: [146, 90], e2: [118, 94], a2: [144, 92], k1: [116, 142], f1: [106, 186], k2: [112, 144], f2: [102, 186] },
  luUp: { h: [100, 38], n: [100, 56], hp: [100, 106], e1: [110, 84], a1: [114, 70], e2: [108, 86], a2: [112, 72], k1: [104, 146], f1: [106, 186], k2: [98, 146], f2: [96, 186] },
  luDown: { h: [99, 66], n: [98, 84], hp: [96, 134], e1: [108, 112], a1: [112, 98], e2: [106, 114], a2: [110, 100], k1: [130, 140], f1: [132, 186], k2: [84, 174], f2: [52, 182] },
  puUp: { h: [162, 124], n: [146, 134], hp: [96, 156], e1: [146, 160], a1: [146, 186], e2: [142, 160], a2: [142, 186], k1: [66, 170], f1: [36, 184], k2: [68, 168], f2: [38, 182] },
  puDown: { h: [163, 158], n: [146, 164], hp: [96, 172], e1: [124, 172], a1: [146, 186], e2: [122, 170], a2: [142, 186], k1: [66, 178], f1: [36, 184], k2: [68, 177], f2: [38, 183] },
  clA: { h: [162, 124], n: [146, 134], hp: [98, 150], e1: [146, 160], a1: [146, 186], e2: [142, 160], a2: [142, 186], k1: [128, 164], f1: [106, 182], k2: [68, 166], f2: [38, 182] },
  clB: { h: [162, 124], n: [146, 134], hp: [98, 150], e1: [146, 160], a1: [146, 186], e2: [142, 160], a2: [142, 186], k1: [68, 168], f1: [38, 184], k2: [126, 164], f2: [104, 182] },
  wsA: { h: [80, 74], n: [78, 92], hp: [76, 140], e1: [94, 124], a1: [106, 112], e2: [92, 126], a2: [104, 114], k1: [118, 140], f1: [118, 186], k2: [114, 142], f2: [114, 186] },
  wsB: { h: [80, 71], n: [78, 89], hp: [76, 140], e1: [94, 121], a1: [106, 109], e2: [92, 123], a2: [104, 111], k1: [118, 140], f1: [118, 186], k2: [114, 142], f2: [114, 186] },
  wpA: { h: [128, 52], n: [118, 68], hp: [94, 112], e1: [140, 66], a1: [160, 64], e2: [138, 68], a2: [158, 66], k1: [78, 150], f1: [62, 186], k2: [76, 150], f2: [58, 186] },
  wpB: { h: [142, 50], n: [132, 66], hp: [100, 110], e1: [136, 88], a1: [160, 64], e2: [134, 90], a2: [158, 66], k1: [80, 150], f1: [62, 186], k2: [78, 150], f2: [58, 186] },
  maA: { h: [100, 38], n: [100, 56], hp: [100, 106], e1: [90, 80], a1: [82, 100], e2: [112, 78], a2: [126, 94], k1: [136, 104], f1: [134, 144], k2: [98, 146], f2: [96, 186] },
  maB: { h: [100, 38], n: [100, 56], hp: [100, 106], e1: [112, 78], a1: [126, 94], e2: [90, 80], a2: [82, 100], k1: [102, 146], f1: [104, 186], k2: [134, 106], f2: [132, 146] }
};
// front view, arms drawing circles
function armCircles(t) {
  const th = t * Math.PI * 2 / 1.2, r = 11;
  const L = [52 + Math.cos(th) * r, 58 + Math.sin(th) * r], R = [148 - Math.cos(th) * r, 58 + Math.sin(th) * r];
  return { h: [100, 38], n: [100, 58], hp: [100, 108], e1: [(100 + L[0]) / 2, (58 + L[1]) / 2], a1: L, e2: [(100 + R[0]) / 2, (58 + R[1]) / 2], a2: R, k1: [92, 147], f1: [86, 186], k2: [108, 147], f2: [114, 186], front: true };
}

export const MOVES = {
  armcircles: { name: 'Arm circles', cue: 'Arms straight out to the sides. Small circles forward, then switch to backward halfway.', anim: armCircles },
  squat: { name: 'Squats', cue: 'Feet shoulder-width apart. Sit back, chest up, arms forward. Knees follow your toes.', a: P.sqUp, b: P.sqDown, period: 2.4 },
  lunge: { name: 'Reverse lunges', cue: 'Step back and lower the back knee towards the ground. Push up through the front heel. Alternate legs.', a: P.luUp, b: P.luDown, period: 2.8 },
  pushup: { name: 'Push-ups', cue: 'Body in one straight line. Lower your chest, push back up. Drop to your knees when the form slips.', a: P.puUp, b: P.puDown, period: 2.2 },
  climber: { name: 'Mountain climbers', cue: 'From a high plank, drive one knee to your chest, then switch. Keep your hips low.', a: P.clA, b: P.clB, period: 0.9 },
  wallsit: { name: 'Wall sit', cue: 'Back flat against the wall, thighs level with the floor. Keep breathing; don’t hold your breath.', a: P.wsA, b: P.wsB, period: 4, wall: 66 },
  wallpush: { name: 'Wall push-ups', cue: 'Hands on the wall at chest height, feet back. Bend your elbows to bring your chest to the wall, then push away.', a: P.wpA, b: P.wpB, period: 2.4, wall: 162 },
  march: { name: 'March in place', cue: 'Lift each knee towards hip height and swing your arms. Steady breathing.', a: P.maA, b: P.maB, period: 1.2 }
};

export const LEVELS = {
  standard: { name: 'Standard', warm: 60, work: 40, rest: 15, rounds: 2, moves: ['squat', 'lunge', 'pushup', 'climber', 'wallsit'] },
  gentle: { name: 'Gentle', warm: 60, work: 30, rest: 20, rounds: 2, moves: ['squat', 'lunge', 'wallpush', 'march', 'wallsit'], short: { wallsit: 20 } }
};
export function buildPlan(level) {
  const lv = LEVELS[level] || LEVELS.standard, out = [{ kind: 'ready', sec: 5, move: 'armcircles' }, { kind: 'work', sec: lv.warm, move: 'armcircles', round: 0 }];
  for (let r = 1; r <= lv.rounds; r++) lv.moves.forEach((m, i) => {
    out.push({ kind: 'rest', sec: lv.rest, move: m, round: r });
    out.push({ kind: 'work', sec: (lv.short && lv.short[m]) || lv.work, move: m, round: r });
  });
  return out;
}
const total = plan => plan.reduce((a, p) => a + p.sec, 0);

// ---------------------------------------------------------------- figure drawing
const ease = p => (1 - Math.cos(p * Math.PI)) / 2;
export function poseAt(id, t) {
  const m = MOVES[id];
  if (m.anim) return m.anim(t);
  const ph = (t % m.period) / m.period, p = ease(ph < 0.5 ? ph * 2 : (1 - ph) * 2);
  const o = {};
  for (const j in m.a) o[j] = [m.a[j][0] + (m.b[j][0] - m.a[j][0]) * p, m.a[j][1] + (m.b[j][1] - m.a[j][1]) * p];
  return o;
}
const seg = (a, b) => `x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"`;
function figureInner(id, j) {
  const m = MOVES[id];
  return `<line class="fg-ground" x1="14" y1="190" x2="186" y2="190"/>
    ${m.wall ? `<line class="fg-wall" x1="${m.wall}" y1="30" x2="${m.wall}" y2="190"/>` : ''}
    <g class="fg-far"><line data-j="n-e2" ${seg(j.n, j.e2)}/><line data-j="e2-a2" ${seg(j.e2, j.a2)}/><line data-j="hp-k2" ${seg(j.hp, j.k2)}/><line data-j="k2-f2" ${seg(j.k2, j.f2)}/></g>
    <g class="fg-near"><line data-j="hp-n" ${seg(j.hp, j.n)}/><line data-j="hp-k1" ${seg(j.hp, j.k1)}/><line data-j="k1-f1" ${seg(j.k1, j.f1)}/>
      <line data-j="n-e1" ${seg(j.n, j.e1)}/><line data-j="e1-a1" ${seg(j.e1, j.a1)}/>
      <circle data-j="h" cx="${j.h[0].toFixed(1)}" cy="${j.h[1].toFixed(1)}" r="13"/></g>`;
}
export function figure(id, { t = 0.7, cls = '' } = {}) {
  return `<svg class="fig ${cls}" viewBox="0 0 200 200" data-move="${id}" aria-hidden="true">${figureInner(id, poseAt(id, t))}</svg>`;
}
function updateFigure(svg, t) {
  const j = poseAt(svg.dataset.move, t);
  for (const el of svg.querySelectorAll('[data-j]')) {
    const k = el.dataset.j;
    if (k === 'h') { el.setAttribute('cx', j.h[0].toFixed(1)); el.setAttribute('cy', j.h[1].toFixed(1)); continue; }
    const [a, b] = k.split('-');
    el.setAttribute('x1', j[a][0].toFixed(1)); el.setAttribute('y1', j[a][1].toFixed(1));
    el.setAttribute('x2', j[b][0].toFixed(1)); el.setAttribute('y2', j[b][1].toFixed(1));
  }
}
// one animation loop for every live figure on screen (pauses with the workout)
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let rafOn = false, animClock = 0, lastFrame = 0, frozen = false;
function animate(now) {
  const figs = document.querySelectorAll('svg.fig.live');
  if (!figs.length) { rafOn = false; return; }
  if (!frozen && lastFrame) animClock += (now - lastFrame) / 1000;
  lastFrame = now;
  if (!reduce()) figs.forEach(f => updateFigure(f, animClock));
  requestAnimationFrame(animate);
}
export function startFigures() { if (!rafOn) { rafOn = true; lastFrame = 0; requestAnimationFrame(animate); } }

// ---------------------------------------------------------------- sound, voice, vibration, wake lock
let actx = null;
function beep(freq = 880, ms = 120, vol = 0.18) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + ms / 1000);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + ms / 1000 + 0.02);
  } catch (e) { /* no audio */ }
}
function say(text) {
  if (!W || !W.voice || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.lang = 'en-GB'; speechSynthesis.speak(u); } catch (e) { /* ignore */ }
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* not allowed */ }
}

// ---------------------------------------------------------------- the player
let W = null; // { level, plan, i, left, running, voice, startedAt, workSec, timer }
const root = () => {
  let r = document.getElementById('workout-root');
  if (!r) { r = document.createElement('div'); r.id = 'workout-root'; document.body.appendChild(r); }
  return r;
};
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s) % 60)).padStart(2, '0')}`;
const phaseName = p => p.kind === 'ready' ? 'Get ready' : p.kind === 'rest' ? 'Rest' : MOVES[p.move].name;

function introHtml() {
  const lv = LEVELS[W.level], plan = buildPlan(W.level), mins = Math.round(total(plan) / 60);
  return `<div class="wo-wrap">
    <header class="wo-head"><button class="wo-icon" data-a="woClose" aria-label="Close">${ICON.x}</button><div><h2>Morning 10</h2><p>${mins} minutes · no equipment · a wall</p></div></header>
    <div class="mini-seg wo-level">${Object.entries(LEVELS).map(([k, v]) => `<button class="${k === W.level ? 'on' : ''}" data-a="woLevel" data-v="${k}">${v.name}</button>`).join('')}</div>
    <p class="wo-sub">Warm up with arm circles, then <b>${lv.rounds} rounds</b> of ${lv.work} seconds on, ${lv.rest} seconds rest:</p>
    <div class="wo-grid">
      <div class="wo-tile warm">${figure('armcircles', { cls: 'live' })}<b>Arm circles</b><small>${lv.warm} s warm-up</small></div>
      ${lv.moves.map((m, i) => `<div class="wo-tile">${figure(m, { cls: 'live' })}<b>${i + 1}. ${MOVES[m].name}</b><small>${(lv.short && lv.short[m]) || lv.work} s</small></div>`).join('')}
    </div>
    <label class="wo-voice"><input type="checkbox" data-a-change="woVoice" ${W.voice ? 'checked' : ''}> Speak the moves out loud</label>
    <p class="wo-note">Stop if you feel chest pain, dizziness or unusual breathlessness. Breathe normally through the wall sit. If you are unsure this level is right for you, ask your doctor.</p>
    <button class="btn primary block big wo-start" data-a="woStart">${ICON.run}<span>Start · ${mins} min</span></button>
  </div>`;
}
function playerHtml() {
  const p = W.plan[W.i], next = W.plan.slice(W.i + 1).find(x => x.kind === 'work');
  const shown = p.kind === 'work' ? p.move : p.move;
  const roundTxt = p.round ? `Round ${p.round} of ${LEVELS[W.level].rounds}` : 'Warm-up';
  const T = total(W.plan);
  return `<div class="wo-wrap wo-play ${p.kind}">
    <header class="wo-head"><button class="wo-icon" data-a="woClose" aria-label="Close">${ICON.x}</button><div><h2>${roundTxt}</h2><p class="wo-total">${mmss(T - elapsed())} left</p></div>
      <button class="wo-icon" data-a="woVoiceBtn" aria-label="Voice">${W.voice ? '🔊' : '🔈'}</button></header>
    <div class="wo-segs">${W.plan.map((x, i) => x.kind === 'ready' ? '' : `<i class="${x.kind} ${i < W.i ? 'done' : i === W.i ? 'now' : ''}" style="flex:${x.sec}"><u></u></i>`).join('')}</div>
    <div class="wo-stage">
      <svg class="wo-ring" viewBox="0 0 300 300"><circle class="bg" cx="150" cy="150" r="138"/><circle class="fg" cx="150" cy="150" r="138" pathLength="1000" stroke-dasharray="1000" stroke-dashoffset="0" transform="rotate(-90 150 150)"/></svg>
      ${figure(shown, { cls: 'live big' + (p.kind !== 'work' ? ' ghost' : '') })}
    </div>
    <div class="wo-time">${Math.ceil(W.left)}</div>
    <div class="wo-name">${p.kind === 'work' ? esc(MOVES[p.move].name) : p.kind === 'ready' ? 'Get ready' : 'Rest'}</div>
    <p class="wo-cue">${p.kind === 'work' ? esc(MOVES[p.move].cue) : `Up next: <b>${esc(MOVES[p.move].name)}</b>. ${esc(MOVES[p.move].cue)}`}</p>
    ${p.kind === 'work' && next ? `<div class="wo-next">${figure(next.move, { t: 0.7 })}<span>Next<b>${esc(MOVES[next.move].name)}</b></span></div>` : '<div class="wo-next empty"></div>'}
    <div class="wo-ctrl">
      <button class="wo-icon" data-a="woPrev" aria-label="Back">⏮</button>
      <button class="wo-play-btn" data-a="woToggle" aria-label="${W.running ? 'Pause' : 'Resume'}">${W.running ? '❚❚' : '▶'}</button>
      <button class="wo-icon" data-a="woNext" aria-label="Skip">⏭</button>
    </div>
  </div>`;
}
function doneHtml() {
  const mins = Math.max(1, Math.round(W.workSec / 60));
  return `<div class="wo-wrap wo-done">
    <div class="wo-badge">${ICON.check}</div>
    <h2>Morning 10 done</h2>
    <p>${mins} minute${mins === 1 ? '' : 's'} of work · ${LEVELS[W.level].rounds} rounds · Mā shā’ Allāh.</p>
    <form class="form" onsubmit="return false">
      <label class="field"><span>Push-ups you did in total (optional)</span><input type="number" name="reps" inputmode="numeric" min="0" max="1000" placeholder="e.g. 40"></label>
      <button class="btn primary block big" data-a="woSave">${ICON.check}<span>Save to my exercise log</span></button>
    </form>
    <button class="btn ghost block" data-a="woClose">Close without saving</button>
  </div>`;
}

function elapsed() { let s = 0; for (let i = 0; i < W.i; i++) s += W.plan[i].sec; return s + (W.plan[W.i].sec - W.left); }
function paint() {
  const r = root();
  r.innerHTML = W.stage === 'intro' ? introHtml() : W.stage === 'done' ? doneHtml() : playerHtml();
  r.classList.add('open'); document.body.classList.add('wo-open');
  frozen = W.stage === 'play' && !W.running;
  startFigures(); tickUi();
  if (W.stage === 'done') celebrate(r.querySelector('.wo-badge'), { big: true });
}
function tickUi() {
  if (!W || W.stage !== 'play') return;
  const r = root(), p = W.plan[W.i];
  const t = r.querySelector('.wo-time'); if (t) t.textContent = Math.ceil(W.left);
  const ring = r.querySelector('.wo-ring .fg'); if (ring) ring.setAttribute('stroke-dashoffset', String(Math.round(1000 * (1 - W.left / p.sec))));
  const now = r.querySelector('.wo-segs .now u'); if (now) now.style.width = `${Math.round((1 - W.left / p.sec) * 100)}%`;
  const tot = r.querySelector('.wo-total'); if (tot) tot.textContent = `${mmss(total(W.plan) - elapsed())} left`;
}
function announce() {
  const p = W.plan[W.i];
  if (p.kind === 'work') { beep(1046, 260, 0.22); buzz([120, 60, 120]); say(`${MOVES[p.move].name}. ${p.sec} seconds.`); }
  else if (p.kind === 'rest') { beep(523, 220); buzz(200); say(`Rest. Next, ${MOVES[p.move].name}.`); }
  else say('Get ready. Arm circles first.');
}
function go(i) {
  W.i = Math.max(0, Math.min(W.plan.length - 1, i));
  W.left = W.plan[W.i].sec; paint(); announce();
}
function finish() {
  clearInterval(W.timer); W.timer = null; W.running = false;
  W.stage = 'done'; keepAwake(false);
  beep(784, 160); setTimeout(() => beep(988, 160), 180); setTimeout(() => beep(1318, 320), 360);
  buzz([100, 50, 100, 50, 300]); say('Workout complete. Well done.');
  paint();
}
function loop() {
  if (!W || !W.running) return;
  const now = performance.now(), dt = (now - W.last) / 1000; W.last = now;
  const p = W.plan[W.i];
  const before = Math.ceil(W.left);
  W.left -= dt;
  if (p.kind === 'work') W.workSec += dt;
  const after = Math.ceil(W.left);
  if (after !== before && after <= 3 && after >= 1) { beep(660, 90, 0.14); if (p.kind === 'work' && after === 3) say('3, 2, 1'); }
  if (W.left <= 0) { if (W.i >= W.plan.length - 1) return finish(); go(W.i + 1); return; }
  tickUi();
}

actions.woOpen = () => {
  if (W && W.timer) clearInterval(W.timer);
  const s = settings();
  W = { stage: 'intro', level: s.woLevel || 'standard', voice: !!s.woVoice, i: 0, left: 0, running: false, workSec: 0 };
  history.pushState({ workout: 1 }, '');
  paint();
};
actions.woLevel = async d => { W.level = d.v; await saveSettings({ woLevel: d.v }); paint(); };
actions.woVoice = async (d, el) => { W.voice = el.checked; await saveSettings({ woVoice: el.checked }); if (el.checked) say('Voice is on.'); };
actions.woVoiceBtn = async () => { W.voice = !W.voice; await saveSettings({ woVoice: W.voice }); paint(); if (W.voice) say('Voice on.'); };
actions.woStart = () => {
  beep(1, 1, 0.0001); // unlock audio on this tap
  W.plan = buildPlan(W.level); W.stage = 'play'; W.running = true; W.workSec = 0; W.last = performance.now();
  keepAwake(true);
  W.timer = setInterval(loop, 100);
  go(0);
};
actions.woToggle = () => {
  W.running = !W.running; W.last = performance.now();
  if (W.running) keepAwake(true); else if ('speechSynthesis' in window) speechSynthesis.cancel();
  paint();
};
actions.woNext = () => { if (W.i >= W.plan.length - 1) return finish(); go(W.i + 1); };
actions.woPrev = () => { const p = W.plan[W.i]; go(p.sec - W.left > 3 ? W.i : W.i - 1); };
actions.woSave = async (d, el) => {
  const reps = Math.max(0, Math.min(1000, Math.round(Number(el.closest('form').elements.reps.value) || 0)));
  const w = { id: db.uid(), date: todayKey(), at: new Date().toISOString(), type: 'circuit', minutes: Math.max(1, Math.round(W.workSec / 60) || 1), reps, intensity: W.level === 'gentle' ? 'moderate' : 'hard', steps: 0, distance: 0 };
  // count the whole session (rest included) as exercise time, like a class would
  w.minutes = Math.max(w.minutes, Math.round(total(W.plan) / 60));
  await db.put('workouts', w);
  closePlayer(); window.__istSkipPop = true; history.back(); rerender();
  const ds = L.exerciseDayStreak();
  toast(`Morning 10 saved: ${w.minutes} min${reps ? ` · ${reps} push-ups` : ''}.${ds.cur > 1 ? ` Streak: ${ds.cur.toLocaleString()} days 🔥` : ''}`, { undo: async () => { await db.del('workouts', w.id); rerender(); } });
};
function closePlayer() {
  if (!W) return;
  if (W.timer) clearInterval(W.timer);
  W = null; frozen = false; keepAwake(false);
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const r = root(); r.classList.remove('open'); r.innerHTML = ''; document.body.classList.remove('wo-open');
}
actions.woClose = () => { history.back(); };
// Android back button / woClose: returns true if it handled the back press
actions.workoutPop = () => {
  if (!W) return false;
  if (W.stage === 'play' && W.i > 1 && !confirm('End this workout? Your progress will not be saved.')) { history.pushState({ workout: 1 }, ''); return true; }
  closePlayer(); return true;
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && W && W.running) keepAwake(true); });
// start the figure animation whenever a page with live figures is rendered
const mainEl = document.getElementById('main');
if (mainEl) new MutationObserver(() => { if (mainEl.querySelector('svg.fig.live')) startFigures(); }).observe(mainEl, { childList: true });
