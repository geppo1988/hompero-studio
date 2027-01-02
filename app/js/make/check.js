// What can be said about a patch before anybody has heard it: things that are wrong, and ways of building that often cause trouble.
// It says nothing about loudness: only ears can judge that (see guide.js, levels). Pure functions: no DOM, no MIDI.
import { decodePatch, analyseRouting, checkPatch, posName } from '../stage.js';
import { effect, categories } from '../library.js';
import { PatchEditor } from '../edit.js';

const SOUND = ['AMP', 'PRE AMP', 'NAM', 'CLONE'], STEREO = ['MOD', 'DLY', 'RVB'], LEVEL = { bad: 'problem', warn: 'risk', info: 'note' }, ORDER = ['problem', 'risk', 'note'];
const family = (b) => categories()[b.category], param = (b, name) => effect(b.code)?.params.find((p) => p.name === name);

/** Scenes in use: scene 1 and every scene with values of its own. The others play exactly like scene 1. */
export function scenesInUse(raw) { const e = new PatchEditor(raw); return Array.from({ length: e.profile.scenes }, (_v, n) => n).filter((n) => !n || e.sc.b[e.L.TOUCHED + n]); }
/** The compressor that is on in scene n, or undefined. */
const compressorOf = (p, n) => p.blocks.findLast((b) => !b.empty && b.on[n] && family(b) === 'DYN' && /compr|compar|sustain/i.test(effect(b.code)?.name ?? ''));
/** The scenes an agent works with: those with values of their own, and those somebody gave a role. */
export const scenesOf = (raw, roles = {}) => [...new Set([...scenesInUse(raw), ...Object.keys(roles).map(Number)])].sort((a, b) => a - b);

/** lists = names of the user's files in the slots, or {} when they are not known. -> [{level, scenes, text}] */
export function inspect(raw, { lists = {}, roles = {} } = {}) {
  const p = decodePatch(raw), used = scenesOf(raw, roles), found = new Map();
  const add = (level, text, n = null) => { const k = `${level}|${text}`, x = found.get(k) ?? { level, scenes: [], text }; if (n !== null) x.scenes.push(n + 1); found.set(k, x); };
  const full = p.blocks.filter((b) => !b.empty); if (!full.length) return [{ level: 'problem', scenes: [], text: 'The patch has no effects.' }];
  const paths = analyseRouting(p.routing).paths;
  for (const n of used) {
    // an equaliser or compressor in front gives the same sound left and right: only real stereo effects lose something there
    for (const c of checkPatch(p, n, effect)) { const m = /left channel of ([AB])(\d)/.exec(c.text), b = m && p.blocks[(m[1] === 'B' ? 6 : 0) + +m[2] - 1]; if (!b || STEREO.includes(family(b))) add(LEVEL[c.level], c.text, n); }
    const on = full.filter((b) => b.on[n] && paths.some((x) => x.pos.includes(b.pos))), dirt = (b) => family(b) === 'DRV';
    const bare = !on.some((b) => SOUND.includes(family(b)));
    const comp = (bare || (roles[n] === 'arpeggio' && !on.some(dirt))) && compressorOf(p, n); if (comp) add('note', `${posName(comp.pos)} ${effect(comp.code).name}: in quiet scenes with hard attacks a compressor costs loudness. Keep it only if the sound needs it; in a patch the user already plays, that is their choice by ear.`, n);
    if (bare && !on.some((b) => family(b) === 'EQ')) add('risk', 'No amp: such scenes come out much quieter than the others. Plan an equaliser with a Level (Para EQ 1) behind compressor and acoustic block, on in this scene.', n);
    for (const x of paths) { const amps = on.filter((b) => x.pos.includes(b.pos) && SOUND.includes(family(b))); if (amps.length > 1) add('risk', `Two amps one after the other: ${amps.map((b) => `${posName(b.pos)} ${effect(b.code)?.name}`).join(' and ')}.`, n); }
    for (const b of on) {
      const gain = effect(b.code)?.name === 'Tube Clipper' && param(b, 'Gain'); if (gain && b.values[n][gain.id] >= 42) add('risk', `${posName(b.pos)} Tube Clipper with Gain 42 or more hissed in every scene we measured, in spite of a gate. Less gain here, more in the amp.`, n);
      const trail = ['DLY', 'RVB'].includes(family(b)) && param(b, 'Trail'); if (trail && used.length > 1 && b.values[n][trail.id] < 0.5) add('note', `${posName(b.pos)} ${effect(b.code).name}: Trail is off, its sound stops when the scene changes.`, n);
    }
    if (on.some(dirt) && !on.some((b) => /gate/i.test(effect(b.code)?.name ?? ''))) add('note', 'A drive is on, and no gate.', n);
    const v = p.scenes[n].volume; if (v > 70) add('note', `Scene volume ${v} is high: little room is left to turn up by hand.`, n);
  }
  if (!full.some((b) => family(b) === 'EQ') && full.length === 12) add('note', 'All places are taken and there is no equaliser: nothing clean is left to correct the loudness with.');
  const same = new Map(); // the same sound twice, apart from the volume
  for (const n of used) { const k = JSON.stringify([p.scenes[n].tempo, full.map((b) => b.on[n] && (effect(b.code)?.params ?? []).map((q) => Math.round(b.values[n][q.id] * 1000)))]); if (same.has(k)) add('note', `Scenes ${same.get(k) + 1} and ${n + 1} sound the same, apart from the volume.`); else same.set(k, n); }
  for (const b of full) if (used.every((n) => !b.on[n]) && !p.footswitches.some((f) => f.positions.includes(b.pos))) add('note', `${posName(b.pos)} ${effect(b.code)?.name ?? 'effect'} is off in every scene and no footswitch turns it on.`);
  if (used.length > 1) { const free = used.filter((n) => !p.footswitches.some((f) => f.code === 27 + n)); if (free.length) add('note', `No footswitch for scene ${free.map((n) => n + 1).join(', ')}.`); }
  for (const [k, e] of p.exp.entries()) for (const t of e.targets) { const b = p.blocks[t.pos]; if (b && !b.empty && family(b) === 'VOL' && Math.min(t.min, t.max) < 1) add('note', `EXP ${k + 1} takes ${posName(t.pos)} Volume down to 0: with Link VOL on, the pedal opens its tuner there. Good for silent tuning; otherwise use 1 as the lowest value.`); }
  for (const b of full) {
    const m = /^(User IR|NAM Slot|Sound Clone)\s*(\d+)$/i.exec(effect(b.code)?.name ?? ''); if (!m) continue;
    const list = lists[{ u: 'ir', n: 'nam', s: 'clone' }[m[1][0].toLowerCase()]], file = list?.[m[2] - 1];
    if (list && !file) add('problem', `${posName(b.pos)} ${m[0]}: this slot is empty on the pedal.`); else add('note', `${posName(b.pos)} plays the user's own file in ${m[0]}${file ? ` (${file})` : ''}: the patch needs the same file there.`);
  }
  return [...found.values()].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level)).map((x) => ({ ...x, scenes: x.scenes.length === used.length ? 'all' : x.scenes.join(', ') })).map(({ scenes, ...x }) => (scenes === '' ? x : { ...x, scenes }));
}
