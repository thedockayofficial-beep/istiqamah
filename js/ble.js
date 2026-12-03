// Bluetooth blood-pressure monitor import (beta). Uses Chrome's Web Bluetooth and the standard
// Bluetooth "Blood Pressure" service (0x1810), which Omron, A&D, Beurer and many other connected
// monitors use. Readings the monitor sends are shown first; nothing is saved until the user ticks and saves.
import * as db from './db.js';
import { actions, rerender } from './state.js';
import { openSheet, setSheetBody, closeSheet, toast, esc } from './components.js';
import { ICON } from './icons.js';
import { keyOf, fmtTime } from './prayer.js';
import { fmt } from './components.js';

export const bleSupported = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);

// IEEE-11073 16-bit SFLOAT
function sfloat(dv, o) {
  const raw = dv.getUint16(o, true);
  let m = raw & 0x0fff, e = raw >> 12;
  if (m === 0x07ff || m === 0x0800 || m === 0x07fe || m === 0x0802 || m === 0x0801) return NaN;
  if (m >= 0x0800) m -= 0x1000;
  if (e >= 0x8) e -= 0x10;
  return m * Math.pow(10, e);
}
// Blood Pressure Measurement characteristic (0x2A35)
export function parseMeasurement(dv) {
  const flags = dv.getUint8(0), kpa = flags & 1;
  const k = v => kpa ? v * 7.50062 : v;
  let sys = k(sfloat(dv, 1)), dia = k(sfloat(dv, 3)), o = 7, at = null, pulse = null;
  if (flags & 2) {
    const y = dv.getUint16(o, true), mo = dv.getUint8(o + 2), d = dv.getUint8(o + 3), h = dv.getUint8(o + 4), mi = dv.getUint8(o + 5), s = dv.getUint8(o + 6);
    if (y > 2000 && mo >= 1 && d >= 1) at = new Date(y, mo - 1, d, h, mi, s);
    o += 7;
  }
  if (flags & 4) { const p = sfloat(dv, o); if (p > 0) pulse = Math.round(p); o += 2; }
  return { sys: Math.round(sys), dia: Math.round(dia), pulse, at };
}

let found = [], device = null;
const valid = r => r.sys >= 60 && r.sys <= 260 && r.dia >= 30 && r.dia <= 160 && r.sys > r.dia;
const dupe = r => db.all('bp').some(x => x.source === 'bluetooth' && x.avg.sys === r.sys && x.avg.dia === r.dia && r.at && Math.abs(new Date(x.at) - r.at) < 120000);

function body(state, msg = '') {
  return `
    ${state === 'intro' ? `<ol class="small steps">
      <li>Put the monitor in <b>pairing / transfer mode</b> (on many Omron monitors: hold the Bluetooth button until “P” or the Bluetooth symbol blinks; check its manual).</li>
      <li>Tap <b>Connect</b> and choose the monitor in Chrome's list. Allow Bluetooth and Nearby devices if Android asks.</li>
      <li>The monitor sends its saved readings. Tick the ones to keep and tap Save.</li></ol>
      <p class="small muted">Beta: works with monitors that use the standard Bluetooth blood-pressure service. Some models only talk to their own app; if nothing arrives, keep typing the readings in by hand.</p>
      <button class="btn primary block" data-a="bleConnect">${ICON.heart}<span>Connect</span></button>` : ''}
    ${state === 'listening' ? `<p class="small"><b>Connected.</b> Waiting for readings… ${msg}</p>` : ''}
    ${state === 'error' ? `<div class="alert amber"><b>Could not read the monitor.</b><p>${esc(msg)}</p></div><button class="btn block" data-a="bleConnect">Try again</button>` : ''}
    ${found.length ? `<form class="form" onsubmit="return false">
      ${found.map((r, i) => `<label class="row static"><input type="checkbox" name="pick" data-group value="${i}" ${r.dupe || !r.ok ? '' : 'checked'} ${r.ok ? '' : 'disabled'}>
        <div class="row-main"><b>${r.sys}/${r.dia}</b>${r.pulse ? ` <span class="muted">♥ ${r.pulse}</span>` : ''}
        <small>${r.at ? fmt.rel(keyOf(r.at)) + ' ' + fmtTime(r.at) : 'no time from monitor (saved as now)'}${r.dupe ? ' · already saved' : ''}${r.ok ? '' : ' · out of range, skipped'}</small></div></label>`).join('')}
      <button class="btn primary block" data-a="bleSave">Save selected readings</button></form>` : ''}`;
}

actions.bleOpen = () => {
  found = [];
  openSheet('Bluetooth BP monitor', body('intro'), { onClose: () => { try { device && device.gatt.connected && device.gatt.disconnect(); } catch (e) { /* ignore */ } device = null; } });
};
actions.bleConnect = async () => {
  try {
    device = await navigator.bluetooth.requestDevice({ filters: [{ services: ['blood_pressure'] }], optionalServices: ['device_information'] });
    setSheetBody(body('listening', 'Starting…'));
    const server = await device.gatt.connect();
    const ch = await (await server.getPrimaryService('blood_pressure')).getCharacteristic('blood_pressure_measurement');
    ch.addEventListener('characteristicvaluechanged', e => {
      const r = parseMeasurement(e.target.value);
      r.ok = valid(r); r.dupe = r.ok && dupe(r);
      if (!found.some(x => x.sys === r.sys && x.dia === r.dia && String(x.at) === String(r.at))) found.push(r);
      setSheetBody(body('listening', `${found.length} received.`));
    });
    await ch.startNotifications();
    setSheetBody(body('listening', 'If nothing arrives within a minute, take a new reading on the monitor.'));
  } catch (e) {
    if (e.name === 'NotFoundError') return; // user closed the device chooser
    setSheetBody(body('error', e.message || String(e)));
  }
};
actions.bleSave = async (d, el) => {
  const picks = [...el.closest('form').querySelectorAll('input[name=pick]:checked')].map(x => found[Number(x.value)]);
  if (!picks.length) return toast('Tick at least one reading.');
  for (const r of picks) {
    const at = r.at || new Date();
    const reading = { sys: r.sys, dia: r.dia, pulse: r.pulse };
    await db.put('bp', { id: db.uid(), at: at.toISOString(), date: keyOf(at), r1: reading, r2: null, avg: { ...reading }, arm: 'left', position: 'sitting', period: at.getHours() < 12 ? 'morning' : 'evening', symptoms: [], note: 'From Bluetooth monitor', source: 'bluetooth' });
  }
  try { device && device.gatt.connected && device.gatt.disconnect(); } catch (e) { /* ignore */ }
  closeSheet(); rerender(); toast(`${picks.length} reading${picks.length === 1 ? '' : 's'} saved.`);
};
