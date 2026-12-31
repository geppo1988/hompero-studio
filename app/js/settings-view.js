// The Settings screen: one group at a time. Every setting is a card with its control, its explanation and the meaning of every value.
import { SETTINGS, FS_HELP } from './settings.js';
import { fsName } from './stage.js';
import { decodeEq, canWrite, EQ_LIMITS } from './globals.js';
import { h, svg } from './dom.js';
import { knob, toggle, keys, select } from './controls.js';

const open = new Set();
let band = 0;
const FS_CODES = [[41], [15, 16], [38, 39], [27, 28, 29, 30, 31], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [13], [18], [17, 49], [42, 43, 47], [44, 45], [48, 50]], FS_GROUP = (c) => FS_CODES.findIndex((l) => l.includes(c));
const dbText = (v) => (v <= -61 ? 'Mute' : `${v > 0 ? '+' : ''}${v} dB`), idOf = (s) => `${s.page ?? 'x'}-${s.name}`;

/** Raw value of a setting or null (not readable / not read). */
export function rawValue(s, pages, extra = {}) {
  if (!s.page) return extra[idOf(s)] ?? null;
  const b = pages?.[s.page];
  if (!b) return null;
  if (s.at === 'eq') return decodeEq(b)?.on ? 1 : 0;
  if (s.at === 'eqout') return decodeEq(b)?.output ?? null;
  if (s.at === 'eqvol') { const x = decodeEq(b)?.volume; return x == null ? null : Math.round(x); }
  if (s.at >= b.length) return null;
  return s.kind === 'bpm' ? b[s.at] | (b[s.at + 1] << 8) : s.kind === 'db' ? (b[s.at] << 24) >> 24 : b[s.at];
}
export function store(s, v, { pages, extra }) {
  const b = pages?.[s.page];
  if (!s.page) extra[idOf(s)] = v;
  else if (s.at === 'eq') eqPut(b, 0, v);
  else if (s.at === 'eqout') eqPut(b, 36, v);
  else if (s.at === 'eqvol') eqPut(b, 31, v);
  else { b[s.at] = v & 255; if (s.kind === 'bpm') b[s.at + 1] = v >> 8; }
}
export { text as valueName, warning as settingWarning };
function text(s, v) {
  if (s.kind === 'db') return dbText(v);
  if (s.kind === 'bpm') return `${v} BPM`;
  if (s.kind === 'channel') return v === 16 ? 'Omni' : v < 16 ? `Channel ${v + 1}` : 'Unknown value';
  if (s.kind === 'fs') return fsName(v);
  if (s.options) return s.options.find((o) => o[0] === v)?.[1] ?? 'Unknown value';
  return String(v);
}

/** One sentence when the value does not fit an FRFR speaker or headphones, else null. */
function warning(s, v) {
  if (v === null) return null;
  if (s.name.startsWith('NO CAB') && v) return 'With an FRFR speaker or headphones this makes the sound harsh. Set it to Off.';
  if (s.page === 1 && s.name.endsWith('SOURCE') && v) return 'You may not hear your guitar with effects here. The usual value is Normal.';
  if (s.name === 'BYPASS MODE' && v === 0) return 'The phones and the XLR outputs are silent while the pedal is bypassed.';
  return null;
}
export const settingWarnings = (pages, list = SETTINGS) => list.map((g) => g.rows.filter((s) => warning(s, rawValue(s, pages))).length);

/** What the current value means, in one line. */
function meaning(s, v) {
  if (v === null) return null;
  if (s.options) return s.options.find((o) => o[0] === v)?.[2] ?? null;
  if (s.kind === 'channel') return v === 16 ? 'Listens to all channels.' : 'Listens only to this channel.';
  if (s.kind === 'fs') return FS_HELP[FS_GROUP(v)]?.[1] ?? null;
  return null;
}
/** Every value with its meaning. In the demo a click chooses it. */
function allValues(s, v, put) {
  const line = (now, name, mean, factory, value) => h('li', {}, h('button', { type: 'button', class: `opt${now ? ' now' : ''}`, 'aria-pressed': String(now), disabled: value === undefined, onclick: () => put(value) }, h('i', { class: 'led' }), h('b', {}, name), factory && h('small', {}, 'Factory'), h('span', {}, mean)));
  if (s.options) return s.options.map(([k, name, mean]) => line(k === v, name, mean, k === s.def, k));
  if (s.kind === 'channel') return [line(v === 16, 'Omni', 'Listens to all channels. The easiest choice with one controller.', true, 16), line(v !== null && v < 16, 'Channel 1 to 16', 'Listens only to this channel. Use it when several devices share the cable.', false, v !== null && v < 16 ? v : 0)];
  if (s.kind === 'fs') return FS_HELP.map(([name, mean], n) => line(n === FS_GROUP(v), name, mean, n === FS_GROUP(s.def), n === FS_GROUP(v) ? v : FS_CODES[n][0]));
  return null;
}

