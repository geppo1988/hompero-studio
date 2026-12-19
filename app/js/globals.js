// Global pages of the Stage: which ones the backup reads, and the Global EQ record (page 3). The settings are in settings.js.
export const PAGES = [0, 1, 2, 3, 6, 7, 8, 9, 10];
/** Pages a backup reads on this device: on the Stomp only those dtnprt read on one (page 0 never asked there). */
export const pagesOf = (dev) => (dev === 'stomp' ? [1, 2, 3, 6, 7, 8, 9, 10] : PAGES);

const BANDS = [['Low cut', 0], ['Low shelf', 3, 1], ['Band 1', 7, 1], ['Band 2', 11, 1], ['Band 3', 15, 1], ['Band 4', 19, 1], ['High shelf', 23, 1], ['High cut', 27]];
export function decodeEq(b) {
  if (!b || b.length < 124) return null;
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), f = (i) => d.getFloat32(4 * (i + 1), true);
  return { on: d.getFloat32(0, true) >= 0.5, volume: b.length >= 128 ? f(30) : null, output: b.length >= 148 ? Math.round(d.getFloat32(144, true)) : null,
    bands: BANDS.map(([name, i, g]) => ({ name, on: f(i) >= 0.5, freq: f(i + 1), q: f(i + 2), gain: g ? f(i + 3) : null })) };
}

