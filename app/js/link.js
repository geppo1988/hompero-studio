// Read-only link to the pedal, on top of the dtnprt transport. A "set" message (kind 0x12) is refused here unless
// editing is on and the command is in LIVE (live.js).
// All requests below are in the Stage captures of jpfaria/hotone-ampero-2 (see RE/docs/stage_commands.md).
import { AmperoDevice, requestMidi, listPorts } from './engine/device.js';
import { KIND_GET, cString, rd32 } from './engine/protocol.js';
import { PATCHES, sections } from './stage.js';
import { STAGE, profileOf, completePatch, patchSize } from './profile.js';
import { settingMessage, eqMessage, eqSwitchMessage, eqOutputMessage, isSettingMessage, settingChanges } from './globals.js';
import { LIVE, SAVE, WRITE, SET, live, LiveEditor } from './live.js';

export const GET = { PATCH: 0x01000000, INDEX: 0x00090000, SCENE: 0x03000001, FIRMWARE: 0x03000005, PATCH_NAMES: 0x01080000,
  IR_NAMES: 0x04000003, NAM_NAMES: 0x08000003, CLONE_NAMES: 0x07000003 };
export const UPLOAD = { NAM: 0x08000000, IR: 0x04000000 }; // payloads in engine/protocol.js namPayload / irPayload
const SLOW = new Set([SET.MODEL, SET.ORDER, SET.IN_SOURCE, SET.OUT_SOURCE, SET.SPLIT, SET.MIX, SET.SPLIT_MODE]); // the pedal rebuilds the chain
const NONE = new Uint8Array(0);

class ReadOnlyDevice extends AmperoDevice {
  saveTo = null; writeTo = null; uploadTo = null; // uploadTo = [cmd, offset, value]: one upload into one slot
  _send(cmd, payload, kind) {
    if (kind !== KIND_GET && !(this.editing && (LIVE.has(cmd) || isSettingMessage(cmd, payload, this.profile?.id) || (cmd === SAVE && this.saveTo !== null && rd32(payload, 0) === this.saveTo) || (cmd === WRITE && this.writeTo !== null && rd32(payload, 0) === this.writeTo) || (this.uploadTo && cmd === this.uploadTo[0] && rd32(payload, this.uploadTo[1]) === this.uploadTo[2])))) throw new Error('blocked: this version only reads from the pedal');
    return super._send(cmd, payload, kind);
  }
}

/** Equal apart from four bytes that the pedal itself rewrites in patches that were never edited: a state in tag 1, the parameter of unused quick knobs. */
export function samePatch(a, b) {
  const x = sections(a), y = sections(b), own = (t, i) => (t === 1 && i === 0) || (t === 2 && i > 2 && x.get(2)[i - 3] === 255);
  return a.length === b.length && [...x].every(([t, s]) => y.get(t)?.length === s.length && s.every((v, i) => v === y.get(t)[i] || own(t, i)));
}

/** Keys of LiveEditor messages that belong to the whole patch, not to one scene: effect (m), order, quick knobs, footswitch jobs,
 * EXP targets, inputs / outputs, split / mix and routing. The others (p…, power, volume, tempo, name…) act on the scene that plays. */
export const WIDE = /^(m\d+|order|q\d|fs\d?|et\d+|er\d+|s\d\d|io\d+|split|mix|mode|sp\d|mp\d|r\d)$/;

export class StageLink extends EventTarget {
  /** USB (Web MIDI) by default; `ports` = {input, output} from ble.js for Bluetooth. */
  static async connect(log, ports = null) {
    const { input, output } = ports ?? listPorts(await requestMidi());
    if (!input || !output) throw new Error('No Ampero MIDI port found. Check the USB cable and that the pedal is on.');
    const link = new StageLink(new ReadOnlyDevice(input, output));
    link.bluetooth = Boolean(ports?.bluetooth);
    if (link.bluetooth) { link.dev.frameDelayMs = 8; link.dev.bluetooth = true; } // Bluetooth: a short gap between frames, like the CFW pacer
    link.dev.addEventListener('log', (e) => log(e.detail));
    try {
      await link.dev.open();
      link.index = await link.currentIndex();
      link.first = await link.readPatch(link.index); // refuses anything that is not a Stage or an Ampero II
      link.profile = profileOf(link.first); // an Ampero II is editable but untested: the app asks first (app.js connect)
    } catch (e) {
      link.dev.close();
      throw e;
    }
    link.dev.addEventListener('close', () => link.dispatchEvent(new Event('close')));
    link.dev.addEventListener('notify', (e) => link.onNotify(e.detail));
    return link;
  }