function control(s, v, put, lock) {
  const o = { ...lock, id: idOf(s), label: s.name };
  if (s.kind === 'action' || !(s.options || s.range || s.kind)) return h('span', { class: 'on-pedal' }, s.kind ? 'On the pedal' : 'See the pedal');
  if (v === null && (lock.locked || lock.real)) return h('span', { class: 'on-pedal' }, s.page ? 'Not read' : 'See the pedal');
  const now = v ?? s.def ?? s.options?.[0][0] ?? s.range?.[0] ?? 0;
  if (s.kind === 'switch') return toggle({ ...o, label: '', value: now, onInput: put });
  if (s.options) return s.options.length > 5 || s.options.reduce((n, x) => n + x[1].length, 0) > 46 ? select({ ...o, value: now, groups: [['', s.options.map(([k, t]) => [k, t])]], onInput: (x) => put(+x) }) : keys({ ...o, value: now, items: s.options.map(([k, t]) => [k, t]), onInput: put });
  if (s.kind === 'channel') return select({ ...o, value: now, groups: [['', [[16, 'Omni'], ...Array.from({ length: 16 }, (_, i) => [i, `Channel ${i + 1}`])]]], onInput: (x) => put(+x) });
  if (s.kind === 'fs') return select({ ...o, value: now, groups: FS_HELP.map(([name], n) => [name, FS_CODES[n].map((c) => [c, fsName(c)])]), onInput: (x) => put(+x) });
  return knob({ ...o, label: '', min: s.kind === 'db' ? -61 : s.range[0], max: s.range[1], def: s.def, value: now, text: (x) => (s.kind === 'bpm' ? String(x) : text(s, x)), onInput: (x) => put(x, true), onEnd: () => put(null) });
}

function card(s, ctx, again) {
  let held = null; // knob value while it turns: the pedal gets it once, at the end
  const v = rawValue(s, ctx.pages, ctx.extra), warn = warning(s, v), id = idOf(s), isOpen = open.has(id), idle = s.when && ctx.pages && ctx.pages[s.page]?.[s.when.at] !== s.when.is;
  const main = ['eq', 'eqout', 'eqvol'].includes(s.at) && ctx.eqGlobal; // Global EQ switch, outputs and volume: their own commands
  const shut = ctx.locked || (ctx.write && !main && !canWrite(s.page, s.at, ctx.dev)), shows = ctx.write && shut && s.page;
  const put = (x, moving) => { if (shut) { ctx.onLocked(); return; } if (main) { if (moving) { held = x; return; } const y = x ?? held; held = null; if (y !== null && y !== v) ctx.eqGlobal(s.at, y); return; } if (ctx.write) { if (moving) { held = x; return; } const y = x ?? held; held = null; if (y !== null && y !== v) ctx.write(s, y); return; } if (x !== null) store(s, x, ctx); if (!moving) again(); };
  const list = allValues(s, v, put), mean = meaning(s, v);
  return h('li', { class: `card${isOpen ? ' open' : ''}${idle ? ' idle' : ''}${['bpm', 'db', 'number'].includes(s.kind) ? ' turn' : ''}` },
    h('div', { class: 'card-text' }, h('h3', {}, s.name), h('p', {}, s.about)), h('div', { class: 'card-ctl' }, control(s, v, put, { locked: shut, onLocked: ctx.onLocked, real: ctx.real })),
    (mean || warn) && h('p', { class: `now-line${warn ? ' warn' : ''}` }, warn && h('span', { class: 'mark', 'aria-hidden': 'true' }, '!'), h('span', {}, h('b', {}, text(s, v)), ` ${mean ?? ''} ${warn ?? ''}`)),
    isOpen && h('ul', { class: 'opts' }, list),
    s.tip && h('p', { class: 'tip' }, s.tip),
    idle && h('p', { class: 'small' }, s.when.at === 15 ? 'Used only while GLOBAL TEMPO is on.' : `Used only when EXP/CTRL ${s.when.at + 1} is set to ${s.when.is === 1 ? 'Single FS' : 'Dual FS'}.`),
    shows && v !== null && h('p', { class: 'small' }, 'The app only shows this one. Change it on the pedal.'),
    v !== null && s.page && !s.sure && (ctx.locked || ctx.real) && h('p', { class: 'small' }, `Not confirmed on ${ctx.device ?? 'a Stage'} yet. Compare this value with the pedal.`),
    list && h('button', { type: 'button', class: 'link', 'aria-expanded': String(isOpen), 'data-ctl': `more-${id}`, onclick: () => { open[isOpen ? 'delete' : 'add'](id); again(); } }, isOpen ? 'Hide the values' : 'What each value does'));
}

