// Decoder of an Ampero II Stage patch (layout: RE/docs/chain_view_design.md). Pure functions, no DOM, no MIDI.
import { tlvSplit, cString, rd32 } from './engine/protocol.js';
import { STAGE, profileOf } from './profile.js';

// SCENES and FLAGS are the Stage's values; code that may see an Ampero II takes them from profileOf(raw) (profile.js).
export const PATCHES = 300, SCENES = 5, SLOTS = 12, PARAMS = 25, EMPTY = 0xffffffff;
export const posName = (p) => (p < 6 ? 'A' : 'B') + ((p % 6) + 1);
/** A01-1 … A60-5 on the Stage, A01-1 … A75-4 on the Ampero II. */
export const patchLabel = (i, profile) => (profile?.label ? profile : STAGE).label(i); // safe in .map(patchLabel)

export const IN_SOURCES = ['Input', 'FX RTN', 'USB 3/4', 'USB 5/6', 'USB 7/8', 'Chain A', 'None'];
export const OUT_TARGETS = ['All outputs', 'FX SND', 'Chain B', 'None', 'Unbalanced', 'Balanced & Phones'];
export const IN_CH = ['L', 'R', 'Sum', 'Stereo'];
// 11 values in the order of the effect list PDF; the order is not confirmed on a pedal (0 = Input L is the default)
export const SIDE_CHAIN = ['Input L', 'Input R', 'FX RTN L', 'FX RTN R', 'Prev FX', 'USB 3', 'USB 4', 'USB 5', 'USB 6', 'USB 7', 'USB 8'];

const FS = new Map([[0xff, 'Off'], [13, 'Tap tempo'], [15, 'Bank +'], [16, 'Bank −'], [17, 'Looper'], [18, 'Tuner'], [19, 'Bypass'],
  [20, 'Patch / Stomp mode'], [38, 'Patch +'], [39, 'Patch −'], [40, 'Bank select'], [41, 'EXP 1 / 2'], [42, 'Looper rec / play'],
  [43, 'Looper stop'], [44, 'Looper half speed'], [45, 'Looper reverse'], [46, 'Loop FX'], [47, 'Looper undo / redo'],
  [48, 'Drum play / stop'], [49, 'Looper exit'], [50, 'Drum']]);
for (let i = 0; i < 12; i++) FS.set(i, `${posName(i)} on / off`);
for (let i = 0; i < 5; i++) { FS.set(22 + i, `Patch ${i + 1}`); FS.set(27 + i, `Scene ${i + 1}`); }
export const isSlotFunction = (c) => c === 12 || (c >= 32 && c <= 37);
export const fsName = (c) => (isSlotFunction(c) ? 'Effect slots' : FS.get(c) ?? `Code ${c}`);

/** Bare TLV chain (USB image without its u32 index, or a .prst) -> section map. Throws when it is neither a Stage nor an Ampero II patch. */
export function sections(raw) {
  const map = new Map(tlvSplit(raw).map((t) => [t.tag, t.data]));
  if (profileOf(raw)) return map;
  for (const [tag, len] of Object.entries(STAGE.lengths)) { // the message names the first section that differs from a Stage patch
    const n = map.get(+tag)?.length;
    if (+tag !== 9 && !len.includes(n)) throw new Error(`not an Ampero II Stage patch (section ${tag}: ${n ?? 'missing'} bytes)`);
  }
  throw new Error('not an Ampero II Stage or Ampero II patch');
}

/**
 * Scenes 2 to 5 follow scene 1 until a value is changed in them. One byte per value (power: per slot), bit n = scene n + 1 follows.
 * The stored number of a scene that follows can be old: the pedal copies it only when the scene is opened. Found on a Stage, 2026-12-17.
 * Stage offsets; the Ampero II ones (4 scenes) are in profileOf(raw).sc.
 */
export const FLAGS = { TOUCHED: STAGE.sc.TOUCHED, VOLUME: STAGE.sc.F_VOLUME, TEMPO: STAGE.sc.F_TEMPO, POWER: STAGE.sc.POWER, PARAM: STAGE.sc.PARAM };
/** Profile of a patch image; throws like sections() when there is none. */
export const profileFor = (raw) => { const p = profileOf(raw); if (!p) sections(raw); return p; };

