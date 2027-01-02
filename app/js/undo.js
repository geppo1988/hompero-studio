// Undo on the connected pedal. The pedal has no undo of its own and a whole-patch write would store the patch,
// so the way back is made of the same live changes the app sends while editing: compare the patch now with the
// patch before, call the editor for every difference, and send only if the result is exactly the patch before.
import { SLOTS, PARAMS, EMPTY, decodePatch, analyseRouting, sections } from './stage.js';
import { PatchEditor } from './edit.js';
import { effect } from './library.js';
import { samePatch } from './link.js';

/** Equal floats; unused values on the pedal can be NaN (seen in the routing, 2026-12-18), and NaN must count as unchanged. */
const eq = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b));
const f32 = (a, o) => a.d.getFloat32(o, true), i16 = (a, o) => a.d.getInt16(o, true);
const code = (x, s) => x.fx.d.getUint32(24 + 4 * s, true);
/** The value a scene plays: its own, or scene 1's while it follows scene 1. */
const own = (x, flag, n) => n === 0 || !((x.sc.b[flag] >> n) & 1);
const param = (x, s, id, n) => f32(x.sc, 4 * (((own(x, x.L.PARAM + s * PARAMS + id, n) ? n : 0) * SLOTS + s) * PARAMS + id));
const power = (x, s, n) => x.sc.b[x.L.ON + SLOTS * (own(x, x.L.POWER + s, n) ? n : 0) + s];
const level = (x, base, flag, n) => x.sc.d.getUint16(base + 2 * (own(x, flag, n) ? n : 0), true);
const text = (x, n) => x.sc.b.subarray(x.L.NAMES + 8 * n, x.L.NAMES + 8 + 8 * n);
const volume = (x, n) => level(x, x.L.VOL, x.L.F_VOLUME, n), tempo = (x, n) => level(x, x.L.TEMPO, x.L.F_TEMPO, n);
const word = (b) => new TextDecoder().decode(b.subarray(0, Math.max(0, b.indexOf(0)) || b.length)).replace(/\0.*$/, '');

/** What plays in one scene: every part of the patch except the scene table, plus the values this scene plays. */
function plays(x, n) {
  const v = [];
  for (const [tag, a] of x.map) if (tag !== 5) v.push(tag, ...a.b);
  for (let s = 0; s < SLOTS; s++) { if (code(x, s) === EMPTY) continue; v.push(power(x, s, n)); for (let id = 0; id < PARAMS; id++) v.push(param(x, s, id, n)); }
  v.push(volume(x, n), tempo(x, n));
  for (let k = 0; k < x.profile.scenes; k++) v.push(...text(x, k));
  return v;
}

/** True when two versions of a patch play the same in every scene. Undo can leave a scene with its own copy of a value it took
 *  from scene 1 before: nothing you can hear, so nothing to warn about. */
export function sameSound(a, b) {
  if (samePatch(a, b)) return true;
  if (a.length !== b.length) return false;
  const table = (raw, from) => { const c = raw.slice(); sections(c).get(5).set(sections(from).get(5)); return c; };
  if (!samePatch(table(a, b), b)) return false; // something outside the scene table differs
  const x = new PatchEditor(table(b, a)), y = new PatchEditor(b);
  for (let n = 0; n < x.profile.scenes; n++) { const p = plays(x, n), q = plays(y, n); if (p.length !== q.length || !p.every((v, i) => eq(v, q[i]))) return false; }
  return true;
}

/** Makes the changes on e (an editor on the patch now) that lead back to raw `to`.
 *  'exact': e.raw is `to`. 'scene': the scene that plays is as before, but a block put back lost the own values of the
 *  other scenes (a new model starts with scene 1's values everywhere, on the pedal too). false: not possible live. */