// ---- Global EQ (standard biquad filters: close to the pedal, not measured)
const EQ_AT = [0, 3, 7, 11, 15, 19, 23, 27]; // first float of each band: on, freq, Q, gain
export const eqPut = (b, i, v) => new DataView(b.buffer, b.byteOffset, b.byteLength).setFloat32(4 * i, v, true);
function gainAt(f, b) {
  const fs = 48000, w0 = (2 * Math.PI * Math.min(b.freq, 20000)) / fs, c = Math.cos(w0), al = Math.sin(w0) / (2 * b.q), A = 10 ** ((b.gain ?? 0) / 40), q = 2 * Math.sqrt(A) * al;
  const k = { 'Low cut': [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al], 'High cut': [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al],
    'Low shelf': [A * (A + 1 - (A - 1) * c + q), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - q), A + 1 + (A - 1) * c + q, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - q],
    'High shelf': [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q] }[b.name]
    ?? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
  const w = (2 * Math.PI * f) / fs, mag = (p, r, s) => { const re = p + r * Math.cos(w) + s * Math.cos(2 * w), im = r * Math.sin(w) + s * Math.sin(2 * w); return re * re + im * im; };
  return 10 * Math.log10(mag(k[0], k[1], k[2]) / mag(k[3], k[4], k[5]));
}
const hz = (f) => (f >= 1000 ? `${+(f / 1000).toFixed(f < 10000 ? 2 : 1)} kHz` : `${Math.round(f)} Hz`);
const BAND_HELP = { 'Low cut': 'Removes everything below this frequency: rumble and boom.', 'Low shelf': 'Raises or lowers all the lows.', 'High shelf': 'Raises or lowers all the highs.', 'High cut': 'Removes everything above this frequency: fizz.' };
const W = 760, H = 190, X = (f) => (Math.log10(f / 20) / 3) * W, Y = (d) => H / 2 - (d / 20) * (H / 2 - 8);
const curve = (eq) => Array.from({ length: 153 }, (_, i) => { const f = 20 * 10 ** (i / 50.67); return `${X(f).toFixed(1)},${Math.max(2, Math.min(H - 2, Y(eq.bands.reduce((n, x) => n + (x.on ? gainAt(f, x) : 0), 0)))).toFixed(1)}`; }).join(' ');