  constructor(dev) {
    super();
    this.dev = dev;
    this.demo = false; this.pending = new Map(); this.pumping = null; this.profile = STAGE;
  }

  get firmware() { return this.dev.firmware; }

  /** The pedal sends the whole patch by itself when it is changed with the footswitches. */
  onNotify({ cmd, payload }) {
    if (cmd === 0x00080003 && payload.length) { this.dispatchEvent(new CustomEvent('mode', { detail: payload[0] === 1 ? 'stomp' : 'patch' })); return; } // MODE footswitch
    if (cmd === 0x03000003 && payload.length) { this.dispatchEvent(new CustomEvent('dirty', { detail: payload[0] === 1 })); return; } // 1 = edited, 0 = as stored
    if (cmd !== GET.PATCH || payload.length < 8) return;
    const raw = payload.slice(4);
    try { sections(raw); } catch { return; }
    this.pending.clear(); // meant for the patch that was active before
    this.dispatchEvent(new CustomEvent('patch', { detail: { index: rd32(payload, 0), raw } }));
  }

  // ---- live editing: the edit buffer of the active patch only, nothing is saved
  get editing() { return this.dev.editing === true; }
  /** Only on a device with profile.live; the app turns it off again when the user keeps an untested pedal read only. */
  set editing(on) { this.dev.editing = Boolean(on) && this.profile.live; if (!this.dev.editing) this.pending.clear(); }
  editor(raw, scene) { return new LiveEditor(raw, scene); }
  /** Sends the newest value of every control, one message at a time, at a pace the pedal can follow.
   * scene = the scene that plays (0 = scene 1), for the changes that belong to the whole patch (see WIDE). */
  push(messages, scene = null) {
    if (scene !== null) this.playing = scene;
    for (const [k, m] of messages) { this.pending.delete(k); this.pending.set(k, m); }
    return (this.pumping ??= this.#pump().finally(() => { this.pumping = null; }));
  }
  async #pump() {
    // Stomp: patches have 3 scenes, but footswitch jobs Scene 4/5 still take it there, and any edit then stops its firmware
    // (dtnprt FORMAT.md 6.6). Look first; nothing is sent outside scenes 1-3.
    if (this.profile.id === 'stomp' && this.pending.size && this.editing && (await this.get(GET.SCENE))[0] >= this.profile.scenes) {
      this.pending.clear();
      throw new Error('The Stomp is in scene 4 or 5, which its patches do not have: nothing was sent. Go to scene 1, 2 or 3 on the pedal first.');
    }
    const hop = async (n) => { await this.dev.send(...live.scene(n)); await new Promise((r) => setTimeout(r, 150)); };
    try {
      while (this.pending.size && this.editing) {
        const [k, m] = this.pending.entries().next().value, wide = WIDE.test(k);
        // the Stage firmware takes a new effect only in scene 1: in scene 3 it stopped with "SceneNum == SCENE_1"
        // (PresetInterface.c line 2279, V1.7.0, 2026-12-19). Patch-wide changes go to scene 1, then back.
        if (wide && this.playing > 0 && !this.hopped) { await hop(0); this.hopped = true; }
        if (!wide && this.hopped) { await hop(this.playing); this.hopped = false; }
        this.pending.delete(k); await this.dev.send(...m); await new Promise((r) => setTimeout(r, SLOW.has(m[0]) ? 300 : 40));
      }
    } finally {
      if (this.hopped) { this.hopped = false; await hop(this.playing); }
    }
  }
  /** Stores the edit buffer in the active patch, under this name. No other patch number is possible. */
  async savePatch(index, name) {
    const message = live.save(index, name);
    await this.push([]);
    if (await this.currentIndex() !== index) throw new Error('the pedal is on another patch');
    this.dev.saveTo = index;
    try { await this.dev.send(...message); await new Promise((r) => setTimeout(r, 900)); } finally { this.dev.saveTo = null; }
    const now = await this.readPatch(index), stored = (await this.patchNames())[index];
    if (stored !== cString(message[1], 4, 17)) throw new Error(`the pedal did not confirm the save (name in the list: ${stored})`);
    return now;
  }
  /** Writes a whole patch (backup or .prst file) into place index and reads it back. The pedal ends on that patch. */
  async restorePatch(index, file) {
    const raw = completePatch(file) ?? file, s = sections(raw); // Hotone's .prst files are shorter than what the pedal wants
    if (!this.profile.live || profileOf(raw) !== this.profile) throw new Error('this patch comes from another firmware or device');
    if (raw.length !== patchSize(this.profile) || // Stage 7701 bytes, scenes 6439
      s.get(5).length !== this.profile.sc.SIZE) throw new Error('this patch comes from another firmware or device');
    if (!Number.isInteger(index) || index < 0 || index >= PATCHES) throw new Error(`unexpected patch number ${index}`);
    await this.push([]);
    this.dev.writeTo = index;
    try { await this.dev.writePreset(index, raw); } finally { this.dev.writeTo = null; }
    await new Promise((r) => setTimeout(r, 400));
    const now = await this.readPatch(index);
    if (!samePatch(raw, now)) throw new Error('the pedal holds something else than the backup: compare the patch before you go on');
    return now;
  }
  /** Puts a NAM model (NAMB bytes) or an IR (2048 samples) into slot 0.. of the pedal, then reads the list back. */
  async uploadFile(kind, slot, name, data, onProgress = null) {
    const nam = kind === 'nam';
    if (!Number.isInteger(slot) || slot < 0 || slot >= (nam ? 30 : 50)) throw new Error(`unexpected slot ${slot}`);
    await this.push([]);
    this.dev.uploadTo = nam ? [UPLOAD.NAM, 4, slot] : [UPLOAD.IR, 0, 30 + slot];
    this.dev.progress = onProgress;
    try { await (nam ? this.dev.uploadNam(slot, name, data) : this.dev.uploadIr(slot, name, data)); } finally { this.dev.uploadTo = null; this.dev.progress = null; }
    await new Promise((r) => setTimeout(r, 300));
    const list = nam ? await this.namNames() : await this.irNames();
    if (list[slot] !== name) throw new Error(`the pedal did not confirm the file (the list shows "${list[slot] || 'empty'}")`);
    return list;
  }
  /** Setting ids exist for the Stage (tried), the Ampero II and the Stomp (from third-party captures, not tried by us). */
  _settingsOk() { if (!['stage', 'ampero2', 'stomp'].includes(this.profile.id)) throw new Error(`${this.profile.name}: settings are read only`); }
  /** Writes one setting, reads its page back and returns it. The pedal keeps settings at once, without a save. */
  async writeSetting(page, at, v) {
    this._settingsOk();
    await this.push([['setting', settingMessage(page, at, v, this.profile?.id)]]); await new Promise((r) => setTimeout(r, 150));
    const now = await this.globalPage(page);
    if (now[at] !== (v & 255)) throw new Error(`the pedal did not take the setting (it holds ${now[at]})`);
    return now;
  }
  /** Global EQ main switch (0/1), then reads page 3 back. */
  async writeEqSwitch(on) {
    this._settingsOk();
    await this.push([['eq:main', eqSwitchMessage(on)]]); await new Promise((r) => setTimeout(r, 150));
    const now = await this.globalPage(3);
    if ((new DataView(now.buffer, now.byteOffset, now.byteLength).getFloat32(0, true) >= 0.5 ? 1 : 0) !== on) throw new Error('the pedal did not take the Global EQ switch');
    return now;
  }
  /** Which outputs the Global EQ works on (0 unbal., 1 bal., 2 all), then reads page 3 back. */
  async writeEqOutput(v) {
    this._settingsOk();
    await this.push([['eq:output', eqOutputMessage(v)]]); await new Promise((r) => setTimeout(r, 150));
    const now = await this.globalPage(3);
    if (now.length < 148 || Math.round(new DataView(now.buffer, now.byteOffset, now.byteLength).getFloat32(144, true)) !== v) throw new Error('the pedal did not take the Global EQ output');
    return now;
  }
  /** Writes fields of the Global EQ, {field: value}, and reads the page back. ('main' = the main switch, 'output' = the outputs.) */
  async writeEq(fields) {
    this._settingsOk();
    const { main, output, ...rest } = fields;
    if (main !== undefined) await this.writeEqSwitch(main);
    if (output !== undefined) await this.writeEqOutput(output);
    fields = rest; if (!Object.keys(fields).length) return this.globalPage(3);
    const list = Object.entries(fields).map(([i, v]) => [`eq:${i}`, eqMessage(+i, v)]);
    await this.push(list); await new Promise((r) => setTimeout(r, 150));
    const now = await this.globalPage(3), d = new DataView(now.buffer, now.byteOffset, now.byteLength);
    if (Object.entries(fields).some(([i, v]) => d.getFloat32(4 * (+i + 1), true) !== Math.fround(v))) throw new Error('the pedal did not take the Global EQ value');
    return now;
  }
  async settingPages() { const pages = {}; for (const n of [1, 2, 3, 6, 7, 8, 10]) pages[n] = await this.globalPage(n); return pages; }
  /** Puts the settings of a backup back, one at a time, only those that differ and can be written. */
  async restoreSettings(want) {
    const { list, eq, skipped } = settingChanges(await this.settingPages(), want, this.profile?.id);
    for (const x of list) await this.writeSetting(x.page, x.at, x.v);
    if (Object.keys(eq).length) await this.writeEq(eq);
    return { changed: list.length + Object.keys(eq).length, skipped };
  }
  /** MODE footswitch: CC 28 of Hotone's MIDI list (0-63 Patch Mode, 64-127 Stomp Mode). Only while editing is on. */
  setMode(stomp) {
    if (!this.editing) throw new Error('blocked: this version only reads from the pedal');
    this.dev.controlChange(28, stomp ? 127 : 0);
  }
  async goScene(n) { await this.push([]); await this.push([['scene', live.scene(n)]]); await new Promise((r) => setTimeout(r, 150)); }

