// The pedal in words: patches, effects and settings as plain data for an agent, and the way back from words to positions and codes.
// Pure functions: no DOM, no MIDI.
import { decodePatch, analyseRouting, describeRouting, checkPatch, posName, fsName, isSlotFunction, midiText, IN_SOURCES, OUT_TARGETS, IN_CH, SIDE_CHAIN } from '../stage.js';
import { effect, effectInfo, allEffects, categories, categoryName, valueText, asRead } from '../library.js';
import { settingsFor } from '../settings.js';
import { decodeEq, canWrite } from '../globals.js';
import { rawValue, valueName } from '../settings-view.js';

const low = (s) => String(s).trim().toLowerCase(), round = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
export const splitName = (k) => (k === null ? null : k === 6 ? 'after A6' : `before ${posName(k)}`);

/** "A01-1" -> number of the place. */
export function placeOf(text, profile) {
  const m = /^\s*A?0*(\d{1,2})\s*-\s*(\d)\s*$/i.exec(text), first = profile.firstBank ?? 1;
  const bank = m && +m[1] - first, k = m && +m[2] - 1;
  if (!m || bank < 0 || bank >= profile.banks || k < 0 || k >= profile.perBank) throw new Error(`"${text}" is not a place. Places go from ${profile.label(0)} to ${profile.label(profile.patches - 1)}`);
  return bank * profile.perBank + k;
}
/** ["A01-1", "A02-1..A03-5"] -> [numbers], in the order given, each once. */
export function placesOf(list, profile) {
  const out = new Set();
  for (const x of list) {
    const [a, b, more] = x.split(/\.\.+|…| to /);
    if (more !== undefined) throw new Error(`"${x}" is not a range`);
    const from = placeOf(a, profile), to = b === undefined ? from : placeOf(b, profile);
    if (to < from) throw new Error(`"${x}": the range goes backwards`);
    for (let i = from; i <= to; i++) out.add(i);
  }
  return [...out];
}
export function blockOf(text) {
  const m = /^\s*([AB])\s*([1-6])\s*$/i.exec(text);
  if (!m) throw new Error(`"${text}" is not a block. Blocks go from A1 to A6 and B1 to B6`);
  return (m[1].toUpperCase() === 'B' ? 6 : 0) + +m[2] - 1;
}
/** Library entry {code, name, category} by name. now = category in that place at the moment: decides when a name exists twice. */
export function findEffect(name, category = null, now = null) {
  const all = allEffects(), cat = category === null ? null : categories().findIndex((c) => low(c) === low(category));
  if (cat === -1) throw new Error(`there is no category "${category}". Categories: ${categories().join(', ')}`);
  let hits = all.filter((e) => low(e.name) === low(name) && (cat === null || e.category === cat));
  if (hits.length > 1 && now !== null) { const same = hits.filter((e) => e.category === now); if (same.length) hits = same; }
  if (hits.length === 1) return hits[0];
  if (hits.length) throw new Error(`"${name}" exists in ${hits.map((e) => categoryName(e.category)).join(' and ')}: say the category`);
  const near = all.filter((e) => low(e.name).includes(low(name)) || low(name).split(/\s+/).some((w) => w.length > 2 && low(e.name).includes(w))).slice(0, 8);
  throw new Error(`there is no effect "${name}"${cat === null ? '' : ` in ${categoryName(cat)}`}.${near.length ? ` Similar: ${near.map((e) => `${e.name} (${categoryName(e.category)})`).join(', ')}.` : ''} Use search_effects`);
}
export function findParam(code, name) {
  const list = effect(code)?.params ?? [], p = list.find((q) => low(q.name) === low(name));
  if (!p) throw new Error(`${effect(code)?.name ?? 'this effect'} has no parameter "${name}". It has: ${list.map((q) => q.name).join(', ') || 'none that the app knows'}`);
  return p;
}
const optionsOf = (p) => (p.name === 'Side Chain' ? SIDE_CHAIN : p.options);
/** A value from words or a number, inside the range of the parameter and on its steps. p = asRead(…). */
export function valueOf(p, v) {
  const options = optionsOf(p), range = options ? options.join(', ') : `${p.min} to ${p.max}${p.unit ? ` ${p.unit}` : ''}`;
  if (options && typeof v === 'boolean') v = v ? 'On' : 'Off';
  if (options && typeof v === 'string') { const k = options.findIndex((x) => low(x) === low(v)); if (k >= 0) return p.min + k; }
  const x = typeof v === 'string' && /^\s*[-+]?\d+(\.\d+)?\s*$/.test(v) ? +v : v;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < p.min - 1e-6 || x > p.max + 1e-6) throw new Error(`${p.name}: "${v}" is not possible. Possible: ${range}`);
  const step = p.step || 1, y = Math.min(p.max, Math.max(p.min, p.min + Math.round((x - p.min) / step) * step));
  return +y.toFixed(5);
}
const shown = (p, v) => { const o = optionsOf(p); return o ? o[Math.round(v - p.min)] ?? String(v) : valueText(p, v); };
export const rangeText = (p) => { const o = optionsOf(p); return o ? o : { min: p.min, max: p.max, step: p.step, ...(p.unit ? { unit: p.unit } : {}) }; };

