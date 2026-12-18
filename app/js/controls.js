// The hardware: knob, switch, fader, footswitch and treadle. One kit for effects, nodes, pedal and settings, so everything moves the same way.
// Common options: {id, label, value, min, max, step, def, text(v), locked, onInput(v, first), onEnd()}. first = true at the start of a gesture.
import { h, svg } from './dom.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Position 0..1 <-> value. Very wide ranges (Hz, ms) turn in a logarithmic way. */
function scale({ min, max, step = 1 }) {
  const log = min > 0 && max / min >= 40, dec = (String(step).split('.')[1] ?? '').length;
  return { pos: (v) => clamp(max === min ? 0 : log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1),
    val: (p) => { const v = log ? min * (max / min) ** p : min + p * (max - min); return p >= 1 ? max : p <= 0 ? min : +clamp(min + Math.round((v - min) / step) * step, min, max).toFixed(dec); } };
}

/** Pointer, wheel and keyboard for one continuous control. draw(value) updates its own picture. */
function drive(el, grip, o, draw, { size = 170, vertical = false } = {}) {
  const s = scale(o);
  let v = o.value, live = false, timer;
  const show = () => { draw(v, s.pos(v)); el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', o.text(v)); };
  const put = (n) => { if (n === v) return; v = n; show(); o.onInput(v, !live); live = true; };
  const end = () => { if (live) { live = false; o.onEnd?.(); } };
  const soon = () => { clearTimeout(timer); timer = setTimeout(end, 450); };
  Object.entries({ role: 'slider', tabindex: 0, 'aria-label': o.label, 'aria-valuemin': o.min, 'aria-valuemax': o.max, 'data-ctl': o.id }).forEach(([k, x]) => el.setAttribute(k, x));
  show();
  if (o.locked) { el.setAttribute('aria-disabled', 'true'); grip.addEventListener('pointerdown', () => o.onLocked?.()); return { set: (n) => { v = n; show(); } }; }
  grip.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); el.focus({ preventScroll: true }); grip.setPointerCapture(e.pointerId); el.classList.add('held');
    let x = e.clientX, y = e.clientY, p = s.pos(v);
    const move = (m) => { const d = (y - m.clientY) + (vertical ? 0 : m.clientX - x); x = m.clientX; y = m.clientY; p = clamp(p + (d / size) * (m.shiftKey ? 0.2 : 1), 0, 1); put(s.val(p)); };
    const up = () => { grip.removeEventListener('pointermove', move); el.classList.remove('held'); end(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up, { once: true }); grip.addEventListener('pointercancel', up, { once: true });
  });
  const nudge = (n, big) => { const st = o.step ?? 1, next = s.val(s.pos(v) + n * (big ? 0.1 : 0.01)); put(Math.abs(next - v) < st ? clamp(+(v + n * st).toFixed(4), o.min, o.max) : next); soon(); };
  el.addEventListener('wheel', (e) => { if (document.activeElement !== el) return; e.preventDefault(); nudge(e.deltaY < 0 ? 1 : -1, e.shiftKey); }, { passive: false });
  el.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 1, ArrowRight: 1, PageUp: 1, ArrowDown: -1, ArrowLeft: -1, PageDown: -1 }[e.key];
    if (d) nudge(d, e.key.startsWith('Page')); else if (e.key === 'Home') { put(o.min); soon(); } else if (e.key === 'End') { put(o.max); soon(); } else return;
    e.preventDefault(); e.stopPropagation();
  });
  if (o.def !== undefined) grip.addEventListener('dblclick', () => { put(o.def); end(); });
  return { set: (n) => { v = n; show(); } };
}

/** Transparent native list over the display of a control with named values: quick to pick, works on the phone. */
const picker = (o) => (o.options && !o.locked ? h('select', { 'aria-label': `${o.label}: choose`, tabIndex: -1, onchange: (e) => { o.onInput(+e.target.value, true); o.onEnd?.(); } }, o.options.map((t, i) => h('option', { value: String(o.min + i), selected: o.min + i === Math.round(o.value) }, t))) : null);

