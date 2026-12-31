// Device profiles: what differs between the Ampero II Stage (MP-380), the Ampero II (MP-350, built-in pedal) and the
// Ampero II Stomp (MP-300, three footswitches, built-in pedal). One platform: same ARM and the same DSP build (KB item 18).
// Sources: ../../RE/KNOWLEDGE_BASE.md (Stage, tested on the owner's pedal) and ../../../AmperoII/RE/KNOWLEDGE_BASE.md (Ampero II:
// Hotone manual V1.4.0, MIDI list, a real MP-350 patch read by a third party). Pure data and functions, no DOM, no MIDI.
//
// The patch says which device made it: TLV section 0 holds 10 counts (footswitches, footswitch pairs, slots, EXP modes, CTRL,
// scenes, EXP, external EXP, MIDI per footswitch, patch MIDI). Stage 7 1 12 3 7 5 2 2 3 6, Ampero II 4 3 12 3 4 4 2 1 3 6,
// Stomp 3 2 12 2 3 3 1 1 3 6 (dtnprt FORMAT.md, every Stomp sample, file and device).

/** Byte offsets in TLV section 5 (scenes) for n scenes. Checked on the Stage (n = 5) and the Ampero II (n = 4), and the Stomp size (n = 3). */
export function sceneLayout(n) {
  const flags = 1216 * n;
  return {
    ON: 1200 * n, // u8 on[n][12]
    VOL: 1212 * n, // u16 volume[n]
    TEMPO: 1214 * n, // u16 tempo[n]
    TOUCHED: flags, // u8[n]: the scene has values of its own
    F_VOLUME: flags + n, F_TEMPO: flags + n + 1, POWER: flags + n + 2, PARAM: flags + n + 14, // follow bitmasks: bit s = scene s+1 follows scene 1
    NAMES: flags + n + 314, // char name[n][8]
    SIZE: 1225 * n + 314, // with the names; without them 40 bytes less (older files)
  };
}

/** Section 7 (expression pedals) for T targets (4 per pedal): u8 state[2], u8 pos[T], u8 param[T], f32 min[T], max[T], curve[T],
 * then on the device only f32 autoOff[T], offTime[T]. Stage and Ampero II T = 12 (266 bytes), Stomp T = 8 (178, file 114). */
export function expLayout(T) {
  return { T, pedals: T / 4, POS: 2, PARAM: 2 + T, MIN: 2 + 2 * T, MAX: 2 + 6 * T, CURVE: 2 + 10 * T, AUTO: 2 + 14 * T, TIME: 2 + 18 * T, FULL: 2 + 22 * T };
}

const base = (p) => {
  const sc = sceneLayout(p.scenes), fs = p.footswitches, ex = expLayout(p.expTargets ?? 12), first = p.firstBank ?? 1;
  return Object.freeze({
    ...p, sc, ex, patches: p.banks * p.perBank,
    // TLV section lengths (first = current firmware; others = older files, read only)
    lengths: { 1: [101], 2: [6], 3: [p.fsBytes], 4: [72], 5: [sc.SIZE, sc.SIZE - 8 * p.scenes], 6: [540], 7: [ex.FULL, ex.AUTO], 8: [fs * 13], 9: [3 * (3 * fs + 6)] },
    ctrl: (i) => fs + 12 * i, // section 8: u8 led[fs], then u8 slots[fs][12]
    patchMidi: 3 * fs, // section 9: 3 messages per footswitch, then 6 for the patch
    label: (i) => `A${String(Math.floor(i / p.perBank) + first).padStart(2, '0')}-${(i % p.perBank) + 1}`,
  });
};

export const STAGE = base({
  id: 'stage', name: 'Ampero II Stage', code: 'MP-380', descriptor: [7, 1, 12, 3, 7, 5, 2, 2, 3, 6],
  scenes: 5, footswitches: 7, fsBytes: 15, perBank: 5, banks: 60,
  quickKnobs: 3, expJacks: 2, builtInPedal: false, bluetooth: true, internet: true, ledStrip: true, modeSwitch: true, bankSwitches: true,
  factory: 'A01-1 to A21-5', empty: 'A26-1 to A60-5',
  live: true, tested: true, // every live command, save, restore, upload and setting in this app was tested on a Stage
});

export const AMPERO2 = base({
  id: 'ampero2', name: 'Ampero II', code: 'MP-350', descriptor: [4, 3, 12, 3, 4, 4, 2, 1, 3, 6],
  scenes: 4, footswitches: 4, fsBytes: 11, perBank: 4, banks: 75,
  quickKnobs: 0, expJacks: 1, builtInPedal: true, bluetooth: false, internet: false, ledStrip: false, modeSwitch: false, bankSwitches: false,
  factory: 'A01-1 to A31-4', empty: 'A32-1 to A75-4',
  // Same commands per a third-party capture (RenatoValentim), but nothing was tried by us on an Ampero II (owner 2026-12-18:
  // unlock it, users will test): editing is on, and the app warns at connect (tested: false) and offers read only.
  live: true, tested: false,
});