export function decodePatch(raw) {
  const pr = profileFor(raw), L = pr.sc, N = pr.scenes, s = sections(raw), view = (t) => new DataView(s.get(t).buffer, s.get(t).byteOffset, s.get(t).byteLength);
  const info = s.get(1), fx = s.get(4), sc = s.get(5), dSc = view(5), rt = s.get(6), dRt = view(6);
  const hasNames = sc.length === L.SIZE;
  const from = (n, flag) => (n && (sc[flag] >> n) & 1 ? 0 : n); // the scene whose stored value counts
  const F = { VOLUME: L.F_VOLUME, TEMPO: L.F_TEMPO, POWER: L.POWER, PARAM: L.PARAM };
  const order = Array.from(fx.subarray(0, SLOTS));
  if ([...order].sort((a, b) => a - b).some((v, i) => v !== i)) throw new Error('damaged patch (chain order)');
  const scenes = Array.from({ length: N }, (_, n) => ({
    name: (hasNames && cString(sc, sc.length - 8 * N + 8 * n, 8)) || `Scene ${n + 1}`,
    volume: dSc.getUint16(L.VOL + 2 * from(n, F.VOLUME), true), tempo: dSc.getUint16(L.TEMPO + 2 * from(n, F.TEMPO), true),
  }));
  const blocks = order.map((slot, pos) => ({
    pos, slot, category: fx[SLOTS + slot], code: rd32(fx, 24 + 4 * slot), empty: rd32(fx, 24 + 4 * slot) === EMPTY,
    on: scenes.map((_, n) => sc[L.ON + SLOTS * from(n, F.POWER + slot) + slot] !== 0),
    values: scenes.map((_, n) => Array.from({ length: PARAMS }, (_, p) => dSc.getFloat32(4 * ((from(n, F.PARAM + slot * PARAMS + p) * SLOTS + slot) * PARAMS + p), true))),
  }));
  const io = (out, chain) => {
    const source = dRt.getInt16((out ? 4 : 0) + 2 * chain, true);
    const known = source >= 0 && source < 7, base = (out ? 232 : 8) + 4 * (chain * 28 + (known ? source : 0) * 4);
    return { out, chain, source, name: (out ? OUT_TARGETS : IN_SOURCES)[source] ?? `Code ${source}`,
      a: known ? dRt.getFloat32(base, true) : NaN, b: known ? dRt.getFloat32(base + 4, true) : NaN };
  };
  const node = (v) => (v <= 6 ? v : null);
  const floats = (o, n) => Array.from({ length: n }, (_, i) => dRt.getFloat32(o + 4 * i, true));
  const routing = { split: node(rt[456]), mix: node(rt[457]), splitMode: rt[458], splitParams: floats(460, 4), mixParams: floats(500, 7),
    in: [io(false, 0), io(false, 1)], out: [io(true, 0), io(true, 1)] };
  routing.serial = routing.mix === null && routing.in[1].source === 5;
  const fs = s.get(3), ctrl = s.get(8), midi = s.get(9), kn = s.get(2), ex = s.get(7), dEx = view(7);
  const msg = (i) => (midi?.length === pr.lengths[9][0] ? { ch: midi[3 * i], cmd: midi[3 * i + 1], data: midi[3 * i + 2] } : null);
  const X = pr.ex, full = ex.length === X.FULL;
  return withProfile(pr, {
    name: cString(info, 4, 17), scenes, blocks, routing,
    footswitches: Array.from({ length: pr.footswitches }, (_, i) => ({ code: fs[i],
      positions: isSlotFunction(fs[i]) ? Array.from(ctrl.subarray(pr.ctrl(i), pr.ctrl(i) + 12)).flatMap((v, p) => (v === 1 ? [p] : [])) : [],
      midi: [0, 1, 2].map((r) => msg(3 * i + r)).filter((m) => m && m.ch !== 0xff) })),
    quick: [0, 1, 2].map((i) => ({ pos: kn[i], param: kn[3 + i] })),
    exp: Array.from({ length: X.pedals }, (_, e) => ({ targets: [0, 1, 2, 3].map((t) => {
      const i = e * 4 + t, f = (o) => dEx.getFloat32(o + 4 * i, true);
      return { pos: ex[X.POS + i], param: ex[X.PARAM + i], min: f(X.MIN), max: f(X.MAX), curve: f(X.CURVE), autoOff: full && f(X.AUTO) !== 0, offTime: full ? f(X.TIME) : null };
    }) })),
    patchMidi: [0, 1, 2, 3, 4, 5].map((r) => msg(pr.patchMidi + r)).filter((m) => m && m.ch !== 0xff),
    olderFile: !hasNames || !midi,
  });
}
/** The profile rides along without being part of the data (JSON, deepEqual and the checks do not see it). */
const withProfile = (pr, o) => Object.defineProperty(o, 'profile', { value: pr, enumerable: false });

