// Live edit messages for the Stage: [command, payload]. Only forms captured on a Stage (RE/docs/stage_commands.md). They change the
// edit buffer of the active patch; nothing is stored until the patch is saved, and saving is not in this list.
import { PatchEditor } from './edit.js';
import { SLOTS, isSlotFunction } from './stage.js';

export const SET = { SCENE: 0x03000001, MODEL: 0x01040002, PARAM: 0x01040003, POWER: 0x01090004, VOLUME: 0x01090001, TEMPO: 0x01090002, SCENE_NAME: 0x01090007,
  ORDER: 0x01040001, QUICK: 0x01020001, FS: 0x01030001, FS_SLOTS: 0x01070001, EXP_TARGET: 0x01060002, EXP_RANGE: 0x01060003,
  IN_SOURCE: 0x01050001, OUT_SOURCE: 0x01050002, IN_PARAM: 0x01050003, OUT_PARAM: 0x01050004, SPLIT: 0x01050005, MIX: 0x01050006,
  SPLIT_MODE: 0x01050007, SPLIT_PARAM: 0x01050009, MIX_PARAM: 0x0105000a };
export const SAVE = 0x05000000; // not in LIVE: link.savePatch opens it for one patch number only
export const WRITE = 0x01000001; // a whole patch; link.restorePatch opens it for one patch number only
export const LIVE = new Set(Object.values(SET));

const build = (cmd, n, fill) => { const b = new Uint8Array(n); fill(b, new DataView(b.buffer)); return [cmd, b]; };
const int = (v, max, what) => { if (!Number.isInteger(v) || v < 0 || v > max) throw new Error(`${what} out of range: ${v}`); return v; };
const num = (v) => { if (!Number.isFinite(v)) throw new Error('not a number'); return v; };
/** Position, effect and parameter of a target; everything after a function or "nothing" stays 0xFF. */
const goal = (b, d, o, pos, fx, param) => {
  b[o] = pos > 13 ? 255 : int(pos, 13, 'position');
  if (pos < 12) { b[o + 1] = int(fx.category, 17, 'category'); d.setUint32(o + 2, int(fx.code, 0xfffffffe, 'code'), true); b[o + 6] = int(param, 24, 'parameter'); }
};

export const live = {
  scene: (s) => build(SET.SCENE, 1, (b) => { b[0] = int(s, 4, 'scene'); }),
  /** slot, not position. The caller takes code and category from the library: a wrong category hangs the pedal. */
  model: (slot, category, code) => build(SET.MODEL, 7, (b, d) => { b[0] = int(slot, 11, 'slot'); b[1] = int(category, 17, 'category'); d.setUint32(2, int(code, 0xfffffffe, 'code'), true); b[6] = 1; }),
  clear: (slot) => build(SET.MODEL, 7, (b) => { b.fill(255); b[0] = int(slot, 11, 'slot'); b[6] = 1; }),
  param: (slot, id, v) => build(SET.PARAM, 8, (b, d) => { b[0] = int(slot, 11, 'slot'); b[2] = int(id, 24, 'parameter'); d.setFloat32(4, num(v), true); }),
  power: (scene, on) => build(SET.POWER, 13, (b) => { b[0] = int(scene, 4, 'scene'); for (let i = 0; i < 12; i++) b[1 + i] = on[i] ? 1 : 0; }),
  volume: (scene, v) => build(SET.VOLUME, 4, (_b, d) => { d.setUint16(0, int(scene, 4, 'scene'), true); d.setUint16(2, int(v, 100, 'volume'), true); }),
  tempo: (scene, v) => build(SET.TEMPO, 4, (_b, d) => { d.setUint16(0, int(scene, 4, 'scene'), true); d.setUint16(2, int(v, 300, 'tempo'), true); }),
  order: (seq) => build(SET.ORDER, 12, (b) => { if ([...seq].sort((x, y) => x - y).some((v, i) => v !== i) || seq.length !== 12) throw new Error('bad order'); b.set(seq); }),
  /** pos = chain position 0-11, 12 patch volume, 13 tempo, 255 nothing. fx = {category, code} of the block there. */
  quick: (i, pos, fx, param) => build(SET.QUICK, 8, (b, d) => { b.fill(255); b[0] = int(i, 2, 'knob'); goal(b, d, 1, pos, fx, param); }),
  /** u8 click[n], one per footswitch of the device (Stage 7, Ampero II 4, Stomp 3: dtnprt capture "u8 fs_func[3]"). */
  footswitches: (codes) => build(SET.FS, codes.length, (b) => { if (![3, 4, 7].includes(codes.length)) throw new Error('footswitch count'); b.set(codes); }),
  footswitchSlots: (i, on) => build(SET.FS_SLOTS, 13, (b) => { b[0] = int(i, 6, 'footswitch'); for (let p = 0; p < 12; p++) b[1 + p] = on[p] ? 1 : 0; }),
  expTarget: (e, t, pos, fx, param) => build(SET.EXP_TARGET, 9, (b, d) => { b.fill(255); b[0] = int(e, 2, 'pedal'); b[1] = int(t, 3, 'target'); goal(b, d, 2, pos, fx, param); }),
  expRange: (e, t, min, max, curve, autoOff, offTime) => build(SET.EXP_RANGE, 24, (_b, d) => { d.setUint16(0, int(e, 2, 'pedal'), true); d.setUint16(2, int(t, 3, 'target'), true); [min, max, curve, autoOff ? 1 : 0, offTime].forEach((v, i) => d.setFloat32(4 + 4 * i, num(v), true)); }),
  source: (out, chain, v) => build(out ? SET.OUT_SOURCE : SET.IN_SOURCE, 4, (_b, d) => { d.setUint16(0, int(chain, 1, 'chain'), true); d.setUint16(2, int(v, out ? 5 : 6, 'source'), true); }),
  ioParam: (out, chain, which, v) => build(out ? SET.OUT_PARAM : SET.IN_PARAM, 8, (_b, d) => { d.setUint16(0, int(chain, 1, 'chain'), true); d.setUint16(2, int(which, 1, 'parameter'), true); d.setFloat32(4, num(v), true); }),
  node: (mix, v) => build(mix ? SET.MIX : SET.SPLIT, 4, (_b, d) => { d.setUint32(0, v === 255 ? 0xffffffff : int(v, 6, 'node'), true); }),
  splitMode: (v) => build(SET.SPLIT_MODE, 4, (_b, d) => { d.setUint32(0, int(v, 3, 'split mode'), true); }),
  nodeParam: (mix, i, v) => build(mix ? SET.MIX_PARAM : SET.SPLIT_PARAM, 8, (_b, d) => { d.setUint32(0, int(i, mix ? 6 : 3, 'parameter'), true); d.setFloat32(4, num(v), true); }),
  save: (index, name) => build(SAVE, 21, (b, d) => { d.setUint32(0, int(index, 299, 'patch'), true); const t = new TextEncoder().encode(name.replace(/[^\x20-\x7e]/g, '').trim()).slice(0, 16); if (!t.length) throw new Error('the patch needs a name'); b.set(t, 4); }),
  sceneName: (scene, s) => build(SET.SCENE_NAME, 12, (b) => { b[0] = int(scene, 4, 'scene'); b.set(new TextEncoder().encode(s.replace(/[^\x20-\x7e]/g, '')).slice(0, 7), 4); }),
};

