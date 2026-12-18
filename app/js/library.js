// Effect names, parameters and value texts (data/library.json).
let db = null;
export const setLibrary = (d) => { db = d; };
export const getLibrary = () => db;
export async function loadLibrary() {
  const r = await fetch('data/library.json');
  if (!r.ok) throw new Error('effect library not loaded');
  setLibrary(await r.json());
}
/** Descriptions and pictures for the effect picker (data/effect_info.json, by effect name). Optional: the app works without it. */
let info = {};
export async function loadEffectInfo() {
  try { const r = await fetch('data/effect_info.json'); if (r.ok) info = await r.json(); } catch { /* no descriptions */ }
}
export const effectInfo = (name) => info[name] ?? null;
export const categoryName = (i) => db.categories[i] ?? '?';

export const categories = () => db.categories;
let all = null;
export const allEffects = () => (all ??= Object.entries(db.algs).filter(([, a]) => db.categories[a.c]).map(([c, a]) => ({ code: +c, name: a.n, group: a.g ?? '', category: a.c, sig: a.sig ?? 0 })).sort((x, y) => x.name.localeCompare(y.name, 'en', { numeric: true })));

/** With Sync on, a time or a rate holds a note length instead. 4, 5, 7, 8 are confirmed by the editor data, the others by the order in the manual. */
export const NOTES = ['1/1', '1/2', '1/2D', '1/2T', '1/4', '1/4D', '1/4T', '1/8', '1/8D', '1/8T', '1/16'];
export const NOTE_DEFAULT = 4;
const TIMED = /^time( [lr\d])?$|rate$|speed$/i;
export const synced = (p, values) => p.syncBy !== undefined && values[p.syncBy] >= 0.5;
/** The parameter as it must be read with these values. */
export const asRead = (p, values) => (synced(p, values) ? { ...p, min: 0, max: NOTES.length - 1, step: 1, def: NOTE_DEFAULT, options: NOTES, unit: '', off: undefined, lim: undefined } : p);

/** sig: 0 mono, 1 mono in / stereo out, 2 stereo in / out. */
export function effect(code) {
  const a = db?.algs[String(code >>> 0)];
  if (!a) return null;
  const syncs = a.p.filter((p) => p.sync), timed = a.p.filter((p) => TIMED.test(p.n));
  const by = (p) => syncs[timed.indexOf(p)]?.i;
  return { name: a.n, group: a.g ?? '', sig: a.sig ?? 0, params: a.p.map((p) => ({ id: p.i, name: p.n, min: p.min, max: p.max, step: p.s,
    def: p.d, options: p.o, unit: p.u ?? '', off: p.off, lim: p.lim, sync: p.sync, syncBy: by(p) })) };
}

export function valueText(p, v) {
  if (!Number.isFinite(v)) return '–';
  if (p.options) return p.options[Math.round(v - p.min)] ?? String(v);
  if (p.off && (p.max === 20001 ? v >= p.max : v <= p.min)) return 'Off'; // a high cut is off at the top, a low cut at the bottom
  if (p.lim && v >= p.max) return 'Limit';
  const step = String(p.step), d = step.includes('.') ? step.split('.')[1].length : 0;
  return `${v.toFixed(d)}${p.unit === ':1' ? ':1' : p.unit ? ` ${p.unit}` : ''}`;
}