  get(cmd, payload = NONE, timeout = 3000) { return this.dev.request(cmd, payload, { timeout, retries: 1 }); }

  async currentIndex() {
    const i = rd32(await this.get(GET.INDEX), 0);
    if (i >= PATCHES) throw new Error(`unexpected patch number ${i}`);
    return i;
  }

  async currentScene() { const p = await this.get(GET.SCENE); return p[0] < this.profile.scenes ? p[0] : 0; }

  /** Asking for another patch makes the pedal switch to it. */
  async readPatch(i) {
    const raw = await this.dev.readPreset(i); sections(raw);
    if (this.first && profileOf(raw) !== this.profile) throw new Error('this patch is from another device model');
    return raw;
  }

  async names(cmd, count, size, from = 0) {
    const p = await this.get(cmd, NONE, 5000);
    return Array.from({ length: count }, (_, i) => (p[from + size * i] === 0xff ? '' : cString(p, from + size * i, size)));
  }

  patchNames() { return this.names(GET.PATCH_NAMES, PATCHES, 17, 600); }
  irNames() { return this.names(GET.IR_NAMES, 50, 32); }
  namNames() { return this.names(GET.NAM_NAMES, 30, 17); }
  cloneNames() { return this.names(GET.CLONE_NAMES, 30, 17); }
  /** No payload: that is the form used on a Stage (the Stomp tools add a page number). */
  globalPage(n) { return this.get(n << 16); }
  close() { this.dev.close(); }
}
