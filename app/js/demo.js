// Demo pedal: invented patches, one for each chain type. Same interface as StageLink.
import { decodePatch } from './stage.js';
import { STAGE, profileOf, profileByCode, completePatch, patchSize } from './profile.js';
import { readZip } from './engine/zip.js';
import { decodePrst } from './engine/prst.js';

const enc = new TextEncoder(), _ = null;
const FX = { gate: [0, 27], comp: [0, 3], wah: [2, 83886088], od: [3, 50331648], noble: [3, 50331732], clean: [4, 117440516], chime: [4, 117440551],
  rock: [4, 117440565], cab: [6, 150994944], geq: [8, 16777283], chorus: [9, 67108879], dly: [10, 184549429], ping: [10, 184549411],
  plate: [11, 201326614], velvet: [11, 201326616], vol: [15, 100663299] };

/** One invented patch in the layout of profile pr (Stage, Ampero II or Stomp, profile.js). */
function build(lib, { name, blocks = [], split = 255, mix = 255, inp = [0, 6], out = [0, 3], scenes = [], fs = [], exp = [], quick = [], midi = [], change = [] }, pr = STAGE) {
  const parts = [], L = pr.sc, N = pr.scenes, F = pr.footswitches;
  const sec = (tag, len) => { const b = new Uint8Array(len); parts.push([tag, b]); return [b, new DataView(b.buffer)]; };
  const [d0] = sec(0, 10);
  if (pr !== STAGE) d0.set(pr.descriptor); // the Stage demo keeps the zeros it always had
  const [info] = sec(1, 101);
  info[0] = 4; info.set(enc.encode(name), 4);
  const [kn] = sec(2, 6);
  kn.fill(255, 0, 3); quick.forEach(([p, q], i) => { kn[i] = p; kn[3 + i] = q; });
  const [sw] = sec(3, pr.fsBytes);
  sw.fill(255, 0, pr === STAGE ? 12 : 2 * F); fs.forEach((f, i) => { sw[i] = Array.isArray(f) ? [12, 32, 33, 34, 35, 36, 37][i] : f; }); // Ampero II: press, hold; the 3 pair bytes stay 0 (not known)
  if (pr.id === 'stomp') sw.set([0x10, 0x0f], 6); // Stomp: the two pair bytes of every Stomp sample (dtnprt)
  const [fx, dfx] = sec(4, 72);
  fx.fill(255); for (let i = 0; i < 12; i++) fx[i] = i;
  const [sc, ds] = sec(5, L.SIZE);
  const put = (s, p, id, v) => ds.setFloat32(4 * ((s * 12 + p) * 25 + id), v, true);
  for (let p = 0; p < 12; p++) {
    const b = FX[blocks[p]];
    if (!b) continue;
    fx[12 + p] = b[0]; dfx.setUint32(24 + 4 * p, b[1], true);
    for (let s = 0; s < N; s++) {
      for (const q of lib.algs[b[1]].p) put(s, p, q.i, q.d);
      sc[L.ON + 12 * s + p] = scenes[s]?.off?.includes(p) ? 0 : 1;
    }
  }
  change.forEach((c) => put(...c));
  for (let s = 0; s < N; s++) {
    ds.setUint16(L.VOL + 2 * s, scenes[s]?.vol ?? 60, true); ds.setUint16(L.TEMPO + 2 * s, 120, true);
    sc.set(enc.encode((scenes[s]?.name ?? `Scene ${s + 1}`).slice(0, 7)), L.NAMES + 8 * s);
  }
  sc.fill(255, L.F_VOLUME, L.NAMES); // all scenes follow scene 1, then the ones that differ get their own value
  const own = (n, flag) => { sc[flag] &= ~(1 << n); sc[L.TOUCHED + n] = 1; };
  for (let n = 1; n < N; n++) {
    if (ds.getUint16(L.VOL + 2 * n, true) !== ds.getUint16(L.VOL, true)) own(n, L.F_VOLUME);
    for (let p = 0; p < 12; p++) {
      if (sc[L.ON + 12 * n + p] !== sc[L.ON + p]) own(n, L.POWER + p);
      for (let q = 0; q < 25; q++) if (ds.getFloat32(4 * ((n * 12 + p) * 25 + q), true) !== ds.getFloat32(4 * (p * 25 + q), true)) own(n, L.PARAM + 25 * p + q);
    }
  }
  const [rt, dr] = sec(6, 540);
  inp.forEach((v, i) => dr.setInt16(2 * i, v, true)); out.forEach((v, i) => dr.setInt16(4 + 2 * i, v, true));
  rt[456] = split; rt[457] = mix;
  [100, 100, 100, 0].forEach((v, i) => dr.setFloat32(460 + 4 * i, v, true)); [100, 0, 100, 0, 0, 50, 0].forEach((v, i) => dr.setFloat32(500 + 4 * i, v, true));
  const X = pr.ex, [ex, de] = sec(7, X.FULL);
  ex.fill(255, X.POS, X.MIN); ex[0] = ex[1] = 1;
  for (let i = 0; i < X.T; i++) { de.setFloat32(X.MAX + 4 * i, 100, true); de.setFloat32(X.TIME + 4 * i, 600, true); }
  for (const [e, t, p, q, min, max, auto] of exp) {
    const i = e * 4 + t;
    ex[X.POS + i] = p; ex[X.PARAM + i] = q; de.setFloat32(X.MIN + 4 * i, min, true); de.setFloat32(X.MAX + 4 * i, max, true); de.setFloat32(X.AUTO + 4 * i, auto ? 1 : 0, true);
  }
  const [ct] = sec(8, 13 * F);
  fs.forEach((f, i) => Array.isArray(f) && f.forEach((p) => { ct[pr.ctrl(i) + p] = 1; }));
  const [mi] = sec(9, pr.lengths[9][0]);
  for (let i = 0; i < mi.length / 3; i++) mi[3 * i] = 255;
  midi.forEach((m, i) => mi.set(m, 3 * (pr.patchMidi + i)));
  const raw = new Uint8Array(parts.reduce((n, [, b]) => n + 8 + b.length, 0)), dv = new DataView(raw.buffer);
  let o = 0;
  for (const [t, b] of parts) { dv.setUint32(o, t, true); dv.setUint32(o + 4, b.length, true); raw.set(b, o + 8); o += 8 + b.length; }
  return raw;
}