/** A change that has no confirmed command yet. */
export class NotLive extends Error {}

/** PatchEditor that also writes down what to send. Param messages act on the scene the pedal is in, so scene must be that one. */
export class LiveEditor extends PatchEditor {
  constructor(raw, scene) {
    super(raw); this.scene = scene; this.out = new Map(); this.quiet = false; this.reread = false;
    // the live messages are known on the Stage only: an Ampero II patch is never changed on the pedal (profile.js, live: false)
    if (!this.profile.live) throw new NotLive(`${this.profile.name}: changes on the pedal are not known yet`);
  }
  #send(key, message) { if (!this.quiet) { this.out.delete(key); this.out.set(key, message); } }
  #here(scenes) { if (!this.quiet && (scenes.length !== 1 || scenes[0] !== this.scene)) throw new NotLive('only the scene that is playing can be changed'); }
  param(scenes, pos, id, v) { this.#here(scenes); super.param(scenes, pos, id, v); this.#send(`p${this.slot(pos)}.${id}`, live.param(this.slot(pos), id, v)); }
  power(scenes, pos, on) {
    this.#here(scenes); super.power(scenes, pos, on);
    const n = this.scene, b = this.sc.b;
    this.#send('power', live.power(n, Array.from({ length: SLOTS }, (_, s) => b[this.L.ON + SLOTS * ((b[this.L.POWER + s] >> n) & 1 ? 0 : n) + s])));
  }
  volume(scenes, v) { this.#here(scenes); super.volume(scenes, v); this.#send('volume', live.volume(this.scene, Math.round(v))); }
  tempo(scenes, v) { this.#here(scenes); super.tempo(scenes, v); this.#send('tempo', live.tempo(this.scene, Math.round(v))); }
  sceneName(n, s) { super.sceneName(n, s); this.#send(`name${n}`, live.sceneName(n, s)); }
  #model(pos, message, fn) { this.quiet = true; try { fn(); } finally { this.quiet = false; } this.reread = true; this.#send(`m${this.slot(pos)}`, message); }
  effect(pos, code, category, params) { if (this.quiet) super.effect(pos, code, category, params); else this.#model(pos, live.model(this.slot(pos), category, code), () => super.effect(pos, code, category, params)); }
  remove(pos) { this.#model(pos, live.clear(this.slot(pos)), () => super.remove(pos)); }
  /** Runs the change on the copy only; the messages are written by the caller. */
  #silent(fn) { const q = this.quiet; this.quiet = true; try { fn(); } finally { this.quiet = q; } }
  #fx(pos) { return pos < SLOTS ? { category: this.fx.b[SLOTS + this.slot(pos)], code: this.fx.d.getUint32(24 + 4 * this.slot(pos), true) } : null; }

  // ---- jobs of the controls
  quick(i, pos, param) { super.quick(i, pos, param); this.#send(`q${i}`, live.quick(i, pos, this.#fx(pos), param)); }
  footswitch(i, code) { super.footswitch(i, code); this.#send('fs', live.footswitches([...this.fs.b.subarray(0, this.profile.footswitches)])); }
  footswitchSlot(i, pos, on) { super.footswitchSlot(i, pos, on); this.#sendSlots(i); }
  #sendSlots(i) { this.#send(`fs${i}`, live.footswitchSlots(i, Array.from(this.ct.b.subarray(this.profile.ctrl(i), this.profile.ctrl(i) + SLOTS), (v) => v === 1))); }
  #sendTarget(e, t) { const i = e * 4 + t, X = this.profile.ex, pos = this.ex.b[X.POS + i]; this.#send(`et${i}`, live.expTarget(e, t, pos, this.#fx(pos), this.ex.b[X.PARAM + i])); if (pos <= 13) this.#sendRange(e, t); }
  #sendRange(e, t) { const X = this.profile.ex, f = (o) => this.ex.d.getFloat32(o + 4 * (e * 4 + t), true); this.#send(`er${e * 4 + t}`, live.expRange(e, t, f(X.MIN), f(X.MAX), f(X.CURVE), f(X.AUTO) !== 0, f(X.TIME))); }
  target(e, t, ...a) { super.target(e, t, ...a); this.#sendTarget(e, t); }
  targetRange(e, t, ...a) { super.targetRange(e, t, ...a); this.#sendRange(e, t); }
  autoOff(e, t, on) { super.autoOff(e, t, on); this.#sendRange(e, t); }

  // ---- places. The pedal keeps footswitches on the old place and clears knobs and pedals: give them back to the block.
  swap(a, b) {
    this.#silent(() => super.swap(a, b)); this.reread = true;
    this.#send('order', live.order([...this.fx.b.subarray(0, SLOTS)]));
    for (let i = 0; i < this.profile.footswitches; i++) if (isSlotFunction(this.fs.b[i]) && this.ct.b[this.profile.ctrl(i) + a] !== this.ct.b[this.profile.ctrl(i) + b]) this.#sendSlots(i);
    for (let i = 0; i < 3; i++) if ([a, b].includes(this.knobs.b[i])) this.#send(`q${i}`, live.quick(i, this.knobs.b[i], this.#fx(this.knobs.b[i]), this.knobs.b[3 + i]));
    for (let i = 0, X = this.profile.ex; i < X.T; i++) if ([a, b].includes(this.ex.b[X.POS + i])) this.#sendTarget(i >> 2, i & 3);
  }

  // ---- routing. The pedal adapts the other ends by itself, so the patch is read again afterwards.
  source(out, chain, v) { super.source(out, chain, v); if (!this.quiet) this.reread = true; this.#send(`s${+out}${chain}`, live.source(out, chain, v)); }
  io(out, chain, which, v) { super.io(out, chain, which, v); this.#send(`io${+out}${chain}${which}`, live.ioParam(out, chain, which, v)); }
  split(v) { super.split(v); if (!this.quiet) this.reread = true; this.#send('split', live.node(false, v)); }
  mix(v) { super.mix(v); if (!this.quiet) this.reread = true; this.#send('mix', live.node(true, v)); }
  splitMode(v) { super.splitMode(v); this.reread = true; this.#send('mode', live.splitMode(v)); }
  splitParam(i, v) { super.splitParam(i, v); this.#send(`sp${i}`, live.nodeParam(false, i, v)); }
  mixParam(i, v) { super.mixParam(i, v); this.#send(`mp${i}`, live.nodeParam(true, i, v)); }
  route(type) {
    const d = this.rt.d, serial = d.getInt16(2, true) === 5;
    this.#silent(() => super.route(type)); this.reread = true;
    const s = this.rt.b[456], m = this.rt.b[457], [b, oa, ob] = [2, 4, 6].map((o) => d.getInt16(o, true));
    if (type !== 'Serial') { if (serial) this.#send('r0', live.source(false, 1, 6)); this.#send('r1', live.node(false, s)); this.#send('r2', live.node(true, m)); }
    if (b !== 6 || !(s <= 6)) this.#send('r3', live.source(false, 1, b));
    if (type !== 'Serial') this.#send('r4', live.source(true, 0, oa));
    this.#send('r5', live.source(true, 1, ob));
    if ((type === 'Parallel' || type === 'A/B-Y')) this.#send('r6', live.ioParam(false, 1, 0, d.getFloat32(8 + 4 * (28 + b * 4), true)));
  }
  name() { throw new NotLive('not possible on the pedal yet: the name is stored with the patch'); }
}