/** Name of the effect in a block, or of the user's file behind "User IR 3", "NAM Slot 3", "Sound Clone 3". */
export function blockTitle(b, lists = {}) {
  const name = effect(b.code)?.name ?? `Unknown (${b.code.toString(16)})`, m = /^(User IR|NAM Slot|Sound Clone)\s*(\d+)$/i.exec(name);
  const file = m && lists[{ u: 'ir', n: 'nam', s: 'clone' }[m[1][0].toLowerCase()]]?.[m[2] - 1];
  return file ? `${name}: ${file}` : name;
}
const jobTarget = (p, pos, param) => (pos === 12 ? 'Patch volume' : pos === 13 ? 'Patch tempo' : pos > 11 || p.blocks[pos].empty ? 'Nothing' : `${posName(pos)} ${effect(p.blocks[pos].code)?.params.find((q) => q.id === param)?.name ?? `parameter ${param + 1}`}`);
const ioText = (io) => ({ [io.out ? 'to' : 'from']: io.name, ...((io.out ? [2, 3].includes(io.source) : io.source > 4) ? {} : io.out ? { level: round(io.a), pan: round(io.b) } : { channel: IN_CH[io.a] ?? io.a, level: round(io.b) }) });
export const SPLIT_LEVELS = { 1: ['Level A', 'Level B'], 2: ['Level A', 'Balance A', 'Level B', 'Balance B'] }, MIX_LEVELS = ['Level A', 'Pan A', 'Level B', 'Pan B', 'Polarity B reversed', 'Master', 'Mono sum'];

/** A patch as plain data. only = one scene index, or null for all: a value that is the same in every scene is written once. */
export function describePatch(raw, { lists = {}, only = null } = {}) {
  const p = decodePatch(raw), r = p.routing, N = p.scenes.length, want = only === null ? Array.from({ length: N }, (_v, n) => n) : [only];
  const per = (list) => (want.every((n) => list[n] === list[want[0]]) ? list[want[0]] : Object.fromEntries(want.map((n) => [`scene ${n + 1}`, list[n]])));
  const chain = p.blocks.filter((b) => !b.empty).map((b) => ({ block: posName(b.pos), effect: blockTitle(b, lists), category: categoryName(b.category), on: per(b.on),
    params: Object.fromEntries((effect(b.code)?.params ?? []).map((q) => [q.name, per(b.values.map((v) => shown(asRead(q, v), v[q.id])))])) }));
  const problems = new Map(); for (const n of want) for (const c of checkPatch(p, n, effect)) if (c.level !== 'info') problems.set(c.text, [...(problems.get(c.text) ?? []), n + 1]);
  const mode = r.splitMode === 1 ? 2 : 1, named = (names, values) => Object.fromEntries(names.map((x, k) => [x, round(values[k])]));
  return { name: p.name, scenes: want.map((n) => ({ scene: n + 1, name: p.scenes[n].name, volume: p.scenes[n].volume, tempo: p.scenes[n].tempo })), chain, empty_blocks: p.blocks.filter((b) => b.empty).map((b) => posName(b.pos)).join(' '),
    routing: { type: analyseRouting(r).type, text: describeRouting(r), input_A: ioText(r.in[0]), input_B: ioText(r.in[1]), output_A: ioText(r.out[0]), output_B: ioText(r.out[1]),
      ...(r.split === null || r.serial ? {} : { split: { place: splitName(r.split), mode: mode === 2 ? 'II' : 'I', levels: named(SPLIT_LEVELS[mode], r.splitParams) } }), ...(r.mix === null ? {} : { mix: { place: splitName(r.mix), levels: named(MIX_LEVELS, r.mixParams) } }) },
    footswitches: p.footswitches.map((f, k) => ({ footswitch: k + 1, job: isSlotFunction(f.code) ? 'Blocks on / off' : fsName(f.code), ...(isSlotFunction(f.code) ? { blocks: f.positions.map(posName) } : {}), ...(f.midi.length ? { midi: f.midi.map(midiText) } : {}) })),
    ...(p.profile.quickKnobs ? { knobs: p.quick.map((q) => jobTarget(p, q.pos, q.param)) } : {}),
    expression: p.exp.map((e, k) => ({ pedal: k + 1, targets: e.targets.flatMap((t, j) => (t.pos > 13 ? [] : [{ target_no: j + 1, target: jobTarget(p, t.pos, t.param), heel: round(t.min), toe: round(t.max), auto_off: t.autoOff }])) })).filter((e) => e.targets.length),
    ...(p.patchMidi.length ? { midi_when_loaded: p.patchMidi.map(midiText) } : {}), to_check: [...problems].map(([text, scenes]) => (scenes.length === want.length ? text : `${text} (scene ${scenes.join(', ')})`)) };
}

