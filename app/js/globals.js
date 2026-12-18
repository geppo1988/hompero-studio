// Global pages of the Stage: which ones the backup reads, and the Global EQ record (page 3). The settings are in settings.js.
export const PAGES = [0, 1, 2, 3, 6, 7, 8, 9, 10];

const BANDS = [['Low cut', 0], ['Low shelf', 3, 1], ['Band 1', 7, 1], ['Band 2', 11, 1], ['Band 3', 15, 1], ['Band 4', 19, 1], ['High shelf', 23, 1], ['High cut', 27]];
export function decodeEq(b) {
  if (!b || b.length < 124) return null;
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), f = (i) => d.getFloat32(4 * (i + 1), true);
  return { on: d.getFloat32(0, true) >= 0.5,
    bands: BANDS.map(([name, i, g]) => ({ name, on: f(i) >= 0.5, freq: f(i + 1), q: f(i + 2), gain: g ? f(i + 3) : null })) };
}

// Settings that can be written: page -> byte in the page -> [id, highest option]. Measured on a Stage by jpfaria, tried on ours with
// RE/tools/settings_test.mjs. 1/9 (48V, id 0x0A) from the Hotone app (setting card 48V -> globalDataSingleParamChange 0x0001000A).
// All other ids are unknown, and an unknown id or value can hang the pedal: never add a guess.
const IDS = {
  1: { 0: [0x01, 2], 1: [0x02, 2], 2: [0x03, 1], 3: [0x04, 1], 6: [0x07, 2], 7: [0x08, 2], 8: [0x09, 1], 9: [0x0a, 1], 10: [0x0b, 2], 11: [0x0c, 1], 15: [0x10, 3], 16: [0x11, 3] }, // byte = id - 1
  2: { 5: [0x06, 4] },
  7: { 15: [0x06, 1], 0: [0x01, 2, 0], 1: [0x01, 2, 1], 2: [0x02, 50, 0], 3: [0x02, 50, 1] }, // third number: EXP/CTRL jack, sent as [jack, 0, value, 0]
  8: { 0: [0x01, 1], 1: [0x02, 1], 3: [0x04, 1] },
};
const FS_JOBS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 16, 17, 18, 27, 28, 29, 30, 31, 38, 39, 41, 42, 43, 44, 45, 47, 48, 49, 50]);
export const canWrite = (page, at) => Boolean(IDS[page]?.[at]);
/** [command, payload] for one setting. */
export function settingMessage(page, at, v) {
  const x = IDS[page]?.[at];
  if (!x) throw new Error('this setting cannot be written');
  if (!Number.isInteger(v) || v < 0 || v > x[1] || (page === 7 && (at === 2 || at === 3) && !FS_JOBS.has(v))) throw new Error(`setting out of range: ${v}`);
  return [(page << 16) | x[0], Uint8Array.from(x.length > 2 ? [x[2], 0, v, 0] : [v])];
}
/** Differences between two sets of pages that can be written: [{page, at, v}] and the Global EQ fields {field: value}. */
export function settingChanges(now, want) {
  const list = [], eq = {}; let skipped = 0;
  for (const page of Object.keys(IDS).map(Number)) for (const at of Object.keys(IDS[page]).map(Number)) {
    const v = want[page]?.[at];
    if (v === undefined || now[page]?.[at] === v) continue;
    try { settingMessage(page, at, v); list.push({ page, at, v }); } catch { skipped += 1; }
  }
  if (want[3]?.length >= 124 && now[3]?.length >= 124) {
    const f = (b, i) => new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(4 * (i + 1), true);
    for (let i = 0; i < 30; i++) if (f(now[3], i) !== f(want[3], i)) try { eqMessage(i, f(want[3], i)); eq[i] = f(want[3], i); } catch { skipped += 1; }
    const main = (b) => (new DataView(b.buffer, b.byteOffset, b.byteLength).getFloat32(0, true) >= 0.5 ? 1 : 0);
    if (main(now[3]) !== main(want[3])) eq.main = main(want[3]);
  }
  return { list, eq, skipped };
}
// Global EQ: field = float number in page 3 minus 1. Limits = those of the EQ effects of the pedal.
export const EQ_LIMITS = { on: [0, 1], freq: [20, 20000], q: [0.1, 10], gain: [-12, 12] };
export const eqKind = (i) => { const b = [...BANDS].reverse().find((x) => x[1] <= i); return i < 30 ? ['on', 'freq', 'q', 'gain'][i - b[1]] : null; };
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
/** True for exactly the messages that the functions above can build. */
export function isSettingMessage(cmd, p) {
  try {
    if (cmd === 0x00030001) return p.length === 4 && p[0] <= 1 && !p[1] && !p[2] && !p[3];
    if (cmd === 0x00030002) { const d = new DataView(p.buffer, p.byteOffset, p.byteLength); eqMessage(d.getUint32(0, true), d.getFloat32(4, true)); return p.length === 8; }
    const page = cmd >>> 16;
    return Object.keys(IDS[page] ?? {}).some((at) => { try { const [c, b] = settingMessage(page, +at, p.length === 4 ? p[2] : p[0]); return c === cmd && b.length === p.length && b.every((x, i) => x === p[i]); } catch { return false; } });
  } catch { return false; }
}
