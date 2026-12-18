// Device profiles: what differs between the Ampero II Stage (MP-380) and the Ampero II (MP-350, built-in pedal).
// Sources: ../../RE/KNOWLEDGE_BASE.md (Stage, tested on the owner's pedal) and ../../../AmperoII/RE/KNOWLEDGE_BASE.md (Ampero II:
// Hotone manual V1.4.0, MIDI list, a real MP-350 patch read by a third party). Pure data and functions, no DOM, no MIDI.
//
// The patch says which device made it: TLV section 0 holds 10 counts (footswitches, footswitch pairs, slots, EXP modes, CTRL,
// scenes, EXP, external EXP, MIDI per footswitch, patch MIDI). Stage 7 1 12 3 7 5 2 2 3 6, Ampero II 4 3 12 3 4 4 2 1 3 6.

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

const base = (p) => {
  const sc = sceneLayout(p.scenes), fs = p.footswitches;
  return Object.freeze({
    ...p, sc, patches: p.banks * p.perBank,
    // TLV section lengths (first = current firmware; others = older files, read only)
    lengths: { 1: [101], 2: [6], 3: [p.fsBytes], 4: [72], 5: [sc.SIZE, sc.SIZE - 8 * p.scenes], 6: [540], 7: [266, 170], 8: [fs * 13], 9: [3 * (3 * fs + 6)] },
    ctrl: (i) => fs + 12 * i, // section 8: u8 led[fs], then u8 slots[fs][12]
    patchMidi: 3 * fs, // section 9: 3 messages per footswitch, then 6 for the patch
    label: (i) => `A${String(Math.floor(i / p.perBank) + 1).padStart(2, '0')}-${(i % p.perBank) + 1}`,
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

export const PROFILES = [STAGE, AMPERO2];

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

/** Profile by id ('stage' / 'ampero2'), for the demo and saved files. */
export const profileById = (id) => PROFILES.find((p) => p.id === id) ?? null;