/** Every difference between two patches in words. */
export function patchDiff(before, after, lists = {}) {
  const a = decodePatch(before), b = decodePatch(after), out = [], N = Math.min(a.scenes.length, b.scenes.length);
  if (a.name !== b.name) out.push(`Name: ${a.name} → ${b.name}`);
  const title = (x) => (x.empty ? 'empty' : blockTitle(x, lists)), all = (list, text) => { // the same change in several scenes: one line
    const by = new Map(); list.forEach((t, n) => { if (t) by.set(t, [...(by.get(t) ?? []), n + 1]); });
    for (const [t, sc] of by) out.push(`${sc.length === N ? 'All scenes' : `Scene ${sc.join(', ')}`}: ${text} ${t}`);
  };
  const scenes = (f) => Array.from({ length: N }, (_v, n) => f(n));
  all(scenes((n) => a.scenes[n].name !== b.scenes[n].name && `${a.scenes[n].name} → ${b.scenes[n].name}`), 'name');
  all(scenes((n) => a.scenes[n].volume !== b.scenes[n].volume && `${a.scenes[n].volume} → ${b.scenes[n].volume}`), 'volume');
  all(scenes((n) => a.scenes[n].tempo !== b.scenes[n].tempo && `${a.scenes[n].tempo} → ${b.scenes[n].tempo}`), 'tempo');
  for (let pos = 0; pos < 12; pos++) {
    const x = a.blocks[pos], y = b.blocks[pos], at = `${posName(pos)} ${title(y)}`;
    if (x.code !== y.code || x.category !== y.category) { out.push(`${posName(pos)}: ${title(x)} → ${title(y)}`); if (x.code !== y.code) continue; }
    if (y.empty) continue;
    all(scenes((n) => x.on[n] !== y.on[n] && (y.on[n] ? 'on' : 'off')), at);
    for (const q of effect(y.code)?.params ?? []) all(scenes((n) => Math.abs(x.values[n][q.id] - y.values[n][q.id]) > 1e-4 && `${shown(asRead(q, x.values[n]), x.values[n][q.id])} → ${shown(asRead(q, y.values[n]), y.values[n][q.id])}`), `${at}, ${q.name}`);
  }
  const A = describePatch(before, { only: 0 }), B = describePatch(after, { only: 0 }), flat = (v) => (typeof v === 'object' && v ? JSON.stringify(v).replace(/[{}"[\]]/g, '').replace(/,/g, ', ') || 'nothing' : String(v ?? 'none'));
  for (const k of Object.keys({ ...A.routing, ...B.routing })) if (k !== 'text' && flat(A.routing[k]) !== flat(B.routing[k])) out.push(`Routing, ${k.replace('_', ' ')}: ${flat(A.routing[k])} → ${flat(B.routing[k])}`);
  B.footswitches.forEach((f, k) => { const w = ({ footswitch, ...x }) => flat(x); if (w(f) !== w(A.footswitches[k])) out.push(`Footswitch ${k + 1}: ${w(A.footswitches[k])} → ${w(f)}`); });
  (B.knobs ?? []).forEach((t, k) => { if (t !== A.knobs[k]) out.push(`Quick knob ${k + 1}: ${A.knobs[k]} → ${t}`); });
  b.exp.forEach((_e, k) => { const w = (d) => flat(d.expression.find((e) => e.pedal === k + 1)?.targets ?? 'nothing'); if (w(A) !== w(B)) out.push(`EXP ${k + 1}: ${w(A)} → ${w(B)}`); });
  return out;
}

/** The effect library, searched. */
export function searchEffects({ query = '', category = null, details = false }) {
  if (!query.trim() && category === null) return { categories: categories().map((c, k) => ({ category: c, effects: allEffects().filter((e) => e.category === k).length })) };
  const cat = category === null ? null : categories().findIndex((c) => low(c) === low(category));
  if (cat === -1) throw new Error(`there is no category "${category}". Categories: ${categories().join(', ')}`);
  const words = low(query).split(/\s+/).filter(Boolean), score = (e) => { const i = effectInfo(e.name) ?? {}, name = low(e.name), rest = low(`${e.group} ${i.basedOn ?? ''} ${i.about ?? ''} ${i.tip ?? ''}`); return words.every((w) => name.includes(w)) ? 3 : words.every((w) => name.includes(w) || low(i.basedOn ?? '').includes(w)) ? 2 : words.every((w) => name.includes(w) || rest.includes(w)) ? 1 : 0; };
  const hits = allEffects().filter((e) => cat === null || e.category === cat).map((e) => [score(e), e]).filter(([x]) => x || !words.length).sort((x, y) => y[0] - x[0]).map(([, e]) => e), max = details ? 10 : 60;
  return { found: hits.length, effects: hits.slice(0, max).map((e) => { const i = effectInfo(e.name) ?? {}; return { name: e.name, category: categoryName(e.category), ...(i.basedOn ? { based_on: i.basedOn } : {}), ...(details ? { about: i.about, tip: i.tip, params: effect(e.code).params.map((p) => ({ name: p.name, default: shown(p, p.def), range: rangeText(p) })) } : {}) }; }), ...(hits.length > max ? { more: `${hits.length - max} more: search for something narrower` } : {}) };
}

/** Global settings with an id: "group / name". */
export function settingRows(profile) { return settingsFor(profile).flatMap((g) => g.rows.map((row) => ({ id: `${g.title} / ${row.name}`, row }))); }
const EQ_ROWS = ['eq', 'eqout', 'eqvol'];
export const mayWrite = (row, profile) => EQ_ROWS.includes(row.at) ? !(profile.id === 'stomp' && row.at === 'eqout') : Boolean(row.page && canWrite(row.page, row.at, profile.id));
export function describeSettings(pages, profile, search = '') {
  const q = low(search), rows = settingRows(profile).filter(({ id }) => low(id).includes(q)).map(({ id, row }) => { const v = rawValue(row, pages); return { id, value: v === null ? 'only on the pedal' : valueName(row, v), about: row.about, ...(v === null ? {} : mayWrite(row, profile) ? { possible: settingChoices(row) } : { note: 'read only here' }) }; });
  const eq = decodeEq(pages?.[3]);
  return { settings: rows, ...(eq && (!q || 'global eq bands'.includes(q)) ? { eq_bands: eq.bands.map((x) => ({ band: x.name, on: x.on, freq: round(x.freq), q: round(x.q), ...(x.gain === null ? {} : { gain: round(x.gain) }) })) } : {}) };
}
function settingChoices(row) {
  if (row.options) return row.options.map((x) => x[1]);
  if (row.kind === 'channel') return 'Omni, or Channel 1 to Channel 16';
  if (row.kind === 'fs') return 'A footswitch job, e.g. Tap tempo, Scene 1, Bank +, Tuner, EXP 1 / 2';
  if (!row.range) return 'nothing here: only on the pedal';
  return row.kind === 'db' ? `Mute, or ${row.range[0]} to ${row.range[1]} dB` : `${row.range[0]} to ${row.range[1]}`;
}
/** The raw value of a setting from words; the pedal's own limits are checked again when it is sent (globals.js). */
export function settingValueOf(row, v) {
  const text = low(v), num = typeof v === 'number' ? v : /^[-+]?\d+$/.test(text.replace(/ ?db$/, '')) ? +text.replace(/ ?db$/, '') : null, no = () => { const c = settingChoices(row); throw new Error(`${row.name}: "${v}" is not possible. Possible: ${Array.isArray(c) ? c.join(', ') : c}`); };
  if (row.options) { const w = typeof v === 'boolean' ? (v ? 'on' : 'off') : text, x = row.options.find((y) => low(y[1]) === w); return x ? x[0] : no(); }
  if (row.kind === 'channel') { if (text === 'omni') return 16; const c = num ?? +(/^channel (\d+)$/.exec(text)?.[1] ?? NaN); return c >= 1 && c <= 16 ? c - 1 : no(); }
  if (row.kind === 'fs') { for (let c = 0; c <= 50; c++) if (low(fsName(c)) === text && !isSlotFunction(c)) return c; return no(); }
  if (row.kind === 'db' && text === 'mute') return -61;
  return row.range && Number.isInteger(num) && num >= row.range[0] && num <= row.range[1] ? num : no();
}
export { IN_SOURCES, OUT_TARGETS, IN_CH };
