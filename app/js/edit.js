// Changes to a Stage patch image (layout: RE/docs/chain_view_design.md). Works on a copy in memory; nothing here talks to the pedal.
// Used by the demo and, through LiveEditor (live.js), by the pedal.
import { SLOTS, PARAMS, EMPTY, isSlotFunction } from './stage.js';
import { STAGE, profileOf } from './profile.js';

const SLOT_CODE = [12, 32, 33, 34, 35, 36, 37];
const enc = new TextEncoder();

export class PatchEditor {
  constructor(raw) {
    this.raw = raw.slice(); this.map = new Map();
    const dv = new DataView(this.raw.buffer);
    for (let o = 0; o + 8 <= this.raw.length;) {
      const tag = dv.getUint32(o, true), len = dv.getUint32(o + 4, true);
      this.map.set(tag, { b: this.raw.subarray(o + 8, o + 8 + len), d: new DataView(this.raw.buffer, o + 8, len) });
      o += 8 + len;
    }
    [this.info, this.knobs, this.fs, this.fx, this.sc, this.rt, this.ex, this.ct] = [1, 2, 3, 4, 5, 6, 7, 8].map((t) => this.map.get(t));
    /** Stage or Ampero II (profile.js): where the scene table and the footswitch areas are. */
    this.profile = profileOf(this.raw) ?? STAGE; this.L = this.profile.sc;
  }
  slot(pos) { return this.fx.b[pos]; }