const THREE = [{ name: 'Clean', off: [2], vol: 60 }, { name: 'Crunch', vol: 58 }, { name: 'Lead', vol: 66 }];
const PATCH = [
  { name: 'Twin Split', blocks: ['gate', 'comp', 'od', 'clean', 'cab', 'geq', _, _, 'chime', 'cab', 'chorus'], split: 2, mix: 5, scenes: THREE,
    fs: [27, 28, 29, [2], [8, 9], [10], 13], quick: [[3, 0], [8, 0], [12, 0]], change: [[2, 2, 0, 80], [1, 3, 0, 45], [2, 3, 0, 60]] },
  { name: 'Long Chain', blocks: ['gate', 'wah', 'od', 'rock', 'cab', 'vol', 'geq', 'dly', 'velvet'], split: 6, inp: [0, 5], out: [2, 0],
    scenes: [{ name: 'Clean', off: [1, 2] }, { name: 'Crunch', off: [1] }, { name: 'Lead', off: [1], vol: 68 }], fs: [27, 28, 29, [2], [7], 41, 13],
    exp: [[0, 0, 1, 0, 0, 100, true], [1, 0, 5, 0, 0, 100]], change: [[2, 7, 0, 35]] },
  { name: 'Stage + Desk', blocks: ['gate', 'noble', 'chime', 'cab', 'plate', _, _, 'geq'], split: 3, out: [5, 4], scenes: THREE, fs: [27, 28, 29, [1], [4], 16, 15], midi: [[0, 128, 5]] },
  { name: 'Guitar + Aux In', blocks: ['comp', 'clean', 'cab', _, 'plate', _, 'geq', 'comp'], mix: 4, inp: [0, 1], scenes: [{ name: 'Song' }], fs: [[0], [4]] },
  { name: 'Gate Trouble', blocks: ['gate', 'od', 'rock', _, 'ping', 'od'], inp: [2, 6], fs: [[8], 28] },
];
/** The Ampero II demo: four footswitches and four scenes (layout from RE/KNOWLEDGE_BASE.md of AmperoII). */
const PATCH2 = [
  { name: 'Twin Split', blocks: ['gate', 'comp', 'od', 'clean', 'cab', 'geq', _, _, 'chime', 'cab', 'chorus'], split: 2, mix: 5, scenes: [...THREE, { name: 'Solo', vol: 70 }],
    fs: [27, 28, [2], [8, 9]], change: [[2, 2, 0, 80], [1, 3, 0, 45], [2, 3, 0, 60], [3, 3, 0, 75]] },
  { name: 'Long Chain', blocks: ['gate', 'wah', 'od', 'rock', 'cab', 'vol', 'geq', 'dly', 'velvet'], split: 6, inp: [0, 5], out: [2, 0],
    scenes: [{ name: 'Clean', off: [1, 2] }, { name: 'Crunch', off: [1] }, { name: 'Lead', off: [1], vol: 68 }], fs: [27, 28, 29, 13],
    exp: [[0, 0, 1, 0, 0, 100, true], [1, 0, 5, 0, 0, 100]], change: [[2, 7, 0, 35]] },
  { name: 'Stage + Desk', blocks: ['gate', 'noble', 'chime', 'cab', 'plate', _, _, 'geq'], split: 3, out: [5, 4], scenes: THREE, fs: [[1], [4], 16, 15], midi: [[0, 128, 5]] },
];
/** The Stomp demo: three footswitches, three scenes, three quick knobs, EXP 1 and 2 (layout from dtnprt FORMAT.md). */
const PATCH3 = [
  { name: 'Three Scenes', blocks: ['gate', 'comp', 'od', 'rock', 'cab', 'chorus', 'dly', 'plate'], split: 6, inp: [0, 5], out: [2, 0], scenes: [{ name: 'Clean', off: [2] }, { name: 'Crunch' }, { name: 'Lead', vol: 68 }],
    fs: [27, 28, 29], quick: [[2, 0], [12, 0], [7, 1]], exp: [[0, 0, 12, 0, 0, 100], [1, 0, 6, 1, 0, 100]], change: [[2, 3, 0, 70]] },
  { name: 'Stomp Boxes', blocks: ['gate', 'wah', 'od', 'clean', 'cab', 'vol', 'chorus', 'ping', 'velvet'], split: 6, inp: [0, 5], out: [2, 0], scenes: [{ name: 'Rhythm' }, { name: 'Ambient', off: [2] }, { name: 'Boost', vol: 70 }],
    fs: [[2], [6, 7], 13], exp: [[0, 0, 1, 0, 0, 100, true], [1, 0, 5, 0, 0, 100]] },
  { name: 'Twin Amps', blocks: ['gate', 'od', 'rock', 'cab', _, _, 'chime', 'cab'], split: 2, mix: 4, scenes: [{ name: 'Left' }, { name: 'Both' }, { name: 'Right' }], fs: [27, 28, 29] },
];
const PAGE = { 1: [0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0, 1, 1, 1], 6: [3, 16, 16, 16, 0, 0, 0, 0],
  7: [0, 1, 41, 41, 16, 15, 16, 15, 0, 0, 0, 0, 0, 0, 51, 0, 120, 0], 8: [0, 1, 0, 1, 0, 0], 9: [0, 0, 0, 0], 10: [0, 40, 120, 0, 3, 0, 1, 129] };