/** marks = [{v, title}] small dots on the ring (the values in the other scenes). */
export function knob(o) {
  const R = 40, polar = (p, r) => { const a = ((p * 270 - 225) * Math.PI) / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
  const arc = `M${polar(0, R).join(' ')}A${R} ${R} 0 1 1 ${polar(1, R).join(' ')}`, s = scale(o);
  const steps = o.options ? o.options.length - 1 : 10;
  const fill = svg('path', { d: arc, class: 'k-fill', pathLength: 100 }), hand = svg('path', { d: 'M50 23V36', class: 'k-hand' });
  const pic = svg('svg', { viewBox: '0 0 100 92', class: 'k-pic', 'aria-hidden': 'true' },
    ...Array.from({ length: steps + 1 }, (_, i) => { const [a, b] = polar(i / steps, 46), [c, d] = polar(i / steps, 49.5); return svg('path', { d: `M${a} ${b}L${c} ${d}`, class: 'k-tick' }); }),
    svg('path', { d: arc, class: 'k-track' }), fill, svg('circle', { cx: 50, cy: 52, r: 32, class: 'k-shadow' }), svg('circle', { cx: 50, cy: 50, r: 32, class: 'k-skirt' }), svg('circle', { cx: 50, cy: 50, r: 32, class: 'k-grip' }), svg('circle', { cx: 50, cy: 50, r: 24, class: 'k-cap' }), hand,
    ...(o.marks ?? []).map((m) => { const [x, y] = polar(s.pos(m.v), R); return svg('circle', { cx: x, cy: y, r: 3.6, class: 'k-mark' }, svg('title', {}, m.title)); }));
  const num = h('b', {}), out = h('span', { class: `lcd${o.options ? ' pick' : ''}` }, num, picker(o));
  const el = h('div', { class: 'ctl knob' }, out, pic, h('span', { class: 'ctl-name', title: o.title ?? o.label }, o.label));
  const zero = o.min < 0 && o.max > 0 && !o.options ? s.pos(0) : 0; // around zero the ring starts in the middle
  el.setValue = drive(el, pic, o, (v, p) => { num.textContent = o.text(v); hand.setAttribute('transform', `rotate(${p * 270 - 135} 50 50)`); fill.setAttribute('stroke-dasharray', `0 ${Math.min(p, zero) * 100} ${Math.abs(p - zero) * 100} 200`); }).set;
  return el;
}

export function fader(o) {
  const cap = h('i', { class: 'f-cap' }), fill = h('i', { class: 'f-fill' }), num = h('b', {}), slot = h('div', { class: 'f-slot' }, h('i', { class: 'f-zero', style: `bottom:${scale(o).pos(clamp(0, o.min, o.max)) * 100}%` }), fill, cap);
  const el = h('div', { class: 'ctl fader' }, h('span', { class: 'lcd' }, num), slot, h('span', { class: 'ctl-name' }, o.label)), z = scale(o).pos(clamp(0, o.min, o.max));
  el.setValue = drive(el, slot, o, (v, p) => { num.textContent = o.text(v); cap.style.bottom = `${p * 100}%`; fill.style.bottom = `${Math.min(p, z) * 100}%`; fill.style.height = `${Math.abs(p - z) * 100}%`; }, { size: 84, vertical: true }).set;
  return el;
}

/** Two values: a bat switch. names = [off, on]. */
export function toggle(o) {
  const [off, on] = o.names ?? ['Off', 'On'], up = Boolean(o.value);
  return h('button', { type: 'button', class: `ctl toggle${up ? ' up' : ''}`, 'aria-pressed': String(up), 'aria-label': `${o.label}: ${up ? on : off}`, 'data-ctl': o.id, 'aria-disabled': String(Boolean(o.locked)), onclick: () => { if (o.locked) return o.onLocked?.(); o.onInput(up ? 0 : 1, true); return o.onEnd?.(); } },
    h('span', { class: 'lcd' }, h('b', {}, up ? on : off)), h('span', { class: 'bat', 'aria-hidden': 'true' }, h('i', {})), h('span', { class: 'ctl-name' }, o.label));
}

/** Row of lit keys. items = [[value, label]]. */
export const keys = (o) => h('div', { class: 'keys', role: 'group', 'aria-label': o.label }, o.items.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === o.value), 'data-ctl': `${o.id}-${v}`, 'aria-disabled': String(Boolean(o.locked)), onclick: () => (o.locked ? o.onLocked?.() : o.onInput(v)) }, t)));

/** Round metal footswitch with a light ring. */
export const stomp = ({ lit, color, mark, label, id, onPress, small }) => h('button', { type: 'button', class: `stomp${lit ? ' lit' : ''}${small ? ' small' : ''}`, style: color ? `--k:${color}` : '', 'aria-pressed': String(Boolean(lit)), 'aria-label': label, title: label, 'data-ctl': id, onclick: onPress }, h('i', {}, mark ?? ''));

/** Expression pedal: drag it up (toe) and down (heel). value 0..100. */
export function treadle(o) {
  const foot = h('div', { class: 'tread' }, h('i', {}), h('i', {}), h('i', {}), h('i', {}), h('i', {})), el = h('div', { class: 'treadle' }, h('div', { class: 'tread-base' }, foot));
  el.setValue = drive(el, el, { min: 0, max: 100, step: 1, text: (v) => `${v} %`, ...o }, (v) => foot.style.setProperty('--tilt', `${24 - v * 0.48}deg`), { size: 120, vertical: true }).set;
  return el;
}

export const select = (o) => h('select', { class: 'list', 'aria-label': o.label, 'data-ctl': o.id, disabled: Boolean(o.locked), onchange: (e) => o.onInput(e.target.value) },
  o.groups.map(([name, items]) => { const l = items.map(([v, t]) => h('option', { value: String(v), selected: String(v) === String(o.value) }, t)); return name ? h('optgroup', { label: name }, l) : l; }));