export const midiText = (m) => `Channel ${m.ch + 1}, ${m.cmd === 128 ? 'PC' : `CC ${m.cmd}`}, value ${m.data}`;

// ---------------------------------------------------------------- routing

const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

/** What the routing does: type name, positions shared by all paths, and the signal paths from an input to an output. */
export function analyseRouting(r) {
  const { split: s, mix: m } = r, B = range(6, 12);
  const [i0, i1] = r.in, [o0, o1] = r.out;
  let type, paths, common = [];
  if (r.serial) {
    type = 'Serial'; common = range(0, 12); paths = [{ in: i0, pos: range(0, 12), out: o1 }];
  } else if (s !== null && m !== null) {
    type = 'Split-Mix'; common = [...range(0, s), ...range(m, 6)];
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i0, pos: [...range(0, s), ...B, ...range(m, 6)], out: o0 }];
  } else if (s !== null) {
    type = 'Y-A/B'; common = range(0, s);
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i0, pos: [...range(0, s), ...B], out: o1 }];
  } else if (m !== null) {
    type = 'A/B-Y'; common = range(m, 6);
    paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i1, pos: [...B, ...range(m, 6)], out: o0 }];
  } else {
    type = 'Parallel'; paths = [{ in: i0, pos: range(0, 6), out: o0 }, { in: i1, pos: B, out: o1 }];
  }
  paths = paths.filter((p) => p.in.source !== 6);
  const usedB = paths.some((p) => p.pos.includes(6));
  if (type === 'Parallel' && !usedB) type = 'Chain A only';
  return { type, paths, common: new Set(common), usedB };
}

const where = (k) => (k === 6 ? 'after A6' : `before ${posName(k)}`);
const src = (io) => (io.source <= 4 ? `${io.name} ${IN_CH[io.a] ?? ''}`.trim() : io.name);
const dst = (io) => (io.source === 0 ? 'all outputs' : io.name);
export const ioCaption = (io) => (io.out ? ['All', 'FX SND', 'Chain B', 'None', 'Unbal.', 'Bal. + Ph.'][io.source] ?? io.name : src(io));

export function describeRouting(r) {
  const a = analyseRouting(r), [i0, i1] = r.in, [o0, o1] = r.out;
  switch (a.type) {
    case 'Serial': return `${src(i0)} runs through all of chain A, then all of chain B, and goes to ${dst(o1)}.`;
    case 'Split-Mix': return `${src(i0)} splits ${where(r.split)} into two paths. They run side by side, join again ${where(r.mix)} and go to ${dst(o0)}.`;
    case 'Y-A/B': return `${src(i0)} splits ${where(r.split)}. Chain A goes to ${dst(o0)}, chain B goes to ${dst(o1)}.`;
    case 'A/B-Y': return i1.source === 6 ? `Chain B would join chain A ${where(r.mix)}, but its input is None, so only chain A plays.`
      : `Chain A takes ${src(i0)}, chain B takes ${src(i1)}. B joins A ${where(r.mix)} and both go to ${dst(o0)}.`;
    case 'Chain A only': return `${src(i0)} runs through chain A to ${dst(o0)}. Chain B has no input, so it is not used.`;
    default: return `Two separate chains: ${src(i0)} through A to ${dst(o0)}, ${src(i1)} through B to ${dst(o1)}.`;
  }
}

export const lr = (v) => (!Number.isFinite(v) ? '–' : v < 0 ? `L${-v}` : v > 0 ? `R${v}` : 'Center');
export const db = (v) => (!Number.isFinite(v) ? '–' : v <= -61 ? 'Mute' : `${v > 0 ? '+' : ''}${+v.toFixed(1)} dB`);
export function ioParams(io) {
  if (io.out) return [['Output to', io.name], ...(io.source === 2 || io.source === 3 ? [] : [['Level', db(io.a)], ['Pan', lr(io.b)]])];
  return [['Source', io.name], ...(io.source > 4 ? [] : [['Input channel', IN_CH[io.a] ?? String(io.a)], ['Level', db(io.b)]])];
}
export const splitParams = ({ splitMode, splitParams: p }) => (splitMode === 1
  ? [['Mode', 'II: left / right balance'], ['Level to A', p[0]], ['Balance A', lr(p[1])], ['Level to B', p[2]], ['Balance B', lr(p[3])]]
  : [['Mode', 'I: same signal to both'], ['Level to A', p[0]], ['Level to B', p[1]]]);