export function undoOn(e, to, scene) {
  const t = new PatchEditor(to);
  // the order of the blocks (swap moves the jobs of the controls with them)
  for (let p = 0; p < SLOTS; p++) {
    if (e.fx.b[p] === t.fx.b[p]) continue;
    const q = [...e.fx.b.subarray(0, SLOTS)].indexOf(t.fx.b[p], p + 1);
    if (q < 0) return false;
    e.swap(p, q);
  }
  // the routing: the type first, then each end
  const ra = decodePatch(e.raw).routing, rb = decodePatch(to).routing, type = analyseRouting(rb).type;
  if (analyseRouting(ra).type !== type && ['Serial', 'Split-Mix', 'Y-A/B', 'A/B-Y', 'Parallel'].includes(type)) e.route(type);
  if (e.rt.b[456] !== t.rt.b[456]) e.split(t.rt.b[456]);
  if (e.rt.b[457] !== t.rt.b[457]) e.mix(t.rt.b[457]);
  for (const out of [false, true]) for (const c of [0, 1]) if (i16(e.rt, (out ? 4 : 0) + 2 * c) !== i16(t.rt, (out ? 4 : 0) + 2 * c)) e.source(out, c, i16(t.rt, (out ? 4 : 0) + 2 * c));
  if (e.rt.b[458] !== t.rt.b[458]) e.splitMode(t.rt.b[458]);
  for (let i = 0; i < 10; i++) { if (!eq(f32(e.rt, 460 + 4 * i), f32(t.rt, 460 + 4 * i))) e.splitParam(i, f32(t.rt, 460 + 4 * i)); if (!eq(f32(e.rt, 500 + 4 * i), f32(t.rt, 500 + 4 * i))) e.mixParam(i, f32(t.rt, 500 + 4 * i)); }
  for (const out of [false, true]) for (const c of [0, 1]) {
    const s = i16(t.rt, (out ? 4 : 0) + 2 * c);
    for (const w of [0, 1]) { const o = (out ? 232 : 8) + 4 * (c * 28 + s * 4 + w); if (o + 4 <= t.rt.b.length && !eq(f32(e.rt, o), f32(t.rt, o))) e.io(out, c, w, f32(t.rt, o)); }
  }
  // the blocks: model, then the values the scene plays, then on / off
  for (let p = 0; p < SLOTS; p++) {
    const s = e.slot(p), was = code(t, s);
    if (code(e, s) !== was || e.fx.b[SLOTS + s] !== t.fx.b[SLOTS + s]) {
      if (was === EMPTY) e.remove(p);
      else { const fx = effect(was); if (!fx) return false; e.effect(p, was, t.fx.b[SLOTS + s], fx.params.map((x) => ({ id: x.id, def: x.def }))); }
    }
    if (was === EMPTY) continue;
    for (let id = 0; id < PARAMS; id++) if (!eq(param(e, s, id, scene), param(t, s, id, scene))) e.param([scene], p, id, param(t, s, id, scene));
    if (power(e, s, scene) !== power(t, s, scene)) e.power([scene], p, power(t, s, scene) === 1);
  }
  if (volume(e, scene) !== volume(t, scene)) e.volume([scene], volume(t, scene));
  if (tempo(e, scene) !== tempo(t, scene)) e.tempo([scene], tempo(t, scene));
  if (e.profile !== t.profile) return false; // never mix the patch of one model with the other
  for (let n = 0; n < e.profile.scenes; n++) if (!text(e, n).every((v, i) => v === text(t, n)[i])) e.sceneName(n, word(text(t, n)));
  // the jobs of the controls
  for (let i = 0; i < 3; i++) if (e.knobs.b[i] !== t.knobs.b[i] || e.knobs.b[3 + i] !== t.knobs.b[3 + i]) e.quick(i, t.knobs.b[i], t.knobs.b[3 + i]);
  // blocks of each footswitch first: footswitchSlot makes it a block switch, the job put back after it wins
  for (let i = 0; i < e.profile.footswitches; i++) for (let p = 0; p < SLOTS; p++) { const o = e.profile.ctrl(i) + p; if (e.ct.b[o] !== t.ct.b[o]) e.footswitchSlot(i, p, t.ct.b[o] === 1); }
  for (let i = 0; i < e.profile.footswitches; i++) if (e.fs.b[i] !== t.fs.b[i]) e.footswitch(i, t.fs.b[i]);
  const X = e.profile.ex;
  for (let i = 0; i < X.T; i++) {
    const [ev, tv] = [e, t].map((x) => [x.ex.b[X.POS + i], x.ex.b[X.PARAM + i], f32(x.ex, X.MIN + 4 * i), f32(x.ex, X.MAX + 4 * i)]);
    if (ev.some((v, k) => !eq(v, tv[k]))) e.target(i >> 2, i & 3, ...tv);
    if (t.ex.b.length === X.FULL && !eq(f32(e.ex, X.AUTO + 4 * i), f32(t.ex, X.AUTO + 4 * i))) e.autoOff(i >> 2, i & 3, f32(t.ex, X.AUTO + 4 * i) !== 0);
  }
  if (samePatch(e.raw, to)) return 'exact';
  const p = plays(e, scene), q = plays(t, scene);
  return p.length === q.length && p.every((v, i) => v === q[i] || (Number.isNaN(v) && Number.isNaN(q[i]))) ? 'scene' : false;
}
