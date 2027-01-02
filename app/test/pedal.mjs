// A simulated Ampero II Stage for the tests: MIDI frames in and out, 300 patches, the edit buffer, live changes, Save, settings and
// uploads. It keeps the rules that matter: reading another patch drops what was not saved, a new effect is taken only in scene 1.
import { Reassembler, encodeTransfer, KIND_GET, KIND_SET, u32le, rd32, concat, cString } from '../js/engine/protocol.js';
import { sections } from '../js/stage.js';
import { PatchEditor } from '../js/edit.js';
import { effect } from '../js/library.js';

export class Pedal {
  constructor(demo, pages = {}) {
    this.demo = demo; this.patches = Array.from({ length: 300 }, (_v, i) => demo.patches[i] ?? demo.empty); this.index = 1; this.scene = 0; this.buffer = this.patches[1]; this.dirty = false;
    this.writes = []; this.saves = []; this.lives = []; this.settings = []; this.uploads = []; this.wrong = []; this.fail = null; this.mute = false; this.heard = new Set(); this.pages = pages; this.ir = ['My IR', ...Array(49).fill('')]; this.nam = ['My NAM', ...Array(29).fill('')];
    this.asm = new Reassembler((t) => { try { this.on(t); } catch (e) { this.wrong.push(e.message); } }, (e) => { this.wrong.push(e.message); });
    this.input = Object.assign(new EventTarget(), { name: 'Ampero II Stage', open: async () => {}, close: async () => {}, state: 'connected' });
    this.output = Object.assign(new EventTarget(), { name: 'Ampero II Stage', open: async () => {}, close: async () => {}, state: 'connected', send: (m) => { if (m.length > 12 && m[3] === 0x4d) this.asm.push(Uint8Array.from(m)); } });
  }
  answer(cmd, payload) { if (this.mute) return; for (const f of encodeTransfer(cmd, payload, KIND_SET)) setTimeout(() => this.input.dispatchEvent(Object.assign(new Event('midimessage'), { data: f })), 0); }
  select(i) { if (i !== this.index) { this.index = i; this.scene = 0; this.buffer = this.patches[i]; this.#dirty(false); } }
  #dirty(on) { if (this.dirty !== on) { this.dirty = on; this.answer(0x03000003, Uint8Array.of(on ? 1 : 0)); } }
  /** The player presses a footswitch: the pedal sends the new patch by itself. */
  foot(i) { this.index = i; this.scene = 0; this.buffer = this.patches[i]; this.dirty = false; this.answer(0x01000000, concat(u32le(i), this.buffer)); }
  #names(list, size) { const b = new Uint8Array(size * list.length); list.forEach((n, i) => { if (n) b.set(new TextEncoder().encode(n).slice(0, size - 1), size * i); else b.fill(255, size * i, size * (i + 1)); }); return b; }
  on({ cmd, payload, kind }) {
    this.heard.add(cmd.toString(16)); if (this.mute) return;
    if (kind === KIND_GET) {
      if (cmd === 0x03000005) this.answer(cmd, new TextEncoder().encode('V1.7.0\0'));
      else if (cmd === 0x00090000) this.answer(cmd, u32le(this.index));
      else if (cmd === 0x03000001) this.answer(cmd, Uint8Array.of(this.scene, 0, 0, 0));
      else if (cmd === 0x01000000) { this.select(rd32(payload, 0)); this.answer(cmd, concat(u32le(this.index), this.buffer)); }
      else if (cmd === 0x01080000) { const b = new Uint8Array(600 + 17 * 300); this.patches.forEach((p, i) => b.set(sections(p).get(1).subarray(4, 21), 600 + 17 * i)); this.answer(cmd, b); }
      else if (cmd === 0x04000003) this.answer(cmd, this.#names(this.ir, 32));
      else if (cmd === 0x08000003) this.answer(cmd, this.#names(this.nam, 17));
      else if (cmd === 0x07000003) this.answer(cmd, this.#names(Array(30).fill(''), 17));
      else if (!(cmd & 0xffff) && this.pages[cmd >> 16]) this.answer(cmd, this.pages[cmd >> 16]);
      else if (cmd === 0x05000017) return; // the greeting of the editor: no answer needed
      else throw new Error(`unknown request ${cmd.toString(16)}`);
      return;
    }
    const d = new DataView(payload.buffer, payload.byteOffset, payload.byteLength), f = (o) => d.getFloat32(o, true);
    if (cmd === 0x03000001) { this.scene = payload[0]; return; }
    if (cmd === 0x01000001) {
      const i = rd32(payload, 0); this.writes.push(i);
      if (this.fail === this.writes.length) return; // the pedal stays silent
      this.patches[i] = payload.slice(4); if (i === this.index) { this.buffer = this.patches[i]; this.#dirty(false); } this.answer(0x06000000, concat(u32le(cmd), u32le(1), u32le(i))); return;
    }
    if (cmd === 0x05000000) { const i = rd32(payload, 0); if (i !== this.index) throw new Error('save into another place'); this.saves.push(i); const e = new PatchEditor(this.buffer); e.name(cString(payload, 4, 17)); this.buffer = this.patches[i] = e.raw; this.#dirty(false); return; }
    if (cmd === 0x08000000) { const s = rd32(payload, 4); this.nam[s] = cString(payload, 8, 16); this.uploads.push(['nam', s]); this.answer(0x06000000, concat(u32le(cmd), u32le(1), u32le(s))); return; }
    if (cmd === 0x04000000) { const s = rd32(payload, 0); this.ir[s - 30] = cString(payload, 4, 32); this.uploads.push(['ir', s - 30]); this.answer(0x06000000, concat(u32le(cmd), u32le(1), u32le(s))); return; }
    const page = cmd >>> 16;
    if (page < 0x0100 && this.pages[page]) { // a setting: one byte, or the Global EQ
      const b = this.pages[page].slice(), v = new DataView(b.buffer); this.settings.push([cmd, [...payload]]);
      if (cmd === 0x00030001) v.setFloat32(0, payload[0], true); else if (cmd === 0x00030003) v.setFloat32(144, payload[0], true); else if (cmd === 0x00030002) v.setFloat32(4 * (d.getUint32(0, true) + 1), f(4), true);
      else if (page === 7 && payload.length === 4) b[{ 1: 0, 2: 2, 3: 4 }[cmd & 0xffff] + payload[0]] = payload[2]; else b[(cmd & 0xffff) === 6 && page === 7 ? 15 : (cmd & 0xffff) - 1] = payload[0];
      this.pages[page] = b; return;
    }
    // ---- live changes: the edit buffer only
    const e = new PatchEditor(this.buffer), at = (slot) => [...e.fx.b.subarray(0, 12)].indexOf(slot), u = (o) => d.getUint16(o, true), n = this.scene;
    const only1 = () => { if (n) throw new Error(`firmware stop: ${cmd.toString(16)} in scene ${n + 1}`); };
    const own = (s) => { if (s !== n) throw new Error(`a change for scene ${s + 1} while scene ${n + 1} plays`); };
    switch (cmd) {
      case 0x01040002: { only1(); const pos = at(payload[0]), code = d.getUint32(2, true); if (payload[1] === 255) e.remove(pos); else { const x = effect(code); if (!x) throw new Error('firmware stop: unknown effect'); if (x.category !== payload[1] && x.category !== undefined) throw new Error('firmware stop: wrong category'); e.effect(pos, code, payload[1], x.params); } break; }
      case 0x01040003: { const x = effect(e.fx.d.getUint32(24 + 4 * payload[0], true)); if (!x?.params.some((q) => q.id === payload[2])) throw new Error('a parameter that the effect does not have'); e.param([n], at(payload[0]), payload[2], f(4)); break; }
      case 0x01090004: own(payload[0]); for (let s = 0; s < 12; s++) if (e.sc.b[e.L.ON + 12 * n + s] !== payload[1 + s] && at(s) >= 0) e.power([n], at(s), payload[1 + s] === 1); break;
      case 0x01090001: own(u(0)); e.volume([n], u(2)); break;
      case 0x01090002: own(u(0)); e.tempo([n], u(2)); break;
      case 0x01090007: e.sceneName(payload[0], cString(payload, 4, 8)); break;
      case 0x01040001: only1(); e.fx.b.set(payload.subarray(0, 12)); break;
      case 0x01020001: only1(); e.quick(payload[0], payload[1], payload[1] < 12 ? payload[7] : 0); break;
      case 0x01030001: only1(); e.fs.b.set(payload); break;
      case 0x01070001: only1(); for (let p = 0; p < 12; p++) e.ct.b[e.profile.ctrl(payload[0]) + p] = payload[1 + p]; break;
      case 0x01060002: { only1(); const i = payload[0] * 4 + payload[1]; e.ex.b[e.profile.ex.POS + i] = payload[2]; e.ex.b[e.profile.ex.PARAM + i] = payload[2] < 12 ? payload[8] : 0; break; }
      case 0x01060003: { only1(); const X = e.profile.ex, i = u(0) * 4 + u(2); [X.MIN, X.MAX, X.CURVE, X.AUTO, X.TIME].forEach((o, k) => e.ex.d.setFloat32(o + 4 * i, f(4 + 4 * k), true)); break; }
      case 0x01050001: only1(); e.source(false, u(0), u(2)); if (u(0) === 1 && u(2) === 5) { e.split(6); e.mix(255); e.source(true, 0, 2); } break; // chain B after chain A: the pedal sets the other ends itself
      case 0x01050002: only1(); e.source(true, u(0), u(2)); break;
      case 0x01050003: only1(); e.io(false, u(0), u(2), f(4)); break;
      case 0x01050004: only1(); e.io(true, u(0), u(2), f(4)); break;
      case 0x01050005: only1(); e.split(d.getUint32(0, true) & 255); break;
      case 0x01050006: only1(); e.mix(d.getUint32(0, true) & 255); break;
      case 0x01050007: only1(); e.splitMode(d.getUint32(0, true)); break;
      case 0x01050009: only1(); e.splitParam(d.getUint32(0, true), f(4)); break;
      case 0x0105000a: only1(); e.mixParam(d.getUint32(0, true), f(4)); break;
      default: throw new Error(`unknown message ${cmd.toString(16)}`);
    }
    this.lives.push(cmd); this.buffer = e.raw; this.#dirty(true);
  }
}