  // ---- names, volume, tempo
  #text(area, off, size, s) { const b = new Uint8Array(size); b.set(enc.encode(s.replace(/[^\x20-\x7e]/g, '')).slice(0, size - 1)); area.b.set(b, off); }
  name(s) { this.#text(this.info, 4, 17, s); }
  sceneName(n, s) { this.#text(this.sc, this.L.NAMES + 8 * n, 8, s); }
  /** Like the pedal: a value equal to scene 1 makes the scene follow scene 1 again, another value makes it its own. */
  #scene(scenes, flag, read, write, back = true) {
    for (const n of scenes) {
      write(n);
      if (!n) continue;
      const own = read(n) !== read(0);
      if (own) this.sc.b[flag] &= ~(1 << n); else if (back) this.sc.b[flag] |= 1 << n;
      if (own) this.sc.b[this.L.TOUCHED + n] = 1;
    }
  }
  volume(scenes, v) { const d = this.sc.d; const o = this.L.VOL; this.#scene(scenes, this.L.F_VOLUME, (n) => d.getUint16(o + 2 * n, true), (n) => d.setUint16(o + 2 * n, Math.round(v), true)); }
  tempo(scenes, v) { const d = this.sc.d; const o = this.L.TEMPO; this.#scene(scenes, this.L.F_TEMPO, (n) => d.getUint16(o + 2 * n, true), (n) => d.setUint16(o + 2 * n, Math.round(v), true)); }

  // ---- blocks
  param(scenes, pos, id, v) {
    const s = this.slot(pos), d = this.sc.d, at = (n) => 4 * ((n * SLOTS + s) * PARAMS + id);
    this.#scene(scenes, this.L.PARAM + s * PARAMS + id, (n) => d.getFloat32(at(n), true), (n) => d.setFloat32(at(n), v, true));
  }
  power(scenes, pos, on) {
    const s = this.slot(pos), b = this.sc.b, o = this.L.ON;
    this.#scene(scenes, this.L.POWER + s, (n) => b[o + SLOTS * n + s], (n) => { b[o + SLOTS * n + s] = on ? 1 : 0; }, false); // on / off stays its own once changed
  }
  /** Puts an effect in a position, with its factory values in all scenes. params = [{id, def}]. */
  effect(pos, code, category, params) {
    const s = this.slot(pos);
    this.fx.b[SLOTS + s] = category; this.fx.d.setUint32(24 + 4 * s, code >>> 0, true);
    this.sc.b[this.L.POWER + s] = 255; this.sc.b.fill(255, this.L.PARAM + s * PARAMS, this.L.PARAM + (s + 1) * PARAMS); // every scene follows scene 1
    // the pedal sets the values the new model does not use to 0 (tested 2026-12-18: Ping-Pong replaced by Green Drive)
    for (let n = 0; n < this.profile.scenes; n++) for (let id = 0; id < PARAMS; id++) this.sc.d.setFloat32(4 * ((n * SLOTS + s) * PARAMS + id), 0, true);
    for (const p of params) this.param([0], pos, p.id, p.def);
    this.power([0], pos, true); this.#forget(pos);
  }
  remove(pos) {
    this.effect(pos, EMPTY, 255, Array.from({ length: PARAMS }, (_, id) => ({ id, def: 0 })));
    for (let i = 0; i < this.profile.footswitches; i++) { const o = this.profile.ctrl(i) + pos; if (this.ct.b[o] === 1) this.ct.b[o] = 0; }
  }
  /** Quick knobs and expression targets of a replaced effect are cleared, as on the pedal. */
  #forget(pos) {
    for (let i = 0; i < 3; i++) if (this.knobs.b[i] === pos) this.quick(i, 255, 0);
    for (let i = 0, X = this.profile.ex; i < X.T; i++) if (this.ex.b[X.POS + i] === pos) this.ex.b[X.POS + i] = 255;
  }
  /** Two positions change places. Footswitches, quick knobs and pedals follow their block. */
  swap(a, b) {
    const t = this.fx.b[a], f = (x) => (x === a ? b : x === b ? a : x);
    this.fx.b[a] = this.fx.b[b]; this.fx.b[b] = t;
    for (let i = 0; i < 3; i++) this.knobs.b[i] = f(this.knobs.b[i]);
    for (let i = 0, X = this.profile.ex; i < X.T; i++) this.ex.b[X.POS + i] = f(this.ex.b[X.POS + i]);
    for (let i = 0; i < this.profile.footswitches; i++) { const o = this.profile.ctrl(i), v = this.ct.b[o + a]; this.ct.b[o + a] = this.ct.b[o + b]; this.ct.b[o + b] = v; }
  }

  // ---- routing
  source(out, chain, v) { this.rt.d.setInt16((out ? 4 : 0) + 2 * chain, v, true); }
  /** which: 0 = channel (input) or level (output), 1 = level (input) or pan (output). Each source keeps its own values. */
  io(out, chain, which, v) { const s = this.rt.d.getInt16((out ? 4 : 0) + 2 * chain, true); this.rt.d.setFloat32((out ? 232 : 8) + 4 * (chain * 28 + s * 4 + which), v, true); }
  split(v) { this.rt.b[456] = v; }
  mix(v) { this.rt.b[457] = v; }
  splitMode(v) { this.rt.b[458] = v; }
  splitParam(i, v) { this.rt.d.setFloat32(460 + 4 * i, v, true); }
  mixParam(i, v) { this.rt.d.setFloat32(500 + 4 * i, v, true); }
  /** The five ways to connect chain A and chain B. */
  route(type) {
    const r = this.rt.d, inB = r.getInt16(2, true), outA = r.getInt16(4, true), outB = r.getInt16(6, true), real = (v) => (v === 2 || v === 3 ? 0 : v);
    const set = (s, m, b, oa, ob) => { this.split(s); this.mix(m); this.source(false, 1, b); this.source(true, 0, oa); this.source(true, 1, ob); };
    const end = real(outA === 2 ? outB : outA), own = inB >= 5 ? 0 : inB;
    if (type === 'Serial') set(6, 255, 5, 2, end);
    else if (type === 'Split-Mix') set(2, 5, 6, end, 3);
    else if (type === 'Y-A/B') set(2, 255, 6, end, real(outB));
    else if (type === 'A/B-Y') set(255, 4, own, end, 3);
    else set(255, 255, own, end, real(outB));
    if ((type === 'Parallel' || type === 'A/B-Y') && inB >= 5) this.io(false, 1, 0, 1); // the free input starts on the right jack
  }

  // ---- controls
  footswitch(i, code) {
    const c = code === 'slots' ? SLOT_CODE[i] : code;
    // The Stomp stops its firmware on other jobs (Ctrl 4-7, Scene 4/5, …): only its own Ctrl n or these (dtnprt STOMP_FS_FIXED)
    if (this.profile.id === 'stomp' && c !== SLOT_CODE[i] && ![27, 28, 29, 13, 41, 19, 18, 17, 255].includes(c)) throw new Error('the Stomp does not take this footswitch job');
    this.fs.b[i] = c;
  }
  footswitchSlot(i, pos, on) { if (!isSlotFunction(this.fs.b[i])) this.footswitch(i, 'slots'); this.ct.b[this.profile.ctrl(i) + pos] = on ? 1 : 0; }
  quick(i, pos, param) { this.knobs.b[i] = pos; this.knobs.b[3 + i] = param; }
  target(e, t, pos, param, min, max) { const i = e * 4 + t, X = this.profile.ex; this.ex.b[X.POS + i] = pos; this.ex.b[X.PARAM + i] = param; this.ex.d.setFloat32(X.MIN + 4 * i, min, true); this.ex.d.setFloat32(X.MAX + 4 * i, max, true); }
  targetRange(e, t, end, v) { const X = this.profile.ex; this.ex.d.setFloat32((end ? X.MAX : X.MIN) + 4 * (e * 4 + t), v, true); }
  autoOff(e, t, on) { const X = this.profile.ex; if (this.ex.b.length === X.FULL) this.ex.d.setFloat32(X.AUTO + 4 * (e * 4 + t), on ? 1 : 0, true); }
}