function eqPanel(ctx, again) {
  const b = ctx.pages[3], eq = decodeEq(b);
  if (!eq) return null;
  const line = svg('polyline', { points: curve(eq), class: 'eq-line' }), area = svg('polygon', { class: 'eq-area' });
  const dots = eq.bands.map((x, i) => svg('g', { class: `eq-dot${i === band ? ' sel' : ''}${x.on ? '' : ' off'}` }, svg('circle', { r: 20, class: 'area' }), svg('circle', { r: 11 }), svg('text', { y: 4.5, 'text-anchor': 'middle' }, String(i + 1))));
  const redraw = () => { const e = decodeEq(b), p = curve(e); line.setAttribute('points', p); area.setAttribute('points', `0,${H / 2} ${p} ${W},${H / 2}`); e.bands.forEach((x, i) => dots[i].setAttribute('transform', `translate(${Math.max(12, Math.min(W - 12, X(x.freq)))} ${Y(x.gain ?? 0)})`)); };
  redraw();
  const pic = svg('svg', { viewBox: `0 0 ${W} ${H + 22}`, class: `eq-pic${eq.on ? '' : ' eq-off'}`, role: 'img', 'aria-label': 'Global EQ curve' },
    ...[50, 100, 200, 500, 1000, 2000, 5000, 10000].flatMap((f) => [svg('path', { d: `M${X(f)} 0V${H}`, class: 'rule' }), svg('text', { x: X(f), y: H + 16, 'text-anchor': 'middle' }, hz(f))]), ...[-12, 0, 12].map((d) => svg('path', { d: `M0 ${Y(d)}H${W}`, class: `rule${d ? '' : ' zero'}` })), area, line, ...dots);
  // On the pedal: send while it moves, check once at the end.
  const touched = new Set(), val = (i) => new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(4 * (i + 1), true);
  const sent = (list, from) => { if (!ctx.eqSend) return; const f = {}; for (const n of list) { touched.add(from + n); f[from + n] = val(from + n); } ctx.eqSend(f); };
  const done = () => { if (ctx.eqCheck && touched.size) ctx.eqCheck(Object.fromEntries([...touched].map((i) => [i, val(i)]))); else again(); };
  dots.forEach((g, i) => g.addEventListener('pointerdown', (e) => {
    e.preventDefault(); band = i;
    if (ctx.locked) { again(); return; }
    const k = W / pic.getBoundingClientRect().width, f0 = X(eq.bands[i].freq), g0 = eq.bands[i].gain;
    g.setPointerCapture(e.pointerId);
    const move = (m) => {
      const f = 20 * 10 ** ((3 * Math.max(0, Math.min(W, f0 + (m.clientX - e.clientX) * k))) / W);
      eqPut(b, EQ_AT[i] + 2, Math.round(f)); eqPut(b, EQ_AT[i] + 1, 1);
      if (g0 !== null) eqPut(b, EQ_AT[i] + 4, Math.max(-12, Math.min(12, Math.round((g0 - ((m.clientY - e.clientY) * k * 20) / (H / 2 - 8)) * 2) / 2)));
      redraw(); sent([0, 1, ...(g0 === null ? [] : [3])], EQ_AT[i]);
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', () => { g.removeEventListener('pointermove', move); done(); }, { once: true });
  }));
  const x = eq.bands[band], at = EQ_AT[band] + 1, lock = { locked: ctx.locked, onLocked: ctx.onLocked }, put = (i) => ({ onInput: (v) => { eqPut(b, at + i, v); redraw(); sent([i], at - 1); }, onEnd: done });
  return h('section', { class: 'eq screen' }, pic, h('div', { class: 'keys bands' }, eq.bands.map((y, i) => h('button', { type: 'button', 'aria-pressed': String(i === band), 'data-ctl': `band${i}`, onclick: () => { band = i; again(); } }, h('i', { class: `led${y.on ? ' on' : ''}` }), `${i + 1} ${y.name}`))),
    h('div', { class: 'eq-ctls' }, toggle({ ...lock, id: 'eqon', label: 'Band', value: x.on, ...put(0) }), knob({ ...lock, id: 'eqf', label: 'Frequency', min: EQ_LIMITS.freq[0], max: EQ_LIMITS.freq[1], value: x.freq, text: hz, ...put(1) }),
      x.gain !== null && knob({ ...lock, id: 'eqg', label: 'Gain', min: -12, max: 12, step: 0.5, def: 0, value: x.gain, text: (v) => `${v > 0 ? '+' : ''}${v} dB`, ...put(3) }), knob({ ...lock, id: 'eqq', label: 'Q', min: 0.1, max: 10, step: 0.05, value: x.q, text: (v) => v.toFixed(2), ...put(2) }),
      h('p', {}, h('b', {}, `${x.name}. `), BAND_HELP[x.name] ?? 'Raises or lowers the area around this frequency.', ' Q is the width: low is wide and gentle, high is narrow.')));
}

/** Draws the chosen group into box. ctx = {pages, extra, locked, onLocked, list (settingsFor), device}. */
export function drawSettings(box, group, ctx) {
  const g = (ctx.list ?? SETTINGS)[group], ids = g.rows.filter((s) => s.options || ['channel', 'fs'].includes(s.kind)).map(idOf), all = ids.length > 0 && ids.every((i) => open.has(i));
  const again = () => { const f = document.activeElement?.dataset?.ctl; drawSettings(box, group, ctx); if (f) box.querySelector(`[data-ctl="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); };
  box.replaceChildren(h('div', { class: 'set-title' }, h('div', {}, h('h1', {}, g.title), h('p', {}, g.about)), ids.length ? h('button', { type: 'button', onclick: () => { ids.forEach((i) => open[all ? 'delete' : 'add'](i)); again(); } }, all ? 'Hide all values' : 'Explain all values') : ''),
    g.eq && ctx.pages ? eqPanel(ctx, again) : '', h('ul', { class: 'cards' }, g.rows.map((s) => card(s, ctx, again))));
}