export const mixParams = ({ mixParams: p }) => [['A level', p[0]], ['A pan', lr(p[1])], ['B level', p[2]], ['B pan', lr(p[3])],
  ['B polarity', p[4] ? 'Reversed' : 'Normal'], ['Master', p[5]], ['Master sum', p[6] ? 'On' : 'Off']];

// ---------------------------------------------------------------- checks

const AMP = [4, 5], CAB = [6, 7], CAPTURE = [16, 17];

function sideChainOk(v, io) {
  const ch = io.a, s = io.source;
  if (v === 4 || s === 5) return true;
  const first = s === 0 ? 0 : s === 1 ? 2 : s <= 4 ? 5 + 2 * (s - 2) : null;
  return first === null || (ch >= 2 ? v === first || v === first + 1 : v === first + ch);
}

/** Possible problems of one scene: [{level: 'bad' | 'warn' | 'info', text, pos?}]. effect(code) = library entry or null. */
export function checkPatch(p, scene, effect) {
  const out = [], add = (level, text, pos) => { if (!out.some((x) => x.text === text)) out.push({ level, text, pos }); };
  const { paths } = analyseRouting(p.routing), name = (b) => `${posName(b.pos)} ${effect(b.code)?.name ?? 'effect'}`;
  if (!paths.length) add('bad', 'No chain has an input: this patch is silent.');
  const usb = paths.filter((x) => x.in.source >= 2 && x.in.source <= 4);
  if (usb.length) {
    const all = usb.length === paths.length;
    add(all ? 'bad' : 'warn', `${all ? 'The patch' : 'One chain'} listens to ${usb[0].in.name}, not to the guitar input. Right for re-amping, silent for playing.`);
  }
  if (p.scenes[scene].volume === 0) add('bad', 'Patch volume is 0 in this scene.');
  for (const x of paths) {
    const inN = x.in.chain ? 'B' : 'A', outN = x.out.chain ? 'B' : 'A';
    if (x.out.source === 3) add('warn', `Chain ${outN} has no output.`);
    if (x.out.source === 1) add('warn', `Chain ${outN} goes to FX SND only: the VOLUME knob does not control it.`);
    if (x.in.source <= 4 && x.in.b <= -61) add('bad', `The input of chain ${inN} is muted.`);
    if ([0, 1, 4, 5].includes(x.out.source) && x.out.a <= -61) add('bad', `The output of chain ${outN} is muted.`);
    const on = x.pos.map((i) => p.blocks[i]).filter((b) => !b.empty && b.on[scene]);
    const of = (cats) => on.filter((b) => cats.includes(b.category)), amps = of(AMP), cabs = of(CAB), caps = of(CAPTURE);
    if (amps.length && !cabs.length) add('warn', `${name(amps[0])} has no CAB or IR on its path: harsh on an FRFR speaker or headphones.`, amps[0].pos);
    if (cabs.length > 1) add('warn', `Two cabs in a row: ${cabs.map(name).join(' and ')}.`, cabs[1].pos);
    if (caps.length && cabs.length) add('info', `${name(caps[0])} plus ${name(cabs[0])}: turn the cab off if the capture already includes one.`, cabs[0].pos);
    let stereo = null;
    for (const b of on) {
      const e = effect(b.code);
      if (!e) continue;
      if (stereo && e.sig !== 2) add('info', `${name(b)} uses only the left channel of ${name(stereo)} before it.`, b.pos);
      stereo = e.sig ? b : null;
      const sc = e.params.find((q) => q.name === 'Side Chain');
      if (!sc) continue;
      const v = Math.round(b.values[scene][sc.id]);
      if (!sideChainOk(v, x.in)) add('warn', `${name(b)} listens to ${SIDE_CHAIN[v] ?? v}, but the chain input is ${src(x.in)}. This can mute the sound.`, b.pos);
    }
  }
  const target = (pos, what) => { if (pos < 12 && p.blocks[pos].empty) add('warn', `${what} points to ${posName(pos)}, which is empty.`, pos); };
  p.quick.forEach((q, i) => target(q.pos, `Quick knob ${i + 1}`));
  p.exp.forEach((e, i) => e.targets.forEach((t) => target(t.pos, `EXP ${i + 1}`)));
  p.footswitches.forEach((f, i) => {
    f.positions.forEach((q) => target(q, `FS${i + 1}`));
    if (isSlotFunction(f.code) && !f.positions.length) add('info', `FS${i + 1} is set to Effect slots, but no slot is chosen.`);
  });
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