const EQ = [1, 1, 90, .7, 0, 100, .7, 0, 0, 200, 1, 0, 1, 350, 1.2, -2.5, 0, 1000, 1, 0, 0, 4000, 1, 0, 0, 8000, .7, 0, 1, 9000, .7, 50, 0, 0, 0, 0, 2]; // ..., volume 50, 4 unused floats, output 2 = all outputs

export class DemoLink extends EventTarget {
  constructor(lib, profile = STAGE) {
    super();
    this.demo = true; this.title = this.firmware = profile === STAGE ? 'Demo' : `Demo ${profile.name}`; this.index = 0; this.profile = profile;
    this.list = ({ ampero2: PATCH2, stomp: PATCH3 })[profile.id] ?? PATCH;
    this.patches = this.list.map((p) => build(lib, p, profile)); this.empty = build(lib, { name: 'Empty' }, profile);
    this.lib = lib; this.first = this.patches[0]; this.files = {};
  }
  async currentIndex() { return this.index; }
  async currentScene() { return 0; }
  async readPatch(i) { this.index = i; return this.patches[i] ?? this.empty; }
  async patchNames() { return Array.from({ length: this.profile.patches }, (_v, i) => (this.patches[i] ? decodePatch(this.patches[i]).name : 'Empty')); }
  /** As StageLink.restorePatch: the whole patch into place i (reorder, a .prst file). The demo ends on that patch, as the pedal does. */
  async restorePatch(i, file, wait = 120) {
    const raw = completePatch(file) ?? file;
    if (this.copy) throw new Error('a backup opens for reading only');
    if (profileOf(raw) !== this.profile || raw.length !== patchSize(this.profile)) throw new Error('this patch comes from another firmware or device');
    if (!Number.isInteger(i) || i < 0 || i >= this.profile.patches) throw new Error(`unexpected patch number ${i}`);
    await new Promise((r) => setTimeout(r, wait)); // a little time, so the progress can be seen
    this.patches[i] = raw; this.index = i; return raw;
  }
  async irNames() { return [...(this.files.ir ??= ['Celestion V30 4x12', 'Greenback 2x12', 'Jensen 1x12', ...Array(47).fill('')])]; }
  async namNames() { return [...(this.files.nam ??= ['Plexi Crunch', 'Recto Lead', 'Tweed Edge', ...Array(27).fill('')])]; }
  async cloneNames() { return Array(30).fill(''); }
  /** Puts a NAM model or an IR into a slot (only the name is kept). Returns the new list. */
  async uploadFile(kind, slot, name, data, onProgress = null) {
    if (this.copy) throw new Error('a backup opens for reading only');
    await (kind === 'nam' ? this.namNames() : this.irNames()); // fills the lists
    for (let i = 1; i <= 12; i++) { await new Promise((r) => setTimeout(r, 120)); onProgress?.(i / 12); } // as a real upload looks
    await new Promise((r) => setTimeout(r, 400));
    this.files[kind][slot] = name;
    return [...this.files[kind]];
  }
  async globalPage(n) {
    if (n === 7 && this.profile !== STAGE) return Uint8Array.from([0, 41, 16, 15, 0, 0, 0, 51, 0, 120, 0]); // one jack; PATCH FS FUNC u32 51 at byte 7
    if (n !== 3) return Uint8Array.from(PAGE[n] ?? [0]);
    const b = new Uint8Array(148), d = new DataView(b.buffer);
    EQ.forEach((v, i) => d.setFloat32(4 * i, v, true));
    return b;
  }
  /** The demo keeps every change until the page is closed. */
  save(i, raw) { this.patches[i] = raw; }
  original(i) { return this.list[i] ? build(this.lib, this.list[i], this.profile) : this.empty; }
  close() { this.dispatchEvent(new Event('close')); }
}