// Settings that can be written: page -> byte in the page -> [id, highest option]. Measured on a Stage by jpfaria, tried on ours with
// RE/tools/settings_test.mjs. 1/9 (48V, id 0x0A) from the Hotone app (setting card 48V -> globalDataSingleParamChange 0x0001000A).
// All other ids are unknown, and an unknown id or value can hang the pedal: never add a guess.
const IDS = {
  1: { 0: [0x01, 2], 1: [0x02, 2], 2: [0x03, 1], 3: [0x04, 1], 6: [0x07, 2], 7: [0x08, 2], 8: [0x09, 1], 9: [0x0a, 1], 10: [0x0b, 2], 11: [0x0c, 1], 15: [0x10, 3], 16: [0x11, 3] }, // byte = id - 1
  2: { 0: [0x01, 20], 1: [0x02, 20], 2: [0x03, 20], 3: [0x04, 20], 4: [0x05, 6], 5: [0x06, 4], 6: [0x07, 4], 7: [0x08, 4] },
  6: { 0: [0x01, 3], 1: [0x02, 16], 2: [0x03, 16], 5: [0x06, 1], 6: [0x07, 1], 7: [0x08, 4], 8: [0x09, 16] },
  7: { 15: [0x06, 1], 0: [0x01, 2, 0], 1: [0x01, 2, 1], 2: [0x02, 50, 0], 3: [0x02, 50, 1], // third number: EXP/CTRL jack or EXT FS, sent as [n, 0, value, 0]
    4: [0x03, 50, 0], 5: [0x03, 50, 1], 6: [0x03, 50, 2], 7: [0x03, 50, 3] },
  8: { 0: [0x01, 1], 1: [0x02, 1], 3: [0x04, 1], 5: [0x06, 6], 6: [0x07, 8], 9: [0x0a, 100], 10: [0x0b, 2], 12: [0x0d, 1] },
};
// Ampero II (MP-350), NOT tried on one yet. Same ids as the Stage (the Hotone app is one code base, package "mp350"), confirmed by
// RenatoValentim/ampero-ii-usb, built on USB captures of a real MP-350 V1.4.0 (field ids, read bytes, payloads), and dtnprt FORMAT.md.
// Differences: page 1 adds GROUND LIFT (id 5); page 6 has no Bluetooth (no id 9, source 1 = BT not allowed); page 7 has one
// EXP/CTRL jack: type id 1 [0, 0, v, 0] at byte 0, single FS id 2 at byte 1, dual FS id 3 [fs, 0, v, 0] at bytes 2-3,
// PATCH FS FUNC id 5 as u32 at byte 7 (51-54), GLOBAL TEMPO id 6 at byte 8; page 8 has no LED strip (id 11).
const IDS_AMPERO2 = {
  1: { ...IDS[1], 4: [0x05, 1] },
  2: IDS[2],
  6: { 0: [0x01, 3], 1: [0x02, 16], 2: [0x03, 16], 5: [0x06, 1], 6: [0x07, 1], 7: [0x08, 4] },
  7: { 0: [0x01, 2, 0], 1: [0x02, 50, 0], 2: [0x03, 50, 0], 3: [0x03, 50, 1], 7: [0x05, 54, 'u32'], 8: [0x06, 1] },
  8: { 0: [0x01, 1], 1: [0x02, 1], 3: [0x04, 1], 5: [0x06, 6], 6: [0x07, 8], 9: [0x0a, 100], 12: [0x0d, 1] },
};
// Ampero II Stomp (MP-300), NOT tried by us. Ids, read bytes and values from dtnprt (FORMAT.md 6.5, USB captures of a real Stomp
// V2.5.0 with the Hotone editor, and its web editor): page 1 OUTPUT LEVEL id 0x0E, OUTPUT SOURCE id 0x0F (no XLR, no 48V);
// page 2 FX SND SOURCE id 7, OUTPUT SOURCE id 9; page 6 like the Ampero II, MIDI IN SOURCE left read only (the option list
// of the Stomp differs from the Ampero II's and was not seen on the pedal); page 7 one jack, GLOBAL TEMPO at byte 5 (dtnprt
// get), PATCH FS FUNC u32 at byte 7; page 8 without brightness and LED strip.
const IDS_STOMP = {
  1: { 0: [0x01, 2], 1: [0x02, 2], 7: [0x08, 2], 8: [0x09, 1], 13: [0x0e, 1], 14: [0x0f, 2], 15: [0x10, 3], 16: [0x11, 3] },
  2: { 0: [0x01, 20], 1: [0x02, 20], 2: [0x03, 20], 3: [0x04, 20], 4: [0x05, 6], 6: [0x07, 4], 8: [0x09, 4] },
  6: { 1: [0x02, 16], 2: [0x03, 16], 5: [0x06, 1], 6: [0x07, 1], 7: [0x08, 4] },
  7: { 0: [0x01, 2, 0], 1: [0x02, 50, 0], 2: [0x03, 50, 0], 3: [0x03, 50, 1], 5: [0x06, 1], 7: [0x05, 54, 'u32'] },
  8: { 0: [0x01, 1], 1: [0x02, 1], 3: [0x04, 1], 5: [0x06, 6], 6: [0x07, 8], 12: [0x0d, 1] },
};
const idsOf = (dev) => ({ ampero2: IDS_AMPERO2, stomp: IDS_STOMP })[dev] ?? IDS;
// Values a setting must not take although they are inside its range.
const NOT = { ampero2: { '6/0': new Set([1]) } }; // MIDI IN SOURCE 1 = Bluetooth
const LOWEST = { ampero2: { '7/7': 51 }, stomp: { '7/7': 51 } }; // PATCH FS FUNC 51-54
// Footswitch jobs of the Ampero II EXP/CTRL jack (RenatoValentim JACK_OPTIONS): adds Bypass 19 and Unit Mode 20, no Scene 5.
const FS_JOBS_AMPERO2 = new Set([42, 43, 47, 44, 45, 17, 49, 18, 50, 48, 15, 16, 13, 38, 39, 27, 28, 29, 30, 41, 20, 19, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
// Stomp EXT FS jobs: the Hotone editor's list (kFSTapList) without Scene 4/5, which stop the Stomp (dtnprt STOMP_FS_FUNCTIONS).
const FS_JOBS_STOMP = new Set([42, 43, 47, 44, 45, 17, 49, 18, 50, 48, 15, 16, 13, 38, 39, 27, 28, 29, 41, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
// From the Hotone app V1.2.2 (2026-12-18), one command per setting card, 1 byte unless noted (HTDataAnalysis.getDataSingleParam):
// page 2 ids 1-8 (USB audio; levels are signed dB, -61 = Mute, sliders -61..20 and -61..6), page 6 ids 1,2,3,6,7,8,9 (MIDI;
// BT channel = id 9, added after the others), page 7 id 3 = EXT FS dual [fs 0-3, 0, value, 0], page 8 ids 6,7,10,11,13 (display).
// Byte in the page = id - 1 (true for every id measured so far, except page 7). Not tried on the pedal yet: settings_test.mjs.
const SIGNED = { 2: { 0: -61, 1: -61, 2: -61, 3: -61, 4: -61 } }; // lowest value of the signed dB settings
/** The value of a setting from its byte in the page (signed dB settings below 0). */
export const settingValue = (page, at, byte) => (SIGNED[page]?.[at] !== undefined ? (byte << 24) >> 24 : byte);
const FS_JOBS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 16, 17, 18, 27, 28, 29, 30, 31, 38, 39, 41, 42, 43, 44, 45, 47, 48, 49, 50]);
export const canWrite = (page, at, dev = 'stage') => Boolean(idsOf(dev)[page]?.[at]);
/** [command, payload] for one setting. */
export function settingMessage(page, at, v, dev = 'stage') {
  const x = idsOf(dev)[page]?.[at], key = `${page}/${at}`;
  if (!x) throw new Error('this setting cannot be written');
  const fs = page === 7 && x[0] >= 2 && x[0] <= 3, jobs = ({ ampero2: FS_JOBS_AMPERO2, stomp: FS_JOBS_STOMP })[dev] ?? FS_JOBS;
  if (!Number.isInteger(v) || v < (SIGNED[page]?.[at] ?? LOWEST[dev]?.[key] ?? 0) || v > x[1] || NOT[dev]?.[key]?.has(v) || (fs && !jobs.has(v))) throw new Error(`setting out of range: ${v}`);
  return [(page << 16) | x[0], Uint8Array.from(x[2] === 'u32' ? [v, 0, 0, 0] : x.length > 2 ? [x[2], 0, v, 0] : [v & 255])];
}
/** Differences between two sets of pages that can be written: [{page, at, v}] and the Global EQ fields {field: value}. */
export function settingChanges(now, want, dev = 'stage') {
  const ids = idsOf(dev);
  const list = [], eq = {}; let skipped = 0;
  for (const page of Object.keys(ids).map(Number)) for (const at of Object.keys(ids[page]).map(Number)) {
    const v = want[page]?.[at] === undefined ? undefined : settingValue(page, at, want[page][at]);
    if (v === undefined || now[page]?.[at] === want[page][at]) continue;
    try { settingMessage(page, at, v, dev); list.push({ page, at, v }); } catch { skipped += 1; }
  }
  if (want[3]?.length >= 124 && now[3]?.length >= 124) {
    const n = want[3].length >= 128 && now[3].length >= 128 ? 31 : 30;
    const f = (b, i) => new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(4 * (i + 1), true);
    for (let i = 0; i < n; i++) if (f(now[3], i) !== f(want[3], i)) try { eqMessage(i, f(want[3], i)); eq[i] = f(want[3], i); } catch { skipped += 1; }
    const main = (b) => (new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(0, true) >= 0.5 ? 1 : 0);
    if (main(now[3]) !== main(want[3])) eq.main = main(want[3]);
    const out = (b) => (b.length >= 148 ? Math.round(new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(144, true)) : null);
    // the Stomp: EQ output not known, never written
    if (dev !== 'stomp' && out(want[3]) !== null && out(now[3]) !== null && out(now[3]) !== out(want[3])) try { eqOutputMessage(out(want[3])); eq.output = out(want[3]); } catch { skipped += 1; }
  }
  return { list, eq, skipped };
}
// Global EQ: field = float number in page 3 minus 1. Limits = those of the EQ effects of the pedal.
// Field 30 = the EQ volume, 0-100 (Hotone app HTGlobalEQ volume slider -> setEQValue(30), index checked <= 30).
export const EQ_LIMITS = { on: [0, 1], freq: [20, 20000], q: [0.1, 10], gain: [-12, 12], volume: [0, 100] };
export const eqKind = (i) => { if (i === 30) return 'volume'; const b = [...BANDS].reverse().find((x) => x[1] <= i); return i < 30 ? ['on', 'freq', 'q', 'gain'][i - b[1]] : null; };
export function eqMessage(i, v) {
  const l = Number.isInteger(i) && i >= 0 ? EQ_LIMITS[eqKind(i)] : null;
  if (!l || !(v >= l[0] - 1e-6 && v <= l[1] + 1e-6)) throw new Error(`Global EQ value out of range: ${i} ${v}`);
  const b = new Uint8Array(8), d = new DataView(b.buffer); d.setUint32(0, i, true); d.setFloat32(4, v, true);
  return [0x00030002, b];
}
/** The Global EQ main switch (float 0 of page 3): its own command, u32 0/1 (Hotone app GlobalModel.setEQSwitch). */
export function eqSwitchMessage(on) {
  if (on !== 0 && on !== 1) throw new Error(`Global EQ switch out of range: ${on}`);
  return [0x00030001, Uint8Array.of(on, 0, 0, 0)];
}
/** Which outputs the Global EQ works on, stored as float 36 of page 3: 0 unbalanced, 1 balanced, 2 all (Hotone app GlobalModel.setOutPut, u32). */
export const EQ_OUTPUTS = [[0, 'Unbal. output'], [1, 'Bal. output'], [2, 'All outputs']];
export function eqOutputMessage(v) {
  if (v !== 0 && v !== 1 && v !== 2) throw new Error(`Global EQ output out of range: ${v}`);
  return [0x00030003, Uint8Array.of(v, 0, 0, 0)];
}
/** True for exactly the messages that the functions above can build. */
export function isSettingMessage(cmd, p, dev = 'stage') {
  try {
    if (cmd === 0x00030003) return p.length === 4 && p[0] <= 2 && !p[1] && !p[2] && !p[3];
    if (cmd === 0x00030001) return p.length === 4 && p[0] <= 1 && !p[1] && !p[2] && !p[3];
    if (cmd === 0x00030002) { const d = new DataView(p.buffer, p.byteOffset, p.byteLength); eqMessage(d.getUint32(0, true), d.getFloat32(4, true)); return p.length === 8; }
    const page = cmd >>> 16;
    return Object.keys(idsOf(dev)[page] ?? {}).some((at) => [p[0], p[2]].some((raw) => { try { const [c, b] = settingMessage(page, +at, settingValue(page, +at, raw), dev); return c === cmd && b.length === p.length && b.every((x, i) => x === p[i]); } catch { return false; } }));
  } catch { return false; }
}