export const STOMP = base({
  id: 'stomp', name: 'Ampero II Stomp', code: 'MP-300', descriptor: [3, 2, 12, 2, 3, 3, 1, 1, 3, 6],
  scenes: 3, footswitches: 3, fsBytes: 8, perBank: 3, banks: 100, firstBank: 0, expTargets: 8,
  quickKnobs: 3, expJacks: 1, builtInPedal: true, bluetooth: false, internet: false, ledStrip: false, modeSwitch: false, bankSwitches: false,
  factory: 'A00-1 to A32-3', empty: 'A33-1 to A99-3', // 99 factory presets (dtnprt FORMAT.md 2.3), patches named A00-1 … A99-3
  // Facts from dtnprt (USB captures of a real Stomp V2.5.0, FORMAT.md) and the shared firmware (KB 18). Not tried by us.
  // The Stomp firmware stops with an error on footswitch jobs Ctrl 4-7 / Scene 4-5 and on any edit while it is in scene 4/5:
  // the app offers only the jobs the Stomp accepts and refuses changes in scene 4/5 (link.js).
  live: true, tested: false,
});

export const PROFILES = [STAGE, AMPERO2, STOMP];

/** TLV chain -> Map(tag -> bytes), or null when it is not a TLV chain. */
function tlv(raw) {
  const map = new Map(), d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  for (let o = 0; o < raw.length;) {
    if (o + 8 > raw.length) return null;
    const tag = d.getUint32(o, true), len = d.getUint32(o + 4, true);
    if (o + 8 + len > raw.length) return null;
    map.set(tag, raw.subarray(o + 8, o + 8 + len)); o += 8 + len;
  }
  return map;
}

const fits = (p, map) => Object.entries(p.lengths).every(([t, l]) => l.includes(map.get(+t)?.length));

/** The profile of a bare patch image (no u32 index), or null. Section 0 decides; files without it are matched on the section sizes. */
export function profileOf(raw) {
  const map = tlv(raw);
  if (!map) return null;
  const d = map.get(0), by = d?.length === 10 ? PROFILES.find((x) => x.descriptor[0] === d[0] && x.descriptor[5] === d[5]) : null;
  if (by) return fits(by, map) ? by : null; // section 0 names a device: the sizes must be that device's
  return PROFILES.find((p) => fits(p, map)) ?? null;
}

/** Size of a whole patch as the pedal keeps it: section 0 (10 bytes) + every section at its current length (Stage 7701). */
export const patchSize = (p) => 18 + Object.values(p.lengths).reduce((n, l) => n + 8 + l[0], 0);

/** The whole patch the pedal wants, from a shorter .prst file; a whole patch comes back as it is, an unknown one gives null.
 * Hotone's software leaves out the auto-off data at the end of section 7 (Stage 7605 bytes). Files of an older version (Stage 7472)
 * also have 6 counts instead of 10 in section 0, no scene names and no MIDI section 9. What is missing gets the values that
 * all 300 patches of a real Stage hold: auto-off off, 600 ms, "Scene 1".., no MIDI. Bytes that are in the file never change. */
export function completePatch(raw) {
  const map = tlv(raw), d = map?.get(0), known = profileOf(raw);
  if (known && raw.length === patchSize(known)) return raw;
  if (!d || (d.length !== 10 && d.length !== 6)) return null;
  const p = known ?? PROFILES.find((x) => x.descriptor.slice(0, 6).every((v, i) => v === d[i]));
  if (!p) return null;
  const { sc, ex, scenes } = p, out = new Map([[0, Uint8Array.from(p.descriptor)]]);
  for (const [t, l] of Object.entries(p.lengths)) {
    const have = map.get(+t);
    if (have ? !l.includes(have.length) : +t !== 9) return null;
    const s = new Uint8Array(l[0]); if (+t === 9 && !have) for (let i = 0; i < s.length; i += 3) s[i] = 0xff;
    if (have) s.set(have);
    if (+t === 5 && have.length < sc.SIZE) for (let n = 0; n < scenes; n++) s.set(new TextEncoder().encode(`Scene ${n + 1}`), sc.NAMES + 8 * n);
    if (+t === 7 && have.length < ex.FULL) { const v = new DataView(s.buffer); for (let i = 0; i < ex.T; i++) v.setFloat32(ex.TIME + 4 * i, 600, true); }
    out.set(+t, s);
  }
  const whole = new Uint8Array(patchSize(p)), v = new DataView(whole.buffer); let o = 0;
  for (const [t, s] of out) { v.setUint32(o, t, true); v.setUint32(o + 4, s.length, true); whole.set(s, o + 8); o += 8 + s.length; }
  return whole;
}

/** Profile by id ('stage' / 'ampero2' / 'stomp'), for the demo and saved files. */
export const profileById = (id) => PROFILES.find((p) => p.id === id) ?? null;
/** Profile by model code ('MP-380' / 'MP-350' / 'MP-300'), as backups write it. */
export const profileByCode = (code) => PROFILES.find((p) => p.code === code) ?? null;
