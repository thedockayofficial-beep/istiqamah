// Shared app state, the action registry and the view registry.
import * as db from './db.js';

export const app = {
  tab: 'today',
  sub: null,          // sub-page inside "More"
  healthSeg: 'meds',  // 'meds' | 'bp'
  libSeg: 'books',    // 'books' | 'notes'
  search: '',
  quranMode: 'tilawah'
};

export const actions = {};
export const views = {};

let renderImpl = () => {};
export function setRender(f) { renderImpl = f; }
export function rerender() { renderImpl(); }

export const settings = () => db.get('settings', 'settings');
export async function saveSettings(patch) {
  const s = { ...settings(), ...patch };
  await db.put('settings', s);
  return s;
}

// Read a <form>'s fields into an object (checkboxes → booleans, multi-checkbox groups → arrays).
export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      if ('group' in el.dataset) { (out[el.name] ||= []); if (el.checked) out[el.name].push(el.value); }
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}