/** A backup ZIP opened as if it were the pedal. Changes stay in the page: the file and the pedal are never touched. */
export class BackupLink extends DemoLink {
  static async open(lib, bytes) {
    const zip = await readZip(bytes), text = zip.get('manifest.json');
    const m = text && JSON.parse(new TextDecoder().decode(text));
    if (m?.format !== 'ampero2-stage-backup' || !m.patches?.length) throw new Error('this ZIP is not a Hompero Studio backup');
    // the model: written in every backup since 0.1.6; before that only Ampero II backups had it, so none means a Stage
    const pr = m.device ? profileByCode(m.device) : STAGE;
    if (!pr) throw new Error(`this backup is from a model the app does not know (${m.device})`);
    const link = new BackupLink(lib);
    link.copy = true; link.firmware = m.firmware; link.manifest = m;
    link.title = `Backup ${pr.name} ${new Date(m.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
    link.patches = []; link.pages = {};
    for (const p of m.patches) link.patches[p.index] = decodePrst(zip.get(p.file));
    for (const [name, data] of zip) { const n = /^global\/page_(\d+)\.bin$/.exec(name); if (n) link.pages[+n[1]] = data; }
    link.index = m.active ?? m.patches[0].index; link.first = await link.readPatch(link.index); link.profile = pr;
    // no patch may be of another model: a mixed backup is refused whole (unknown sizes are left to restorePatch)
    if (link.patches.some((raw) => { const p = raw && profileOf(raw); return p && p !== pr; })) throw new Error(`this backup says ${pr.name}, but it holds patches of another model`);
    link.saved = [...link.patches];
    return link;
  }
  async patchNames() { return Array.from({ length: this.profile.patches }, (_v, i) => (this.patches[i] ? decodePatch(this.patches[i]).name : '')); }
  async irNames() { return this.manifest.lists.userIRs ?? super.irNames(); }
  async namNames() { return this.manifest.lists.nam ?? super.namNames(); }
  async cloneNames() { return this.manifest.lists.clones ?? super.cloneNames(); }
  async globalPage(n) { if (!this.pages[n]) throw new Error(`settings page ${n} is not in this backup`); return this.pages[n]; }
  original(i) { return this.saved[i] ?? this.empty; }
  /** Restore goes only to the same model: other models have other patch sizes and other setting ids. */
  checkFor(profile) {
    if (profile !== this.profile) throw new Error(`this backup is from an ${this.profile.name}, the pedal is an ${profile?.name ?? 'unknown model'}. Nothing was written`);
  }
}
